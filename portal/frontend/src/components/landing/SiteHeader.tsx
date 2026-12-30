"use client";

import { useEffect, useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { LanguageToggle, useI18n } from '../../lib/i18n';

export const navLinks = [
  { href: '#home', en: 'Home', id: 'Beranda' },
  { href: '#product', en: 'Product', id: 'Produk' },
  { href: '#solutions', en: 'Solutions', id: 'Solusi' },
  { href: '#services', en: 'Services', id: 'Layanan' },
  { href: '#resources', en: 'Resources', id: 'Sumber Daya' },
  { href: '#contact', en: 'Contact', id: 'Kontak' },
];

export default function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { t } = useI18n();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`site-header${scrolled || open ? ' is-scrolled' : ''}`}>
      <div className="site-container site-header-inner">
        <a href="#home" className="site-logo" aria-label="Tando home">
          <img src="/tando-logo.png" alt="Tando" width="2172" height="724" />
        </a>

        <nav className="site-nav" aria-label="Main">
          {navLinks.map(link => (
            <a key={link.href} href={link.href}>{t(link.en, link.id)}</a>
          ))}
        </nav>

        <div className="site-actions">
          <LanguageToggle />
          <a href="https://tando.iohtechco.com/docs/" target="_blank" rel="noopener noreferrer" className="site-btn site-btn-ghost">{t('Docs', 'Dokumentasi')}</a>
          <a href="/login" className="site-btn site-btn-ghost">{t('Sign in', 'Masuk')}</a>
          <a href="#contact" className="site-btn site-btn-primary">
            {t('Request a demo', 'Minta demo')} <ArrowRight size={16} aria-hidden="true" />
          </a>
          <button
            type="button"
            className="site-menu-toggle"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? 'Close menu' : 'Open menu'}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {open && (
        <nav id="mobile-nav" className="site-mobile-nav" aria-label="Mobile">
          {navLinks.map(link => (
            <a key={link.href} href={link.href} onClick={() => setOpen(false)}>{t(link.en, link.id)}</a>
          ))}
          <a href="/login" className="site-btn site-btn-primary">
            {t('Sign in to portal', 'Masuk ke portal')} <ArrowRight size={16} aria-hidden="true" />
          </a>
        </nav>
      )}
    </header>
  );
}
