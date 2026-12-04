import { Link } from 'react-router-dom';
import { ArrowLeft, Lock } from 'lucide-react';

export default function PrivacyPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--muted)] hover:text-[var(--ink)] no-underline"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Back to Meetzy
      </Link>

      <div className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-6 sm:p-10 space-y-5">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#D6AD72] text-[#241329] text-xs font-bold">
          <Lock className="w-4 h-4" aria-hidden="true" />
          <span>DPDP Act 2023 Aligned</span>
        </div>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl m-0">
          Privacy Policy &amp; Data Protection
        </h1>
        <p className="text-sm text-[var(--muted)] m-0">
          Aligned with India’s Digital Personal Data Protection (DPDP) Act, 2023.
        </p>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-xl m-0">1. Identity &amp; KYC Data</h2>
          <p className="text-sm text-[var(--muted)] m-0">
            Government ID references (masked Aadhaar / DigiLocker ref) and verification selfies are stored in private, non-public storage accessible strictly to authorized Trust &amp; Safety Admins solely for 18+ identity verification. Never upload unmasked full Aadhaar numbers when a masked ID is accepted.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-xl m-0">2. Contact Privacy &amp; Geolocation</h2>
          <p className="text-sm text-[var(--muted)] m-0">
            Phone numbers, emails, and social handles are masked in chat before booking confirmation. Precise GPS coordinates are never tracked continuously and are requested only when you tap the “I feel unsafe” emergency button to alert your saved emergency contact and admins.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-xl m-0">3. Grievance Officer &amp; Data Erasure</h2>
          <p className="text-sm text-[var(--muted)] m-0">
            To request account deletion, KYC document purge, or data grievance redressal under the DPDP Act 2023, write to <span className="font-semibold">privacy@meetzy.in</span>.
          </p>
        </section>
      </div>
    </div>
  );
}
