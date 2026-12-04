import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';

export default function TermsPage() {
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
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FCE8EE] text-[#241329] text-xs font-bold">
          <ShieldCheck className="w-4 h-4 text-[#E85D8F]" aria-hidden="true" />
          <span>India Terms of Service · 18+ Strictly Platonic</span>
        </div>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl m-0">Terms of Service</h1>
        <p className="text-sm text-[var(--muted)] m-0">Effective: December 2026 · Meetzy India</p>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-xl m-0">1. Eligibility &amp; 18+ Verification</h2>
          <p className="text-sm text-[var(--muted)] m-0">
            Meetzy is restricted to adults aged 18 years or older booking public meetups exclusively within Jagdalpur (Bastar, Chhattisgarh). Every user must verify their mobile number via OTP and submit government ID + selfie verification before requesting or accepting bookings.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-xl m-0">2. Strictly Platonic Companionship Only</h2>
          <p className="text-sm text-[var(--muted)] m-0">
            Meetzy is NOT a dating, romantic, matchmaking, or escort platform. Any romantic, sexual, or explicit solicitation in chat or in person results in immediate suspension and permanent banning.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-xl m-0">3. Public Venues &amp; Companion Safety Exit</h2>
          <p className="text-sm text-[var(--muted)] m-0">
            All bookings must take place in public venues (cafés, malls, parks, cinemas, museums, public wedding halls). Private homes, PGs, and hotel rooms are prohibited. Companions may end any booking at any time with zero penalty if they feel uncomfortable.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display font-bold text-xl m-0">4. Escrow Payments, 85/15 Split &amp; 24h Disputes</h2>
          <p className="text-sm text-[var(--muted)] m-0">
            Meetzy charges no monthly membership fee. Client payments are captured in Razorpay escrow after companion acceptance. Upon completion (or 24 hours post-completion with no open dispute), 85% is released to the companion and 15% is retained as the platform safety &amp; escrow fee. Disputes must be filed within 24 hours of completion.
          </p>
        </section>
      </div>
    </div>
  );
}
