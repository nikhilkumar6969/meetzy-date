import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Lock, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { calculatePriceBreakdown, formatINR, validatePublicPlace } from '../lib/safety';

export default function BookingDialog({ companion, initialOccasion, open, onClose, onBooked }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const placeErrId = useId();
  const formErrId = useId();
  const navigate = useNavigate();
  const { user, backendOnline } = useAuth();

  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);

  const [bookingDate, setBookingDate] = useState(tomorrow);
  const [startTime, setStartTime] = useState('16:00');
  const [hours, setHours] = useState(2);
  const [occasion, setOccasion] = useState('');
  const [meetingPlace, setMeetingPlace] = useState('');
  const [placeTouched, setPlaceTouched] = useState(false);
  const [placeError, setPlaceError] = useState('');
  const [conductAccepted, setConductAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [createdBooking, setCreatedBooking] = useState(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        setBookingDate(tomorrow);
        setStartTime('16:00');
        setHours(2);
        const occs = companion?.occasions || [];
        setOccasion(initialOccasion && occs.includes(initialOccasion) ? initialOccasion : occs[0] || 'Coffee & chat');
        setMeetingPlace('');
        setPlaceTouched(false);
        setPlaceError('');
        setConductAccepted(false);
        setFormError('');
        setCreatedBooking(null);
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, companion, initialOccasion, tomorrow]);

  const handleDialogClose = () => {
    const dialog = dialogRef.current;
    if (dialog) dialog.returnValue = '';
    onClose?.();
  };

  if (!companion) return null;

  const { total, platformFee, companionPayout } = calculatePriceBreakdown(
    companion.hourly_rate_inr,
    hours
  );

  const handlePlaceBlur = () => {
    setPlaceTouched(true);
    const check = validatePublicPlace(meetingPlace);
    setPlaceError(check.valid ? '' : check.reason);
  };

  const handlePlaceChange = (val) => {
    setMeetingPlace(val);
    if (placeError) {
      const check = validatePublicPlace(val);
      if (check.valid) setPlaceError('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!user) {
      setFormError('Please sign in or create an account first.');
      return;
    }

    if (!user.id_verified) {
      setFormError('ID verification by an admin is required before booking.');
      return;
    }

    if (!bookingDate) {
      setFormError('Choose a booking date.');
      return;
    }

    const placeCheck = validatePublicPlace(meetingPlace);
    if (!placeCheck.valid) {
      setPlaceTouched(true);
      setPlaceError(placeCheck.reason);
      setFormError(placeCheck.reason);
      return;
    }

    if (!conductAccepted) {
      setFormError('Please confirm you are 18+ and agree to the platonic code of conduct.');
      return;
    }

    setSubmitting(true);
    try {
      let created;
      if (backendOnline) {
        created = await apiFetch('/bookings', {
          method: 'POST',
          body: JSON.stringify({
            companion_id: companion.id,
            booking_date: bookingDate,
            start_time: startTime,
            hours: Number(hours),
            occasion,
            meeting_place: meetingPlace.trim(),
            conduct_accepted: conductAccepted,
          }),
        });
      } else {
        created = {
          id: Math.floor(1000 + Math.random() * 9000),
          companion_id: companion.id,
          companion_name: companion.display_name,
          client_name: user.full_name,
          booking_date: bookingDate,
          start_time: startTime,
          hours: Number(hours),
          occasion,
          meeting_place: meetingPlace.trim(),
          total_amount_inr: total,
          platform_fee_inr: platformFee,
          companion_payout_inr: companionPayout,
          status: 'requested',
          escrow_status: 'unpaid',
          created_at: new Date().toISOString(),
        };
        const prev = JSON.parse(localStorage.getItem('meetzy_mock_bookings') || '[]');
        localStorage.setItem('meetzy_mock_bookings', JSON.stringify([created, ...prev]));
      }
      setCreatedBooking(created);
      onBooked?.(created);
    } catch (err) {
      setFormError(err.message || 'Unable to send booking request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onClose={handleDialogClose}>
      <div className="p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h1 id={titleId} className="font-display font-extrabold text-2xl m-0">
              {createdBooking ? 'Request sent!' : `Book ${companion.display_name}`}
            </h1>
            <p className="text-sm text-[var(--muted)] mt-1 m-0">
              {companion.city} · {formatINR(companion.hourly_rate_inr)} / hour · Platonic &amp; public only
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close booking dialog"
            className="w-10 h-10 rounded-[12px] border border-[var(--line)] grid place-items-center hover:bg-[var(--surface-alt)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {createdBooking ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[var(--success-bg)] text-[var(--ink)] border border-[var(--line)] flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[var(--success)]" aria-hidden="true" />
              <div className="text-sm">
                <p className="font-bold m-0">
                  Booking #{createdBooking.id} sent to {companion.display_name}
                </p>
                <p className="m-0 mt-1 text-[var(--muted)]">
                  Once she accepts, you can pay {formatINR(total)} into Razorpay escrow and unlock in-app chat &amp; safety check-ins.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="px-4 py-2.5 rounded-[12px] border border-[var(--line)] font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  dialogRef.current?.close();
                  navigate('/dashboard/client');
                }}
                className="btn-rose px-5 py-2.5 cursor-pointer"
              >
                Go to My Bookings
              </button>
            </div>
          </div>
        ) : !user || !user.id_verified ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[var(--gold-soft)] border border-[#D6AD72] text-[var(--ink)] flex items-start gap-3">
              <Lock className="w-5 h-5 shrink-0 mt-0.5 text-[#D6AD72]" aria-hidden="true" />
              <div className="text-sm">
                <p className="font-bold m-0">
                  {!user
                    ? 'Sign in with an ID-verified 18+ account to book'
                    : 'Your ID verification is still pending admin approval'}
                </p>
                <p className="m-0 mt-1 text-[var(--muted)]">
                  Meetzy blocks all booking requests until your 18+ phone OTP and government ID + selfie are approved by an admin.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="px-4 py-2.5 rounded-[12px] border border-[var(--line)] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <Link
                to="/auth"
                onClick={() => dialogRef.current?.close()}
                className="btn-rose px-5 py-2.5 no-underline inline-flex items-center"
              >
                {!user ? 'Sign up / Sign in' : 'Check verification status'}
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="bk-date" className="block text-sm font-semibold mb-1">
                  Date
                </label>
                <input
                  id="bk-date"
                  name="booking_date"
                  type="date"
                  min={today}
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div>
                <label htmlFor="bk-time" className="block text-sm font-semibold mb-1">
                  Start time
                </label>
                <input
                  id="bk-time"
                  name="start_time"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="bk-hrs" className="block text-sm font-semibold mb-1">
                  Duration (hours)
                </label>
                <select
                  id="bk-hrs"
                  name="hours"
                  value={hours}
                  onChange={(e) => setHours(Number(e.target.value))}
                >
                  {[1, 2, 3, 4, 5, 6].map((h) => (
                    <option key={h} value={h}>
                      {h} {h === 1 ? 'hour' : 'hours'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="bk-occ" className="block text-sm font-semibold mb-1">
                  Occasion
                </label>
                <select
                  id="bk-occ"
                  name="occasion"
                  value={occasion}
                  onChange={(e) => setOccasion(e.target.value)}
                >
                  {(companion.occasions || []).map((occ) => (
                    <option key={occ} value={occ}>
                      {occ}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="bk-place" className="block text-sm font-semibold mb-1">
                Public meeting place <span aria-hidden="true">*</span>
              </label>
              <p id="bk-place-hint" className="text-xs text-[var(--muted)] mb-1.5 m-0">
                Public venues only (café, mall, park, cinema, museum). Private addresses and hotel rooms are blocked.
              </p>
              <input
                id="bk-place"
                name="meeting_place"
                type="text"
                placeholder={`e.g. Indian Coffee House, ${companion.city}`}
                value={meetingPlace}
                onChange={(e) => handlePlaceChange(e.target.value)}
                onBlur={handlePlaceBlur}
                aria-invalid={Boolean(placeTouched && placeError)}
                aria-describedby={`bk-place-hint ${placeError ? placeErrId : ''}`}
                maxLength={120}
                required
              />
              {placeTouched && placeError && (
                <p id={placeErrId} role="alert" className="text-xs font-semibold text-[var(--danger)] mt-1 m-0 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{placeError}</span>
                </p>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-[var(--surface-alt)] border border-[var(--line)] space-y-1.5 text-sm">
              <div className="flex justify-between font-bold text-base">
                <span>Escrow total ({hours}h × {formatINR(companion.hourly_rate_inr)})</span>
                <span>{formatINR(total)}</span>
              </div>
              <div className="flex justify-between text-xs text-[var(--muted)]">
                <span>Companion receives (85%)</span>
                <span>{formatINR(companionPayout)}</span>
              </div>
              <div className="flex justify-between text-xs text-[var(--muted)]">
                <span>Meetzy safety &amp; escrow fee (15%)</span>
                <span>{formatINR(platformFee)}</span>
              </div>
              <div className="pt-1 text-xs text-[var(--muted)] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>No payment charged now. Escrow opens after {companion.display_name} accepts.</span>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <input
                id="bk-conduct"
                name="conduct_accepted"
                type="checkbox"
                checked={conductAccepted}
                onChange={(e) => setConductAccepted(e.target.checked)}
                className="mt-1 w-5 h-5 shrink-0"
                required
              />
              <label htmlFor="bk-conduct" className="text-xs sm:text-sm text-[var(--muted)] cursor-pointer">
                I am 18+ and agree to the Code of Conduct. This booking is strictly platonic, in a public place, and the companion may end the meeting anytime with no penalty.
              </label>
            </div>

            {formError && (
              <div
                id={formErrId}
                role="alert"
                className="p-3 rounded-xl bg-[var(--danger-bg)] text-[var(--danger)] text-sm font-semibold flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="px-4 py-2.5 rounded-[12px] border border-[var(--line)] font-semibold cursor-pointer min-h-[44px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-rose px-6 py-2.5 cursor-pointer disabled:opacity-60 min-h-[44px]"
              >
                {submitting ? 'Sending...' : `Request booking (${formatINR(total)})`}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
