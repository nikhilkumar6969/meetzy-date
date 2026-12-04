import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  CreditCard,
  MessageCircle,
  PhoneCall,
  Receipt,
  ShieldCheck,
  ShieldAlert,
  Trash2,
  UserCog,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { formatINR } from '../lib/safety';
import { JAGDALPUR_AREAS } from '../data/mockData';
import BookingSafetyWorkspace from '../components/BookingSafetyWorkspace';
import PaymentCheckoutDialog from '../components/PaymentCheckoutDialog';

export default function ClientDashboard() {
  const navigate = useNavigate();
  const { user, setUser, logout, backendOnline } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [emergencyContact, setEmergencyContact] = useState({ name: '', phone: '', relationship: 'Family' });
  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || '',
    area: user?.area || 'Dalpat Sagar',
    bio: user?.bio || '',
  });
  const [activeBooking, setActiveBooking] = useState(null);
  const [payingBooking, setPayingBooking] = useState(null);
  const [savedPayMethod, setSavedPayMethod] = useState(() => {
    try {
      return localStorage.getItem('meetzy_pay_method') || 'upi';
    } catch {
      return 'upi';
    }
  });
  const [savedUpiId, setSavedUpiId] = useState(() => {
    try {
      return localStorage.getItem('meetzy_pay_upi') || '';
    } catch {
      return '';
    }
  });
  const [toast, setToast] = useState('');
  const deleteDialogRef = useRef(null);
  const deleteTitleId = useId();

  useEffect(() => {
    if (user) {
      setProfileForm({
        full_name: user.full_name || '',
        area: user.area || 'Dalpat Sagar',
        bio: user.bio || '',
      });
    }
  }, [user]);

  const loadBookings = async () => {
    if (backendOnline && user) {
      try {
        const list = await apiFetch('/bookings/my');
        setBookings(list);
        const ec = await apiFetch('/safety/emergency-contact');
        if (ec?.phone) setEmergencyContact(ec);
      } catch {}
    } else {
      const mock = JSON.parse(localStorage.getItem('meetzy_mock_bookings') || '[]');
      setBookings(mock);
      const savedEc = JSON.parse(localStorage.getItem('meetzy_mock_ec') || 'null');
      if (savedEc) setEmergencyContact(savedEc);
    }
  };

  useEffect(() => {
    loadBookings();
  }, [user, backendOnline]);

  const handleSaveEmergencyContact = async (e) => {
    e.preventDefault();
    if (backendOnline) {
      try {
        await apiFetch('/safety/emergency-contact', {
          method: 'POST',
          body: JSON.stringify(emergencyContact),
        });
        setToast('Emergency contact saved for 15-min check-in & panic alerts.');
      } catch (err) {
        setToast(err.message);
      }
    } else {
      localStorage.setItem('meetzy_mock_ec', JSON.stringify(emergencyContact));
      setToast('Emergency contact saved locally (preview mode).');
    }
  };

  const handlePayEscrow = (booking) => {
    setPayingBooking(booking);
  };

  const handlePaymentSuccess = (message, offlineBookingId) => {
    if (!backendOnline && offlineBookingId) {
      const updated = bookings.map((b) =>
        b.id === offlineBookingId ? { ...b, status: 'paid', escrow_status: 'held' } : b
      );
      setBookings(updated);
      localStorage.setItem('meetzy_mock_bookings', JSON.stringify(updated));
    } else {
      loadBookings();
    }
    setToast(message);
  };

  const handleSavePaymentPreferences = (e) => {
    e.preventDefault();
    try {
      localStorage.setItem('meetzy_pay_method', savedPayMethod);
      localStorage.setItem('meetzy_pay_upi', savedUpiId.trim());
    } catch {}
    setToast('Default Razorpay payment method saved.');
  };

  const handleCancelBooking = async (booking) => {
    if (backendOnline) {
      try {
        const res = await apiFetch(`/bookings/${booking.id}/cancel`, {
          method: 'POST',
          body: JSON.stringify({ reason: 'Cancelled by client' }),
        });
        setToast(res.message || 'Booking cancelled.');
        loadBookings();
      } catch (err) {
        setToast(err.message);
      }
    }
  };

  const handleSaveClientProfile = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/auth/me', {
        method: 'PUT',
        body: JSON.stringify({ ...profileForm, interests: user?.interests || [] }),
      });
      setUser(res.user);
      setToast('Profile updated.');
    } catch (err) {
      setToast(err.message);
    }
  };

  const handleDeleteAccount = async () => {
    try {
      const res = await apiFetch('/auth/me', { method: 'DELETE' });
      deleteDialogRef.current?.close();
      logout();
      navigate('/');
      alert(res.message);
    } catch (err) {
      deleteDialogRef.current?.close();
      setToast(err.message);
    }
  };

  const handleStatusAction = async (booking, action) => {
    if (backendOnline) {
      try {
        const res = await apiFetch(`/bookings/${booking.id}/${action}`, { method: 'POST' });
        setToast(res.message || 'Booking updated.');
        loadBookings();
      } catch (err) {
        setToast(err.message);
      }
    } else {
      const nextStatus =
        action === 'start' ? 'in_progress' : action === 'complete' ? 'completed' : booking.status;
      const nextEscrow = action === 'complete' ? 'released' : booking.escrow_status;
      const updated = bookings.map((b) =>
        b.id === booking.id
          ? {
              ...b,
              status: nextStatus,
              escrow_status: nextEscrow,
              started_at: action === 'start' ? new Date().toISOString() : b.started_at,
            }
          : b
      );
      setBookings(updated);
      localStorage.setItem('meetzy_mock_bookings', JSON.stringify(updated));
      setToast(`Booking #${booking.id} updated to ${nextStatus}.`);
    }
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display font-extrabold text-3xl">Client Dashboard</h1>
        <p className="text-[var(--muted)]">Sign in to view your bookings, payment methods &amp; receipts.</p>
        <Link to="/auth" className="btn-rose px-6 py-3 no-underline inline-block">
          Go to Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl m-0">
            Client Dashboard
          </h1>
          <p className="text-[var(--muted)] m-0 mt-1">
            Welcome, {user.full_name} · Your bookings, escrow receipts, chat &amp; emergency contact.
          </p>
        </div>
        <Link
          to="/browse"
          className="btn-rose px-5 py-2.5 text-sm no-underline"
        >
          + New Booking
        </Link>
      </div>

      {!user.id_verified && (
        <div role="alert" className="p-4 rounded-2xl bg-[var(--butter)] flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            <span>ID verification pending. You cannot send booking requests until admin approves your ID.</span>
          </div>
          <Link to="/auth" className="text-sm font-bold underline">
            Complete verification →
          </Link>
        </div>
      )}

      {toast && (
        <div role="status" className="p-3.5 rounded-2xl bg-[var(--mint)] text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}

      <div className="grid lg:grid-cols-[1.6fr_0.9fr] gap-6 items-start">
        {/* Bookings List */}
        <section className="space-y-4">
          <h2 className="font-display font-bold text-2xl m-0">Your bookings &amp; receipts</h2>

          {bookings.length === 0 ? (
            <div className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-8 text-center space-y-3">
              <p className="font-semibold m-0">No bookings yet.</p>
              <p className="text-sm text-[var(--muted)] m-0">
                Browse ID-verified companions and request a public coffee, film, walk, or wedding plus-one.
              </p>
              <Link
                to="/browse"
                className="btn-rose inline-block px-5 py-2.5 text-sm no-underline"
              >
                Explore companions
              </Link>
            </div>
          ) : (
            bookings.map((b) => (
              <article
                key={b.id}
                className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-display font-bold text-xl m-0">
                        {b.companion_name || `Companion #${b.companion_id}`}
                      </h3>
                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--lilac)] text-xs font-bold uppercase">
                        {b.status}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--surface-alt)] border border-[var(--line)] text-xs font-semibold">
                        Escrow: {b.escrow_status || 'unpaid'}
                      </span>
                    </div>
                    <p className="text-sm text-[var(--muted)] m-0 mt-1">
                      {b.occasion} · {b.booking_date} at {b.start_time} ({b.hours}h) · {b.meeting_place}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="font-display font-extrabold text-xl">
                      {formatINR(b.total_amount_inr)}
                    </div>
                    <div className="text-xs text-[var(--muted)] flex items-center gap-1 justify-end">
                      <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Fee 15% ({formatINR(b.platform_fee_inr)})</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--line)]">
                  <button
                    type="button"
                    onClick={() => setActiveBooking(b)}
                    className="px-4 py-2 rounded-full border border-[var(--line)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--surface-alt)]"
                  >
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    Chat &amp; Safety Tools
                  </button>

                  {b.status === 'accepted' && (
                    <button
                      type="button"
                      onClick={() => handlePayEscrow(b)}
                      className="btn-rose px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                      Pay {formatINR(b.total_amount_inr)} via Razorpay Escrow
                    </button>
                  )}

                  {b.status === 'paid' && (
                    <button
                      type="button"
                      onClick={() => handleStatusAction(b, 'start')}
                      className="px-4 py-2 rounded-[12px] bg-[#D6AD72] text-[#241329] text-xs font-bold cursor-pointer"
                    >
                      Start Meetup (Starts 15-min Check-in)
                    </button>
                  )}

                  {b.status === 'in_progress' && (
                    <button
                      type="button"
                      onClick={() => handleStatusAction(b, 'complete')}
                      className="px-4 py-2 rounded-[12px] bg-[#241329] text-[#FFF8F0] text-xs font-bold cursor-pointer"
                    >
                      Mark Complete &amp; Release Escrow
                    </button>
                  )}

                  {['requested', 'accepted', 'paid'].includes(b.status) && (
                    <button
                      type="button"
                      onClick={() => handleCancelBooking(b)}
                      className="px-3.5 py-2 rounded-full border border-[var(--danger)] text-[var(--danger)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      {b.status === 'paid' ? 'Cancel & Refund Escrow' : 'Cancel'}
                    </button>
                  )}
                </div>
              </article>
            ))
          )}
        </section>

        {/* Emergency Contact Setup */}
        <aside className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <PhoneCall className="w-5 h-5" aria-hidden="true" />
            <h2 className="font-display font-bold text-xl m-0">Emergency Contact</h2>
          </div>
          <p className="text-xs text-[var(--muted)] m-0">
            Receives automatic SMS via Twilio/MSG91 with live booking venue &amp; GPS if you press “I feel unsafe” or miss a 15-minute check-in.
          </p>

          <form onSubmit={handleSaveEmergencyContact} className="space-y-3">
            <div>
              <label htmlFor="ec-name" className="block text-xs font-bold mb-1">
                Contact name
              </label>
              <input
                id="ec-name"
                type="text"
                value={emergencyContact.name}
                onChange={(e) => setEmergencyContact({ ...emergencyContact, name: e.target.value })}
                placeholder="e.g. Priya Verma"
                required
              />
            </div>
            <div>
              <label htmlFor="ec-phone" className="block text-xs font-bold mb-1">
                Mobile number
              </label>
              <input
                id="ec-phone"
                type="tel"
                value={emergencyContact.phone}
                onChange={(e) => setEmergencyContact({ ...emergencyContact, phone: e.target.value })}
                placeholder="+9198XXXXXXXX"
                required
              />
            </div>
            <div>
              <label htmlFor="ec-rel" className="block text-xs font-bold mb-1">
                Relationship
              </label>
              <input
                id="ec-rel"
                type="text"
                value={emergencyContact.relationship}
                onChange={(e) =>
                  setEmergencyContact({ ...emergencyContact, relationship: e.target.value })
                }
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-[12px] bg-[#241329] text-[#FFF8F0] text-sm font-bold cursor-pointer hover:bg-[#321A35] transition-colors"
            >
              Save Emergency Contact
            </button>
          </form>

          <div className="p-3 rounded-2xl bg-[var(--lilac)] text-xs space-y-1">
            <div className="font-bold flex items-center gap-1">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Escrow Guarantee</span>
            </div>
            <p className="m-0 text-[var(--muted)]">
              You only pay once a companion accepts. Funds stay in escrow until meeting completion.
            </p>
          </div>

          {/* Payment Methods Card (Always Visible) */}
          <div className="pt-3 border-t border-[var(--line)] space-y-3">
            <h3 className="font-display font-bold text-base m-0 flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-[#E85D8F]" aria-hidden="true" />
              <span>Payment Methods (Razorpay)</span>
            </h3>
            <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
              {['UPI / GPay / PhonePe', 'Cards', 'Netbanking', 'Wallets'].map((label) => (
                <span
                  key={label}
                  className="px-2.5 py-1 rounded-full bg-[var(--surface-alt)] border border-[var(--line)]"
                >
                  {label}
                </span>
              ))}
            </div>
            <form onSubmit={handleSavePaymentPreferences} className="space-y-2.5">
              <div>
                <label htmlFor="pref-pay-method" className="block text-xs font-bold mb-1">
                  Default checkout method
                </label>
                <select
                  id="pref-pay-method"
                  value={savedPayMethod}
                  onChange={(e) => setSavedPayMethod(e.target.value)}
                >
                  <option value="upi">UPI (GPay / PhonePe / Paytm)</option>
                  <option value="card">Credit / Debit Card</option>
                  <option value="netbanking">Netbanking</option>
                  <option value="wallet">Wallets</option>
                </select>
              </div>
              {savedPayMethod === 'upi' && (
                <div>
                  <label htmlFor="pref-upi-id" className="block text-xs font-bold mb-1">
                    Saved UPI ID (for fast checkout)
                  </label>
                  <input
                    id="pref-upi-id"
                    type="text"
                    value={savedUpiId}
                    onChange={(e) => setSavedUpiId(e.target.value)}
                    placeholder="yourname@okaxis"
                  />
                </div>
              )}
              <button
                type="submit"
                className="w-full py-2 rounded-[12px] border border-[var(--line)] text-xs font-bold cursor-pointer hover:bg-[var(--surface-alt)]"
              >
                Save Payment Preference
              </button>
            </form>
          </div>

          {/* Client Profile Edit & DPDP Deletion */}
          <div className="pt-3 border-t border-[var(--line)] space-y-3">
            <h3 className="font-display font-bold text-base m-0 flex items-center gap-1.5">
              <UserCog className="w-4 h-4" aria-hidden="true" />
              <span>Edit Profile &amp; Privacy</span>
            </h3>
            <form onSubmit={handleSaveClientProfile} className="space-y-2.5">
              <div>
                <label htmlFor="cl-name" className="block text-xs font-bold mb-1">Full name</label>
                <input
                  id="cl-name"
                  type="text"
                  value={profileForm.full_name}
                  onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                  required
                />
              </div>
              <div>
                <label htmlFor="cl-area" className="block text-xs font-bold mb-1">Jagdalpur area</label>
                <select
                  id="cl-area"
                  value={profileForm.area}
                  onChange={(e) => setProfileForm({ ...profileForm, area: e.target.value })}
                >
                  {JAGDALPUR_AREAS.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-full border border-[var(--line)] text-xs font-bold cursor-pointer hover:bg-[var(--surface-alt)]"
              >
                Save Profile
              </button>
            </form>
            <button
              type="button"
              onClick={() => deleteDialogRef.current?.showModal()}
              className="w-full py-2 rounded-full border border-[var(--danger)] text-[var(--danger)] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Delete My Account (DPDP)
            </button>
          </div>
        </aside>
      </div>

      <dialog ref={deleteDialogRef} aria-labelledby={deleteTitleId}>
        <div className="p-6 space-y-4">
          <h1 id={deleteTitleId} className="font-display font-extrabold text-xl m-0">
            Delete Meetzy Account?
          </h1>
          <p className="text-sm text-[var(--muted)] m-0">
            This anonymizes your personal profile data under the DPDP Act 2023. Deletion is blocked if you have active held or disputed escrow bookings.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => deleteDialogRef.current?.close()}
              className="px-4 py-2 rounded-full border border-[var(--line)] text-sm font-semibold cursor-pointer"
            >
              Keep Account
            </button>
            <button
              type="button"
              onClick={handleDeleteAccount}
              className="px-4 py-2 rounded-full bg-[var(--danger)] text-white text-sm font-bold cursor-pointer"
            >
              Confirm Delete
            </button>
          </div>
        </div>
      </dialog>

      <BookingSafetyWorkspace
        booking={activeBooking}
        onClose={() => setActiveBooking(null)}
        onBookingUpdated={loadBookings}
      />

      <PaymentCheckoutDialog
        booking={payingBooking}
        user={user}
        backendOnline={backendOnline}
        defaultMethod={savedPayMethod}
        defaultUpiId={savedUpiId}
        onClose={() => setPayingBooking(null)}
        onPaid={handlePaymentSuccess}
      />
    </div>
  );
}
