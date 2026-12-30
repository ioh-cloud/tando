'use client';

import React, { useState } from 'react';
import { useApi } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { Badge, Empty, ErrorBox, Loading, Panel, Select, Stat, Table } from '../ui';

interface TopoEdge {
  source: string;
  target: string;
  calls: number;
  errors: number;
  avg_ms: number;
}

interface MetricRow {
  MetricName: string;
  samples: number;
  avg_val: number;
  max_val: number;
}

interface ContainerResp {
  window_hours: number;
  totals: { services: number; edges: number; container_metrics: number };
  services: string[];
  topology_edges: TopoEdge[];
  metrics: MetricRow[];
  ebpf_ready: boolean;
}

const BEYLA_SNIPPET = `# Zero-touch eBPF auto-instrumentation (OpenTelemetry Beyla)
services:
  beyla:
    image: grafana/beyla:latest
    pid: "host"
    privileged: true
    environment:
      BEYLA_OPEN_PORT: "8000-9999"
      OTEL_EXPORTER_OTLP_ENDPOINT: "http://otel-collector:4317"
      OTEL_SERVICE_NAME: "auto-discovered-app"`;

export default function Containers() {
  const { t } = useI18n();
  const [hours, setHours] = useState('6');
  const data = useApi<ContainerResp>(`/containers/summary?hours=${hours}`, [hours]);
  const totals = data.data?.totals;
  const edges = data.data?.topology_edges || [];
  const metrics = data.data?.metrics || [];

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <div className="w-44">
          <Select
            label={t('Window', 'Rentang')}
            value={hours}
            onChange={setHours}
            options={[
              ['1', t('Last 1 hour', '1 jam terakhir')],
              ['6', t('Last 6 hours', '6 jam terakhir')],
              ['24', t('Last 24 hours', '24 jam terakhir')],
              ['72', t('Last 3 days', '3 hari terakhir')],
            ]}
          />
        </div>
      </div>

      {data.error && <ErrorBox message={data.error} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label={t('Connected Services', 'Layanan Terhubung')} value={totals ? totals.services.toLocaleString() : '—'} sub="Auto-discovered" />
        <Stat label={t('Dependency Edges', 'Relasi Antar Layanan')} value={totals ? totals.edges.toLocaleString() : '—'} sub="Cross-service spans" />
        <Stat label={t('Container / Host Metrics', 'Metrik Container / Host')} value={totals ? totals.container_metrics.toLocaleString() : '—'} sub="Gauge series" />
        <Stat label="eBPF (Beyla)" value={t('Ready', 'Siap')} tone="ok" sub="Zero-code OTLP" />
      </div>

      <Panel
        title={t('Live Cross-Service Topology', 'Topologi Lintas Layanan Langsung')}
        subtitle={t('Built dynamically from parent→child trace spans (Smartscape-lite).', 'Dibangun dinamis dari span induk→anak (Smartscape-lite).')}
      >
        {data.loading ? <Loading /> : edges.length === 0 ? (
          <Empty>{t('No cross-service edges discovered in this window.', 'Belum ada relasi lintas layanan di rentang ini.')}</Empty>
        ) : (
          <Table head={[t('Source', 'Sumber'), t('Target', 'Tujuan'), t('Calls', 'Panggilan'), t('Errors', 'Error'), t('Avg Latency', 'Latensi Rata-rata')]} empty={false}>
            {edges.map((e, i) => {
              const errRate = e.calls ? (e.errors / e.calls) * 100 : 0;
              return (
                <tr key={i} className="border-t border-border-subtle hover:bg-surface-hover/60">
                  <td className="px-3 py-2 text-xs font-semibold">{e.source}</td>
                  <td className="px-3 py-2 text-xs font-semibold">{e.target}</td>
                  <td className="px-3 py-2 text-xs font-mono">{Number(e.calls).toLocaleString()}</td>
                  <td className="px-3 py-2 text-xs">
                    <Badge tone={errRate > 5 ? 'critical' : errRate > 0 ? 'warning' : 'ok'}>
                      {e.errors} ({errRate.toFixed(1)}%)
                    </Badge>
                  </td>
                  <td className="px-3 py-2 text-xs font-mono">{Number(e.avg_ms).toFixed(1)} ms</td>
                </tr>
              );
            })}
          </Table>
        )}
      </Panel>

      <Panel
        title={t('Container & Resource Metrics', 'Metrik Container & Sumber Daya')}
        subtitle={t('Discovered from cAdvisor, kube-state-metrics, and node-exporter gauges.', 'Ditemukan dari gauge cAdvisor, kube-state-metrics, dan node-exporter.')}
      >
        {data.loading ? <Loading /> : metrics.length === 0 ? (
          <Empty>{t('No container/host gauge metrics in this window.', 'Tidak ada metrik gauge container/host.')}</Empty>
        ) : (
          <Table head={[t('Metric', 'Metrik'), t('Samples', 'Sampel'), t('Avg', 'Rata-rata'), t('Max', 'Maks')]} empty={false}>
            {metrics.map(m => (
              <tr key={m.MetricName} className="border-t border-border-subtle">
                <td className="px-3 py-2 text-xs font-mono">{m.MetricName}</td>
                <td className="px-3 py-2 text-xs font-mono">{Number(m.samples).toLocaleString()}</td>
                <td className="px-3 py-2 text-xs font-mono">{Number(m.avg_val).toFixed(3)}</td>
                <td className="px-3 py-2 text-xs font-mono">{Number(m.max_val).toFixed(3)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel
        title={t('Zero-Touch eBPF Auto-Instrumentation (Beyla)', 'Instrumentasi Otomatis eBPF (Beyla)')}
        subtitle={t('Deploy alongside workloads to capture HTTP/gRPC/DB telemetry without code changes.', 'Pasang di samping workload untuk menangkap telemetri HTTP/gRPC/DB tanpa ubah kode.')}
      >
        <pre className="rounded-lg border border-border-subtle bg-slate-950 text-slate-100 p-4 font-mono text-xs overflow-x-auto">{BEYLA_SNIPPET}</pre>
      </Panel>
    </div>
  );
}
