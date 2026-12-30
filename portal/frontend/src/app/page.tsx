import type { Metadata } from 'next';
import LandingContent from '../components/landing/LandingContent';

export const metadata: Metadata = {
  title: 'Tando | AIOps & Observability by Indosat Business',
  description: 'Tando unifies traces, logs, metrics and infrastructure signals, then applies AI to predict capacity, detect anomalies and find root cause faster.',
};

export default function LandingPage() {
  return <LandingContent />;
}
