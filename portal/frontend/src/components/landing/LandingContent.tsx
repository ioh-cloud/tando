"use client";

import {
  Activity, ArrowRight, BellRing, BookOpen, Boxes, BrainCircuit, Building2, CheckCircle2, Cpu, Database,
  GraduationCap, Headphones, Landmark, LifeBuoy, LineChart, Network, Radio, ScrollText, Search, Server,
  ShieldCheck, ShoppingCart, Sparkles, Target, TrendingUp, Waypoints, Workflow, Wrench,
} from 'lucide-react';
import SiteHeader from './SiteHeader';
import { useI18n } from '../../lib/i18n';

const bars = [38, 52, 44, 61, 48, 70, 56, 66, 82, 64, 58, 74];

function SectionHeading({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return (
    <div className="site-section-heading">
      <p className="site-eyebrow"><span />{eyebrow}</p>
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  );
}

export default function LandingContent() {
  const { t } = useI18n();

  const pillars = [
    {
      icon: Activity,
      name: t('Observe', 'Amati'),
      tagline: t('Every signal in one place', 'Semua sinyal di satu tempat'),
      text: t(
        'Follow a request across services, search logs and explore metrics without switching tools.',
        'Telusuri permintaan lintas layanan, cari log, dan jelajahi metrik tanpa berpindah alat.'
      ),
      items: [
        t('Service catalogue (APM)', 'Katalog layanan (APM)'),
        t('Trace explorer with waterfall', 'Penjelajah trace dengan waterfall'),
        t('Log, TandoQL and metrics explorers', 'Penjelajah log, TandoQL, dan metrik'),
        t('Error tracking and synthetic checks', 'Pelacakan error dan pengujian sintetik'),
      ],
    },
    {
      icon: BrainCircuit,
      name: t('AI Insights', 'Wawasan AI'),
      tagline: t('Know before it breaks', 'Tahu sebelum gangguan terjadi'),
      text: t(
        'Machine learning models watch your telemetry and explain what changed and why.',
        'Model pembelajaran mesin memantau telemetri Anda dan menjelaskan apa yang berubah serta alasannya.'
      ),
      items: [
        t('Capacity forecasting', 'Prediksi kapasitas'),
        t('Multivariate anomaly detection', 'Deteksi anomali multivariat'),
        t('GenAI / LLM observability', 'Observability GenAI / LLM'),
        t('Ask questions in plain language', 'Tanya dalam bahasa alami'),
      ],
    },
    {
      icon: BellRing,
      name: t('Respond', 'Respons'),
      tagline: t('From alert to resolution', 'Dari peringatan hingga selesai'),
      text: t(
        'Group related alerts into one incident, track it on a timeline and notify the right team.',
        'Kelompokkan peringatan terkait menjadi satu insiden, lacak di linimasa, dan beri tahu tim yang tepat.'
      ),
      items: [
        t('Monitors evaluated every minute', 'Monitor dievaluasi setiap menit'),
        t('Alert convergence into incidents', 'Konvergensi alert ke insiden'),
        t('Root cause analysis per incident', 'Analisis akar masalah per insiden'),
        t('Multi-window SLO burn rates', 'Burn rate SLO multi-window'),
      ],
    },
    {
      icon: ShieldCheck,
      name: t('Govern', 'Tata Kelola'),
      tagline: t('Secure by default', 'Aman secara bawaan'),
      text: t(
        'Keep sensitive data out of your telemetry and control who can see and change what.',
        'Jauhkan data sensitif dari telemetri dan kendalikan siapa yang dapat melihat serta mengubah data.'
      ),
      items: [
        t('Sensitive data scanning and masking', 'Pemindaian dan masking data sensitif'),
        t('Keycloak SSO & role-based access', 'Keycloak SSO & akses berbasis peran'),
        t('Full audit trail', 'Jejak audit lengkap'),
        t('Data volume and retention view', 'Tampilan volume data dan retensi'),
      ],
    },
  ];

  const modules = [
    { icon: Boxes, label: 'APM' }, { icon: Waypoints, label: 'Traces' }, { icon: ScrollText, label: 'Logs' },
    { icon: LineChart, label: 'Metrics' }, { icon: Server, label: t('Infrastructure', 'Infrastruktur') }, { icon: Network, label: t('Synthetics', 'Sintetik') },
    { icon: TrendingUp, label: t('Predictive', 'Prediktif') }, { icon: Search, label: 'Detective' }, { icon: Sparkles, label: 'GenAI / LLM' },
    { icon: Target, label: 'SLOs' }, { icon: Radio, label: t('Events', 'Peristiwa') }, { icon: Database, label: t('Data Usage', 'Penggunaan Data') },
  ];

  const steps = [
    { icon: Cpu, title: t('Collect', 'Kumpulkan'), text: t('Services send traces, logs and metrics through OpenTelemetry. No vendor lock-in.', 'Layanan mengirim trace, log, dan metrik melalui OpenTelemetry tanpa vendor lock-in.') },
    { icon: Workflow, title: t('Correlate', 'Korelasikan'), text: t('Signals are linked by service, trace and time so every view tells the same story.', 'Sinyal dihubungkan berdasarkan layanan, trace, dan waktu agar setiap tampilan konsisten.') },
    { icon: TrendingUp, title: t('Predict', 'Prediksi'), text: t('Forecasts and anomaly models flag risk before your customers notice.', 'Model prediksi dan anomali menandai risiko sebelum pelanggan menyadarinya.') },
    { icon: CheckCircle2, title: t('Resolve', 'Selesaikan'), text: t('Incidents arrive with context, likely root cause and a clear timeline.', 'Insiden datang lengkap dengan konteks, dugaan akar masalah, dan linimasa yang jelas.') },
  ];

  const solutions = [
    { icon: Radio, title: t('Telco & network operations', 'Operasional telco & jaringan'), text: t('Watch service health across regions and spot capacity pressure before peak hours.', 'Pantau kesehatan layanan lintas wilayah dan deteksi tekanan kapasitas sebelum jam sibuk.') },
    { icon: ShoppingCart, title: t('Digital commerce', 'Perdagangan digital'), text: t('Trace every checkout from order to payment and catch slowdowns as they start.', 'Lacak setiap checkout dari order hingga pembayaran dan tangkap perlambatan sejak dini.') },
    { icon: Landmark, title: t('Financial services', 'Layanan keuangan'), text: t('Meet strict SLOs with error budgets, audit trails and masking of sensitive fields.', 'Penuhi SLO ketat dengan error budget, jejak audit, dan masking data sensitif.') },
    { icon: Building2, title: t('Enterprise IT', 'TI Enterprise'), text: t('Give operations, development and management one shared view of every service.', 'Berikan tim operasional, pengembang, dan manajemen satu pandangan bersama untuk setiap layanan.') },
  ];

  const services = [
    { icon: Wrench, title: t('Onboarding & instrumentation', 'Onboarding & instrumentasi'), text: t('Our engineers connect your applications and infrastructure, and set up OpenTelemetry for you.', 'Tim kami menghubungkan aplikasi dan infrastruktur Anda serta menyiapkan OpenTelemetry.') },
    { icon: Target, title: t('SLO & dashboard design', 'Desain SLO & dashboard'), text: t('We work with your team to define the objectives, monitors and views that matter to your business.', 'Kami bekerja sama menentukan objektif, monitor, dan tampilan yang paling penting bagi bisnis Anda.') },
    { icon: Headphones, title: t('Managed operations', 'Operasional terkelola'), text: t('Let Indosat Business monitor your services and escalate incidents with full context.', 'Biarkan Indosat Business memantau layanan dan mengeskalasi insiden dengan konteks penuh.') },
    { icon: GraduationCap, title: t('Training & enablement', 'Pelatihan & pemberdayaan'), text: t('Hands-on sessions so your team can investigate, tune alerts and use AI insights with confidence.', 'Sesi praktik langsung agar tim Anda percaya diri menginvestigasi dan memanfaatkan wawasan AI.') },
  ];

  const resources = [
    { icon: BookOpen, title: t('Platform documentation', 'Dokumentasi platform'), text: t('Architecture, topology, design and operating guidance.', 'Arsitektur, topologi, desain, dan panduan operasional.'), href: '/docs/', cta: t('Read the docs', 'Baca dokumentasi') },
    { icon: LifeBuoy, title: t('Customer portal', 'Portal pelanggan'), text: t('Sign in to your workspace to see live telemetry and incidents.', 'Masuk ke ruang kerja Anda untuk melihat telemetri dan insiden langsung.'), href: '/login', cta: t('Go to portal', 'Masuk ke portal') },
    { icon: Headphones, title: t('Talk to an expert', 'Bicara dengan ahli'), text: t('Plan a walkthrough of Tando with your own use cases.', 'Jadwalkan demo Tando sesuai kasus penggunaan Anda.'), href: '#contact', cta: t('Contact us', 'Hubungi kami') },
  ];

  return (
    <div className="site">
      <SiteHeader />

      <main>
        <section id="home" className="site-hero">
          <div className="site-container site-hero-grid">
            <div className="site-hero-copy">
              <p className="site-badge"><Sparkles size={14} aria-hidden="true" /> {t('AIOps & Observability Platform', 'Platform AIOps & Observability')}</p>
              <h1>{t('Understand the signal.', 'Pahami sinyal.')}<br /><mark>{t('Act before it breaks.', 'Tangani lebih awal.')}</mark></h1>
              <p className="site-lead">
                {t(
                  'Every operational signal carries meaning. Tando helps teams understand signals, detect incidents early, and take action through AIOps.',
                  'Tando mengusung gagasan tanda: setiap sinyal operasional membawa informasi. Tando membantu tim memahami sinyal, mengenali gangguan, dan mengambil tindakan melalui AIOps.'
                )}
              </p>
              <div className="site-hero-actions">
                <a href="/login" className="site-btn site-btn-dark site-btn-lg">{t('Sign in to portal', 'Masuk ke portal')} <ArrowRight size={18} aria-hidden="true" /></a>
                <a href="#product" className="site-btn site-btn-outline site-btn-lg">{t('Explore the platform', 'Jelajahi platform')}</a>
              </div>
              <ul className="site-hero-points">
                <li><CheckCircle2 size={16} aria-hidden="true" /> {t('Built on OpenTelemetry', 'Berbasis OpenTelemetry')}</li>
                <li><CheckCircle2 size={16} aria-hidden="true" /> {t('AI-assisted root cause', 'Akar masalah berbantuan AI')}</li>
                <li><CheckCircle2 size={16} aria-hidden="true" /> {t('Role-based access', 'Akses berbasis peran')}</li>
              </ul>
            </div>

            <div className="site-preview" aria-label="Illustration of the Tando command center" role="img">
              <div className="site-preview-bar"><i /><i /><i /><span>{t('Command Center', 'Pusat Komando')}</span></div>
              <div className="site-preview-body">
                <div className="site-preview-stats">
                  <div><small>{t('Services healthy', 'Layanan sehat')}</small><strong>Online</strong><em className="ok">● {t('All clear', 'Normal')}</em></div>
                  <div><small>{t('Anomalies', 'Anomali')}</small><strong>{t('Detected', 'Terdeteksi')}</strong><em className="warn">● {t('Under review', 'Ditinjau')}</em></div>
                  <div><small>{t('SLO budget', 'Anggaran SLO')}</small><strong>{t('On track', 'Sesuai target')}</strong><em className="ok">● {t('Within target', 'Dalam batas')}</em></div>
                </div>
                <div className="site-preview-chart">
                  <div className="site-preview-chart-head"><span>{t('Request rate · forecast', 'Laju permintaan · prediksi')}</span><span className="site-preview-pill">AI</span></div>
                  <div className="site-preview-bars">
                    {bars.map((h, i) => <span key={i} style={{ height: `${h}%` }} className={i >= 9 ? 'is-forecast' : ''} />)}
                  </div>
                </div>
                <div className="site-preview-insight">
                  <Sparkles size={16} aria-hidden="true" />
                  <p><strong>{t('Likely root cause', 'Dugaan akar masalah')}</strong> {t('Latency in payment-service follows a spike in database wait time.', 'Latensi pada payment-service mengikuti lonjakan waktu tunggu database.')}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="site-strip" aria-label="Open standards">
          <div className="site-container">
            <p>{t('Built on open standards you already trust', 'Dibangun di atas standar terbuka tepercaya')}</p>
            <ul><li>OpenTelemetry</li><li>ClickHouse</li><li>Prometheus</li><li>Grafana</li><li>Tempo</li><li>Loki</li></ul>
          </div>
        </section>

        <section id="product" className="site-section">
          <div className="site-container">
            <SectionHeading
              eyebrow={t('PRODUCT', 'PRODUK')}
              title={t('One platform for the full operations lifecycle', 'Satu platform untuk seluruh siklus operasional')}
              text={t('Four connected capabilities that take your team from raw telemetry to a resolved incident.', 'Empat kapabilitas terhubung yang membawa tim Anda dari telemetri mentah hingga insiden selesai.')}
            />
            <div className="site-pillars">
              {pillars.map(({ icon: Icon, name, tagline, text, items }) => (
                <article key={name} className="site-card site-pillar">
                  <div className="site-icon"><Icon size={22} aria-hidden="true" /></div>
                  <p className="site-pillar-tag">{tagline}</p>
                  <h3>{name}</h3>
                  <p>{text}</p>
                  <ul>{items.map(item => <li key={item}><CheckCircle2 size={15} aria-hidden="true" />{item}</li>)}</ul>
                </article>
              ))}
            </div>
            <div className="site-modules">
              <p>{t('Modules included in every workspace', 'Modul yang tersedia di setiap ruang kerja')}</p>
              <ul>{modules.map(({ icon: Icon, label }) => <li key={label}><Icon size={16} aria-hidden="true" />{label}</li>)}</ul>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="site-section site-section-dark">
          <div className="site-container">
            <SectionHeading
              eyebrow={t('HOW IT WORKS', 'CARA KERJA')}
              title={t('From signal to solution in four steps', 'Dari sinyal menuju solusi dalam empat langkah')}
              text={t('Tando follows the way your engineers already think about a problem.', 'Tando mengikuti alur pikir insinyur Anda saat menangani masalah.')}
            />
            <ol className="site-steps">
              {steps.map(({ icon: Icon, title, text }, i) => (
                <li key={title}>
                  <span className="site-step-num">0{i + 1}</span>
                  <Icon size={26} aria-hidden="true" />
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="solutions" className="site-section">
          <div className="site-container">
            <SectionHeading
              eyebrow={t('SOLUTIONS', 'SOLUSI')}
              title={t('Made for teams that cannot afford downtime', 'Dirancang untuk tim yang tidak boleh mengalami downtime')}
              text={t('Whatever your industry, Tando helps you protect the services your customers rely on.', 'Apa pun industri Anda, Tando membantu menjaga keandalan layanan bagi pelanggan.')}
            />
            <div className="site-grid-4">
              {solutions.map(({ icon: Icon, title, text }) => (
                <article key={title} className="site-card">
                  <div className="site-icon site-icon-soft"><Icon size={22} aria-hidden="true" /></div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="services" className="site-section site-section-tint">
          <div className="site-container site-services">
            <div>
              <SectionHeading
                eyebrow={t('SERVICES', 'LAYANAN')}
                title={t('Expert help from Indosat Business', 'Dukungan ahli dari Indosat Business')}
                text={t('Get value from day one. Our team can set up, tune and run the platform alongside you.', 'Rasakan manfaat sejak hari pertama. Tim kami siap membantu instalasi, penyesuaian, dan operasional.')}
              />
              <a href="#contact" className="site-btn site-btn-dark site-btn-lg">{t('Talk to our team', 'Hubungi tim kami')} <ArrowRight size={18} aria-hidden="true" /></a>
            </div>
            <div className="site-services-list">
              {services.map(({ icon: Icon, title, text }) => (
                <article key={title} className="site-service">
                  <div className="site-icon"><Icon size={20} aria-hidden="true" /></div>
                  <div><h3>{title}</h3><p>{text}</p></div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="resources" className="site-section">
          <div className="site-container">
            <SectionHeading
              eyebrow={t('RESOURCES', 'SUMBER DAYA')}
              title={t('Everything you need to get started', 'Semua yang Anda butuhkan untuk memulai')}
              text={t('Documentation, your workspace, and people who can help.', 'Dokumentasi, ruang kerja Anda, dan tim yang siap membantu.')}
            />
            <div className="site-grid-3">
              {resources.map(({ icon: Icon, title, text, href, cta }) => (
                <a key={title} href={href} target={href.startsWith('/docs') ? '_blank' : undefined} rel={href.startsWith('/docs') ? 'noopener noreferrer' : undefined} className="site-card site-resource">
                  <div className="site-icon site-icon-soft"><Icon size={22} aria-hidden="true" /></div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                  <span>{cta} <ArrowRight size={16} aria-hidden="true" /></span>
                </a>
              ))}
            </div>
          </div>
        </section>

        <section id="contact" className="site-section">
          <div className="site-container">
            <div className="site-cta">
              <div>
                <p className="site-eyebrow"><span />{t('GET STARTED', 'MULAI SEKARANG')}</p>
                <h2>{t('Ready to see Tando in action?', 'Siap melihat Tando beraksi?')}</h2>
                <p>{t('Contact your Indosat Business account manager to arrange a demo, or sign in if your team already has a workspace.', 'Hubungi account manager Indosat Business untuk menjadwalkan demo, atau masuk jika tim Anda sudah memiliki ruang kerja.')}</p>
              </div>
              <div className="site-cta-actions">
                <a href="/login" className="site-btn site-btn-dark site-btn-lg">{t('Sign in to portal', 'Masuk ke portal')} <ArrowRight size={18} aria-hidden="true" /></a>
                <a href="https://tando.iohtechco.com/docs/" target="_blank" rel="noopener noreferrer" className="site-btn site-btn-outline site-btn-lg">{t('Read the documentation', 'Baca dokumentasi')}</a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="site-container site-footer-grid">
          <div>
            <img src="/tando-logo.png" alt="Tando" width="2172" height="724" className="site-footer-logo" />
            <p>{t('Tando is the AIOps and observability platform from Indosat Business.', 'Tando adalah platform AIOps dan observability dari Indosat Business.')}</p>
          </div>
          <div>
            <h4>{t('Product', 'Produk')}</h4>
            <a href="#product">{t('Platform', 'Platform')}</a><a href="#how-it-works">{t('How it works', 'Cara kerja')}</a><a href="#solutions">{t('Solutions', 'Solusi')}</a>
          </div>
          <div>
            <h4>{t('Company', 'Perusahaan')}</h4>
            <a href="#services">{t('Services', 'Layanan')}</a><a href="#contact">{t('Contact', 'Kontak')}</a>
          </div>
          <div>
            <h4>{t('Access', 'Akses')}</h4>
            <a href="/login">{t('Customer portal', 'Portal pelanggan')}</a><a href="https://tando.iohtechco.com/docs/" target="_blank" rel="noopener noreferrer">{t('Documentation', 'Dokumentasi')}</a>
          </div>
        </div>
        <div className="site-container site-footer-bottom">
          <span>© 2026 Indosat Business · Tando</span>
        </div>
      </footer>
    </div>
  );
}
