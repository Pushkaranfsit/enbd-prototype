'use client';

import { CheckCircle2, ExternalLink, Rocket, Smartphone, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { fmtDateTime, fontOption } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Badge, Button, Card, cx, Field, inputCls, KV, Modal, ToolButton, useToast } from '@wallet/core/ui';
import { MOBILE_URL, useAdmin } from '@/components/session';

export function Release() {
  const { rawState, dispatch, syncUrl } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const [target, setTarget] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const b = rawState.branding;
  const liveV = b.versions.find((v) => v.id === b.mobileVersionId)!;
  const latest = b.versions[b.versions.length - 1];
  const upToDate = latest.id === liveV.id;
  const canDeploy = admin.can('mobile.deploy');
  const targetV = b.versions.find((v) => v.id === target);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card title={<span className="flex items-center gap-2"><Smartphone size={16} /> Associated mobile app</span>} actions={<ToolButton k="adm.release" size="xs" />}>
          <dl>
            <KV k="App">{liveV.theme.mobileAppName}</KV>
            <KV k="Environment">Production (simulated)</KV>
            <KV k="Live theme">
              v{liveV.version} · {fontOption(liveV.theme.fontKey).label}
            </KV>
            <KV k="Latest approved">v{latest.version}</KV>
            <KV k="Status">{upToDate ? <Badge tone="green">Up to date</Badge> : <Badge tone="amber">Update available</Badge>}</KV>
          </dl>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" disabled={!canDeploy || upToDate} onClick={() => setTarget(latest.id)} data-testid="deploy-latest">
              <Rocket size={13} /> Deploy v{latest.version} to mobile app
            </Button>
            <Button size="sm" variant="secondary" onClick={() => window.open(syncUrl(MOBILE_URL, '/home'), '_blank', 'noopener')}>
              <ExternalLink size={13} /> Open mobile app
            </Button>
          </div>
          {!canDeploy && <p className="mt-2 text-[11px] text-ink-muted">Only a Platform Administrator can deploy.</p>}
        </Card>
        <Card className="xl:col-span-2" title="Versions">
          <ul className="divide-y divide-surface-line text-xs">
            {[...b.versions].reverse().map((v) => {
              const isLive = v.id === b.mobileVersionId;
              const older = v.version < liveV.version;
              return (
                <li key={v.id} className="flex flex-wrap items-center gap-2 py-2">
                  <Badge tone="slate" className="font-mono">
                    v{v.version}
                  </Badge>
                  <span className="flex gap-0.5">
                    {Object.values(v.theme.colors).map((col, i) => (
                      <span key={i} className="h-4 w-4 rounded" style={{ background: col }} />
                    ))}
                  </span>
                  <span>{v.theme.mobileAppName}</span>
                  <span className="text-ink-faint">{fontOption(v.theme.fontKey).label}</span>
                  <span className="ml-auto text-ink-faint">approved {fmtDateTime(v.approvedAt)}</span>
                  {isLive ? (
                    <Badge tone="green">
                      <CheckCircle2 size={11} /> live
                    </Badge>
                  ) : (
                    <Button size="sm" variant={older ? 'secondary' : 'primary'} disabled={!canDeploy} onClick={() => setTarget(v.id)} data-testid={`deploy-${v.id}`}>
                      {older ? (
                        <>
                          <Undo2 size={12} /> Roll back
                        </>
                      ) : (
                        <>
                          <Rocket size={12} /> Deploy
                        </>
                      )}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
      <Card title="Deployment history">
        <ol className="space-y-3">
          {[...b.deployments].reverse().map((d) => (
            <li key={d.id} className={cx('rounded-lg border p-3 text-xs', d.status === 'live' ? 'border-emerald-200 bg-emerald-50/40' : 'border-surface-line')}>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={d.kind === 'rollback' ? 'amber' : d.kind === 'initial' ? 'slate' : 'indigo'}>{d.kind}</Badge>
                <span className="font-medium">Theme v{d.version}</span>
                <Badge tone={d.status === 'live' ? 'green' : 'slate'}>{d.status}</Badge>
                <span className="ml-auto text-ink-faint">
                  {fmtDateTime(d.at)} · {d.by}
                </span>
              </div>
              <ol className="mt-2 grid grid-cols-1 gap-1 md:grid-cols-3">
                {d.steps.map((s, i) => (
                  <li key={i} className="flex gap-1.5">
                    <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-600" />
                    <span>
                      <span className="font-medium">{s.label}</span>
                      <span className="block text-ink-muted">{s.detail}</span>
                    </span>
                  </li>
                ))}
              </ol>
              {d.note && <p className="mt-1 text-ink-muted">Note: {d.note}</p>}
            </li>
          ))}
        </ol>
      </Card>
      <Modal
        open={!!targetV}
        onClose={() => setTarget(null)}
        title={targetV ? `${targetV.version < liveV.version ? 'Roll back' : 'Deploy'} theme v${targetV.version} to the mobile app` : ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)}>
              Cancel
            </Button>
            <Button
              data-testid="deploy-confirm"
              onClick={() => {
                const r = dispatch({ type: 'MOBILE_DEPLOY', versionId: target!, note: note.trim() || undefined }, admin.actor);
                toast(r.message ?? (r.ok ? 'Deployed' : 'Not allowed'), r.ok ? 'success' : 'error');
                if (r.ok) {
                  setTarget(null);
                  setNote('');
                }
              }}
            >
              Confirm
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-ink-muted">Runs the simulated pipeline: package build → automated checks (contrast, font fallback) → release. The current live version is kept for rollback.</p>
        <Field label="Release note (optional)">
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Modal>
    </div>
  );
}
