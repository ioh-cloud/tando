'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, ArrowRight } from 'lucide-react';
import { GROUP_LABELS_ID, NAV_LABELS_ID, useI18n } from '../lib/i18n';

const ITEMS = [
  { id: 'overview', label: 'Command Center', group: 'Observe' },
  { id: 'apm', label: 'Services (APM)', group: 'Observe' },
  { id: 'traces', label: 'Traces', group: 'Observe' },
  { id: 'logs', label: 'Logs', group: 'Observe' },
  { id: 'tandoql', label: 'TandoQL', group: 'Observe' },
  { id: 'errors', label: 'Error Tracking', group: 'Observe' },
  { id: 'metrics', label: 'Metrics', group: 'Observe' },
  { id: 'infra', label: 'Infrastructure', group: 'Observe' },
  { id: 'containers', label: 'Containers & eBPF', group: 'Observe' },
  { id: 'synthetics', label: 'Synthetics', group: 'Observe' },
  { id: 'rum', label: 'Real User (RUM)', group: 'Observe' },
  { id: 'insights', label: 'Insights Feed', group: 'AI Insights' },
  { id: 'genai', label: 'GenAI / LLM', group: 'AI Insights' },
  { id: 'dataops', label: 'DataOps & SRE', group: 'AI Insights' },
  { id: 'predictive', label: 'Forecasts', group: 'AI Insights' },
  { id: 'detective', label: 'Anomaly Explorer', group: 'AI Insights' },
  { id: 'diagnostic', label: 'Root Cause Analysis', group: 'AI Insights' },
  { id: 'chatbot', label: 'Tando Assistant', group: 'AI Insights' },
  { id: 'incidents', label: 'Incidents', group: 'Respond' },
  { id: 'monitors', label: 'Monitors', group: 'Respond' },
  { id: 'slos', label: 'SLOs', group: 'Respond' },
  { id: 'events', label: 'Events', group: 'Respond' },
  { id: 'security', label: 'Security', group: 'Govern' },
  { id: 'rbac', label: 'RBAC & Access', group: 'Govern' },
  { id: 'usage', label: 'Data Usage', group: 'Govern' },
];

export default function CommandPalette({
  open,
  onClose,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (page: string) => void;
}) {
  const { lang, t } = useI18n();
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQ('');
      setIdx(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return ITEMS;
    return ITEMS.filter(it => {
      const idLabel = (NAV_LABELS_ID[it.id] || '').toLowerCase();
      return (
        it.label.toLowerCase().includes(term) ||
        idLabel.includes(term) ||
        it.group.toLowerCase().includes(term) ||
        it.id.toLowerCase().includes(term)
      );
    });
  }, [q]);

  if (!open) return null;

  const choose = (page: string) => {
    onNavigate(page);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 backdrop-blur-xs pt-[12vh] px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-border-medium bg-surface-card shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border-subtle">
          <Search className="w-4 h-4 text-text-tertiary flex-shrink-0" />
          <input
            ref={inputRef}
            value={q}
            onChange={e => { setQ(e.target.value); setIdx(0); }}
            onKeyDown={e => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') { e.preventDefault(); setIdx(i => Math.min(i + 1, Math.max(0, filtered.length - 1))); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx(i => Math.max(0, i - 1)); }
              else if (e.key === 'Enter' && filtered[idx]) choose(filtered[idx].id);
            }}
            placeholder={t('Jump to module (TandoQL, RUM, GenAI, SLOs…)', 'Loncat ke modul (TandoQL, RUM, GenAI, SLO…)')}
            className="w-full bg-transparent text-sm text-text-primary outline-none placeholder:text-text-tertiary"
          />
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-border-medium text-text-tertiary">ESC</kbd>
        </div>
        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-text-tertiary">{t('No matching module.', 'Modul tidak ditemukan.')}</div>
          ) : (
            filtered.map((it, i) => {
              const title = lang === 'id' ? (NAV_LABELS_ID[it.id] || it.label) : it.label;
              const grp = lang === 'id' ? (GROUP_LABELS_ID[it.group] || it.group) : it.group;
              const active = i === idx;
              return (
                <button
                  key={it.id}
                  type="button"
                  onMouseEnter={() => setIdx(i)}
                  onClick={() => choose(it.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-sm cursor-pointer transition-colors ${
                    active ? 'bg-indosat-magenta/10 text-indosat-magenta font-bold' : 'text-text-primary hover:bg-surface-hover'
                  }`}
                >
                  <span>{title}</span>
                  <span className="flex items-center gap-2 text-[11px] text-text-tertiary">
                    {grp} <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
