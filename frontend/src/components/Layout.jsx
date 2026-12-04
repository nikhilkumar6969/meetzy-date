import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Bell, Menu, Moon, ShieldCheck, Sun, X, Sparkles } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

export default function Layout() {
  const { resolvedScheme, toggleTheme } = useTheme();
  const { user, logout, backendOnline } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    if (!user || !backendOnline) {
      setNotifications([]);
      return;
    }
    apiFetch('/notifications')
      .then((list) => {
        if (Array.isArray(list)) setNotifications(list);
      })
      .catch(() => {});
  }, [user, backendOnline]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markAllRead = async () => {
    try {
      await apiFetch('/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {}
  };

  const dashboardPath =
    user?.role === 'admin'
      ? '/dashboard/admin'
      : user?.role === 'companion'
      ? '/dashboard/companion'
      : '/dashboard/client';

  const navLinkClass = ({ isActive }) =>
    `px-3.5 py-2 rounded-[12px] text-sm font-semibold transition-colors min-h-[40px] inline-flex items-center no-underline ${
      isActive
        ? 'bg-[#E85D8F] text-white shadow-sm'
        : 'text-[#FFF8F0] hover:text-[#F4A6B8] hover:bg-[#321A35]'
    }`;

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--ink)]">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      {/* Explicit Platonic 18+ positioning bar */}
      <div
        className="border-b border-[#321A35] bg-[#321A35] text-[#FFF8F0] text-xs sm:text-sm py-2 px-4 text-center font-medium"
        role="note"
      >
        <span className="inline-flex items-center gap-1.5 justify-center flex-wrap">
          <ShieldCheck className="w-4 h-4 shrink-0 text-[#D6AD72]" aria-hidden="true" />
          <span>
            <strong>18+ Platonic Companionship Only.</strong> Meetzy is not a dating, romantic, or escort service. Public places only.
          </span>
          {!backendOnline && (
            <span className="ml-2 px-2.5 py-0.5 rounded-full bg-[#D6AD72] text-[#241329] text-xs font-bold">
              Preview Mode
            </span>
          )}
        </span>
      </div>

      {/* NAVBAR: Midnight Plum #241329, Logo #F4A6B8, Links #FFF8F0, Active #E85D8F */}
      <header className="sticky top-0 z-40 border-b border-[#321A35] bg-[#241329] text-[#FFF8F0] shadow-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link
            to="/"
            className="font-display font-extrabold text-2xl flex items-center gap-2.5 no-underline shrink-0 text-[#F4A6B8] hover:text-[#FFF8F0] transition-colors"
          >
            <span
              className="w-8 h-8 rounded-[12px] bg-gradient-primary inline-grid place-items-center text-white text-sm font-extrabold shadow-sm"
              aria-hidden="true"
            >
              M
            </span>
            <span>Meetzy</span>
          </Link>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-1.5">
            <NavLink to="/browse" className={navLinkClass}>
              Explore Profiles
            </NavLink>
            <NavLink to="/how-it-works" className={navLinkClass}>
              How it works
            </NavLink>
            <a
              href="/#safety"
              className="px-3.5 py-2 rounded-[12px] text-sm font-semibold text-[#FFF8F0] hover:text-[#F4A6B8] hover:bg-[#321A35] transition-colors no-underline"
            >
              Safety
            </a>
            {user && (
              <NavLink to={dashboardPath} className={navLinkClass}>
                {user.role === 'admin'
                  ? 'Admin Console'
                  : user.role === 'companion'
                  ? 'Companion Hub'
                  : 'My Bookings'}
              </NavLink>
            )}
          </nav>

          <div className="flex items-center gap-2 relative">
            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-expanded={notifOpen}
                  aria-label={`Notifications (${unreadCount} unread)`}
                  className="w-11 h-11 rounded-[12px] border border-[#482849] bg-[#321A35] text-[#FFF8F0] grid place-items-center hover:border-[#E85D8F] cursor-pointer relative transition-colors"
                >
                  <Bell className="w-5 h-5" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#E85D8F] text-white text-[11px] font-extrabold grid place-items-center">
                      {unreadCount}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] shadow-2xl p-3.5 z-50 space-y-2">
                    <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
                      <span className="font-display font-bold text-sm">Notifications</span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllRead}
                          className="text-xs font-semibold text-[#E85D8F] underline cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    {notifications.length === 0 ? (
                      <p className="text-xs text-[var(--muted)] m-0 py-2">No notifications yet.</p>
                    ) : (
                      <ul className="space-y-1.5 list-none p-0 m-0 max-h-64 overflow-y-auto">
                        {notifications.slice(0, 8).map((n) => (
                          <li
                            key={n.id}
                            className={`p-2.5 rounded-xl text-xs transition-colors ${
                              n.is_read ? 'opacity-70' : 'bg-[var(--surface-alt)]'
                            }`}
                          >
                            <Link
                              to={n.link || '/'}
                              onClick={() => setNotifOpen(false)}
                              className="no-underline block"
                            >
                              <strong className="block text-[var(--ink)]">{n.title}</strong>
                              <span className="text-[var(--muted)]">{n.body}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-pressed={resolvedScheme === 'dark'}
              aria-label={
                resolvedScheme === 'dark' ? 'Switch to Warm Ivory light theme' : 'Switch to Midnight Plum dark theme'
              }
              className="w-11 h-11 rounded-[12px] border border-[#482849] bg-[#321A35] text-[#F4A6B8] grid place-items-center hover:border-[#E85D8F] hover:text-[#FFF8F0] cursor-pointer transition-colors"
            >
              {resolvedScheme === 'dark' ? (
                <Sun className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Moon className="w-5 h-5" aria-hidden="true" />
              )}
            </button>

            {user ? (
              <div className="hidden sm:flex items-center gap-2">
                <Link
                  to={dashboardPath}
                  className="px-3.5 py-2 rounded-[12px] border border-[#482849] bg-[#321A35] text-[#FFF8F0] text-sm font-semibold inline-flex items-center gap-2 no-underline hover:border-[#E85D8F] min-h-[44px] transition-colors"
                >
                  <span
                    className="w-6 h-6 rounded-lg bg-[#E85D8F] text-white text-xs font-bold grid place-items-center"
                    aria-hidden="true"
                  >
                    {user.full_name?.[0] || 'U'}
                  </span>
                  <span className="max-w-[120px] truncate">{user.full_name}</span>
                  {user.id_verified ? (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#D6AD72] text-[#241329] font-bold">
                      Verified
                    </span>
                  ) : (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#FCE8EE] text-[#241329] font-bold">
                      ID Pending
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="px-3 py-2 rounded-[12px] text-sm font-medium text-[#F4A6B8] hover:text-[#FFF8F0] hover:bg-[#321A35] cursor-pointer min-h-[44px] transition-colors"
                >
                  Log out
                </button>
              </div>
            ) : (
              <Link
                to="/auth"
                className="btn-rose hidden sm:inline-flex items-center gap-1.5 px-5 py-2.5 text-sm no-underline min-h-[44px]"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                Sign up / Log in
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              className="md:hidden w-11 h-11 rounded-[12px] border border-[#482849] bg-[#321A35] text-[#FFF8F0] grid place-items-center cursor-pointer"
            >
              {mobileOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            id="mobile-nav"
            aria-label="Mobile"
            className="md:hidden border-t border-[#482849] bg-[#241329] px-4 py-4 flex flex-col gap-2"
          >
            <NavLink
              to="/browse"
              onClick={() => setMobileOpen(false)}
              className="px-4 py-3 rounded-[12px] font-semibold text-[#FFF8F0] hover:bg-[#321A35] no-underline"
            >
              Explore Profiles
            </NavLink>
            <NavLink
              to="/how-it-works"
              onClick={() => setMobileOpen(false)}
              className="px-4 py-3 rounded-[12px] font-semibold text-[#FFF8F0] hover:bg-[#321A35] no-underline"
            >
              How it works
            </NavLink>
            <a
              href="/#safety"
              onClick={() => setMobileOpen(false)}
              className="px-4 py-3 rounded-[12px] font-semibold text-[#FFF8F0] hover:bg-[#321A35] no-underline"
            >
              Safety &amp; conduct
            </a>
            {user ? (
              <>
                <NavLink
                  to={dashboardPath}
                  onClick={() => setMobileOpen(false)}
                  className="px-4 py-3 rounded-[12px] font-bold bg-[#E85D8F] text-white no-underline"
                >
                  Open Dashboard ({user.role})
                </NavLink>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                  }}
                  className="px-4 py-3 rounded-[12px] text-left font-medium text-[#F4A6B8]"
                >
                  Log out
                </button>
              </>
            ) : (
              <NavLink
                to="/auth"
                onClick={() => setMobileOpen(false)}
                className="btn-rose px-4 py-3 text-center no-underline"
              >
                Sign up / Log in
              </NavLink>
            )}
          </nav>
        )}
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>

      {/* FOOTER: Background #241329, Headings #FFF8F0, Links #F4A6B8, Hover #E85D8F */}
      <footer className="bg-[#241329] text-[#FFF8F0] mt-16 border-t border-[#321A35]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid gap-8 md:grid-cols-3 text-sm">
          <div>
            <div className="font-display font-extrabold text-xl flex items-center gap-2.5 mb-3 text-[#F4A6B8]">
              <span
                className="w-7 h-7 rounded-[10px] bg-gradient-primary inline-grid place-items-center text-white text-xs font-extrabold"
                aria-hidden="true"
              >
                M
              </span>
              Meetzy
            </div>
            <p className="text-[#C9B0BE] m-0 leading-relaxed">
              Jagdalpur’s trusted platonic companionship marketplace. Pay per booking — no membership fees. Funds held safely in escrow and released after meeting completion.
            </p>
          </div>
          <div>
            <h2 className="font-display font-bold text-base text-[#FFF8F0] mb-3">Explore</h2>
            <ul className="space-y-2 list-none p-0 m-0">
              <li>
                <Link to="/browse" className="text-[#F4A6B8] hover:text-[#E85D8F] no-underline transition-colors">
                  Explore Jagdalpur companions
                </Link>
              </li>
              <li>
                <Link to="/auth" className="text-[#F4A6B8] hover:text-[#E85D8F] no-underline transition-colors">
                  Verify 18+ ID &amp; sign up
                </Link>
              </li>
              <li>
                <Link to="/dashboard/client" className="text-[#F4A6B8] hover:text-[#E85D8F] no-underline transition-colors">
                  Client bookings &amp; receipts
                </Link>
              </li>
              <li>
                <Link to="/dashboard/companion" className="text-[#F4A6B8] hover:text-[#E85D8F] no-underline transition-colors">
                  Become a companion (keep 85%)
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="text-[#F4A6B8] hover:text-[#E85D8F] no-underline transition-colors">
                  How Meetzy works
                </Link>
              </li>
              <li>
                <Link to="/terms" className="text-[#F4A6B8] hover:text-[#E85D8F] no-underline transition-colors">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="text-[#F4A6B8] hover:text-[#E85D8F] no-underline transition-colors">
                  DPDP Privacy Policy
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h2 className="font-display font-bold text-base text-[#FFF8F0] mb-3">18+ Safety &amp; Helpline</h2>
            <p className="text-[#C9B0BE] m-0">
              You must be 18 or older to use Meetzy. Strictly platonic companionship in public venues only. Never romantic, sexual, or an escort service.
            </p>
            <p className="text-[#D6AD72] font-bold mt-3 m-0">
              Emergency in India: Dial 112 (Police/Emergency) or 1091 (Women’s Helpline).
            </p>
          </div>
        </div>
        <div className="border-t border-[#321A35] py-4 px-4 text-center text-xs text-[#A88A9B]">
          © 2026 Meetzy Jagdalpur. All rights reserved. Platform fee 15% · Companion keeps 85%.
        </div>
      </footer>
    </div>
  );
}
