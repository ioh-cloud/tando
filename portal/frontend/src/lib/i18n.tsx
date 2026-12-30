'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type Lang = 'en' | 'id';

interface I18nCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (en: string, id: string) => string;
}

const Ctx = createContext<I18nCtx>({
  lang: 'en',
  setLang: () => {},
  t: (en) => en,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('tando_lang');
      if (saved === 'id' || saved === 'en') {
        setLangState(saved);
        document.documentElement.lang = saved;
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const setLang = (next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem('tando_lang', next);
      document.documentElement.lang = next;
    } catch {
      // ignore storage errors
    }
  };

  const t = (en: string, id: string) => (lang === 'id' ? id : en);

  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  return useContext(Ctx);
}

export function LanguageToggle({ className = '' }: { className?: string }) {
  const { lang, setLang } = useI18n();
  return (
    <div
      className={`inline-flex items-center rounded-full border border-border-medium bg-surface-card p-0.5 text-[11px] font-bold select-none ${className}`}
      role="group"
      aria-label="Language"
    >
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
          lang === 'en'
            ? 'bg-indosat-magenta text-white'
            : 'text-text-secondary hover:text-text-primary'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('id')}
        className={`px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
          lang === 'id'
            ? 'bg-indosat-magenta text-white'
            : 'text-text-secondary hover:text-text-primary'
        }`}
      >
        ID
      </button>
    </div>
  );
}

export const GROUP_LABELS_ID: Record<string, string> = {
  Observe: 'Amati',
  'AI Insights': 'Wawasan AI',
  Respond: 'Respons',
  Govern: 'Tata Kelola',
};

export const NAV_LABELS_ID: Record<string, string> = {
  overview: 'Ringkasan',
  apm: 'Layanan (APM)',
  traces: 'Trace',
  logs: 'Log',
  tandoql: 'TandoQL',
  errors: 'Pelacakan Error',
  metrics: 'Metrik',
  infra: 'Infrastruktur',
  synthetics: 'Sintetik',
  rum: 'Pengguna Nyata (RUM)',
  containers: 'Container & eBPF',
  insights: 'Feed Wawasan AI',
  genai: 'GenAI / LLM',
  dataops: 'DataOps & SRE',
  predictive: 'Prediksi Kapasitas',
  detective: 'Deteksi Anomali',
  diagnostic: 'Analisis Akar Masalah',
  chatbot: 'Asisten Tando',
  incidents: 'Insiden',
  monitors: 'Monitor',
  slos: 'SLO',
  events: 'Peristiwa',
  security: 'Keamanan',
  rbac: 'RBAC & Akses',
  usage: 'Penggunaan Data',
};

export const PAGE_TITLES_ID: Record<string, string> = {
  overview: 'Pusat Komando',
  traces: 'Penjelajah Trace',
  logs: 'Penjelajah Log',
  metrics: 'Penjelajah Metrik',
  infra: 'Infrastruktur',
  synthetics: 'Monitoring Sintetik',
  monitors: 'Monitor',
  events: 'Aliran Peristiwa',
  slos: 'Service Level Objectives',
  security: 'Keamanan & Kepatuhan',
  rbac: 'RBAC & Manajemen Akses',
  usage: 'Penggunaan Data & Retensi',
  tandoql: 'Penjelajah TandoQL',
  errors: 'Kotak Masuk Error',
  rum: 'Monitoring Pengguna Nyata (RUM)',
  containers: 'Topologi Container & eBPF',
  dataops: 'DataOps & Runbook SRE',
  genai: 'Observability GenAI / LLM',
  insights: 'Wawasan AI',
  predictive: 'Prediksi Kapasitas',
  detective: 'Eksplorasi Anomali',
  diagnostic: 'Analisis Akar Masalah',
  chatbot: 'Asisten Tando',
};

export const PAGE_DESC_ID: Record<string, string> = {
  tandoql: 'Bahasa kueri terpadu yang aman dan terparameterisasi untuk trace, log, dan metrik.',
  rbac: 'Kontrol akses berbasis peran, matriks hak akses, dan manajemen pengguna admin.',
  dataops: 'Freshness pipeline data (Airflow/Ranu) dan runbook SRE dengan persetujuan manusia.',
  containers: 'Metrik container/host, topologi layanan langsung, dan panduan zero-touch eBPF (Beyla).',
  rum: 'Core Web Vitals (LCP, INP, CLS, TTFB), tampilan halaman, dan error JS browser.',
  errors: 'Kotak masuk pelacakan error terpadu yang mengelompokkan exception trace dan log ERROR dengan tautan trace sampel.',
  genai: 'Monitoring OpenTelemetry gen_ai.* untuk penggunaan token, latensi, error, dan estimasi biaya USD.',
  insights: 'Anomali terdeteksi otomatis di setiap layanan, log, dan host — dikorelasikan menjadi cerita dengan kemungkinan sumber masalah.',
  predictive: 'Prediksi kapasitas ke depan (Prophet) untuk memori, CPU, dan volume transaksi.',
  detective: 'Detektor ML mendalam: anomali metrik multivariat, pengelompokan pola log, dan penyimpangan bentuk trace.',
};
