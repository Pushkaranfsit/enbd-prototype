'use client';

import {
  AlertOctagon,
  CircleHelp,
  ClipboardCopy,
  ClipboardPaste,
  ExternalLink,
  FlaskConical,
  History,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  Lock,
  Menu,
  Palette,
  Plug,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { MODULES, ROLE_LABEL, WORK_DEFS, decodeSync, type ModuleId } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Badge, BrandLogo, BrandRuntime, Button, cx, Field, inputCls, Modal, useBrandTheme, useToast } from '@wallet/core/ui';
import { MOBILE_URL, moduleForPath, moduleLabel, useAdmin } from './session';

const ICONS: Record<ModuleId, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  exceptions: AlertOctagon,
  work: ListChecks,
  investigate: Search,
  finance: Scale,
  audit: History,
  access: ShieldCheck,
  branding: Palette,
  integrations: Plug,
};

const HELP_FOR: Record<string, string> = { dashboard: 'dashboard', exceptions: 'exceptions', work: 'work', investigate: 'investigate', finance: 'finance', audit: 'audit', access: 'access', branding: 'branding', integrations: 'integrations' };

const SUPPORT_CATEGORIES = ['Bug / something is not working', 'Change request', 'Access problem', 'Integration question', 'Other'];

export function AdminShell({ children }: { children: ReactNode }) {
  const { ready, state, rawState, notice, clearNotice, syncUrl, exportCode, importPayload, reset, events, dispatch } = useDemo();
  const admin = useAdmin();
  const theme = useBrandTheme('admin');
  const pathname = usePathname() || '/';
  const router = useRouter();
  const toast = useToast();
  const [navOpen, setNavOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [code, setCode] = useState('');
  const [lookup, setLookup] = useState('');
  const demoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (notice) {
      toast(notice, 'success');
      clearNotice();
    }
  }, [notice, toast, clearNotice]);
  useEffect(() => {
    setNavOpen(false);
    setDemoOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!demoOpen) return;
    const close = (e: MouseEvent) => {
      if (demoRef.current && !demoRef.current.contains(e.target as Node)) setDemoOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [demoOpen]);

  const myWork = WORK_DEFS.filter((d) => d.cap && admin.can(d.cap) && (d.type === 'manual_approval' || d.type === 'manual_task')).reduce((n, d) => n + d.live(state).length, 0);
  const badges: Partial<Record<ModuleId, number>> = {
    exceptions: Object.values(state.exceptions).filter((e) => e.status !== 'resolved').length,
    work: myWork,
  };

  const openMobile = () => {
    let path = '/home';
    const m = pathname.match(/^\/transactions\/(.+)$/);
    if (m) {
      const t = rawState.transactions[decodeURIComponent(m[1])];
      path = `/tx/${m[1]}${t?.customerId ? `?as=${t.customerId}` : ''}`;
    }
    const c = pathname.match(/^\/customers\/(.+)$/);
    if (c) path = `/home?as=${c[1]}`;
    window.open(syncUrl(MOBILE_URL, path), '_blank', 'noopener');
  };

  const submitLookup = (e: FormEvent) => {
    e.preventDefault();
    if (!lookup.trim()) return;
    router.push(`/investigate?id=${encodeURIComponent(lookup.trim())}`);
    setLookup('');
  };

  const mod = moduleForPath(pathname);
  const allowed = !mod || admin.sees(mod);
  const visible = MODULES.filter((m) => admin.sees(m.id));

  const nav = (
    <nav className="space-y-0.5 px-2" aria-label="Admin modules">
      {visible.map((n) => {
        const active = n.href === '/' ? pathname === '/' : pathname.startsWith(n.href) || moduleForPath(pathname) === n.id;
        const Icon = ICONS[n.id];
        const badge = badges[n.id] ?? 0;
        return (
          <Link key={n.id} href={n.href} data-nav={n.id} className={cx('flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm', active ? 'bg-white/15 font-medium text-white' : 'text-white/75 hover:bg-white/10 hover:text-white')}>
            <Icon size={16} />
            <span className="flex-1">{n.label}</span>
            {badge > 0 && <span className="rounded-full bg-amber-400 px-1.5 text-[11px] font-semibold text-slate-900">{badge}</span>}
          </Link>
        );
      })}
      {MODULES.length > visible.length && (
        <p className="px-3 pt-3 text-[11px] text-white/45">
          <Lock size={11} className="mr-1 inline" />
          {MODULES.length - visible.length} tab(s) hidden for your role
        </p>
      )}
    </nav>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      <BrandRuntime target="admin" />
      <aside className={cx('fixed inset-y-0 left-0 z-50 w-64 overflow-y-auto bg-brand-navy pb-6 transition-transform lg:translate-x-0', navOpen ? 'translate-x-0' : '-translate-x-full')}>
        <div className="flex items-center gap-2 px-4 py-4">
          <span className="rounded-lg bg-white p-1">
            <BrandLogo withName={false} size={28} />
          </span>
          <div className="min-w-0 flex-1 leading-tight text-white">
            <div className="truncate text-sm font-semibold">{theme.adminAppName}</div>
            <div className="truncate text-[11px] text-white/60">Admin web panel</div>
          </div>
          <button type="button" className="text-white lg:hidden" onClick={() => setNavOpen(false)} aria-label="Close navigation">
            <X size={18} />
          </button>
        </div>
        {nav}
        <p className="mx-4 mt-6 text-[10px] text-white/40">Prototype · simulated data</p>
      </aside>
      {navOpen && <div className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden" onClick={() => setNavOpen(false)} />}

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center gap-2 border-b border-surface-line bg-white/95 px-4 py-2.5 backdrop-blur">
          <button type="button" className="rounded-md p-1.5 hover:bg-surface-muted lg:hidden" onClick={() => setNavOpen(true)} aria-label="Open navigation">
            <Menu size={18} />
          </button>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {admin.sees('investigate') && (
              <form onSubmit={submitLookup} className="relative" role="search">
                <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" />
                <input
                  aria-label="Open a record by exact ID"
                  className={cx(inputCls, 'h-9 w-48 py-1 pl-8 text-xs sm:w-64')}
                  placeholder="Open by ID (TXN, WAL, CUS, CRD)"
                  value={lookup}
                  onChange={(e) => setLookup(e.target.value)}
                  data-testid="header-lookup"
                />
              </form>
            )}
          </div>
          <div className="flex items-center gap-1">
            <Link href={`/help?t=${HELP_FOR[mod ?? 'dashboard'] ?? 'dashboard'}`} aria-label="Help and info" title="Help & info" className="rounded-full p-2 text-ink-muted hover:bg-surface-muted" data-testid="open-help">
              <CircleHelp size={18} />
            </Link>
            <button type="button" onClick={() => setSupportOpen(true)} aria-label="Contact developer" title="Contact developer" className="rounded-full p-2 text-ink-muted hover:bg-surface-muted" data-testid="contact-developer">
              <LifeBuoy size={18} />
            </button>
            <span className="ml-1 hidden items-center gap-2 rounded-full bg-surface-muted py-1 pl-1 pr-3 text-xs sm:flex" data-testid="current-user">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand text-[11px] font-semibold text-white">
                {admin.user.name
                  .split(' ')
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join('')}
              </span>
              <span className="leading-tight">
                <span className="block font-medium text-ink">{admin.user.name}</span>
                <span className="block text-[10px] text-ink-muted">{admin.role?.name ?? 'Inactive'}</span>
              </span>
            </span>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1500px] flex-1 p-4 lg:p-6">
          {!ready ? (
            <div className="flex justify-center py-24" data-testid="loading">
              <span className="animate-pulse">
                <BrandLogo withName={false} size={48} />
              </span>
            </div>
          ) : allowed ? (
            children
          ) : (
            <AccessRestricted module={mod!} />
          )}
        </main>

      </div>

      <div className="fixed bottom-5 right-5 z-40" ref={demoRef}>
        {demoOpen && (
          <div className="absolute bottom-full right-0 mb-2 w-80 rounded-xl border border-surface-line bg-white p-2 shadow-lift" role="menu" aria-label="Demo controls">
            <div className="flex items-center gap-2 px-2 pb-2 pt-1">
              <span className="flex-1 text-xs font-semibold">Demo controls</span>
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">Prototype · simulated</span>
            </div>
            <label className="block px-2 pb-2 text-[11px] text-ink-muted">
              Signed in as
              <select id="admin-user" className={cx(inputCls, 'mt-1 h-9 py-1 text-xs')} value={admin.user.id} onChange={(e) => admin.setUserId(e.target.value)} data-testid="admin-user">
                {admin.users.map((u) => (
                  <option key={u.id} value={u.id} title={u.title} disabled={!u.active}>
                    {u.name} · {ROLE_LABEL[u.roleId]}
                    {u.active ? '' : ' (inactive)'}
                  </option>
                ))}
              </select>
            </label>
            <MenuItem onClick={openMobile} icon={<ExternalLink size={14} />} testid="open-mobile">
              Open mobile app with this data
            </MenuItem>
            <MenuItem onClick={() => router.push('/simulator')} icon={<FlaskConical size={14} />} testid="open-simulator">
              Simulator — outside events
            </MenuItem>
            <MenuItem
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(exportCode());
                  toast('Sync code copied.', 'success');
                } catch {
                  toast('Clipboard unavailable.', 'error');
                }
              }}
              icon={<ClipboardCopy size={14} />}
            >
              Copy sync code
            </MenuItem>
            <MenuItem onClick={() => setPasteOpen(true)} icon={<ClipboardPaste size={14} />}>
              Paste sync code
            </MenuItem>
            <MenuItem onClick={() => setResetOpen(true)} icon={<RotateCcw size={14} />} testid="reset-demo">
              Reset demo data
            </MenuItem>
          </div>
        )}
        <button type="button" onClick={() => setDemoOpen((v) => !v)} aria-expanded={demoOpen} className="flex items-center gap-1 rounded-full bg-slate-900/85 px-3 py-1.5 text-[11px] font-medium text-white shadow-lift backdrop-blur" data-testid="demo-controls">
          <FlaskConical size={13} /> Demo
        </button>
      </div>

      <SupportModal
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
        canSend={admin.can('support.contact')}
        onSend={(category, subject, message) => {
          const r = dispatch({ type: 'SUPPORT_REQUEST', category, subject, message, page: pathname }, admin.actor);
          toast(r.ok ? (r.message ?? 'Sent') : (r.message ?? 'Not sent'), r.ok ? 'success' : 'error');
          return r.ok;
        }}
      />

      <Modal
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        title="Paste sync code from the Mobile App"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPasteOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                const p = decodeSync(code.trim());
                if (!p) return toast('Invalid sync code', 'error');
                const n = importPayload(p);
                toast(`Imported ${n} event(s).`, 'success');
                setPasteOpen(false);
                setCode('');
              }}
            >
              Import
            </Button>
          </>
        }
      >
        <textarea className={cx(inputCls, 'h-32 font-mono text-xs')} value={code} onChange={(e) => setCode(e.target.value)} />
      </Modal>
      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset demo data?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              data-testid="confirm-reset"
              onClick={() => {
                reset();
                setResetOpen(false);
                router.push('/');
              }}
            >
              Reset
            </Button>
          </>
        }
      >
        <p className="text-sm">Restores the seeded demo data in this browser.</p>
      </Modal>
    </div>
  );
}

