import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import HowItWorksStepper from '../components/HowItWorksStepper';

export default function HowItWorksPage() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--muted)] hover:text-[var(--ink)] no-underline mb-4"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to home
        </Link>
        <h1 className="font-display font-extrabold text-3xl sm:text-5xl m-0">
          How Meetzy works
        </h1>
        <p className="text-[var(--muted)] mt-2 mb-0 max-w-[58ch]">
          From 18+ government ID verification to public-only bookings, Razorpay escrow hold, live safety check-ins, and 85% companion payouts.
        </p>
      </div>

      <HowItWorksStepper />
    </div>
  );
}
