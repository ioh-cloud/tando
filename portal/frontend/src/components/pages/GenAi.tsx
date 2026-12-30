'use client';

import React, { useState } from 'react';
import { useApi } from '../../lib/api';
import { Badge, Empty, ErrorBox, Loading, Panel, Select, Stat, Table } from '../ui';

interface GenAiRow {
  service: string;
  provider: string;
  model: string;
  calls: number;
  errors: number;
  error_rate_pct: number;
  input_tokens: number;
  output_tokens: number;
  avg_duration_ms: number;
  estimated_cost_usd: number;
}

interface GenAiSummary {
  window_hours: number;
  service_filter: string;
  totals: {
    calls: number;
    errors: number;
    total_tokens: number;
    estimated_cost_usd: number;
  };
  breakdown: GenAiRow[];
}

type PricingMap = Record<string, { input_per_1m_usd: number; output_per_1m_usd: number }>;

export default function GenAi() {
  const [hours, setHours] = useState('24');
  const summary = useApi<GenAiSummary>(`/genai/summary?hours=${hours}`, [hours]);
  const pricing = useApi<PricingMap>('/genai/pricing', []);

  const totals = summary.data?.totals;
  const rows = summary.data?.breakdown || [];
  const priceRows = pricing.data ? Object.entries(pricing.data) : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <div className="w-44">
          <Select
            label="Window"
            value={hours}
            onChange={setHours}
            options={[
              ['1', 'Last 1 hour'],
              ['6', 'Last 6 hours'],
              ['24', 'Last 24 hours'],
              ['168', 'Last 7 days'],
            ]}
          />
        </div>
      </div>

      {summary.error && <ErrorBox message={summary.error} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="LLM Calls" value={totals ? totals.calls.toLocaleString() : '—'} sub={`Window ${hours}h`} />
        <Stat
          label="Errors"
          value={totals ? totals.errors.toLocaleString() : '—'}
          tone={totals && totals.errors > 0 ? 'critical' : 'ok'}
          sub="STATUS_CODE_ERROR"
        />
        <Stat label="Total Tokens" value={totals ? totals.total_tokens.toLocaleString() : '—'} sub="Input + Output" />
        <Stat
          label="Estimated Cost"
          value={totals ? `$${totals.estimated_cost_usd.toFixed(4)}` : '—'}
          sub="USD (OTel gen_ai.*)"
        />
      </div>

      <Panel
        title="Model & Service Breakdown"
        subtitle="Aggregated from OpenTelemetry gen_ai.request.model, gen_ai.system, and gen_ai.usage.* span attributes."
      >
        {summary.loading ? (
          <Loading label="Loading gen_ai.* telemetry…" />
        ) : rows.length === 0 ? (
          <Empty>
            No gen_ai.* spans found yet. Instrument Lontara, ClaimCare, or Hermes with OpenTelemetry gen_ai.* attributes to populate this view.
          </Empty>
        ) : (
          <Table head={['Service', 'Provider', 'Model', 'Calls', 'Error Rate', 'Tokens (In / Out)', 'Avg Latency', 'Est. Cost']} empty={false}>
            {rows.map(r => (
              <tr key={`${r.service}-${r.model}`} className="border-t border-border-subtle hover:bg-surface-hover/60">
                <td className="px-3 py-2 text-xs font-semibold">{r.service}</td>
                <td className="px-3 py-2 text-xs">{r.provider}</td>
                <td className="px-3 py-2 text-xs font-mono">{r.model}</td>
                <td className="px-3 py-2 text-xs">{r.calls.toLocaleString()}</td>
                <td className="px-3 py-2 text-xs">
                  <Badge tone={r.error_rate_pct > 5 ? 'critical' : r.error_rate_pct > 0 ? 'warning' : 'ok'}>
                    {r.error_rate_pct.toFixed(1)}%
                  </Badge>
                </td>
                <td className="px-3 py-2 text-xs font-mono">{r.input_tokens.toLocaleString()} / {r.output_tokens.toLocaleString()}</td>
                <td className="px-3 py-2 text-xs">{r.avg_duration_ms.toFixed(1)} ms</td>
                <td className="px-3 py-2 text-xs font-mono font-semibold">${r.estimated_cost_usd.toFixed(4)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel title="Token Pricing Reference" subtitle="Default USD rates per 1M tokens used for cost estimation.">
        {pricing.loading ? (
          <Loading />
        ) : (
          <Table head={['Model', 'Input / 1M (USD)', 'Output / 1M (USD)']} empty={priceRows.length === 0}>
            {priceRows.map(([model, p]) => (
              <tr key={model} className="border-t border-border-subtle">
                <td className="px-3 py-2 text-xs font-mono">{model}</td>
                <td className="px-3 py-2 text-xs">${p.input_per_1m_usd.toFixed(2)}</td>
                <td className="px-3 py-2 text-xs">${p.output_per_1m_usd.toFixed(2)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
