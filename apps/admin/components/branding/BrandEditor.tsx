'use client';

import { Bell, CreditCard, Gift, Plus, RotateCcw, Send, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { contrastRatio, defaultTheme, fmtDateTime, FONT_OPTIONS, fontOption, HEX_RE, type BrandTheme } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { activeTheme, Badge, BrandLogo, Button, Card, cx, Field, inputCls, loadFont, Modal, ToolButton, useToast } from '@wallet/core/ui';
import { ProposalCard } from '@/components/ProposalCard';
import { useAdmin } from '@/components/session';

const COLOR_FIELDS: Array<{ key: keyof BrandTheme['colors']; label: string; help: string }> = [
  { key: 'primary', label: 'Primary', help: 'Buttons, balance card, active states' },
  { key: 'accent', label: 'Accent', help: 'Links and highlights' },
  { key: 'teal', label: 'Secondary', help: 'Positive amounts, cashback, success' },
  { key: 'navy', label: 'Dark / sidebar', help: 'Admin sidebar, headings on dark' },
  { key: 'soft', label: 'Soft tint', help: 'Light backgrounds and chips' },
];

function AA({ ratio }: { ratio: number }) {
  return <Badge tone={ratio >= 4.5 ? 'green' : ratio >= 3 ? 'amber' : 'red'}>{ratio}:1 {ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'large text only' : 'fails'}</Badge>;
}

export function BrandEditor() {
  const { rawState, state, dispatch } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const live = activeTheme(rawState, 'admin');
  const liveKey = JSON.stringify(live);
  const [draft, setDraft] = useState<BrandTheme>(() => structuredClone(live));
  const [submitOpen, setSubmitOpen] = useState(false);
  const [reason, setReason] = useState('');
  useEffect(() => {
    setDraft(JSON.parse(liveKey) as BrandTheme);
  }, [liveKey]);
  useEffect(() => loadFont(draft.fontKey), [draft.fontKey]);
  const editable = admin.can('branding.edit');
  const dirty = JSON.stringify(draft) !== liveKey;
  const invalid = Object.values(draft.colors).some((c) => !HEX_RE.test(c)) || !draft.mobileAppName.trim() || !draft.adminAppName.trim();
  const ratioPrimary = HEX_RE.test(draft.colors.primary) ? contrastRatio(draft.colors.primary, '#FFFFFF') : 0;
  const ratioNavy = HEX_RE.test(draft.colors.navy) ? contrastRatio(draft.colors.navy, '#FFFFFF') : 0;
  const font = fontOption(draft.fontKey);
  const setColor = (k: keyof BrandTheme['colors'], v: string) => setDraft((d) => ({ ...d, colors: { ...d.colors, [k]: v } }));
  const pending = Object.values(state.proposals).filter((p) => p.kind === 'branding_change').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const c = draft.colors;
  const safe = (hex: string, fallback: string) => (HEX_RE.test(hex) ? hex : fallback);
  const preview = useMemo(() => ({ fontFamily: font.stack }), [font.stack]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-2" title="Edit branding" actions={<ToolButton k="adm.branding" size="xs" />}>
          {!editable && <p className="mb-3 rounded-md bg-slate-100 px-2 py-1.5 text-xs">Read-only — a Platform Administrator edits branding; the Head of Operations approves.</p>}
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Mobile app name">
                <input className={inputCls} value={draft.mobileAppName} maxLength={40} disabled={!editable} onChange={(e) => setDraft({ ...draft, mobileAppName: e.target.value })} data-testid="brand-mobile-name" />
              </Field>
              <Field label="Admin console name">
                <input className={inputCls} value={draft.adminAppName} maxLength={40} disabled={!editable} onChange={(e) => setDraft({ ...draft, adminAppName: e.target.value })} />
              </Field>
            </div>
            <Field label="Font" hint={font.note ?? (font.google ? 'Web font loaded on demand; in production the licensed brand font would be self-hosted.' : 'System font — no download.')}>
              <select className={inputCls} value={draft.fontKey} disabled={!editable} onChange={(e) => setDraft({ ...draft, fontKey: e.target.value })} data-testid="brand-font">
                {FONT_OPTIONS.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
            </Field>
            <div className="space-y-2">
              {COLOR_FIELDS.map((f) => (
                <div key={f.key} className="flex items-center gap-2">
                  <input type="color" aria-label={`${f.label} colour`} value={safe(draft.colors[f.key], '#000000')} disabled={!editable} onChange={(e) => setColor(f.key, e.target.value.toUpperCase())} className="h-9 w-11 shrink-0 cursor-pointer rounded-md border border-surface-line bg-white p-0.5" data-testid={`brand-color-${f.key}`} />
                  <div className="w-24 shrink-0">
                    <input className={cx(inputCls, 'h-9 py-1 font-mono text-xs', !HEX_RE.test(draft.colors[f.key]) && 'border-rose-400')} value={draft.colors[f.key]} disabled={!editable} onChange={(e) => setColor(f.key, e.target.value.trim())} aria-label={`${f.label} hex`} />
                  </div>
                  <div className="min-w-0 flex-1 text-xs">
                    <div className="font-medium">{f.label}</div>
                    <div className="truncate text-ink-faint">{f.help}</div>
                  </div>
                  {f.key === 'primary' && <AA ratio={ratioPrimary} />}
                  {f.key === 'navy' && <AA ratio={ratioNavy} />}
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 border-t border-surface-line pt-3">
              <Button size="sm" variant="secondary" disabled={!dirty} onClick={() => setDraft(structuredClone(live))}>
                <RotateCcw size={13} /> Reset to live
              </Button>
              <Button size="sm" variant="secondary" disabled={!editable} onClick={() => setDraft(defaultTheme() as BrandTheme)}>
                Load defaults
              </Button>
              <Button size="sm" className="ml-auto" disabled={!editable || !dirty || invalid || ratioPrimary < 3} onClick={() => setSubmitOpen(true)} data-testid="brand-submit">
                <Send size={13} /> Submit for approval
              </Button>
            </div>
            {ratioPrimary > 0 && ratioPrimary < 3 && <p className="text-xs text-rose-700">Primary colour is too light for white text — choose a darker shade.</p>}
          </div>
        </Card>

        <Card className="xl:col-span-3" title={<span className="flex items-center gap-2">Live preview {dirty ? <Badge tone="amber">draft — not applied</Badge> : <Badge tone="green">matches live admin theme</Badge>}</span>}>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_240px]" style={preview}>
            <div className="overflow-hidden rounded-xl border border-surface-line">
              <div className="flex">
                <div className="w-36 space-y-1 p-3 text-[11px]" style={{ background: safe(c.navy, '#0B1F3A'), color: '#fff' }}>
                  <div className="mb-2 flex items-center gap-1.5">
                    <span className="rounded bg-white p-0.5">
                      <BrandLogo withName={false} size={16} />
                    </span>
                    <span className="truncate font-semibold">{draft.adminAppName || '—'}</span>
                  </div>
                  {['Dashboard', 'Exception Queue', 'Work Queue', 'Investigate'].map((n, i) => (
                    <div key={n} className="rounded px-2 py-1" style={{ background: i === 0 ? 'rgba(255,255,255,0.15)' : 'transparent', opacity: i === 0 ? 1 : 0.75 }}>
                      {n}
                    </div>
                  ))}
                </div>
                <div className="flex-1 space-y-2 bg-[#F7F9FC] p-3 text-[11px]">
                  <div className="text-sm font-semibold" style={{ color: '#111827' }}>
                    Dashboard
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border bg-white p-2">
                      <div className="text-[10px] text-slate-500">Open exceptions</div>
                      <div className="text-base font-semibold">12</div>
                    </div>
                    <div className="rounded-lg border bg-white p-2">
                      <div className="text-[10px] text-slate-500">Awaiting approval</div>
                      <div className="text-base font-semibold" style={{ color: safe(c.accent, '#1F6FEB') }}>
                        3
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <span className="rounded-md px-2 py-1 text-white" style={{ background: safe(c.primary, '#0B3D91') }}>
                      Approve
                    </span>
                    <span className="rounded-md px-2 py-1" style={{ background: safe(c.soft, '#EEF3FB'), color: safe(c.primary, '#0B3D91') }}>
                      UC1
                    </span>
                    <span className="rounded-md px-2 py-1 underline" style={{ color: safe(c.accent, '#1F6FEB') }}>
                      View queue
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <div className="mx-auto w-[220px] rounded-[28px] border-[6px] border-slate-800 bg-white p-2 shadow-lift">
              <div className="flex items-center justify-between px-1 pb-2 text-[11px] font-semibold">
                <span className="truncate">{draft.mobileAppName || '—'}</span>
                <Bell size={12} />
              </div>
              <div className="rounded-2xl p-3 text-white" style={{ background: `linear-gradient(135deg, ${safe(c.primary, '#0B3D91')}, ${safe(c.accent, '#1F6FEB')})` }}>
                <div className="text-[10px] opacity-80">Total balance</div>
                <div className="text-lg font-semibold tracking-widest">AED ••••</div>
                <div className="mt-1 text-[10px] opacity-80">Tap the eye and enter your password to view</div>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5 text-center text-[9px]">
                {[
                  { i: <Plus size={13} />, l: 'Add money' },
                  { i: <Wallet size={13} />, l: 'Transfer' },
                  { i: <CreditCard size={13} />, l: 'Card' },
                ].map((x) => (
                  <div key={x.l} className="rounded-lg p-1.5" style={{ background: safe(c.soft, '#EEF3FB'), color: safe(c.primary, '#0B3D91') }}>
                    <div className="flex justify-center">{x.i}</div>
                    {x.l}
                  </div>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-2 rounded-xl p-2 text-[10px] text-white" style={{ background: `linear-gradient(135deg, ${safe(c.teal, '#0F9D8F')}, ${safe(c.accent, '#1F6FEB')})` }}>
                <Gift size={14} /> Cashback rewards
              </div>
            </div>
          </div>
        </Card>
      </div>

      <Card title="Branding change requests" actions={<ToolButton k="adm.branding" size="xs" />}>
        <div className="space-y-3">
          {pending.map((p) => (
            <ProposalCard key={p.id} p={p} />
          ))}
          {!pending.length && <p className="text-sm text-ink-muted">No branding requests yet.</p>}
        </div>
      </Card>

      <Card title="Approved versions">
        <ul className="divide-y divide-surface-line text-xs">
          {[...rawState.branding.versions].reverse().map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-2 py-2">
              <Badge tone="slate" className="font-mono">
                v{v.version}
              </Badge>
              <span className="flex gap-0.5">
                {Object.values(v.theme.colors).map((col, i) => (
                  <span key={i} className="h-4 w-4 rounded" style={{ background: col }} />
                ))}
              </span>
              <span>{fontOption(v.theme.fontKey).label}</span>
              <span className="text-ink-muted">
                {v.theme.mobileAppName} · {v.theme.adminAppName}
              </span>
              <span className="ml-auto text-ink-faint">
                {fmtDateTime(v.approvedAt)} · {v.maker} → {v.checker}
              </span>
              {rawState.branding.adminVersionId === v.id && <Badge tone="indigo">admin</Badge>}
              {rawState.branding.mobileVersionId === v.id && <Badge tone="green">live in mobile</Badge>}
            </li>
          ))}
        </ul>
      </Card>

      <Modal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        title="Submit branding for approval"
        footer={
          <>
            <Button variant="secondary" onClick={() => setSubmitOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!reason.trim()}
              data-testid="brand-confirm"
              onClick={() => {
                const r = dispatch({ type: 'CHANGE_REQUEST', kind: 'branding_change', title: `Branding: ${draft.mobileAppName} / ${fontOption(draft.fontKey).label}`, reason, payload: JSON.stringify({ theme: draft }) }, admin.actor);
                toast(r.ok ? `${r.entityId} submitted — awaiting approval` : (r.message ?? 'Not allowed'), r.ok ? 'success' : 'error');
                if (r.ok) {
                  setSubmitOpen(false);
                  setReason('');
                }
              }}
            >
              Submit
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-ink-muted">A different approver must sign off. After approval the admin console changes at once; the mobile app changes when you deploy.</p>
        <Field label="Reason">
          <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus data-testid="brand-reason" />
        </Field>
      </Modal>
    </div>
  );
}
