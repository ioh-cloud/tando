'use client';

import React, { useState } from 'react';
import { useApi } from '../../lib/api';
import { Badge, Empty, ErrorBox, Loading, Panel, Select, Stat, Table } from '../ui';

interface ErrorGroup {
  source: string;
  service: string;
  signature: string;
  events: number;
  first_seen: string;
  last_seen: string;
  sample_trace_id: string;
}

interface ErrorGroupsResp {
  window_hours: number;
  service_filter: string;
  totals: {
    groups: number;
    events: number;
    services: number;
  };
  services: string[];
  groups: ErrorGroup[];
}

export default function Errors({ navigate }: { navigate: (page: string, params?: Record<string, string>) => void }) {
  const [hours, setHours] = useState('24');
  const [service, setService] = useState('');
  const qs = `/errors/groups?hours=${hours}${service ? `&service=${encodeURIComponent(service)}` : ''}`;
  const data = useApi<ErrorGroupsResp>(qs, [hours, service]);

  const totals = data.data?.totals;
  const groups = data.data?.groups || [];
  const serviceOptions: [string, string][] = [
    ['', 'All services'],
    ...(data.data?.services || []).map(s => [s, s] as [string, string]),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="w-52">
          <Select label="Service" value={service} onChange={setService} options={serviceOptions} />
        </div>
        <div className="w-44">
          <Select
            label="Window"
            value={hours}
            onChange={setHours}
            options={[
              ['1', 'Last 1 hour'],
              ['6', 'Last 6 hours'],
              ['24', 'Last 24 hours'],
              ['72', 'Last 3 days'],
            ]}
          />
        </div>
      </div>

      {data.error && <ErrorBox message={data.error} />}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Stat
          label="Error Groups"
          value={totals ? totals.groups.toLocaleString() : '—'}
          tone={totals && totals.groups > 0 ? 'warning' : 'ok'}
          sub="Grouped traces & logs"
        />
        <Stat
          label="Total Error Events"
          value={totals ? totals.events.toLocaleString() : '—'}
          tone={totals && totals.events > 0 ? 'critical' : 'ok'}
          sub={`Window ${hours}h`}
        />
        <Stat
          label="Affected Services"
          value={totals ? totals.services.toLocaleString() : '—'}
          sub="Across OTel telemetry"
        />
      </div>

      <Panel
        title="Error Tracking Inbox"
        subtitle="Automatically groups STATUS_CODE_ERROR spans and ERROR logs with sample trace drill-down."
      >
        {data.loading ? (
          <Loading label="Loading error groups…" />
        ) : groups.length === 0 ? (
          <Empty>No errors recorded in the selected window.</Empty>
        ) : (
          <Table head={['Source', 'Service', 'Signature', 'Events', 'Last Seen', 'Sample Trace']} empty={false}>
            {groups.map((g, idx) => (
              <tr key={`${g.source}-${g.service}-${idx}`} className="border-t border-border-subtle hover:bg-surface-hover/60">
                <td className="px-3 py-2 text-xs">
                  <Badge tone={g.source === 'trace' ? 'info' : 'warning'} icon={false}>
                    {g.source}
                  </Badge>
                </td>
                <td className="px-3 py-2 text-xs font-semibold">{g.service || 'unknown'}</td>
                <td className="px-3 py-2 text-xs font-mono max-w-[400px] truncate" title={g.signature}>
                  {g.signature}
                </td>
                <td className="px-3 py-2 text-xs font-mono font-bold">{Number(g.events).toLocaleString()}</td>
                <td className="px-3 py-2 text-xs text-text-secondary whitespace-nowrap">{String(g.last_seen).slice(0, 19)}</td>
                <td className="px-3 py-2 text-xs font-mono">
                  {g.sample_trace_id ? (
                    <button
                      type="button"
                      onClick={() => navigate('traces', { trace: g.sample_trace_id })}
                      className="text-indosat-teal hover:underline cursor-pointer"
                    >
                      {g.sample_trace_id.slice(0, 12)}…
                    </button>
                  ) : '—'}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
