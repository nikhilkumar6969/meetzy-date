import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  Mail,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { apiFetch, setStoredToken } from '../lib/api';

export default function AuthPage() {
  const navigate = useNavigate();
  const { user, setUser, loginWithCredentials, refreshMe } = useAuth();
  const { preference, systemScheme, setSchemePreference } = useTheme();

  const [mode, setMode] = useState('login'); // 'login' | 'signup'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  // Signup fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+91');
  const [role, setRole] = useState('client');
  const [is18Plus, setIs18Plus] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);

  // Email OTP fields
  const [otpRequested, setOtpRequested] = useState(false);
  const [sandboxOtp, setSandboxOtp] = useState('');
  const [otpDelivery, setOtpDelivery] = useState('');
  const [emailOtpMode, setEmailOtpMode] = useState('sandbox');
  const [otpCode, setOtpCode] = useState('');
  const otpFormRef = useRef(null);

  useEffect(() => {
    apiFetch('/public/config')
      .then((cfg) => {
        if (cfg?.email_otp_mode) setEmailOtpMode(cfg.email_otp_mode);
      })
      .catch(() => {});
  }, []);

  // ID + Selfie verification fields
  const [docType, setDocType] = useState('DigiLocker Aadhaar');
  const [docRef, setDocRef] = useState('');
  const [idFile, setIdFile] = useState(null);
  const [selfieFile, setSelfieFile] = useState(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [appealReason, setAppealReason] = useState('');

  const pwdHintId = useId();
  const otpHintId = useId();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      const loggedIn = await loginWithCredentials(identifier.trim(), password);
      setStatusMsg(`Signed in as ${loggedIn.full_name}`);
      if (loggedIn.role === 'admin') navigate('/dashboard/admin');
      else if (loggedIn.role === 'companion') navigate('/dashboard/companion');
      else navigate('/dashboard/client');
    } catch (err) {
      setError(err.message || 'Invalid login credentials.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    if (!is18Plus) {
      setError('You must confirm you are 18 years or older to join Meetzy.');
      return;
    }
    if (!termsAccepted) {
      setError('Please accept the Terms of Service and DPDP Privacy Policy.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          role,
          is_18_plus: is18Plus,
          terms_accepted: termsAccepted,
        }),
      });
      setStoredToken(res.access_token);
      setUser(res.user);
      setStatusMsg('Account created! Next: verify your Email OTP and submit your Govt ID + selfie.');
    } catch (err) {
      setError(err.message || 'Could not register account.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestOtp = async () => {
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await apiFetch('/auth/send-email-otp', {
        method: 'POST',
        body: JSON.stringify({ email: user?.email || email }),
      });
      setOtpRequested(true);
      setOtpDelivery(res.delivery || '');
      setSandboxOtp(res.sandbox_otp || '');
      setStatusMsg(res.message || '6-digit verification code sent to your email.');
    } catch (err) {
      setError(err.message || 'Failed to send Email OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch('/auth/verify-email-otp', {
        method: 'POST',
        body: JSON.stringify({ email: user?.email || email, code: otpCode.trim() }),
      });
      setUser(res.user);
      setOtpRequested(false);
      setSandboxOtp('');
      setOtpCode('');
      setStatusMsg('Email verified! Now submit your Govt ID & selfie below.');
    } catch (err) {
      setError(err.message || 'Invalid or expired Email OTP code.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitIdVerification = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('document_type', docType);
      formData.append('document_ref', docRef.trim());
      if (idFile) formData.append('id_document', idFile);
      if (selfieFile) formData.append('selfie_image', selfieFile);

      const res = await apiFetch('/verifications/submit', {
        method: 'POST',
        body: formData,
      });
      await refreshMe();
      setStatusMsg(res.message || 'ID & selfie submitted! Pending admin review.');
    } catch (err) {
      setError(err.message || 'Could not submit ID verification.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-extrabold text-3xl sm:text-5xl m-0">
            Verify &amp; sign in
          </h1>
          <p className="text-[var(--muted)] mt-2 mb-0">
            18+ only · Email OTP + DigiLocker/Aadhaar ID check required before any booking.
          </p>
        </div>

        {/* 3-state appearance selector in account/settings surface */}
        <fieldset className="border border-[var(--line)] rounded-2xl px-3.5 py-2 bg-[var(--surface)]">
          <legend className="text-xs font-bold px-1 text-[var(--muted)]">Appearance</legend>
          <div className="flex items-center gap-1.5 text-xs">
            {[
              ['system', `System (${systemScheme})`],
              ['light', 'Light'],
              ['dark', 'Dark'],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                aria-pressed={preference === val}
                onClick={() => setSchemePreference(val)}
                className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer ${
                  preference === val
                    ? 'bg-[var(--ink)] text-[var(--bg)]'
                    : 'hover:bg-[var(--surface-alt)] text-[var(--muted)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-2xl bg-[var(--danger-bg)] text-[var(--danger)] font-semibold text-sm flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {statusMsg && (
        <div role="status" className="p-4 rounded-2xl bg-[var(--mint)] text-[var(--ink)] font-semibold text-sm flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      {user?.is_suspended && !user?.is_banned && (
        <section className="p-5 rounded-3xl bg-[var(--danger-bg)] border border-[var(--danger)] space-y-3">
          <h2 className="font-display font-bold text-lg m-0 text-[var(--danger)]">
            Account Suspended — Submit an Appeal
          </h2>
          <p className="text-xs text-[var(--muted)] m-0">
            Your account is temporarily suspended pending Trust &amp; Safety review. You may submit an explanation below for Admin consideration.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              try {
                const res = await apiFetch('/safety/appeal', {
                  method: 'POST',
                  body: JSON.stringify({ reason: appealReason }),
                });
                setStatusMsg(res.message);
                setAppealReason('');
              } catch (err) {
                setError(err.message);
              }
            }}
            className="space-y-2"
          >
            <label htmlFor="appeal-text" className="visually-hidden">Appeal reason</label>
            <textarea
              id="appeal-text"
              rows={2}
              minLength={10}
              value={appealReason}
              onChange={(e) => setAppealReason(e.target.value)}
              placeholder="Explain why your account should be reinstated..."
              required
            />
            <button
              type="submit"
              className="px-5 py-2 rounded-full bg-[var(--ink)] text-[var(--bg)] text-xs font-bold cursor-pointer"
            >
              Submit Suspension Appeal
            </button>
          </form>
        </section>
      )}

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        {/* Login / Signup Card */}
        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-6 sm:p-7 space-y-5">
          <div className="flex gap-2 p-1 rounded-[12px] bg-[var(--surface-alt)] border border-[var(--line)] w-fit">
            <button
              type="button"
              aria-pressed={mode === 'login'}
              onClick={() => setMode('login')}
              className={`px-4 py-2 rounded-[10px] text-sm font-bold cursor-pointer transition-colors ${
                mode === 'login' ? 'bg-[#241329] text-[#FFF8F0]' : 'text-[var(--muted)]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              aria-pressed={mode === 'signup'}
              onClick={() => setMode('signup')}
              className={`px-4 py-2 rounded-[10px] text-sm font-bold cursor-pointer transition-colors ${
                mode === 'signup' ? 'bg-[#241329] text-[#FFF8F0]' : 'text-[var(--muted)]'
              }`}
            >
              Create 18+ account
            </button>
          </div>

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="login-id" className="block text-sm font-semibold mb-1">
                  Email or Phone
                </label>
                <input
                  id="login-id"
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </div>

              <div>
                <label htmlFor="login-pwd" className="block text-sm font-semibold mb-1">
                  Password
                </label>
                <div className="relative flex items-center gap-2">
                  <input
                    id="login-pwd"
                    name="password"
                    type={showPwd ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    aria-pressed={showPwd}
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPwd((v) => !v)}
                    className="w-12 h-12 rounded-xl border border-[var(--line)] grid place-items-center cursor-pointer shrink-0"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="btn-rose w-full py-3 cursor-pointer min-h-[48px]"
              >
                {busy ? 'Signing in...' : 'Sign in'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignup} className="space-y-4">
              <fieldset className="space-y-2">
                <legend className="text-sm font-semibold">I want to join as</legend>
                <div className="flex gap-3">
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="radio"
                      name="role"
                      value="client"
                      checked={role === 'client'}
                      onChange={() => setRole('client')}
                    />
                    <span>Client (book companions)</span>
                  </label>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="radio"
                      name="role"
                      value="companion"
                      checked={role === 'companion'}
                      onChange={() => setRole('companion')}
                    />
                    <span>Companion (earn 85%)</span>
                  </label>
                </div>
              </fieldset>

              <div>
                <label htmlFor="su-name" className="block text-sm font-semibold mb-1">
                  Full legal name <span aria-hidden="true">*</span>
                </label>
                <input
                  id="su-name"
                  name="full_name"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label htmlFor="su-email" className="block text-sm font-semibold mb-1">
                  Email <span aria-hidden="true">*</span>
                </label>
                <input
                  id="su-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <label htmlFor="su-phone" className="block text-sm font-semibold mb-1">
                  Indian mobile number <span aria-hidden="true">*</span>
                </label>
                <input
                  id="su-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+919876543210"
                  required
                />
              </div>

              <div>
                <label htmlFor="su-pwd" className="block text-sm font-semibold mb-1">
                  Password <span aria-hidden="true">*</span>
                </label>
                <p id={pwdHintId} className="text-xs text-[var(--muted)] m-0 mb-1">
                  Minimum 8 characters.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    id="su-pwd"
                    name="password"
                    type={showPwd ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={8}
                    aria-describedby={pwdHintId}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    aria-pressed={showPwd}
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPwd((v) => !v)}
                    className="w-12 h-12 rounded-xl border border-[var(--line)] grid place-items-center cursor-pointer shrink-0"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <input
                  id="su-18"
                  name="is_18_plus"
                  type="checkbox"
                  checked={is18Plus}
                  onChange={(e) => setIs18Plus(e.target.checked)}
                  className="mt-1 w-5 h-5 shrink-0"
                  required
                />
                <label htmlFor="su-18" className="text-xs sm:text-sm text-[var(--muted)] cursor-pointer">
                  I confirm that I am <strong>18 years or older</strong> and agree that Meetzy is strictly a platonic companionship marketplace (not dating or escorting).
                </label>
              </div>

              <div className="flex items-start gap-2.5">
                <input
                  id="su-terms"
                  name="terms_accepted"
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-1 w-5 h-5 shrink-0"
                  required
                />
                <label htmlFor="su-terms" className="text-xs sm:text-sm text-[var(--muted)] cursor-pointer">
                  I agree to the{' '}
                  <Link to="/terms" className="underline font-semibold text-[var(--ink)]">
                    Terms of Service
                  </Link>{' '}
                  and{' '}
                  <Link to="/privacy" className="underline font-semibold text-[var(--ink)]">
                    DPDP Privacy Policy
                  </Link>
                  .
                </label>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="btn-rose w-full py-3 cursor-pointer min-h-[48px]"
              >
                {busy ? 'Creating account...' : 'Create 18+ Account'}
              </button>
            </form>
          )}
        </section>

        {/* Verification Pipeline: Phone OTP + ID & Selfie Upload */}
        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-6 sm:p-7 space-y-6">
          <div>
            <h2 className="font-display font-bold text-2xl m-0 flex items-center gap-2">
              <ShieldCheck className="w-6 h-6" aria-hidden="true" />
              <span>Mandatory 2-Step Verification</span>
            </h2>
            <p className="text-sm text-[var(--muted)] m-0 mt-1">
              {user
                ? `Signed in as ${user.full_name} · ID status: ${user.id_verification_status || (user.id_verified ? 'approved' : 'unsubmitted')}`
                : 'Sign in or create an account on the left to complete Email OTP and Govt ID + Selfie upload.'}
            </p>
          </div>

          {/* Step 1: Email OTP */}
          <div className="p-4 rounded-2xl bg-[var(--surface-alt)] border border-[var(--line)] space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="font-display font-bold text-base m-0 flex items-center gap-2">
                <Mail className="w-4 h-4" aria-hidden="true" />
                <span>
                  Step 1: Email OTP Verification ({emailOtpMode === 'live' ? 'Live SMTP' : 'SMTP Ready / Dev Sandbox'})
                </span>
              </h3>
              {user?.email_verified && (
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--mint)] text-xs font-bold inline-flex items-center gap-1">
                  <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Email Verified
                </span>
              )}
            </div>

            {user && !user.email_verified && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRequestOtp}
                  className="px-4 py-2 rounded-full bg-[var(--ink)] text-[var(--bg)] text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {otpRequested ? 'Resend Email OTP' : `Send Email OTP to ${user.email}`}
                </button>

                {otpDelivery === 'smtp' && otpRequested && (
                  <p className="text-xs font-semibold bg-[var(--mint)] px-3 py-2 rounded-xl m-0">
                    OTP email sent to <strong>{user.email}</strong>. Check your inbox (or Spam folder).
                  </p>
                )}

                {sandboxOtp && (
                  <div className="text-xs font-semibold bg-[var(--butter)] px-3 py-2 rounded-xl space-y-1">
                    <div>
                      Dev Sandbox Email OTP: <code className="font-mono">{sandboxOtp}</code>
                    </div>
                    <div className="text-[11px] font-normal text-[var(--muted)]">
                      To deliver real emails to inboxes, add <code>SMTP_USER</code> &amp; <code>SMTP_PASSWORD</code> (Gmail App Password) in <code>backend/.env</code>.
                    </div>
                  </div>
                )}

                {otpRequested && (
                  <form ref={otpFormRef} onSubmit={handleVerifyOtp} method="POST" className="space-y-2.5">
                    <label htmlFor="otp-input" className="block text-xs font-bold">
                      6-digit email verification code
                    </label>
                    <p id={otpHintId} className="text-xs text-[var(--muted)] m-0">
                      Enter the 6-digit code sent to {user.email}.
                    </p>
                    <input
                      id="otp-input"
                      name="otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="\d{6}"
                      maxLength={6}
                      aria-describedby={otpHintId}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      className="font-mono tracking-[0.35em]"
                      required
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 rounded-full bg-[#E85D8F] text-white text-xs font-bold cursor-pointer"
                    >
                      Verify Email OTP
                    </button>
                  </form>
                )}
              </>
            )}
          </div>

          {/* Step 2: Govt ID + Selfie */}
          <form onSubmit={handleSubmitIdVerification} className="p-4 rounded-2xl bg-[var(--surface-alt)] border border-[var(--line)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-base m-0 flex items-center gap-2">
                <FileCheck2 className="w-4 h-4" aria-hidden="true" />
                <span>Step 2: DigiLocker / Aadhaar + Selfie</span>
              </h3>
              {user?.id_verified && (
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--mint)] text-xs font-bold inline-flex items-center gap-1">
                  <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Admin Approved
                </span>
              )}
            </div>

            <div>
              <label htmlFor="id-type" className="block text-xs font-bold mb-1">
                Document method
              </label>
              <select
                id="id-type"
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                disabled={!user}
              >
                <option value="DigiLocker Aadhaar">DigiLocker Aadhaar</option>
                <option value="Masked Aadhaar (Last 4 digits)">Masked Aadhaar (Last 4 digits)</option>
                <option value="Passport / Driving Licence">Passport / Driving Licence</option>
              </select>
            </div>

            <div>
              <label htmlFor="id-ref" className="block text-xs font-bold mb-1">
                Document / DigiLocker Reference
              </label>
              <input
                id="id-ref"
                type="text"
                placeholder="e.g. DL-XXXX-9012 or Masked Aadhaar XXXX-XXXX-4821"
                value={docRef}
                onChange={(e) => setDocRef(e.target.value)}
                disabled={!user}
                required
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="id-upload" className="block text-xs font-bold mb-1">
                  Upload ID image
                </label>
                <input
                  id="id-upload"
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setIdFile(e.target.files?.[0] || null)}
                  disabled={!user}
                  className="text-xs py-2"
                />
              </div>
              <div>
                <label htmlFor="selfie-upload" className="block text-xs font-bold mb-1">
                  Upload live selfie
                </label>
                <input
                  id="selfie-upload"
                  type="file"
                  accept="image/*"
                  onChange={(e) => setSelfieFile(e.target.files?.[0] || null)}
                  disabled={!user}
                  className="text-xs py-2"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!user || busy}
              className="btn-rose px-5 py-2.5 text-sm cursor-pointer disabled:opacity-50"
            >
              Submit for Admin Review
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
