import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  Check,
  ChevronDown,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  Wallet,
} from 'lucide-react';
import {
  JAGDALPUR_AREAS,
  COMPARISON_ROWS,
  FAQS,
  MOCK_COMPANIONS,
  OCCASIONS,
} from '../data/mockData';
import { apiFetch } from '../lib/api';
import CompanionCard from '../components/CompanionCard';
import BookingDialog from '../components/BookingDialog';
import HowItWorksStepper from '../components/HowItWorksStepper';

export default function LandingPage() {
  const navigate = useNavigate();
  const [selectedOccasion, setSelectedOccasion] = useState('All');
  const [heroOccasion, setHeroOccasion] = useState('All');
  const [heroArea, setHeroArea] = useState('All');
  const [companions, setCompanions] = useState([]);
  const [bookingTarget, setBookingTarget] = useState(null);
  const [openFaq, setOpenFaq] = useState(0);

  useEffect(() => {
    apiFetch('/companions')
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) setCompanions(list);
      })
      .catch(() => {});
  }, []);

  const filtered = companions.filter(
    (c) => selectedOccasion === 'All' || (c.occasions || []).includes(selectedOccasion)
  );

  return (
    <div>
      {/* HERO SECTION: Warm Ivory + subtle soft blush gradient */}
      <section className="bg-gradient-soft border-b border-[var(--line)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-12 sm:pt-14 sm:pb-16">
          <div className="grid lg:grid-cols-[1.15fr_0.85fr] gap-10 items-center">
            <div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--line)] text-[var(--ink)] text-xs font-bold mb-5 shadow-xs">
                <BadgeCheck className="w-4 h-4 text-[#D6AD72]" aria-hidden="true" />
                <span>Jagdalpur Only · Verified 18+ · Pay per booking</span>
              </div>
              <h1 className="font-display font-extrabold text-4xl sm:text-6xl leading-[1.04] m-0 text-[var(--ink)]">
                Someone friendly{' '}
                <span className="text-[#E85D8F]">to show up with you.</span>
              </h1>
              <p className="text-lg text-[var(--muted)] max-w-[48ch] mt-5 mb-7">
                Book an ID-verified adult (18+) companion in Jagdalpur for coffee, movies, Dalpat Sagar walks, Bastar festivals, or wedding plus-ones. Always in public, strictly platonic — never dating or escorting.
              </p>

              <div className="flex flex-wrap gap-3">
                <Link
                  to="/browse"
                  className="btn-rose px-6 py-3.5 no-underline inline-flex items-center gap-2 min-h-[48px]"
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  Find a companion
                </Link>
                <a
                  href="#safety"
                  className="btn-outline-plum px-6 py-3.5 no-underline inline-flex items-center min-h-[48px]"
                >
                  How we keep it safe
                </a>
              </div>

              {/* Instant Self-Serve Jagdalpur Area + Occasion Search Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const params = new URLSearchParams();
                  if (heroOccasion !== 'All') params.set('occasion', heroOccasion);
                  if (heroArea !== 'All') params.set('area', heroArea);
                  navigate(`/browse${params.toString() ? `?${params}` : ''}`);
                }}
                className="mt-6 p-3 rounded-2xl bg-[var(--surface)] border border-[var(--line)] grid sm:grid-cols-[1fr_1fr_auto] gap-2.5 shadow-sm"
              >
                <div>
                  <label htmlFor="hero-occ" className="visually-hidden">
                    Choose occasion
                  </label>
                  <select
                    id="hero-occ"
                    value={heroOccasion}
                    onChange={(e) => setHeroOccasion(e.target.value)}
                  >
                    <option value="All">Any occasion</option>
                    {OCCASIONS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="hero-area" className="visually-hidden">
                    Choose Jagdalpur area
                  </label>
                  <select
                    id="hero-area"
                    value={heroArea}
                    onChange={(e) => setHeroArea(e.target.value)}
                  >
                    <option value="All">All Jagdalpur areas</option>
                    {JAGDALPUR_AREAS.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="btn-rose px-6 py-2.5 text-sm cursor-pointer min-h-[48px]"
                >
                  Search
                </button>
              </form>

              {/* Transparent Trust Metrics Strip */}
              <dl className="mt-5 grid grid-cols-3 gap-3 text-xs sm:text-sm m-0">
                <div className="p-3.5 rounded-2xl bg-[var(--surface)] border border-[var(--line)] shadow-xs">
                  <dt className="text-[var(--muted)]">Subscription fee</dt>
                  <dd className="font-display font-extrabold text-lg m-0 text-[var(--ink)]">₹0 / mo</dd>
                </div>
                <div className="p-3.5 rounded-2xl bg-[var(--surface)] border border-[var(--line)] shadow-xs">
                  <dt className="text-[var(--muted)]">Companion keeps</dt>
                  <dd className="font-display font-extrabold text-lg m-0 text-[#E85D8F]">85% payout</dd>
                </div>
                <div className="p-3.5 rounded-2xl bg-[var(--surface)] border border-[var(--line)] shadow-xs">
                  <dt className="text-[var(--muted)]">KYC &amp; venues</dt>
                  <dd className="font-display font-extrabold text-lg m-0 text-[var(--ink)]">100% public</dd>
                </div>
              </dl>
            </div>

            {/* Premium Midnight Plum Hero Showcase */}
            <div
              className="bg-gradient-premium text-[#FFF8F0] rounded-3xl p-6 sm:p-7 shadow-xl border border-[#482849] space-y-4"
              aria-hidden="true"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="px-3 py-1 rounded-full bg-[#D6AD72] text-[#241329] font-bold inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  Jagdalpur Verified Meetups
                </span>
                <span className="text-[#F4A6B8] font-semibold">Escrow Protected</span>
              </div>

              <div className="float-slow bg-[#FFF8F0] text-[#241329] p-4 bubble-tail-left shadow-md">
                <p className="font-semibold text-sm m-0">
                  “Need a friendly plus-one for a wedding reception in Dharampura.”
                </p>
                <small className="block text-[#806B78] mt-1">
                  Jagdalpur · Wedding plus-one · Escrow protected
                </small>
              </div>

              <div className="float-slow-delay-1 bg-[#FCE8EE] text-[#241329] p-4 bubble-tail-right ml-6 shadow-md">
                <p className="font-semibold text-sm m-0">
                  “Looking for company for an evening Dalpat Sagar walk and chai.”
                </p>
                <small className="block text-[#806B78] mt-1">
                  Jagdalpur · City walk · Public venues only
                </small>
              </div>

              <div className="float-slow-delay-2 bg-[#321A35] border border-[#482849] text-[#FFF8F0] p-4 bubble-tail-left shadow-md flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-sm m-0">
                    “New in Jagdalpur. Let’s catch a movie &amp; coffee near Lalbagh.”
                  </p>
                  <small className="block text-[#F4A6B8] mt-1 inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> Jagdalpur · 18+ ID Verified
                  </small>
                </div>
                <span className="px-2.5 py-1 rounded-[10px] bg-[#E85D8F] text-white text-xs font-bold shrink-0">
                  Verified
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECONDARY SECTION: Light Blush Comparison Strip */}
      <section className="border-b border-[var(--line)] bg-[var(--surface-alt)] py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display font-extrabold text-2xl sm:text-3xl m-0 text-[var(--ink)]">
                No membership fee. Pay only when you book.
              </h2>
              <p className="text-sm text-[var(--muted)] m-0 mt-1">
                Built to fix what’s broken in RentAFriend, FriendPC, and legacy companionship directories.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-[12px] bg-[#D6AD72] text-[#241329] text-xs sm:text-sm font-bold shrink-0 shadow-xs">
              <Wallet className="w-4 h-4" aria-hidden="true" />
              <span>Escrow hold · 85% to companion</span>
            </div>
          </div>

          <div className="overflow-x-auto bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-4 shadow-xs">
            <table className="w-full text-left border-collapse text-sm">
              <caption className="visually-hidden">
                Comparison between Meetzy and legacy membership sites
              </caption>
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                  <th scope="col" className="py-2.5 pr-4 font-semibold">Feature</th>
                  <th scope="col" className="py-2.5 px-4 font-bold text-[#E85D8F]">Meetzy (Jagdalpur)</th>
                  <th scope="col" className="py-2.5 pl-4 font-semibold">Legacy directories</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature} className="border-b border-[var(--line)] last:border-b-0">
                    <th scope="row" className="py-3 pr-4 font-semibold text-[var(--ink)]">{row.feature}</th>
                    <td className="py-3 px-4 font-semibold text-[var(--ink)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Check className="w-4 h-4 shrink-0 text-[#E85D8F]" aria-hidden="true" />
                        {row.meetzy}
                      </span>
                    </td>
                    <td className="py-3 pl-4 text-[var(--muted)]">{row.others}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* OCCASION FILTERS & FEATURED COMPANIONS */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display font-extrabold text-3xl sm:text-4xl m-0 text-[var(--ink)]">
              Featured companions
            </h2>
            <p className="text-[var(--muted)] m-0 mt-1">
              Pick an occasion to see ID-verified companions available in Jagdalpur.
            </p>
          </div>
          <Link to="/browse" className="font-bold text-sm text-[#E85D8F] hover:text-[#CF4779] underline underline-offset-4">
            Open full filters &amp; availability →
          </Link>
        </div>

        <div className="flex flex-wrap gap-2.5 mb-7" role="group" aria-label="Filter by occasion">
          {['All', ...OCCASIONS].map((occ) => {
            const active = selectedOccasion === occ;
            return (
              <button
                key={occ}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedOccasion(occ)}
                className={`px-4 py-2 rounded-[12px] border text-sm font-semibold cursor-pointer transition-all min-h-[42px] ${
                  active
                    ? 'bg-[#E85D8F] text-white border-[#E85D8F] shadow-sm'
                    : 'bg-[var(--surface)] text-[var(--ink)] border-[var(--line)] hover:border-[#E85D8F] hover:bg-[var(--surface-alt)]'
                }`}
              >
                {occ}
              </button>
            );
          })}
        </div>

        {filtered.length === 0 ? (
          <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-8 text-center space-y-3">
            <p className="font-display font-bold text-lg m-0">
              No verified companions published for this occasion yet
            </p>
            <p className="text-sm text-[var(--muted)] m-0">
              Real companions in Jagdalpur appear here as soon as their 18+ Govt ID is approved by Admin.
            </p>
            <Link to="/auth" className="btn-rose inline-block px-5 py-2.5 text-sm no-underline">
              Register as a Companion (Keep 85%)
            </Link>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((companion) => (
              <CompanionCard
                key={companion.id}
                companion={companion}
                onQuickBook={(c) => setBookingTarget(c)}
              />
            ))}
          </div>
        )}
      </section>

      {/* HOW IT WORKS */}
      <section id="how" className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
          <div>
            <h2 className="font-display font-extrabold text-3xl sm:text-4xl m-0 text-[var(--ink)]">
              How it works
            </h2>
            <p className="text-[var(--muted)] m-0 mt-1">
              Escrow-protected from request to two-way rating — click any step to test the guardrails.
            </p>
          </div>
          <Link to="/how-it-works" className="font-bold text-sm text-[#E85D8F] hover:text-[#CF4779] underline underline-offset-4">
            Open dedicated guide →
          </Link>
        </div>
        <HowItWorksStepper />
      </section>

      {/* DARK PROMOTIONAL SAFETY SECTION: #241329 Midnight Plum */}
      <section id="safety" className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <div className="bg-gradient-premium text-[#FFF8F0] rounded-3xl p-7 sm:p-10 grid md:grid-cols-2 gap-8 items-center shadow-xl border border-[#482849]">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D6AD72] text-[#241329] text-xs font-bold mb-4">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Mandatory Safety Architecture</span>
            </div>
            <h2 className="font-display font-extrabold text-3xl sm:text-4xl m-0 text-[#FFF8F0]">
              Safe for both sides.
            </h2>
            <p className="text-[#F4A6B8] mt-3 mb-0">
              Every booking runs inside strict guardrails built for Jagdalpur — before, during, and 24 hours after you meet.
            </p>
          </div>
          <ul className="space-y-2.5 text-sm sm:text-base m-0 pl-5 text-[#FFF8F0]">
            <li>No booking allowed until admin approves 18+ Govt ID + selfie</li>
            <li>Public meeting places enforced; private addresses automatically blocked</li>
            <li>Phone numbers &amp; socials hidden in chat until booking is confirmed</li>
            <li>One-tap “I feel unsafe” button alerts emergency contact &amp; admin</li>
            <li>15-minute post-start check-in prompt; no reply dispatches an SMS alert</li>
            <li>Moderation filter flags romantic/sexual solicitation &amp; suspends repeat offenders</li>
          </ul>
        </div>
      </section>

      {/* CODE OF CONDUCT */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <h2 className="font-display font-extrabold text-3xl sm:text-4xl m-0 text-[var(--ink)]">
          Our code of conduct
        </h2>
        <p className="text-[var(--muted)] mt-1 mb-6">
          Every client and companion signs this before every booking.
        </p>
        <div className="grid sm:grid-cols-2 gap-4">
          {[
            [
              'Strictly platonic friendship',
              'Coffee, walks, events, movies, and plus-ones. Never romantic, sexual, or an escort service.',
            ],
            [
              'Zero-penalty companion exit',
              'A companion can end any booking at any time if uncomfortable, with no rating or fee penalty.',
            ],
            [
              '24-hour escrow dispute window',
              'Report issues within 24 hours of completion to pause escrow payout for admin investigation.',
            ],
            [
              'Transparent 85 / 15 split',
              'Companions set their own ₹ hourly rate and keep 85%. Meetzy takes 15% for safety & escrow.',
            ],
          ].map(([title, body]) => (
            <div
              key={title}
              className="border border-[var(--line)] rounded-2xl p-5 bg-[var(--surface)] shadow-xs"
            >
              <h3 className="font-display font-bold text-lg m-0 mb-1.5 text-[var(--ink)]">{title}</h3>
              <p className="text-sm text-[var(--muted)] m-0">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <h2 className="font-display font-extrabold text-3xl sm:text-4xl m-0 mb-6 text-[var(--ink)]">
          Frequently asked questions
        </h2>
        <div className="space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl overflow-hidden shadow-xs"
              >
                <h3 className="m-0">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full px-5 py-4 text-left font-display font-bold text-base sm:text-lg flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--surface-alt)] transition-colors"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-5 h-5 shrink-0 text-[#E85D8F] transition-transform ${isOpen ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </h3>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-[var(--muted)]">{item.a}</div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <BookingDialog
        companion={bookingTarget}
        initialOccasion={selectedOccasion !== 'All' ? selectedOccasion : undefined}
        open={Boolean(bookingTarget)}
        onClose={() => setBookingTarget(null)}
      />
    </div>
  );
}
