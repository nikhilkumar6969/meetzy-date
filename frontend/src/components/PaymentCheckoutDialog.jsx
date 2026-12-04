import { useEffect, useId, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Lock,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { openRazorpayPaymentModal } from '../lib/razorpay';
import { formatINR } from '../lib/safety';

const METHODS = [
  { id: 'upi', label: 'UPI (GPay / PhonePe / Paytm)', icon: Smartphone },
  { id: 'card', label: 'Credit / Debit Card', icon: CreditCard },
  { id: 'netbanking', label: 'Netbanking (SBI / HDFC / ICICI)', icon: Building2 },
  { id: 'wallet', label: 'Wallets', icon: Wallet },
];

export default function PaymentCheckoutDialog({
  booking,
  user,
  backendOnline,
  defaultMethod = 'upi',
  defaultUpiId = '',
  onClose,
  onPaid,
}) {
  const dialogRef = useRef(null);
  const suppressCloseRef = useRef(false);
  const titleId = useId();
  const [method, setMethod] = useState(defaultMethod);
  const [upiId, setUpiId] = useState(defaultUpiId || '');
  const [bank, setBank] = useState('HDFC Bank');
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (booking && !dialog.open) {
      suppressCloseRef.current = false;
      setMethod(defaultMethod || 'upi');
      setUpiId(defaultUpiId || '');
      setErrMsg('');
      setBusy(false);
      dialog.showModal();
    } else if (!booking && dialog.open) {
      dialog.close();
    }
  }, [booking, defaultMethod, defaultUpiId]);

  if (!booking) return null;

  const handleConfirmPay = async (e) => {
    e.preventDefault();
    setErrMsg('');
    if (method === 'upi' && !upiId.includes('@')) {
      setErrMsg('Enter a valid UPI ID (for example: name@okaxis or name@ybl).');
      return;
    }

    setBusy(true);
    try {
      if (backendOnline) {
        const order = await apiFetch('/payments/create-order', {
          method: 'POST',
          body: JSON.stringify({ booking_id: booking.id }),
        });
        // Temporarily release browser #top-layer so Razorpay Checkout iframe is interactive
        if (order.mode === 'razorpay' && dialogRef.current?.open) {
          suppressCloseRef.current = true;
          dialogRef.current.close();
        }
        const paymentResult = await openRazorpayPaymentModal({ order, user, booking, method, upiId });
        const verifyRes = await apiFetch('/payments/verify', {
          method: 'POST',
          body: JSON.stringify({
            booking_id: booking.id,
            ...paymentResult,
          }),
        });
        suppressCloseRef.current = false;
        dialogRef.current?.close();
        onPaid?.(verifyRes.message || 'Payment captured into Razorpay Escrow!');
      } else {
        dialogRef.current?.close();
        onPaid?.(`Escrow funded (${formatINR(booking.total_amount_inr)}) via ${method.toUpperCase()}.`, booking.id);
      }
    } catch (err) {
      suppressCloseRef.current = false;
      if (dialogRef.current && !dialogRef.current.open) {
        dialogRef.current.showModal();
      }
      setErrMsg(err.message || 'Payment failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={() => {
        if (suppressCloseRef.current) return;
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose?.();
      }}
    >
      <div className="p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
          <div>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D6AD72] text-[#241329] text-[11px] font-bold mb-1">
              <Lock className="w-3 h-3" aria-hidden="true" />
              Razorpay Escrow Checkout
            </span>
            <h1 id={titleId} className="font-display font-extrabold text-2xl m-0">
              Pay {formatINR(booking.total_amount_inr)}
            </h1>
            <p className="text-xs text-[var(--muted)] m-0 mt-0.5">
              Booking #{booking.id} · {booking.companion_name} · {booking.occasion}
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close payment checkout"
            className="w-10 h-10 rounded-[12px] border border-[var(--line)] grid place-items-center cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleConfirmPay} className="space-y-4">
          <fieldset className="space-y-2 border-0 p-0 m-0">
            <legend className="text-xs font-bold text-[var(--muted)] mb-1">
              Choose Payment Method
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {METHODS.map((m) => {
                const Icon = m.icon;
                const active = method === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMethod(m.id)}
                    className={`p-3 rounded-[12px] border text-left text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
                      active
                        ? 'bg-[#241329] text-[#FFF8F0] border-[#241329]'
                        : 'bg-[var(--surface)] text-[var(--ink)] border-[var(--line)] hover:border-[#E85D8F]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#F4A6B8]' : 'text-[#E85D8F]'}`} aria-hidden="true" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {method === 'upi' && (
            <div className="p-3.5 rounded-2xl bg-[var(--surface-alt)] border border-[var(--line)] space-y-2">
              <label htmlFor="pay-modal-upi" className="block text-xs font-bold">
                Enter UPI ID (GPay, PhonePe, Paytm, BHIM)
              </label>
              <input
                id="pay-modal-upi"
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@okaxis"
                required
              />
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {['@okaxis', '@okicici', '@ybl', '@paytm'].map((suffix) => (
                  <button
                    key={suffix}
                    type="button"
                    onClick={() => setUpiId((upiId.split('@')[0] || 'yourname') + suffix)}
                    className="px-2.5 py-1 rounded-full bg-[var(--surface)] border border-[var(--line)] font-semibold cursor-pointer"
                  >
                    {suffix}
                  </button>
                ))}
              </div>
            </div>
          )}

          {method === 'card' && (
            <div className="p-3.5 rounded-2xl bg-[var(--surface-alt)] border border-[var(--line)] text-xs space-y-1.5">
              <div className="font-bold flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-[#E85D8F]" aria-hidden="true" />
                <span>Visa / Mastercard / RuPay via Razorpay</span>
              </div>
              <p className="text-[var(--muted)] m-0">
                Card numbers are entered securely inside Razorpay Checkout (or simulated in sandbox mode without storing card details on Meetzy).
              </p>
            </div>
          )}

          {method === 'netbanking' && (
            <div className="p-3.5 rounded-2xl bg-[var(--surface-alt)] border border-[var(--line)] space-y-1.5">
              <label htmlFor="pay-bank" className="block text-xs font-bold">
                Select Bank
              </label>
              <select id="pay-bank" value={bank} onChange={(e) => setBank(e.target.value)}>
                <option>HDFC Bank</option>
                <option>State Bank of India (SBI)</option>
                <option>ICICI Bank</option>
                <option>Axis Bank</option>
                <option>Kotak Mahindra Bank</option>
              </select>
            </div>
          )}

          {method === 'wallet' && (
            <div className="p-3.5 rounded-2xl bg-[var(--surface-alt)] border border-[var(--line)] text-xs text-[var(--muted)]">
              Supports PhonePe Wallet, Amazon Pay, and Mobikwik via Razorpay Escrow.
            </div>
          )}

          <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--line)] text-xs space-y-1">
            <div className="flex justify-between font-bold">
              <span>Escrow total</span>
              <span>{formatINR(booking.total_amount_inr)}</span>
            </div>
            <div className="flex justify-between text-[var(--muted)]">
              <span>Companion receives on completion (85%)</span>
              <span>{formatINR(booking.companion_payout_inr)}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[var(--muted)] pt-1">
              <ShieldCheck className="w-4 h-4 text-[#E85D8F] shrink-0" aria-hidden="true" />
              <span>Held in escrow until meetup is marked complete. Cancel anytime pre-start for full refund.</span>
            </div>
          </div>

          {errMsg && (
            <div role="alert" className="p-3 rounded-xl bg-[var(--danger-bg)] text-[var(--danger)] text-xs font-semibold">
              {errMsg}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="px-4 py-2.5 rounded-[12px] border border-[var(--line)] text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="btn-rose px-5 py-2.5 text-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>{busy ? 'Processing...' : `Pay ${formatINR(booking.total_amount_inr)} into Escrow`}</span>
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
