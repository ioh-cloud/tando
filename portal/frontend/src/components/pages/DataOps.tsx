'use client';

import React, { useState } from 'react';
import { api, useApi } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { Badge, Button, Empty, ErrorBox, Loading, Panel, Stat, Table } from '../ui';

interface PipelineRow {
  pipeline: string;
  source_system: string;
  dataset: string;
  upstream: string;
  status: string;
  health: 'ok' | 'stale' | 'failed';
  rows_processed: number;
  duration_seconds: number;
  age_minutes: number;
  freshness_sla_minutes: number;
}

interface Runbook {
  id: string;
  title_en: string;
  title_id: string;
  trigger: string;
  risk: string;
  steps: string[];
}

interface DataOpsResp {
  totals: { pipelines: number; healthy: number; attention: number; runbooks: number };
  pipelines: PipelineRow[];
  lineage: { source: string; target: string; pipeline: string; system: string }[];
  runbooks: Runbook[];
}

const AIRFLOW_SNIPPET = `# Report Airflow / Ranu pipeline freshness to Tando DataOps
curl -X POST https://tando.iohtechco.com/api/dataops/heartbeat \\
  -H "Content-Type: application/json" \\
  -H "Cookie: tando_session=<session>" \\
  -d '{
    "pipeline": "daily_revenue_etl",
    "source_system": "airflow",
    "upstream": "raw.cdr_events",
    "dataset": "gold.revenue_daily",
    "status": "success",
    "rows_processed": 125000,
    "duration_seconds": 42.5,
    "freshness_sla_minutes": 1440
  }'`;

export default function DataOps() {
  const { lang, t } = useI18n();
  const data = useApi<DataOpsResp>('/dataops/summary', []);
  const [notice, setNotice] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const requestApproval = async (id: string) => {
    setErr(null);
    setNotice(null);
    try {
      const res = await api<{ event_id: number }>(`/dataops/runbooks/${id}/request-approval`, { method: 'POST' });
      setNotice(t(`Approval event #${res.event_id} recorded in Events stream.`, `Permintaan persetujuan #${res.event_id} tercatat di Aliran Peristiwa.`));
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Failed to request approval');
    }
  };

  const totals = data.data?.totals;
  const pipelines = data.data?.pipelines || [];
  const runbooks = data.data?.runbooks || [];

  return (
    <div className="space-y-6">
      {data.error && <ErrorBox message={data.error} />}
      {err && <ErrorBox message={err} />}
      {notice && (
        <div className="rounded-xl border border-status-ok/40 bg-status-ok/10 px-4 py-3 text-sm font-semibold text-status-ok">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label={t('Tracked Pipelines', 'Pipeline Terpantau')} value={totals ? totals.pipelines : '—'} sub="Airflow · Ranu · Spark" />
        <Stat label={t('Fresh / Healthy', 'Segar / Sehat')} value={totals ? totals.healthy : '—'} tone="ok" sub="Within SLA" />
        <Stat label={t('Delayed / Failed', 'Terlambat / Gagal')} value={totals ? totals.attention : '—'} tone={totals && totals.attention > 0 ? 'critical' : 'ok'} sub="Needs attention" />
        <Stat label={t('SRE Runbooks', 'Runbook SRE')} value={totals ? totals.runbooks : '—'} sub="Approval-gated" />
      </div>

      <Panel
        title={t('Data Pipelines & Freshness', 'Pipeline Data & Freshness')}
        subtitle={t('Track Airflow, Ranu, dbt, and Spark SLA health and row counts.', 'Pantau SLA dan jumlah baris Airflow, Ranu, dbt, dan Spark.')}
      >
        {data.loading ? <Loading /> : pipelines.length === 0 ? (
          <Empty>{t('No pipeline heartbeats received yet. Use the snippet below from Airflow or Ranu.', 'Belum ada heartbeat pipeline. Gunakan cuplikan di bawah dari Airflow atau Ranu.')}</Empty>
        ) : (
          <Table head={[t('Pipeline', 'Pipeline'), t('System', 'Sistem'), t('Dataset', 'Dataset'), t('Health', 'Status'), t('Rows', 'Baris'), t('Age / SLA', 'Usia / SLA')]} empty={false}>
            {pipelines.map(p => (
              <tr key={p.pipeline} className="border-t border-border-subtle">
                <td className="px-3 py-2 text-xs font-semibold font-mono">{p.pipeline}</td>
                <td className="px-3 py-2 text-xs"><Badge tone="info" icon={false}>{p.source_system}</Badge></td>
                <td className="px-3 py-2 text-xs font-mono">{p.dataset || '—'}</td>
                <td className="px-3 py-2 text-xs">
                  <Badge tone={p.health === 'ok' ? 'ok' : p.health === 'stale' ? 'warning' : 'critical'}>
                    {p.health}
                  </Badge>
                </td>
                <td className="px-3 py-2 text-xs font-mono">{p.rows_processed.toLocaleString()}</td>
                <td className="px-3 py-2 text-xs font-mono">{p.age_minutes}m / {p.freshness_sla_minutes}m</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel
        title={t('Autonomous SRE Runbooks (Human-in-the-Loop)', 'Runbook SRE Otonom (Persetujuan Manusia)')}
        subtitle={t('Every remediation step requires explicit human approval and is recorded in the audit/event log.', 'Setiap langkah remediasi membutuhkan persetujuan manusia eksplisit dan tercatat di log audit.')}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {runbooks.map(rb => (
            <div key={rb.id} className="rounded-xl border border-border-subtle bg-surface-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm">{lang === 'id' ? rb.title_id : rb.title_en}</h3>
                  <p className="text-xs text-text-secondary mt-0.5">{rb.trigger}</p>
                </div>
                <Badge tone={rb.risk === 'medium' ? 'warning' : 'ok'} icon={false}>{rb.risk}</Badge>
              </div>
              <ol className="list-decimal list-inside space-y-1 text-xs text-text-secondary">
                {rb.steps.map((st, idx) => <li key={idx}>{st}</li>)}
              </ol>
              <div className="pt-1">
                <Button variant="secondary" onClick={() => requestApproval(rb.id)}>
                  {t('Request Approval', 'Minta Persetujuan')}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title={t('Airflow / Ranu Integration Snippet', 'Cuplikan Integrasi Airflow / Ranu')}>
        <pre className="rounded-lg border border-border-subtle bg-slate-950 text-slate-100 p-4 font-mono text-xs overflow-x-auto">{AIRFLOW_SNIPPET}</pre>
      </Panel>
    </div>
  );
}
