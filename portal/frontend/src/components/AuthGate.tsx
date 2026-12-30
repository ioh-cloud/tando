"use client";

import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { ArrowRight, Activity, Eye, EyeOff, LockKeyhole, LogOut, ShieldCheck } from 'lucide-react';
import { LanguageToggle, useI18n } from '../lib/i18n';

export default function AuthGate({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [username, setUsername] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (...args) => {
      const response = await originalFetch(...args);
      const input = args[0];
      const url = new URL(input instanceof Request ? input.url : String(input), window.location.origin);
      if (url.origin === window.location.origin && url.pathname.startsWith('/api/') && response.status === 401) {
        setUsername(null);
      }
      return response;
    };
    originalFetch('/api/auth/session', { cache: 'no-store' })
      .then(async response => { if (response.ok) {
          const data = await response.json();
          const nextParam = new URLSearchParams(window.location.search).get('next') || '';
          if (window.location.pathname === '/login' || window.location.pathname === '/login/') {
            const target = nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/portal';
            window.location.replace(target);
            return;
          }
          setUsername(data.username);
        } })
      .catch(() => setError('Unable to connect. Please try again.'))
      .finally(() => setChecking(false));
    return () => { window.fetch = originalFetch; };
  }, []);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: fields.get('username'), password: fields.get('password') }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Unable to sign in. Please try again.');
      const session = await fetch('/api/auth/session', { cache: 'no-store' });
      if (!session.ok) throw new Error('Your session could not be started. Please contact your administrator.');
      form.reset();
      const nextParam = new URLSearchParams(window.location.search).get('next') || '';
      if (nextParam.startsWith('/') && !nextParam.startsWith('//')) {
        window.location.assign(nextParam);
        return;
      }
      if (window.location.pathname === '/login' || window.location.pathname === '/login/') {
        window.location.assign('/portal');
        return;
      }
      setUsername(data.username);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect. Please try again.');
    } finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true);
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error();
      setUsername(null);
      setError('');
      if (window.location.pathname.startsWith('/portal')) { window.location.assign('/login'); }
    } catch { setError('Unable to sign out. Please try again.'); }
    finally { setBusy(false); }
  }

  if (checking) return <main className="login-loading" role="status"><Activity aria-hidden="true" /> {t('Connecting to Tando…', 'Menghubungkan ke Tando…')}</main>;

  if (username) return <>
    <div className="session-bar"><span><ShieldCheck size={15} aria-hidden="true" /> {t('Signed in as ', 'Masuk sebagai ')}<strong>{username}</strong></span><button onClick={logout} disabled={busy}><LogOut size={15} aria-hidden="true" /> {t('Sign out', 'Keluar')}</button>{error && <span role="alert">{error}</span>}</div>
    {children}
  </>;

  return <main className="login-page">
    <section className="login-story" aria-labelledby="welcome-title">
      <a href="/" className="login-brand" aria-label="Back to Tando home"><img src="/indosat-business.png" alt="Indosat Business" width="2306" height="805" /></a>
      <div className="login-story-content">
        <div className="login-eyebrow"><span /> {t('INTELLIGENT OPERATIONS', 'OPERASIONAL CERDAS')}</div>
        <h1 id="welcome-title">{t('Understand the signal.', 'Pahami sinyal.')}<br />{t('Act before it breaks.', 'Tangani lebih awal.')}</h1>
        <p>{t('Every operational signal carries meaning. Tando helps teams understand signals, detect incidents early, and take action through AIOps.', 'Setiap sinyal operasional membawa informasi. Tando membantu tim memahami sinyal, mengenali gangguan, dan mengambil tindakan melalui AIOps.')}</p>
        <div className="login-capabilities"><span>{t('Predict', 'Prediksi')}</span><span>{t('Detect', 'Deteksi')}</span><span>{t('Resolve', 'Selesaikan')}</span></div>
      </div>
      <div className="login-story-footer"><Activity size={20} aria-hidden="true" /><span>Tando Observability</span></div>
      <div className="login-orbit orbit-one" aria-hidden="true" /><div className="login-orbit orbit-two" aria-hidden="true" />
    </section>
    <section className="login-form-panel" aria-labelledby="login-title">
      <div className="login-form-content">
        <div className="tando-logo-frame login-product-logo"><img src="/tando-logo.png" alt="Tando" width="2172" height="724" /></div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", marginBottom: "8px" }}><div className="login-lock" style={{ margin: 0 }}><LockKeyhole size={25} aria-hidden="true" /></div><LanguageToggle /></div>
        <p className="login-eyebrow">{t('YOUR OPERATIONS WORKSPACE', 'RUANG KERJA OPERASIONAL ANDA')}</p>
        <h2 id="login-title">{t('Welcome to Tando.', 'Selamat datang di Tando.')}</h2>
        <p className="login-intro">{t('Sign in to access your observability dashboard.', 'Masuk untuk mengakses dashboard observability Anda.')}</p>
        <form onSubmit={login}>
          <label htmlFor="username">{t('Username', 'Nama Pengguna')}</label>
          <input id="username" name="username" autoComplete="username" placeholder={t('Enter your username', 'Masukkan nama pengguna')} required maxLength={256} disabled={busy} />
          <label htmlFor="password">{t('Password', 'Kata Sandi')}</label>
          <div className="login-password"><input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder={t('Enter your password', 'Masukkan kata sandi')} required maxLength={1024} disabled={busy} /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>{showPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button></div>
          {error && <p className="login-error" role="alert">{error}</p>}
          <button className="login-submit" type="submit" disabled={busy}>{busy ? t('Signing in…', 'Sedang masuk…') : t('Sign in', 'Masuk')}<ArrowRight size={19} aria-hidden="true" /></button>
        </form>
        <p className="login-help">{t('Need access? Contact your portal administrator.', 'Butuh akses? Hubungi administrator portal.')} <a href="/">{t('← Back to home', '← Kembali ke beranda')}</a></p>
        <div style={{ marginTop: "12px", textAlign: "center" }}>
          <a href="/api/auth/oidc/login" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "8px", width: "100%", padding: "11px 16px", borderRadius: "10px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#0f172a", fontWeight: 700, fontSize: "13px", textDecoration: "none" }}>
            <ShieldCheck size={16} aria-hidden="true" /> {t('Sign in with Keycloak SSO', 'Masuk dengan Keycloak SSO')}
          </a>
        </div>
        <div className="login-security"><ShieldCheck size={16} aria-hidden="true" /> {t('Authorized personnel only', 'Khusus personel berwenang')}</div>
      </div>
      <footer>Indosat Business <span>•</span> Tando</footer>
    </section>
  </main>;
}
