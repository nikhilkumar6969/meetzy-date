import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarPlus, Check, CheckCircle2, IndianRupee, MessageCircle, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { formatINR } from '../lib/safety';
import { OCCASIONS, JAGDALPUR_AREAS } from '../data/mockData';
import BookingSafetyWorkspace from '../components/BookingSafetyWorkspace';

export default function CompanionDashboard() {
  const { user, backendOnline } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [profile, setProfile] = useState({
    city: 'Jagdalpur',
    area: 'Dalpat Sagar',
    age: 23,
    hourly_rate_inr: 300,
    bio: 'Dalpat Sagar evening walks, chai near Gol Bazaar, and easy conversation.',
    occasions: ['Coffee & chat', 'City walk'],
    languages: ['Hindi', 'English'],
    interests: ['Chai', 'Lakeside walks'],
  });
  const [payoutDetails, setPayoutDetails] = useState({ upi_id: '', bank_ifsc: '' });
  const [slotDate, setSlotDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [slotStart, setSlotStart] = useState('15:00');
  const [slotEnd, setSlotEnd] = useState('19:00');
  const [slots, setSlots] = useState([]);
  const [activeBooking, setActiveBooking] = useState(null);
  const [toast, setToast] = useState('');

  const loadData = async () => {
    if (backendOnline && user) {
      try {
        const list = await apiFetch('/bookings/my');
        setBookings(list);
        const meComp = await apiFetch('/companions/me/profile');
        if (meComp) {
          setProfile({
            city: meComp.city,
            area: meComp.area || 'Dalpat Sagar',
            age: meComp.age || 23,
            hourly_rate_inr: meComp.hourly_rate_inr,
            bio: meComp.bio,
            occasions: meComp.occasions || [],
            languages: meComp.languages || [],
            interests: meComp.interests || [],
          });
          setPayoutDetails({
            upi_id: meComp.upi_id || '',
            bank_ifsc: meComp.bank_ifsc || '',
          });
          setSlots(meComp.availability_slots || []);
        }
      } catch {}
    } else {
      const mock = JSON.parse(localStorage.getItem('meetzy_mock_bookings') || '[]');
      setBookings(mock);
    }
  };

  useEffect(() => {
    loadData();
  }, [user, backendOnline]);

  const handleBookingDecision = async (booking, action) => {
    if (backendOnline) {
      try {
        const res = await apiFetch(`/bookings/${booking.id}/${action}`, { method: 'POST' });
        setToast(res.message || `Booking ${action}ed`);
        loadData();
      } catch (err) {
        setToast(err.message);
      }
    } else {
      const statusMap = {
        accept: 'accepted',
        decline: 'declined',
        start: 'in_progress',
        complete: 'completed',
      };
      const updated = bookings.map((b) =>
        b.id === booking.id ? { ...b, status: statusMap[action] || b.status } : b
      );
      setBookings(updated);
      localStorage.setItem('meetzy_mock_bookings', JSON.stringify(updated));
      setToast(`Booking #${booking.id} marked ${statusMap[action]}`);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (backendOnline) {
      try {
        await apiFetch('/companions/me/profile', {
          method: 'PUT',
          body: JSON.stringify(profile),
        });
        setToast('Companion profile & hourly rate updated!');
      } catch (err) {
        setToast(err.message);
      }
    } else {
      setToast('Profile saved in preview mode.');
    }
  };

  const handleSavePayoutDetails = async (e) => {
    e.preventDefault();
    if (backendOnline) {
      try {
        const res = await apiFetch('/companions/me/payout-details', {
          method: 'PUT',
          body: JSON.stringify(payoutDetails),
        });
        setToast(res.message || 'UPI / Bank payout details saved!');
      } catch (err) {
        setToast(err.message);
      }
    } else {
      setToast('Payout details saved in preview mode.');
    }
  };

  const handleAddSlot = async (e) => {
    e.preventDefault();
    if (backendOnline) {
      try {
        await apiFetch('/companions/me/availability', {
          method: 'POST',
          body: JSON.stringify({ date: slotDate, start_time: slotStart, end_time: slotEnd }),
        });
        setToast('Availability slot added.');
        loadData();
      } catch (err) {
        setToast(err.message);
      }
    } else {
      setSlots((prev) => [...prev, { id: Date.now(), date: slotDate, start_time: slotStart, end_time: slotEnd }]);
      setToast('Availability slot added.');
    }
  };

  const toggleOccasion = (occ) => {
    setProfile((prev) => ({
      ...prev,
      occasions: prev.occasions.includes(occ)
        ? prev.occasions.filter((x) => x !== occ)
        : [...prev.occasions, occ],
    }));
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display font-extrabold text-3xl">Companion Hub</h1>
        <p className="text-[var(--muted)]">Sign in as a Companion to manage requests, availability, and 85% payouts.</p>
        <Link to="/auth" className="btn-rose px-6 py-3 no-underline inline-block">
          Go to Sign in
        </Link>
      </div>
    );
  }

  const totalEarned = bookings
    .filter((b) => b.escrow_status === 'released' || b.status === 'completed')
    .reduce((sum, b) => sum + Number(b.companion_payout_inr || 0), 0);

  const pendingEscrow = bookings
    .filter((b) => b.escrow_status === 'held' || b.status === 'paid' || b.status === 'in_progress')
    .reduce((sum, b) => sum + Number(b.companion_payout_inr || 0), 0);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl m-0">
            Companion Hub
          </h1>
          <p className="text-[var(--muted)] m-0 mt-1">
            You keep <strong>85%</strong> of every booking · End any meetup anytime with zero penalty.
          </p>
        </div>
        <div className="flex gap-3">
          <div className="px-4 py-2.5 rounded-2xl bg-[var(--surface)] border border-[var(--line)] text-sm shadow-xs">
            <div className="text-xs text-[var(--muted)]">Released Payouts (85%)</div>
            <div className="font-display font-extrabold text-xl text-[#E85D8F]">{formatINR(totalEarned)}</div>
          </div>
          <div className="px-4 py-2.5 rounded-2xl bg-[#D6AD72] text-[#241329] text-sm shadow-xs">
            <div className="text-xs font-semibold">Held in Escrow</div>
            <div className="font-display font-extrabold text-xl">{formatINR(pendingEscrow)}</div>
          </div>
        </div>
      </div>

      {toast && (
        <div role="status" className="p-3.5 rounded-2xl bg-[var(--mint)] text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}

      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-6 items-start">
        {/* Booking Requests & Payouts */}
        <section className="space-y-4">
          <h2 className="font-display font-bold text-2xl m-0">Booking requests &amp; meetups</h2>
          {bookings.length === 0 ? (
            <div className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-8 text-center text-sm text-[var(--muted)]">
              No incoming requests yet. Clients can book you from Browse once your ID is verified.
            </div>
          ) : (
            bookings.map((b) => (
              <article key={b.id} className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-display font-bold text-lg m-0">
                        {b.client_name || `Client #${b.client_id}`}
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--lilac)] text-xs font-bold uppercase">
                        {b.status}
                      </span>
                    </div>
                    <p className="text-sm text-[var(--muted)] m-0 mt-1">
                      {b.occasion} · {b.booking_date} at {b.start_time} ({b.hours}h) · {b.meeting_place}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="font-display font-extrabold text-lg">
                      {formatINR(b.companion_payout_inr)}
                    </div>
                    <div className="text-xs text-[var(--muted)]">Your 85% payout</div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--line)]">
                  <button
                    type="button"
                    onClick={() => setActiveBooking(b)}
                    className="px-3.5 py-2 rounded-full border border-[var(--line)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    Chat &amp; Safety
                  </button>

                  {b.status === 'requested' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleBookingDecision(b, 'accept')}
                        className="px-4 py-2 rounded-full bg-[var(--mint)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBookingDecision(b, 'decline')}
                        className="px-4 py-2 rounded-full border border-[var(--danger)] text-[var(--danger)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        Decline
                      </button>
                    </>
                  )}

                  {b.status === 'paid' && (
                    <button
                      type="button"
                      onClick={() => handleBookingDecision(b, 'start')}
                      className="btn-rose px-4 py-2 text-xs cursor-pointer"
                    >
                      Mark Started
                    </button>
                  )}

                  {b.status === 'in_progress' && (
                    <button
                      type="button"
                      onClick={() => handleBookingDecision(b, 'complete')}
                      className="px-4 py-2 rounded-[12px] bg-[#241329] text-[#FFF8F0] text-xs font-bold cursor-pointer"
                    >
                      Mark Complete (Release 85%)
                    </button>
                  )}
                </div>
              </article>
            ))
          )}
        </section>

        {/* Rate & Availability */}
        <div className="space-y-6">
          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-5 sm:p-6 space-y-4">
            <h2 className="font-display font-bold text-xl m-0 flex items-center gap-2">
              <IndianRupee className="w-5 h-5" aria-hidden="true" />
              <span>Profile &amp; Rate</span>
            </h2>
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cp-area" className="block text-xs font-bold mb-1">Jagdalpur Area</label>
                  <select
                    id="cp-area"
                    value={profile.area}
                    onChange={(e) => setProfile({ ...profile, area: e.target.value })}
                  >
                    {JAGDALPUR_AREAS.map((a) => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="cp-age" className="block text-xs font-bold mb-1">Age (18+)</label>
                  <input
                    id="cp-age"
                    type="number"
                    min={18}
                    max={90}
                    value={profile.age}
                    onChange={(e) => setProfile({ ...profile, age: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cp-city" className="block text-xs font-bold mb-1">City (Jagdalpur Only)</label>
                  <input
                    id="cp-city"
                    type="text"
                    value="Jagdalpur"
                    readOnly
                    className="opacity-80 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label htmlFor="cp-rate" className="block text-xs font-bold mb-1">Hourly rate (₹)</label>
                  <input
                    id="cp-rate"
                    type="number"
                    min={200}
                    max={5000}
                    value={profile.hourly_rate_inr}
                    onChange={(e) => setProfile({ ...profile, hourly_rate_inr: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="cp-bio" className="block text-xs font-bold mb-1">Bio</label>
                <textarea
                  id="cp-bio"
                  rows={2}
                  value={profile.bio}
                  onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
                />
              </div>

              <fieldset className="space-y-1.5">
                <legend className="text-xs font-bold">Occasions offered</legend>
                <div className="flex flex-wrap gap-1.5">
                  {OCCASIONS.map((occ) => {
                    const active = profile.occasions.includes(occ);
                    return (
                      <button
                        key={occ}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleOccasion(occ)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                          active
                            ? 'bg-[var(--ink)] text-[var(--bg)] border-[var(--ink)]'
                            : 'bg-[var(--bg)] border-[var(--line)]'
                        }`}
                      >
                        {occ}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <button
                type="submit"
                className="btn-rose w-full py-2.5 text-sm cursor-pointer"
              >
                Save Companion Profile
              </button>
            </form>
          </section>

          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 sm:p-6 space-y-3 shadow-xs">
            <h2 className="font-display font-bold text-xl m-0">UPI / Bank Payout Details (85%)</h2>
            <form onSubmit={handleSavePayoutDetails} className="space-y-3">
              <div>
                <label htmlFor="pay-upi" className="block text-xs font-bold mb-1">
                  UPI ID for RazorpayX Settlement
                </label>
                <input
                  id="pay-upi"
                  type="text"
                  placeholder="riya@okicici"
                  value={payoutDetails.upi_id}
                  onChange={(e) => setPayoutDetails({ ...payoutDetails, upi_id: e.target.value })}
                  required
                />
              </div>
              <div>
                <label htmlFor="pay-ifsc" className="block text-xs font-bold mb-1">
                  Bank IFSC (optional backup)
                </label>
                <input
                  id="pay-ifsc"
                  type="text"
                  placeholder="HDFC0001234"
                  value={payoutDetails.bank_ifsc}
                  onChange={(e) => setPayoutDetails({ ...payoutDetails, bank_ifsc: e.target.value })}
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-[12px] bg-[#241329] text-[#FFF8F0] text-xs font-bold cursor-pointer hover:bg-[#321A35] transition-colors"
              >
                Save Payout Account
              </button>
            </form>
          </section>

          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-5 sm:p-6 space-y-3">
            <h2 className="font-display font-bold text-xl m-0 flex items-center gap-2">
              <CalendarPlus className="w-5 h-5" aria-hidden="true" />
              <span>Availability Slots</span>
            </h2>
            <form onSubmit={handleAddSlot} className="grid grid-cols-3 gap-2 items-end">
              <div>
                <label htmlFor="sl-date" className="block text-[11px] font-bold mb-1">Date</label>
                <input id="sl-date" type="date" value={slotDate} onChange={(e) => setSlotDate(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="sl-start" className="block text-[11px] font-bold mb-1">From</label>
                <input id="sl-start" type="time" value={slotStart} onChange={(e) => setSlotStart(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="sl-end" className="block text-[11px] font-bold mb-1">To</label>
                <input id="sl-end" type="time" value={slotEnd} onChange={(e) => setSlotEnd(e.target.value)} required />
              </div>
              <button
                type="submit"
                className="col-span-3 py-2.5 rounded-full bg-[var(--ink)] text-[var(--bg)] text-xs font-bold cursor-pointer"
              >
                Add Availability Slot
              </button>
            </form>
            <ul className="space-y-1.5 list-none p-0 m-0 text-xs">
              {slots.map((s) => (
                <li key={s.id} className="p-2.5 rounded-xl bg-[var(--surface-alt)] flex justify-between">
                  <strong>{s.date}</strong>
                  <span>{s.start_time} – {s.end_time}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <BookingSafetyWorkspace
        booking={activeBooking}
        onClose={() => setActiveBooking(null)}
        onBookingUpdated={loadData}
      />
    </div>
  );
}
