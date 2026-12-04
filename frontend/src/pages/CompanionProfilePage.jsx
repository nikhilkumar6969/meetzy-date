import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  Calendar,
  Clock,
  Flag,
  Globe,
  MapPin,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { MOCK_COMPANIONS } from '../data/mockData';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { formatINR } from '../lib/safety';
import BookingDialog from '../components/BookingDialog';

const AVATAR_BG = {
  lilac: 'bg-[#FCE8EE] text-[#241329]',
  butter: 'bg-[#FBF3E4] text-[#241329]',
  mint: 'bg-[#F4A6B8]/35 text-[#241329]',
  peach: 'bg-gradient-primary text-white',
};

export default function CompanionProfilePage() {
  const { id } = useParams();
  const { user, backendOnline } = useAuth();
  const [companion, setCompanion] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const [safetyNotice, setSafetyNotice] = useState('');
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState('');

  useEffect(() => {
    apiFetch(`/companions/${id}`)
      .then((data) => {
        if (data?.id) setCompanion(data);
      })
      .catch(() => setCompanion(null))
      .finally(() => setLoaded(true));
  }, [id]);

  const handleBlock = async () => {
    if (!user || !backendOnline) {
      setSafetyNotice('Sign in to block a member.');
      return;
    }
    try {
      const res = await apiFetch(`/safety/block/${companion.user_id}`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Blocked from profile' }),
      });
      setSafetyNotice(res.message);
    } catch (err) {
      setSafetyNotice(err.message);
    }
  };

  const handleReport = async (e) => {
    e.preventDefault();
    if (!user || !backendOnline || !reportReason.trim()) return;
    try {
      const res = await apiFetch('/safety/report', {
        method: 'POST',
        body: JSON.stringify({
          reported_user_id: companion.user_id,
          category: 'profile_report',
          details: reportReason.trim(),
        }),
      });
      setSafetyNotice(res.message);
      setShowReport(false);
      setReportReason('');
    } catch (err) {
      setSafetyNotice(err.message);
    }
  };

  if (!loaded) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center text-sm text-[var(--muted)]" role="status">
        Loading companion profile...
      </div>
    );
  }
  if (!companion) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display font-extrabold text-2xl">Companion not found</h1>
        <Link to="/browse" className="btn-rose px-5 py-2.5 text-sm no-underline inline-block">
          Back to Explore
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <Link
        to="/browse"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--muted)] hover:text-[var(--ink)] no-underline"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Back to browse
      </Link>

      <div className="grid lg:grid-cols-[1.4fr_0.9fr] gap-6 items-start">
        <div className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center gap-4">
            <div
              className={`w-20 h-20 rounded-full ${AVATAR_BG[companion.avatar_color] || 'bg-[var(--lilac)]'} grid place-items-center font-display font-extrabold text-3xl`}
              aria-hidden="true"
            >
              {companion.display_name?.[0]}
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="font-display font-extrabold text-3xl m-0">
                  {companion.display_name}
                </h1>
                {companion.id_verified && (
                  <span className="inline-flex items-center gap-1 bg-[#D6AD72] text-[#241329] rounded-full px-3 py-1 text-xs font-bold">
                    <BadgeCheck className="w-4 h-4" aria-hidden="true" />
                    Govt ID &amp; Selfie Verified
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-sm text-[var(--muted)] mt-1.5">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-4 h-4" aria-hidden="true" />
                  {companion.city}{companion.area ? ` · ${companion.area}` : ''}
                </span>
                {companion.age && <span>{companion.age} yrs (18+)</span>}
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink)]">
                  <Star className="w-4 h-4 fill-current" aria-hidden="true" />
                  {Number(companion.rating_avg).toFixed(1)} ({companion.review_count} reviews)
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-4 h-4" aria-hidden="true" />
                  Avg reply {companion.response_time_mins || 15} mins
                </span>
              </div>
            </div>
          </div>

          <div>
            <h2 className="font-display font-bold text-xl m-0 mb-2">About</h2>
            <p className="text-[var(--muted)] m-0">{companion.bio}</p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <h2 className="font-display font-bold text-base m-0 mb-2">Occasions</h2>
              <div className="flex flex-wrap gap-2">
                {(companion.occasions || []).map((occ) => (
                  <span key={occ} className="px-3 py-1.5 rounded-xl bg-[var(--lilac)] text-sm font-medium">
                    {occ}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <h2 className="font-display font-bold text-base m-0 mb-2 flex items-center gap-1.5">
                <Globe className="w-4 h-4" aria-hidden="true" />
                <span>Languages</span>
              </h2>
              <div className="flex flex-wrap gap-2">
                {(companion.languages || []).map((lang) => (
                  <span key={lang} className="px-3 py-1.5 rounded-xl bg-[var(--surface-alt)] border border-[var(--line)] text-sm">
                    {lang}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div>
            <h2 className="font-display font-bold text-xl m-0 mb-3 flex items-center gap-2">
              <Calendar className="w-5 h-5" aria-hidden="true" />
              <span>Upcoming availability</span>
            </h2>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {(companion.availability_slots || []).length > 0 ? (
                companion.availability_slots.map((slot) => (
                  <div
                    key={slot.id}
                    className="p-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] flex items-center justify-between text-sm"
                  >
                    <span className="font-semibold">{slot.date}</span>
                    <span className="text-[var(--muted)]">
                      {slot.start_time} – {slot.end_time}
                    </span>
                  </div>
                ))
              ) : (
                (companion.availability_dates || []).slice(0, 4).map((d) => (
                  <div
                    key={d}
                    className="p-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] text-sm font-semibold"
                  >
                    {d} · Flexible daytime/evening
                  </div>
                ))
              )}
            </div>
          </div>

          <div>
            <h2 className="font-display font-bold text-xl m-0 mb-3">
              Verified client reviews ({(companion.reviews || []).length})
            </h2>
            <div className="space-y-3">
              {(companion.reviews || []).map((rev) => (
                <article
                  key={rev.id}
                  className="p-4 rounded-2xl border border-[var(--line)] bg-[var(--bg)] space-y-1"
                >
                  <div className="flex items-center justify-between text-sm">
                    <strong>{rev.reviewer_name}</strong>
                    <span className="inline-flex items-center gap-1 font-bold">
                      <Star className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      {Number(rev.rating).toFixed(1)}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--muted)] m-0">{rev.comment}</p>
                  <div className="text-xs text-[var(--muted)]">{rev.created_at}</div>
                </article>
              ))}
            </div>
          </div>
        </div>

        <aside className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-6 space-y-4 sticky top-24">
          <div className="flex items-baseline justify-between">
            <div>
              <span className="font-display font-extrabold text-3xl">
                {formatINR(companion.hourly_rate_inr)}
              </span>
              <span className="text-sm text-[var(--muted)]"> / hour</span>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[var(--butter)] text-xs font-bold">
              No membership fee
            </span>
          </div>

          <p className="text-sm text-[var(--muted)] m-0">
            Payment is held safely in Razorpay escrow and released only after you both complete the public meetup.
          </p>

          <button
            type="button"
            onClick={() => setBookOpen(true)}
            className="btn-rose w-full py-3.5 text-base cursor-pointer min-h-[48px]"
          >
            Book {companion.display_name.split(' ')[0]}
          </button>

          <div className="p-3.5 rounded-2xl bg-[var(--surface-alt)] text-xs text-[var(--muted)] space-y-1.5">
            <div className="font-bold text-[var(--ink)] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#E85D8F]" aria-hidden="true" />
              <span>Meetzy Protection</span>
            </div>
            <p className="m-0">• Public meeting venue required</p>
            <p className="m-0">• 15-min check-in &amp; “I feel unsafe” emergency SMS</p>
            <p className="m-0">• Companion keeps 85% · 24h dispute window</p>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={handleBlock}
              className="flex-1 py-2 rounded-[12px] border border-[var(--line)] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer hover:bg-[var(--surface-alt)]"
            >
              <Ban className="w-3.5 h-3.5" aria-hidden="true" />
              Block
            </button>
            <button
              type="button"
              onClick={() => setShowReport((v) => !v)}
              className="flex-1 py-2 rounded-[12px] border border-[var(--danger)] text-[var(--danger)] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" aria-hidden="true" />
              Report
            </button>
          </div>

          {showReport && (
            <form onSubmit={handleReport} className="space-y-2 pt-1">
              <label htmlFor="prof-rep" className="block text-xs font-bold">
                Report reason
              </label>
              <textarea
                id="prof-rep"
                rows={2}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Describe suspicious or unsafe behavior..."
                required
              />
              <button
                type="submit"
                className="w-full py-2 rounded-full bg-[var(--danger)] text-white text-xs font-bold cursor-pointer"
              >
                Submit Report
              </button>
            </form>
          )}

          {safetyNotice && (
            <p role="status" className="text-xs font-semibold bg-[var(--mint)] p-2.5 rounded-xl m-0">
              {safetyNotice}
            </p>
          )}
        </aside>
      </div>

      <BookingDialog
        companion={companion}
        open={bookOpen}
        onClose={() => setBookOpen(false)}
      />
    </div>
  );
}
