'use client';

import React, { useEffect, useState } from 'react';
import { api, useApi } from '../../lib/api';
import { Badge, Button, Empty, ErrorBox, Loading, Panel, Select, Table, inputClass } from '../ui';

const EXAMPLES: Record<string, string[]> = {
  traces: ['status:STATUS_CODE_ERROR', 'duration>=500', 'service:payment-service'],
  logs: ['level:ERROR', 'level:ERROR timeout', 'service:order-*'],
  metrics: ['metric:node_load1', 'value>0'],
};

interface CompileResp {
  signal: string;
  where_sql: string;
  params: Record<string, unknown>;
  clauses: number;
}

interface ExecResp {
  signal: string;
  where_sql: string;
  count: number;
  rows: Record<string, unknown>[];
}

export default function TandoQL() {
  const [signal, setSignal] = useState<'logs' | 'traces' | 'metrics'>('logs');
  const [hours, setHours] = useState('1');
  const [query, setQuery] = useState('level:ERROR');
  const [compiled, setCompiled] = useState<CompileResp | null>(null);
  const [result, setResult] = useState<ExecResp | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fields = useApi<Record<string, string[]>>('/query/fields', []);

  const runCompile = async (sig = signal, q = query) => {
    try {
      const data = await api<CompileResp>('/query/compile', {
        method: 'POST',
        json: { signal: sig, query: q, hours: Number(hours), limit: 100 },
      });
      setCompiled(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to compile query');
    }
  };

  const runQuery = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api<ExecResp>('/query/execute', {
        method: 'POST',
        json: { signal, query, hours: Number(hours), limit: 100 },
      });
      setResult(data);
      await runCompile(signal, query);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Query execution failed');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runCompile(signal, query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signal]);

  const cols = result?.rows?.[0] ? Object.keys(result.rows[0]) : [];
  const allowedFields = fields.data?.[signal] || [];

  return (
    <div className="space-y-6">
      <Panel
        title="TandoQL Unified Query"
        subtitle="Search traces, logs, and metrics using one safe, parameterized expression language."
      >
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="w-full md:w-44">
              <Select
                label="Signal"
                value={signal}
                onChange={v => {
                  const next = v as 'logs' | 'traces' | 'metrics';
                  setSignal(next);
                  setQuery(EXAMPLES[next][0]);
                }}
                options={[
                  ['logs', 'Logs'],
                  ['traces', 'Traces'],
                  ['metrics', 'Metrics'],
                ]}
              />
            </div>
            <div className="w-full md:w-44">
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
            <div className="flex-1">
              <input
                className={inputClass + ' font-mono'}
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') runQuery(); }}
                placeholder="service:payment-service level:ERROR timeout"
              />
            </div>
            <div className="flex gap-2">
              <Button onClick={() => runCompile(signal, query)} variant="secondary">Compile</Button>
              <Button onClick={runQuery} disabled={loading} variant="primary">{loading ? 'Running…' : 'Run Query'}</Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
            <span className="font-semibold">Examples:</span>
            {EXAMPLES[signal].map(ex => (
              <button
                key={ex}
                type="button"
                onClick={() => { setQuery(ex); runCompile(signal, ex); }}
                className="px-2.5 py-1 rounded-full border border-border-medium bg-surface-hover hover:border-indosat-teal font-mono cursor-pointer"
              >
                {ex}
              </button>
            ))}
          </div>

          {allowedFields.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-text-tertiary">
              <span>Fields:</span>
              {allowedFields.map(f => (
                <Badge key={f} tone="neutral" icon={false}>{f}</Badge>
              ))}
            </div>
          )}

          {compiled && (
            <div className="rounded-lg border border-border-subtle bg-slate-950 text-slate-100 p-3 font-mono text-xs overflow-x-auto">
              <span className="text-sky-400">WHERE </span>{compiled.where_sql}
              {Object.keys(compiled.params).length > 0 && (
                <div className="mt-1 text-slate-400">params: {JSON.stringify(compiled.params)}</div>
              )}
            </div>
          )}
        </div>
      </Panel>

      {error && <ErrorBox message={error} />}

      <Panel
        title="Results"
        subtitle={result ? `${result.count} rows returned (read-only ClickHouse)` : 'Run a query to inspect matching telemetry.'}
      >
        {loading ? (
          <Loading label="Executing TandoQL…" />
        ) : !result ? (
          <Empty>Press Run Query to execute against ClickHouse.</Empty>
        ) : result.rows.length === 0 ? (
          <Empty>No matching {signal} found in the selected window.</Empty>
        ) : (
          <Table head={cols} empty={false}>
            {result.rows.map((row, idx) => (
              <tr key={idx} className="border-t border-border-subtle hover:bg-surface-hover/60">
                {cols.map(col => (
                  <td key={col} className="px-3 py-2 text-xs font-mono max-w-[360px] truncate" title={String(row[col] ?? '')}>
                    {String(row[col] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
