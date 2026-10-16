'use client';

import { ChevronRight, Info } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { DEFAULT_CONFIG, type DemoConfig } from '../config/business';
import { helpTopics, HELP_BY_ID, type HelpApp, type HelpTopic } from '../help/content';
import { useDemoOptional } from '../store/DemoStore';
import { API_BY_KEY } from '../tools/apis';
import { getToolStep } from '../tools/catalog';
import { cx } from './primitives';
import { useToolDrawer } from './ToolDrawer';

/** Round “i” icon used by both apps; each app wraps it in its own link to Help & info. */
export function InfoIcon({ light, size = 18 }: { light?: boolean; size?: number }) {
  return (
    <span className={cx('inline-flex items-center justify-center rounded-full', light ? 'text-white/85 hover:text-white' : 'text-ink-faint hover:text-brand')}>
      <Info size={size} />
    </span>
  );
}

function shortTitle(t: string): string {
  return t.replace(/^(UC\d|UC5r?|Card|Onboarding|ONB)\s*·\s*/i, '').replace(/^Edge:\s*/i, 'If ');
}

function sourceLabel(keys: string[]): string[] {
  const out = new Set<string>();
  for (const k of keys) {
    const a = API_BY_KEY[k];
    if (!a) continue;
    if (a.group === 'bank_api' || a.group === 'bank_webhook') out.add(a.product ?? a.name);
    else if (a.group === 'vendor') out.add(a.vendor ?? 'Vendor');
    else if (a.group === 'partner_feed') out.add('Partner feed');
  }
  if (!out.size) out.add('Internal');
  return [...out];
}

export function HelpTopicView({ topic, config }: { topic: HelpTopic; config?: DemoConfig }) {
  const { open } = useToolDrawer();
  const cfg = config ?? DEFAULT_CONFIG;
  const table = topic.table?.(cfg);
  return (
    <article className="space-y-4" data-help-topic={topic.id}>
      <h2 className="text-lg font-semibold text-ink">{topic.title}</h2>
      <div className="divide-y divide-surface-line overflow-hidden rounded-xl border border-surface-line bg-white">
        {topic.faqs.map((f, i) => (
          <details key={f.q} className="group" open={i === 0}>
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-3 text-sm font-medium text-ink">
              <span className="flex-1">{f.q}</span>
              <ChevronRight size={16} className="text-ink-faint transition group-open:rotate-90" />
            </summary>
            <p className="px-3.5 pb-3 text-sm text-ink-muted">{f.a}</p>
          </details>
        ))}
      </div>
      {table && (
        <div className="overflow-hidden rounded-xl border border-surface-line bg-white">
          <table className="w-full text-sm">
            <thead className="bg-surface-muted text-left text-[11px] uppercase tracking-wide text-ink-faint">
              <tr>
                <th className="px-3.5 py-2 font-medium">{table.head[0]}</th>
                <th className="px-3.5 py-2 text-right font-medium">{table.head[1]}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-line">
              {table.rows.map(([k, v]) => (
                <tr key={k}>
                  <td className="px-3.5 py-2 text-ink-muted">{k}</td>
                  <td className="px-3.5 py-2 text-right font-medium tabular-nums text-ink">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {topic.steps.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-faint">How it works</h3>
          <ul className="divide-y divide-surface-line overflow-hidden rounded-xl border border-surface-line bg-white">
            {topic.steps.map((k) => {
              const s = getToolStep(k);
              return (
                <li key={k}>
                  <button type="button" onClick={() => open(k)} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-surface-muted" data-help-step={k}>
                    <span className="min-w-0 flex-1">
                      <span className={cx('block text-sm', s.edge ? 'text-ink-muted' : 'text-ink')}>{shortTitle(s.title)}</span>
                      <span className="mt-0.5 block truncate text-[11px] text-ink-faint">{sourceLabel(s.apis).join(' · ')}</span>
                    </span>
                    <ChevronRight size={16} className="shrink-0 text-ink-faint" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </article>
  );
}

/** Topic list + selected topic. Apps provide navigation (onSelect) and the surrounding layout. */
export function HelpCenter({ app, topicId, onSelect, header }: { app: HelpApp; topicId?: string; onSelect: (id: string) => void; header?: ReactNode }) {
  const demo = useDemoOptional();
  const topics = helpTopics(app);
  const topic = (topicId && HELP_BY_ID[topicId]?.app === app ? HELP_BY_ID[topicId] : undefined) ?? topics[0];
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [topic.id]);
  return (
    <div className="space-y-4">
      {header}
      <nav ref={nav} aria-label="Help topics" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {topics.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onSelect(t.id)}
            className={cx('shrink-0 rounded-full px-3 py-1.5 text-xs font-medium', t.id === topic.id ? 'bg-brand text-white' : 'bg-white text-ink-muted ring-1 ring-surface-line hover:text-ink')}
            aria-current={t.id === topic.id ? 'page' : undefined}
          >
            {t.title}
          </button>
        ))}
      </nav>
      <HelpTopicView topic={topic} config={demo?.rawState.config} />
    </div>
  );
}
