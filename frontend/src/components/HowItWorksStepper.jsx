import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BadgeCheck,
  BellRing,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { calculatePriceBreakdown, formatINR, validatePublicPlace } from '../lib/safety';

const STEPS = [
  {
    id: 'verify',
    shortTitle: '1. Verify & Choose',
    title: 'Verify 18+ ID once, then pick an occasion',
    summary:
      'Both clients and companions complete phone OTP and upload a government ID (DigiLocker / Aadhaar) plus a live selfie. Bookings stay locked until an admin approves verification.',
    highlights: [
      'No monthly membership fee — browse every companion freely',
      'Bookings are blocked (HTTP 403) until id_verified is approved',
      'Filter by Coffee & chat, Movie, City walk, Festival, or Wedding plus-one',
    ],
  },
  {
    id: 'public-spot',
    shortTitle: '2. Request Public Spot',
    title: 'Pick date, hours, and a verified public venue',
    summary:
      'Every Meetzy meetup must happen in a public venue such as a café, mall, park, cinema, or wedding banquet. Private residences, PGs, and hotel rooms are automatically blocked.',
    highlights: [
      'Public meeting place validator runs both in browser and FastAPI backend',
      'Contact details (phone, email, social handles) stay masked in chat until confirmed',
      'Mandatory 18+ platonic Code of Conduct sign-off before sending request',
    ],
  },
  {
    id: 'escrow',
    shortTitle: '3. Accept & Pay Escrow',
    title: 'Pay via UPI / Razorpay into escrow only after acceptance',
    summary:
      'You are never charged upfront when requesting. Once the companion accepts, you fund Razorpay escrow. Meetzy holds the payment safely until the meeting is marked complete.',
    highlights: [
      'Companions keep 85% of every booking; 15% covers safety tools & escrow',
      'Zero subscription or recurring charges — pay strictly per booking',
      'Escrow freezes immediately if a dispute is raised within 24 hours',
    ],
  },
  {
    id: 'meet-rate',
    shortTitle: '4. Meet, Check-In & Rate',
    title: 'Active 15-min safety check-in, panic button & two-way ratings',
    summary:
      'During the meetup, Meetzy triggers a 15-minute check-in prompt and keeps a one-tap "I feel unsafe" button ready. When finished, mark complete to release 85% payout and exchange two-way ratings.',
    highlights: [
      'No reply to the 15-min check-in sends an SMS alert to your emergency contact & admin',
      'Companions can end any booking at any time with zero penalty',
      'Two-way ratings: clients rate companions and companions rate clients',
    ],
  },
];