function MenuItem({ children, onClick, icon, testid }: { children: ReactNode; onClick: () => void; icon: ReactNode; testid?: string }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} data-testid={testid} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-ink hover:bg-surface-muted">
      <span className="text-ink-muted">{icon}</span>
      {children}
    </button>
  );
}

function AccessRestricted({ module }: { module: ModuleId }) {
  const { rawState } = useDemo();
  const admin = useAdmin();
  const roles = Object.values(rawState.rbac.roles).filter((r) => r.modules.includes(module));
  return (
    <div className="mx-auto max-w-xl rounded-xl border border-surface-line bg-white p-6 text-center shadow-card" data-testid="access-restricted">
      <Lock className="mx-auto text-ink-faint" size={28} />
      <h1 className="mt-2 text-lg font-semibold">{moduleLabel(module)} is not available for your role</h1>
      <p className="mt-1 text-sm text-ink-muted">
        {admin.user.name} is signed in as <strong>{admin.role?.name ?? 'an inactive user'}</strong>. Access is set in Access Control and changes need a second approver.
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-1.5">
        {roles.map((r) => (
          <Badge key={r.id} tone="indigo">
            {r.name}
          </Badge>
        ))}
      </div>
    </div>
  );
}

function SupportModal({ open, onClose, onSend, canSend }: { open: boolean; onClose: () => void; onSend: (category: string, subject: string, message: string) => boolean; canSend: boolean }) {
  const [category, setCategory] = useState(SUPPORT_CATEGORIES[0]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Contact developer"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!canSend || !subject.trim() || !message.trim()}
            data-testid="support-send"
            onClick={() => {
              if (onSend(category, subject, message)) {
                setSubject('');
                setMessage('');
                onClose();
              }
            }}
          >
            Send request
          </Button>
        </>
      }
    >
      <p className="mb-3 text-xs text-ink-muted">Do not include customer data.</p>
      {!canSend && <p className="mb-3 rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-900">Your role cannot send developer requests.</p>}
      <div className="space-y-3">
        <Field label="Category">
          <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
            {SUPPORT_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Subject">
          <input className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} data-testid="support-subject" />
        </Field>
        <Field label="What happened / what do you need?">
          <textarea className={cx(inputCls, 'h-28')} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} data-testid="support-message" />
        </Field>
      </div>
    </Modal>
  );
}
