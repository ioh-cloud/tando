'use client';

import React, { useState } from 'react';
import { useApi } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { Badge, Empty, ErrorBox, Loading, Panel, Select, Stat, Table } from '../ui';

interface VitalMetric {
  p75: number | null;
  status: 'ok' | 'warning' | 'critical' | 'no_data';
  samples: number;
}

interface RumSummaryResp {
  window_hours: number;
  apps: string[];
  totals: { events: number; pageviews: number; errors: number };
  web_vitals: Record<string, VitalMetric>;
  top_pages: { path: string; views: number }[];
  recent_errors: { ts: number; app: string; path: string; message: string; trace_id: string }[];
}

const SNIPPET = `// Send a Core Web Vital or JS error to Tando RUM
fetch('https://tando.iohtechco.com/api/rum/collect', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    app: 'lontara-web',
    event_type: 'vital',
    path: window.location.pathname,
    metric: 'LCP',
    value: 1450,
  }),
});`;

function formatVital(metric: string, val: number | null) {
  if (val === null) return '—';
  return metric === 'CLS' ? val.toFixed(3) : `${Math.round(val)} ms`;
}

export default function Rum() {
  const { t } = useI18n();
  const [hours, setHours] = useState('24');
  const [app, setApp] = useState('');
  const qs = `/rum/summary?hours=${hours}${app ? `&app=${encodeURIComponent(app)}` : ''}`;
  const data = useApi<RumSummaryResp>(qs, [hours, app]);

  const totals = data.data?.totals;
  const cwv = data.data?.web_vitals;
  const appOpts: [string, string][] = [
    ['', t('All apps', 'Semua aplikasi')],
    ...(data.data?.apps || []).map(a => [a, a] as [string, string]),
  ];

  const toneFor = (s?: string): 'ok' | 'warning' | 'critical' | 'neutral' => {
    if (s === 'ok' || s === 'warning' || s === 'critical') return s;
    return 'neutral';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="w-48">
          <Select label={t('Application', 'Aplikasi')} value={app} onChange={setApp} options={appOpts} />
        </div>
        <div className="w-44">
          <Select
            label={t('Window', 'Rentang')}
            value={hours}
            onChange={setHours}
            options={[
              ['1', t('Last 1 hour', '1 jam terakhir')],
              ['6', t('Last 6 hours', '6 jam terakhir')],
              ['24', t('Last 24 hours', '24 jam terakhir')],
              ['168', t('Last 7 days', '7 hari terakhir')],
            ]}
          />
        </div>
      </div>

      {data.error && <ErrorBox message={data.error} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Stat label={t('Page Views', 'Tampilan Halaman')} value={totals ? totals.pageviews.toLocaleString() : '—'} sub={`${totals?.events ?? 0} events`} />
        <Stat label="LCP (p75)" value={formatVital('LCP', cwv?.LCP?.p75 ?? null)} tone={toneFor(cwv?.LCP?.status)} sub="Target ≤ 2500 ms" />
        <Stat label="INP (p75)" value={formatVital('INP', cwv?.INP?.p75 ?? null)} tone={toneFor(cwv?.INP?.status)} sub="Target ≤ 200 ms" />
        <Stat label="CLS (p75)" value={formatVital('CLS', cwv?.CLS?.p75 ?? null)} tone={toneFor(cwv?.CLS?.status)} sub="Target ≤ 0.1" />
        <Stat label={t('JS Errors', 'Error JS')} value={totals ? totals.errors.toLocaleString() : '—'} tone={totals && totals.errors > 0 ? 'critical' : 'ok'} sub="Browser runtime" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel title={t('Top Pages', 'Halaman Teratas')} subtitle={t('Most visited routes in the selected window.', 'Rute paling sering dikunjungi.')}>
          {data.loading ? <Loading /> : (data.data?.top_pages?.length || 0) === 0 ? (
            <Empty>{t('No RUM pageviews received yet.', 'Belum ada data pageview RUM.')}</Empty>
          ) : (
            <Table head={[t('Path', 'Path'), t('Views', 'Tampilan')]} empty={false}>
              {(data.data?.top_pages || []).map(p => (
                <tr key={p.path} className="border-t border-border-subtle">
                  <td className="px-3 py-2 text-xs font-mono">{p.path}</td>
                  <td className="px-3 py-2 text-xs font-bold">{p.views.toLocaleString()}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>

        <Panel title={t('Recent Browser Errors', 'Error Browser Terbaru')} subtitle={t('PII-masked runtime exceptions sent via beacon.', 'Exception runtime dengan masking PII.')}>
          {data.loading ? <Loading /> : (data.data?.recent_errors?.length || 0) === 0 ? (
            <Empty>{t('No browser JS errors reported.', 'Tidak ada error JS browser.')}</Empty>
          ) : (
            <Table head={[t('App', 'Aplikasi'), t('Path', 'Path'), t('Message', 'Pesan')]} empty={false}>
              {(data.data?.recent_errors || []).map((e, i) => (
                <tr key={i} className="border-t border-border-subtle">
                  <td className="px-3 py-2 text-xs"><Badge tone="warning" icon={false}>{e.app}</Badge></td>
                  <td className="px-3 py-2 text-xs font-mono">{e.path}</td>
                  <td className="px-3 py-2 text-xs font-mono max-w-[260px] truncate" title={e.message}>{e.message}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      </div>

      <Panel
        title={t('Quick Instrumentation Snippet', 'Cuplikan Instrumentasi Cepat')}
        subtitle={t('Add to Lontara, Ranu, ClaimCare, or any web frontend to report Core Web Vitals and JS errors.', 'Pasang di Lontara, Ranu, ClaimCare, atau aplikasi web mana pun.')}
      >
        <pre className="rounded-lg border border-border-subtle bg-slate-950 text-slate-100 p-4 font-mono text-xs overflow-x-auto">{SNIPPET}</pre>
      </Panel>
    </div>
  );
}