export default function HowItWorksStepper() {
  const baseId = useId();
  const [activeIndex, setActiveIndex] = useState(0);
  const tabRefs = useRef([]);

  // Interactive Step 2: Public venue checker sandbox
  const [samplePlace, setSamplePlace] = useState('Dalpat Sagar Promenade, Jagdalpur');
  const placeCheck = validatePublicPlace(samplePlace);

  // Interactive Step 3: Live 85/15 Escrow calculator
  const [sampleRate, setSampleRate] = useState(450);
  const [sampleHours, setSampleHours] = useState(2);
  const breakdown = calculatePriceBreakdown(sampleRate, sampleHours);

  const activeStep = STEPS[activeIndex];

  const handleTabKeyDown = (e, idx) => {
    let next = null;
    if (e.key === 'ArrowRight') next = (idx + 1) % STEPS.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + STEPS.length) % STEPS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = STEPS.length - 1;

    if (next !== null) {
      e.preventDefault();
      setActiveIndex(next);
      tabRefs.current[next]?.focus();
    }
  };

  return (
    <div className="space-y-6">
      {/* Accessible WAI-ARIA Tablist */}
      <div
        role="tablist"
        aria-label="How Meetzy works steps"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
      >
        {STEPS.map((step, idx) => {
          const selected = idx === activeIndex;
          const tabId = `${baseId}-tab-${step.id}`;
          const panelId = `${baseId}-panel-${step.id}`;
          return (
            <button
              key={step.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={tabId}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveIndex(idx)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`text-left rounded-2xl p-4 border-2 transition-all cursor-pointer min-h-[64px] ${
                selected
                  ? 'bg-[#241329] text-[#FFF8F0] border-[#241329] shadow-md'
                  : 'bg-[var(--surface)] text-[var(--ink)] border-[var(--line)] hover:border-[#E85D8F] hover:bg-[var(--surface-alt)]'
              }`}
            >
              <span className="font-display font-bold text-base block">{step.shortTitle}</span>
              <span
                className={`text-xs block mt-0.5 ${
                  selected ? 'opacity-85' : 'text-[var(--muted)]'
                }`}
              >
                Step {idx + 1} of {STEPS.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Tabpanel */}
      <div
        id={`${baseId}-panel-${activeStep.id}`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${activeStep.id}`}
        className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-6 sm:p-8 grid lg:grid-cols-[1.15fr_0.85fr] gap-6 items-start"
      >
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FCE8EE] text-[#241329] text-xs font-bold">
            <ShieldCheck className="w-4 h-4 text-[#E85D8F]" aria-hidden="true" />
            <span>Step {activeIndex + 1} · Escrow &amp; Safety</span>
          </div>
          <h3 className="font-display font-extrabold text-2xl sm:text-3xl m-0">
            {activeStep.title}
          </h3>
          <p className="text-[var(--muted)] m-0">{activeStep.summary}</p>
          <ul className="space-y-2 m-0 pl-0 list-none text-sm">
            {activeStep.highlights.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-1 text-[#E85D8F]" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <div className="pt-2 flex flex-wrap gap-3">
            {activeIndex < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setActiveIndex((i) => Math.min(STEPS.length - 1, i + 1))}
                className="btn-rose px-5 py-2.5 text-sm cursor-pointer"
              >
                Next step →
              </button>
            ) : (
              <Link
                to="/browse"
                className="btn-rose px-5 py-2.5 text-sm no-underline inline-flex items-center"
              >
                Explore companions →
              </Link>
            )}
            <Link
              to="/auth"
              className="btn-outline-plum px-5 py-2.5 text-sm no-underline inline-flex items-center"
            >
              Sign up / Verify ID
            </Link>
          </div>
        </div>

        {/* Interactive Step Sandbox */}
        <div className="bg-[var(--surface-alt)] border border-[var(--line)] rounded-2xl p-5 space-y-3">
          {activeStep.id === 'verify' && (
            <>
              <div className="font-display font-bold text-base flex items-center gap-2">
                <BadgeCheck className="w-5 h-5" aria-hidden="true" />
                <span>18+ Verification Gate</span>
              </div>
              <p className="text-xs text-[var(--muted)] m-0">
                Every new user completes two checks before requesting or accepting any booking:
              </p>
              <div className="space-y-2 text-xs">
                <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--line)] flex justify-between items-center">
                  <span className="font-semibold">1. Mobile OTP (Twilio / MSG91)</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--mint)] font-bold">Required</span>
                </div>
                <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--line)] flex justify-between items-center">
                  <span className="font-semibold">2. DigiLocker / Aadhaar + Selfie</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--butter)] font-bold">Admin Review</span>
                </div>
              </div>
            </>
          )}

          {activeStep.id === 'public-spot' && (
            <>
              <div className="font-display font-bold text-base flex items-center gap-2">
                <MapPin className="w-5 h-5" aria-hidden="true" />
                <span>Try the Public Venue Guard</span>
              </div>
              <label htmlFor={`${baseId}-venue-test`} className="block text-xs font-bold">
                Type a meeting spot (try “My 2BHK flat” vs a public café)
              </label>
              <input
                id={`${baseId}-venue-test`}
                type="text"
                value={samplePlace}
                onChange={(e) => setSamplePlace(e.target.value)}
              />
              {placeCheck.valid ? (
                <div className="p-3 rounded-xl bg-[var(--mint)] text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Allowed: Public venue verified.</span>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-[var(--danger-bg)] text-[var(--danger)] text-xs font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{placeCheck.reason}</span>
                </div>
              )}
            </>
          )}

          {activeStep.id === 'escrow' && (
            <>
              <div className="font-display font-bold text-base flex items-center gap-2">
                <Wallet className="w-5 h-5" aria-hidden="true" />
                <span>Live Escrow Split Calculator</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor={`${baseId}-rate`} className="block text-xs font-bold mb-1">
                    Rate (₹/hr)
                  </label>
                  <select
                    id={`${baseId}-rate`}
                    value={sampleRate}
                    onChange={(e) => setSampleRate(Number(e.target.value))}
                  >
                    {[300, 350, 450, 500, 600].map((r) => (
                      <option key={r} value={r}>
                        ₹{r}/hr
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor={`${baseId}-hrs`} className="block text-xs font-bold mb-1">
                    Hours
                  </label>
                  <select
                    id={`${baseId}-hrs`}
                    value={sampleHours}
                    onChange={(e) => setSampleHours(Number(e.target.value))}
                  >
                    {[1, 2, 3, 4].map((h) => (
                      <option key={h} value={h}>
                        {h} {h === 1 ? 'hour' : 'hours'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--line)] space-y-1 text-xs">
                <div className="flex justify-between font-bold text-sm">
                  <span>Held in Razorpay Escrow</span>
                  <span>{formatINR(breakdown.total)}</span>
                </div>
                <div className="flex justify-between text-[var(--muted)]">
                  <span>Companion payout (85%)</span>
                  <span className="font-semibold text-[var(--ink)]">{formatINR(breakdown.companionPayout)}</span>
                </div>
                <div className="flex justify-between text-[var(--muted)]">
                  <span>Platform &amp; safety fee (15%)</span>
                  <span>{formatINR(breakdown.platformFee)}</span>
                </div>
              </div>
            </>
          )}

          {activeStep.id === 'meet-rate' && (
            <>
              <div className="font-display font-bold text-base flex items-center gap-2">
                <BellRing className="w-5 h-5" aria-hidden="true" />
                <span>Live Meetup Safety Shield</span>
              </div>
              <div className="space-y-2 text-xs">
                <div className="p-3 rounded-xl bg-[var(--butter)] font-semibold">
                  15-Min Check-In: Prompt sent 15 minutes after start; no reply alerts emergency contact.
                </div>
                <div className="p-3 rounded-xl bg-[var(--danger-bg)] text-[var(--danger)] font-semibold">
                  “I feel unsafe” Button: Shares venue + GPS with saved contact &amp; admin instantly.
                </div>
                <div className="p-3 rounded-xl bg-[var(--mint)] font-semibold">
                  24h Dispute Window: Pauses escrow payout if either side files a dispute.
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
