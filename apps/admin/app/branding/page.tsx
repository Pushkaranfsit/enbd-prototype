'use client';

import { LifeBuoy } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { fmtDateTime, ROLE_LABEL } from '@wallet/core';
import { useDemo } from '@wallet/core/store';
import { Badge, Button, Card, cx, Field, inputCls, Tabs, ToolButton, useToast } from '@wallet/core/ui';
import { BrandEditor } from '@/components/branding/BrandEditor';
import { BusinessRules } from '@/components/branding/BusinessRules';
import { Release } from '@/components/branding/Release';
import { useAdmin } from '@/components/session';
import { PageHeader, Table, Td } from '@/components/ui';

type Tab = 'branding' | 'release' | 'rules' | 'support';
const TABS: Array<{ id: Tab; label: string; tool: string }> = [
  { id: 'branding', label: 'Branding', tool: 'adm.branding' },
  { id: 'release', label: 'Mobile app release', tool: 'adm.release' },
  { id: 'rules', label: 'Business rules', tool: 'adm.config' },
  { id: 'support', label: 'Contact developer', tool: 'adm.support' },
];

function BrandingInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const tab = (TABS.some((t) => t.id === sp.get('tab')) ? sp.get('tab') : 'branding') as Tab;
  const activeTab = TABS.find((t) => t.id === tab)!;
  return (
    <div>
      <PageHeader
        title="Branding & Config"
        section={activeTab.label}
        info="branding"
      />
      <Tabs className="mb-4" value={tab} onChange={(t) => router.replace(`/branding?tab=${t}`)} tabs={TABS.map((t) => ({ id: t.id, label: t.label }))} />
      {tab === 'branding' && <BrandEditor />}
      {tab === 'release' && <Release />}
      {tab === 'rules' && <BusinessRules />}
      {tab === 'support' && <Support />}
    </div>
  );
}

const CATEGORIES = ['Bug / something is not working', 'Change request', 'Access problem', 'Integration question', 'Other'];

function Support() {
  const { state, dispatch } = useDemo();
  const admin = useAdmin();
  const toast = useToast();
  const [category, setCategory] = useState(CATEGORIES[1]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const list = [...state.supportRequests].reverse();
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <Card title={<span className="flex items-center gap-2"><LifeBuoy size={16} /> Contact developer</span>} actions={<ToolButton k="adm.support" size="xs" />}>
        <div className="space-y-3">
          <Field label="Category">
            <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Subject">
            <input className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} />
          </Field>
          <Field label="Details">
            <textarea className={cx(inputCls, 'h-28')} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} />
          </Field>
          <Button
            disabled={!admin.can('support.contact') || !subject.trim() || !message.trim()}
            onClick={() => {
              const r = dispatch({ type: 'SUPPORT_REQUEST', category, subject, message, page: '/branding?tab=support' }, admin.actor);
              toast(r.message ?? (r.ok ? 'Sent' : 'Not sent'), r.ok ? 'success' : 'error');
              if (r.ok) {
                setSubject('');
                setMessage('');
              }
            }}
          >
            Send request
          </Button>
        </div>
      </Card>
      <div className="xl:col-span-2">
        <Table head={['Request', 'Sent', 'By', 'Category', 'Subject', 'From page', 'Status']} minWidth={820}>
          {list.map((r) => (
            <tr key={r.id}>
              <Td className="font-mono text-[11px]">{r.id}</Td>
              <Td className="whitespace-nowrap text-ink-muted">{fmtDateTime(r.at)}</Td>
              <Td>
                {r.by}
                <div className="text-[11px] text-ink-faint">{ROLE_LABEL[r.role as keyof typeof ROLE_LABEL] ?? r.role}</div>
              </Td>
              <Td>{r.category}</Td>
              <Td>{r.subject}</Td>
              <Td className="font-mono text-[11px]">{r.page}</Td>
              <Td>
                <Badge tone="indigo">Submitted (simulated)</Badge>
              </Td>
            </tr>
          ))}
        </Table>
        {!list.length && <p className="mt-2 text-sm text-ink-muted">No requests yet.</p>}
      </div>
    </div>
  );
}

export default function BrandingPage() {
  return (
    <Suspense fallback={null}>
      <BrandingInner />
    </Suspense>
  );
}
