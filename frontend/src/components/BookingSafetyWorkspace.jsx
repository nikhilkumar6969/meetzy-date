import { useEffect, useId, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Lock,
  MessageCircle,
  Send,
  ShieldAlert,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, getStoredToken, getWebSocketBase } from '../lib/api';
import { checkChatMessageSafety, formatINR } from '../lib/safety';

export default function BookingSafetyWorkspace({ booking, onClose, onBookingUpdated }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const chatInputRef = useRef(null);
  const { user, backendOnline } = useAuth();

  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [chatError, setChatError] = useState('');
  const [wsConnected, setWsConnected] = useState(false);

  const [panicStatus, setPanicStatus] = useState('');
  const [checkinDue, setCheckinDue] = useState(false);
  const [checkinStatus, setCheckinStatus] = useState('');

  const [disputeReason, setDisputeReason] = useState('');
  const [showDispute, setShowDispute] = useState(false);
  const [ratingVal, setRatingVal] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  const wsRef = useRef(null);

  const isConfirmedOrLater = ['confirmed', 'paid', 'in_progress', 'completed', 'disputed'].includes(
    booking?.status
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (booking && !dialog.open) {
      dialog.showModal();
    } else if (!booking && dialog.open) {
      dialog.close();
    }
  }, [booking]);

  useEffect(() => {
    if (!booking) return;
    setChatError('');
    setPanicStatus('');
    setCheckinStatus('');
    setActionMsg('');
    setShowDispute(false);

    const loadHistory = async () => {
      if (backendOnline) {
        try {
          const hist = await apiFetch(`/chat/${booking.id}/messages`);
          setMessages(hist);
        } catch {
          setMessages([]);
        }
      } else {
        const key = `meetzy_mock_chat_${booking.id}`;
        const saved = JSON.parse(localStorage.getItem(key) || '[]');
        if (saved.length === 0) {
          const seed = [
            {
              id: 1,
              sender_name: booking.companion_name || 'Companion',
              sender_id: booking.companion_user_id || 2,
              content: `Hi! Looking forward to ${booking.occasion} at ${booking.meeting_place}. Remember all Meetzy meetups stay platonic & in public.`,
              created_at: new Date().toISOString(),
            },
          ];
          localStorage.setItem(key, JSON.stringify(seed));
          setMessages(seed);
        } else {
          setMessages(saved);
        }
      }
    };

    loadHistory();

    // Check if 15 min check-in should display automatically for in_progress bookings
    if (booking.status === 'in_progress' && booking.started_at) {
      const elapsedMins = (Date.now() - new Date(booking.started_at).getTime()) / 60000;
      if (elapsedMins >= 15 && !booking.checkin_confirmed) {
        setCheckinDue(true);
      }
    }

    // Open WebSocket when backend is online
    if (backendOnline) {
      const token = getStoredToken();
      const wsUrl = `${getWebSocketBase()}/ws/chat/${booking.id}?token=${encodeURIComponent(token)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => setWsConnected(false);
      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'message') {
            setMessages((prev) => {
              if (prev.some((m) => m.id === payload.message.id)) return prev;
              return [...prev, payload.message];
            });
          } else if (payload.type === 'error' || payload.type === 'flagged') {
            setChatError(payload.detail);
          }
        } catch {}
      };
      return () => {
        ws.close();
        wsRef.current = null;
      };
    }
  }, [booking, backendOnline]);

  if (!booking) return null;

  const sendMessage = async (e) => {
    e.preventDefault();
    setChatError('');

    const safety = checkChatMessageSafety(draft, isConfirmedOrLater);
    if (!safety.ok) {
      setChatError(safety.reason);
      if (safety.flagged && backendOnline) {
        // Also let backend record the flag if user sent it
        try {
          await apiFetch(`/chat/${booking.id}/messages`, {
            method: 'POST',
            body: JSON.stringify({ content: draft.trim() }),
          });
        } catch (err) {
          setChatError(err.message);
        }
      }
      return;
    }

    const content = draft.trim();
    setDraft('');

    if (backendOnline) {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ content }));
      } else {
        try {
          const msg = await apiFetch(`/chat/${booking.id}/messages`, {
            method: 'POST',
            body: JSON.stringify({ content }),
          });
          setMessages((prev) => [...prev, msg]);
        } catch (err) {
          setChatError(err.message);
        }
      }
    } else {
      const msg = {
        id: Date.now(),
        sender_id: user?.id || 1,
        sender_name: user?.full_name || 'You',
        content,
        created_at: new Date().toISOString(),
      };
      const next = [...messages, msg];
      setMessages(next);
      localStorage.setItem(`meetzy_mock_chat_${booking.id}`, JSON.stringify(next));
    }
  };

  const handleChatKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (event.isComposing || event.nativeEvent?.isComposing || event.keyCode === 229) {
        return;
      }
      event.currentTarget.form?.requestSubmit();
    }
  };

  const triggerPanicButton = async () => {
    setPanicStatus('Sending live safety alert to your emergency contact and Meetzy Trust & Safety...');
    const sendPanic = async (coords) => {
      const locationText = coords
        ? `Lat ${coords.latitude.toFixed(5)}, Lng ${coords.longitude.toFixed(5)}`
        : booking.meeting_place;
      if (backendOnline) {
        try {
          const res = await apiFetch('/safety/panic', {
            method: 'POST',
            body: JSON.stringify({
              booking_id: booking.id,
              location_text: locationText,
              latitude: coords?.latitude || null,
              longitude: coords?.longitude || null,
            }),
          });
          setPanicStatus(res.message || 'Emergency SMS dispatched & Admin alerted.');
          onBookingUpdated?.();
        } catch (err) {
          setPanicStatus(err.message || 'Could not dispatch alert.');
        }
      } else {
        setPanicStatus(
          `ALERT SENT: SMS with booking #${booking.id} (${booking.meeting_place}) & location (${locationText}) shared with emergency contact + Admin.`
        );
      }
    };

    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => sendPanic(pos.coords),
        () => sendPanic(null),
        { timeout: 3500 }
      );
    } else {
      sendPanic(null);
    }
  };

  const handleCheckinConfirm = async () => {
    if (backendOnline) {
      try {
        await apiFetch('/safety/checkin', {
          method: 'POST',
          body: JSON.stringify({ booking_id: booking.id, status: 'safe' }),
        });
      } catch {}
    }
    setCheckinDue(false);
    setCheckinStatus('15-minute check-in confirmed: Safe.');
    onBookingUpdated?.();
  };

  const handleCheckinTimeoutAlert = async () => {
    if (backendOnline) {
      try {
        const res = await apiFetch('/safety/checkin', {
          method: 'POST',
          body: JSON.stringify({ booking_id: booking.id, status: 'no_reply' }),
        });
        setCheckinStatus(res.message);
      } catch (err) {
        setCheckinStatus(err.message);
      }
    } else {
      setCheckinStatus('No check-in reply after 15 mins: Safety SMS sent to emergency contact & Admin notified!');
    }
    setCheckinDue(false);
    onBookingUpdated?.();
  };

  const handleEndEarlyCompanion = async () => {
    if (backendOnline) {
      try {
        const res = await apiFetch(`/bookings/${booking.id}/end-early`, { method: 'POST' });
        setActionMsg(res.message || 'Meeting ended safely with zero penalty.');
        onBookingUpdated?.();
      } catch (err) {
        setActionMsg(err.message);
      }
    } else {
      setActionMsg('Booking ended early by companion with zero penalty. Incident logged for review.');
    }
  };

  const handleFileDispute = async (e) => {
    e.preventDefault();
    if (!disputeReason.trim()) return;
    if (backendOnline) {
      try {
        await apiFetch('/disputes', {
          method: 'POST',
          body: JSON.stringify({ booking_id: booking.id, reason: disputeReason.trim() }),
        });
        setActionMsg('Dispute filed within 24h window. Escrow release is frozen pending admin review.');
        setShowDispute(false);
        onBookingUpdated?.();
      } catch (err) {
        setActionMsg(err.message);
      }
    } else {
      setActionMsg('Dispute logged! Escrow release paused pending admin review.');
      setShowDispute(false);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (backendOnline) {
      try {
        await apiFetch('/reviews', {
          method: 'POST',
          body: JSON.stringify({
            booking_id: booking.id,
            rating: Number(ratingVal),
            comment: ratingComment.trim() || 'Great platonic meetup!',
          }),
        });
        setActionMsg('Two-way review saved! Thank you.');
        onBookingUpdated?.();
      } catch (err) {
        setActionMsg(err.message);
      }
    } else {
      setActionMsg(`Rated ${ratingVal}★! Thank you for keeping Meetzy trustworthy.`);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose?.();
      }}
      style={{ width: 'min(720px, 95vw)' }}
    >
      <div className="p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
          <div>
            <h1 id={titleId} className="font-display font-extrabold text-xl sm:text-2xl m-0 flex items-center gap-2">
              <MessageCircle className="w-5 h-5" aria-hidden="true" />
              <span>
                Booking #{booking.id} · {booking.occasion}
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-[var(--muted)] m-0 mt-1">
              {booking.booking_date} at {booking.start_time} · {booking.meeting_place} ·{' '}
              <strong className="text-[var(--ink)]">{formatINR(booking.total_amount_inr)}</strong> ({booking.status})
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close workspace"
            className="w-10 h-10 rounded-full border border-[var(--line)] grid place-items-center cursor-pointer hover:bg-[var(--surface-alt)]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Live Safety Bar */}
        <div className="p-3.5 rounded-2xl bg-[var(--surface-alt)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-medium">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {isConfirmedOrLater
                ? 'Booking confirmed — meetup coordination active.'
                : 'Contact details (phone/social) are masked until booking is confirmed & paid.'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCheckinDue(true)}
              className="px-3 py-1.5 rounded-[12px] border border-[var(--line)] bg-[var(--surface)] text-xs font-semibold cursor-pointer"
            >
              15-min Check-in
            </button>
            <button
              type="button"
              onClick={triggerPanicButton}
              className="px-3.5 py-1.5 rounded-[12px] bg-[var(--danger)] text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <AlertOctagon className="w-3.5 h-3.5" aria-hidden="true" />
              I feel unsafe
            </button>
          </div>
        </div>

        {panicStatus && (
          <div role="alert" className="p-3 rounded-xl bg-[var(--danger-bg)] text-[var(--danger)] text-sm font-semibold flex items-start gap-2">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="m-0">{panicStatus}</p>
              <p className="m-0 mt-1 text-xs">If in immediate danger in India, call 112 right away.</p>
            </div>
          </div>
        )}

        {checkinDue && (
          <div role="alert" className="p-4 rounded-2xl bg-[var(--butter)] text-[var(--ink)] space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm">
              <BellRing className="w-4 h-4" aria-hidden="true" />
              <span>15-Minute Safety Check-In: Are you comfortable and safe?</span>
            </div>
            <p className="text-xs m-0">
              No reply within the check-in window automatically sends an SMS alert to your emergency contact and notifies admin.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCheckinConfirm}
                className="px-4 py-2 rounded-full bg-[var(--ink)] text-[var(--bg)] text-xs font-bold cursor-pointer"
              >
                Yes, I’m safe
              </button>
              <button
                type="button"
                onClick={handleCheckinTimeoutAlert}
                className="px-4 py-2 rounded-full border border-[var(--ink)] text-xs font-semibold cursor-pointer"
              >
                Simulate no-reply alert
              </button>
            </div>
          </div>
        )}

        {checkinStatus && (
          <div role="status" className="p-3 rounded-xl bg-[var(--mint)] text-[var(--ink)] text-xs font-semibold">
            {checkinStatus}
          </div>
        )}

        {/* Chat thread */}
        <div className="border border-[var(--line)] rounded-2xl bg-[var(--bg)] p-3.5 space-y-3">
          <div className="flex items-center justify-between text-xs text-[var(--muted)]">
            <span className="inline-flex items-center gap-1">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              In-app moderated chat ({wsConnected ? 'Live WebSocket' : 'Synced'})
            </span>
            <span>Platonic filter active</span>
          </div>

          <div className="h-52 overflow-y-auto space-y-2.5 pr-1">
            {messages.map((m) => {
              const isMine = m.sender_id === user?.id;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[82%] px-3.5 py-2.5 text-sm ${
                      isMine
                        ? 'bg-[var(--lilac)] text-[var(--ink)] bubble-tail-right'
                        : 'bg-[var(--surface)] border border-[var(--line)] bubble-tail-left'
                    }`}
                  >
                    <div className="text-[11px] font-bold text-[var(--muted)] mb-0.5">
                      {m.sender_name}
                    </div>
                    <div>{m.content}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {chatError && (
            <div role="alert" className="p-2.5 rounded-xl bg-[var(--danger-bg)] text-[var(--danger)] text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{chatError}</span>
            </div>
          )}

          <form onSubmit={sendMessage} className="flex items-end gap-2">
            <div className="flex-1">
              <label htmlFor="chat-msg-input" className="visually-hidden">
                Send a platonic message
              </label>
              <textarea
                id="chat-msg-input"
                ref={chatInputRef}
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleChatKeyDown}
                placeholder="Coordinate your public meetup time & spot..."
                className="min-h-[46px] resize-y"
              />
            </div>
            <button
              type="submit"
              className="btn-rose px-4 py-2.5 text-sm inline-flex items-center gap-1.5 cursor-pointer min-h-[46px]"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>Send</span>
            </button>
          </form>
        </div>

        {/* Companion early-exit & 24h Dispute & Two-way review */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {user?.role === 'companion' && ['paid', 'in_progress', 'confirmed'].includes(booking.status) && (
            <button
              type="button"
              onClick={handleEndEarlyCompanion}
              className="px-3.5 py-2 rounded-full border border-[var(--danger)] text-[var(--danger)] text-xs font-bold cursor-pointer"
            >
              End meeting safely (no penalty)
            </button>
          )}

          {['paid', 'in_progress', 'completed'].includes(booking.status) && (
            <button
              type="button"
              onClick={() => setShowDispute((v) => !v)}
              className="px-3.5 py-2 rounded-full border border-[var(--line)] text-xs font-semibold cursor-pointer"
            >
              File 24h Dispute (freeze escrow)
            </button>
          )}
        </div>

        {showDispute && (
          <form onSubmit={handleFileDispute} className="p-3.5 rounded-2xl bg-[var(--surface-alt)] space-y-2">
            <label htmlFor="dispute-reason" className="block text-xs font-bold">
              Describe what happened (within 24h before escrow releases)
            </label>
            <textarea
              id="dispute-reason"
              rows={2}
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              required
              placeholder="e.g., Companion did not arrive at public cafe or left early without cause..."
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-full bg-[var(--ink)] text-[var(--bg)] text-xs font-bold cursor-pointer"
            >
              Submit Dispute &amp; Pause Escrow
            </button>
          </form>
        )}

        {booking.status === 'completed' && (
          <form onSubmit={handleSubmitReview} className="p-3.5 rounded-2xl bg-[var(--surface-alt)] space-y-2.5">
            <div className="font-bold text-sm flex items-center gap-1.5">
              <Star className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>Leave a two-way rating</span>
            </div>
            <div className="flex items-center gap-3">
              <label htmlFor="rating-select" className="text-xs font-semibold">
                Rating
              </label>
              <select
                id="rating-select"
                value={ratingVal}
                onChange={(e) => setRatingVal(Number(e.target.value))}
                className="max-w-[140px]"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} Stars
                  </option>
                ))}
              </select>
            </div>
            <label htmlFor="rating-comment" className="visually-hidden">
              Review comment
            </label>
            <input
              id="rating-comment"
              type="text"
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value)}
              placeholder="How was the meetup? Punctual, respectful, friendly?"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-full bg-[var(--peach)] text-[var(--peach-ink)] text-xs font-bold cursor-pointer"
            >
              Submit Review
            </button>
          </form>
        )}

        {actionMsg && (
          <div role="status" className="p-3 rounded-xl bg-[var(--mint)] text-[var(--ink)] text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{actionMsg}</span>
          </div>
        )}
      </div>
    </dialog>
  );
}
