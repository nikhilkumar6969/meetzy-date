import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  Ban,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Gavel,
  IndianRupee,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, fetchAuthorizedBlobUrl } from '../lib/api';
import { formatINR } from '../lib/safety';
import { JAGDALPUR_AREAS, LANGUAGES, OCCASIONS } from '../data/mockData';

export default function AdminDashboard() {
  const { user, backendOnline } = useAuth();
  const previewDialogRef = useRef(null);
  const addDialogRef = useRef(null);
  const removeDialogRef = useRef(null);
  const previewTitleId = useId();
  const addTitleId = useId();
  const removeTitleId = useId();
  const [previewFile, setPreviewFile] = useState({ title: '', url: '' });
  const [memberSearch, setMemberSearch] = useState('');
  const [memberRoleFilter, setMemberRoleFilter] = useState('all');
  const [companionToRemove, setCompanionToRemove] = useState(null);
  const [companionBusy, setCompanionBusy] = useState(false);
  const [companionFormError, setCompanionFormError] = useState('');
  const [newCompanion, setNewCompanion] = useState({
    full_name: '',
    display_name: '',
    email: '',
    phone: '+91',
    password: '',
    age: 23,
    area: JAGDALPUR_AREAS[0] || 'Dalpat Sagar',
    hourly_rate_inr: 350,
    bio: 'Verified 18+ platonic companion in Jagdalpur for chai, cinema, and public walks.',
    occasions: ['Coffee & chat', 'City walk'],
    languages: ['Hindi', 'English'],
    auto_verify_id: true,
    add_starter_slot: true,
  });

  const [overview, setOverview] = useState({
    analytics: {
      total_gmv_inr: 0,
      platform_revenue_inr: 0,
      companion_payouts_inr: 0,
      escrow_held_inr: 0,
      total_bookings: 0,
      total_members: 0,
      total_companions: 0,
      pending_verifications: 0,
      open_reports: 0,
      open_disputes: 0,
    },
    verifications: [],
    reports: [],
    disputes: [],
    appeals: [],
    payouts: [],
    members: [],
    companions: [],
  });
  const [toast, setToast] = useState('');

  const loadAdminData = async () => {
    if (!backendOnline || user?.role !== 'admin') return;
    try {
      const data = await apiFetch('/admin/overview');
      setOverview(data);
    } catch {}
  };

  useEffect(() => {
    loadAdminData();
  }, [user, backendOnline]);

  const handleOpenPrivateFile = async (verId, kind, label) => {
    try {
      const blobUrl = await fetchAuthorizedBlobUrl(`/admin/verifications/${verId}/file/${kind}`);
      setPreviewFile({ title: label, url: blobUrl });
      previewDialogRef.current?.showModal();
    } catch (err) {
      setToast(err.message || 'Could not load private verification file.');
    }
  };

  const closePreview = () => {
    if (previewFile.url) URL.revokeObjectURL(previewFile.url);
    setPreviewFile({ title: '', url: '' });
    if (previewDialogRef.current) {
      previewDialogRef.current.returnValue = '';
      if (previewDialogRef.current.open) previewDialogRef.current.close();
    }
  };

  const handleVerifyDecision = async (verId, decision) => {
    try {
      const res = await apiFetch(`/admin/verifications/${verId}`, {
        method: 'POST',
        body: JSON.stringify({ status: decision, notes: `Reviewed by ${user.full_name}` }),
      });
      setToast(res.message || `Verification ${decision}`);
      loadAdminData();
    } catch (err) {
      setToast(err.message);
    }
  };

  const handleReportAction = async (reportId, action) => {
    try {
      const res = await apiFetch(`/admin/reports/${reportId}`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setToast(res.message || `Report action: ${action}`);
      loadAdminData();
    } catch (err) {
      setToast(err.message);
    }
  };

  const handleResolveDispute = async (disputeId, resolution) => {
    try {
      const res = await apiFetch(`/admin/disputes/${disputeId}`, {
        method: 'POST',
        body: JSON.stringify({ resolution }),
      });
      setToast(res.message || `Dispute resolved: ${resolution}`);
      loadAdminData();
    } catch (err) {
      setToast(err.message);
    }
  };

  const handleAppealDecision = async (appealId, decision) => {
    try {
      const res = await apiFetch(`/admin/appeals/${appealId}`, {
        method: 'POST',
        body: JSON.stringify({ decision, notes: `Reviewed by ${user.full_name}` }),
      });
      setToast(res.message || `Appeal ${decision}`);
      loadAdminData();
    } catch (err) {
      setToast(err.message);
    }
  };

  const handleMemberAction = async (memberId, action) => {
    try {
      const res = await apiFetch(`/admin/members/${memberId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action, notes: `Maintenance by ${user.email}` }),
      });
      setToast(res.message || `Member updated (${action})`);
      loadAdminData();
    } catch (err) {
      setToast(err.message);
    }
  };

  const openAddCompanionDialog = () => {
    setCompanionFormError('');
    addDialogRef.current?.showModal();
  };

  const closeAddCompanionDialog = () => {
    if (addDialogRef.current?.open) addDialogRef.current.close();
    setCompanionFormError('');
  };

  const toggleCompanionListValue = (field, item) => {
    setNewCompanion((prev) => {
      const curr = prev[field] || [];
      const exists = curr.includes(item);
      if (exists && curr.length <= 1) return prev;
      return {
        ...prev,
        [field]: exists ? curr.filter((x) => x !== item) : [...curr, item],
      };
    });
  };

  const handleAddCompanion = async (e) => {
    e.preventDefault();
    setCompanionFormError('');
    setCompanionBusy(true);
    try {
      const payload = {
        ...newCompanion,
        age: Number(newCompanion.age),
        hourly_rate_inr: Number(newCompanion.hourly_rate_inr),
      };
      const res = await apiFetch('/admin/companions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setToast(res.message || 'Companion added.');
      setNewCompanion({
        full_name: '',
        display_name: '',
        email: '',
        phone: '+91',
        password: '',
        age: 23,
        area: JAGDALPUR_AREAS[0] || 'Dalpat Sagar',
        hourly_rate_inr: 350,
        bio: 'Verified 18+ platonic companion in Jagdalpur for chai, cinema, and public walks.',
        occasions: ['Coffee & chat', 'City walk'],
        languages: ['Hindi', 'English'],
        auto_verify_id: true,
        add_starter_slot: true,
      });
      closeAddCompanionDialog();
      loadAdminData();
    } catch (err) {
      setCompanionFormError(err.message || 'Could not add companion.');
    } finally {
      setCompanionBusy(false);
    }
  };

  const handleToggleCompanionStatus = async (comp) => {
    try {
      const res = await apiFetch(`/admin/companions/${comp.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !comp.is_active }),
      });
      setToast(res.message || 'Companion visibility updated.');
      loadAdminData();
    } catch (err) {
      setToast(err.message || 'Could not update companion visibility.');
    }
  };

  const openRemoveCompanionDialog = (comp) => {
    setCompanionToRemove(comp);
    removeDialogRef.current?.showModal();
  };

  const closeRemoveCompanionDialog = () => {
    if (removeDialogRef.current?.open) removeDialogRef.current.close();
    setCompanionToRemove(null);
  };

  const handleConfirmRemoveCompanion = async () => {
    if (!companionToRemove) return;
    setCompanionBusy(true);
    try {
      const res = await apiFetch(`/admin/companions/${companionToRemove.id}`, {
        method: 'DELETE',
      });
      setToast(res.message || 'Companion removed.');
      closeRemoveCompanionDialog();
      loadAdminData();
    } catch (err) {
      setToast(err.message || 'Could not remove companion.');
      closeRemoveCompanionDialog();
    } finally {
      setCompanionBusy(false);
    }
  };

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display font-extrabold text-3xl">Admin Trust &amp; Safety Console</h1>
        <p className="text-[var(--muted)]">
          Sign in with an Admin account to manage members, approve 18+ IDs, handle safety alerts, resolve disputes, and track 15% revenue.
        </p>
        <Link
          to="/auth"
          className="px-6 py-3 rounded-full bg-[var(--ink)] text-[var(--bg)] font-bold no-underline inline-block"
        >
          Go to Admin Login
        </Link>
      </div>
    );
  }

  const a = overview.analytics;
  const filteredMembers = (overview.members || []).filter((m) => {
    if (memberRoleFilter !== 'all' && m.role !== memberRoleFilter) return false;
    if (memberSearch.trim()) {
      const needle = memberSearch.toLowerCase();
      if (!`${m.full_name} ${m.email} ${m.phone}`.toLowerCase().includes(needle)) return false;
    }
    return true;
  });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl m-0">
          Trust, Safety &amp; Member Operations
        </h1>
        <p className="text-[var(--muted)] m-0 mt-1">
          Approve 18+ IDs, maintain member accounts, resolve 24h disputes, and audit Razorpay escrow payouts.
        </p>
      </div>

      {toast && (
        <div role="status" className="p-3.5 rounded-2xl bg-[var(--mint)] text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}

      {/* Analytics cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Revenue and safety metrics">
        <div className="bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-5 shadow-xs">
          <div className="text-xs text-[var(--muted)] font-semibold">Gross Booking Volume</div>
          <div className="font-display font-extrabold text-2xl mt-1 text-[var(--ink)]">{formatINR(a.total_gmv_inr)}</div>
          <div className="text-xs text-[var(--muted)] mt-1">{a.total_bookings} bookings · {a.total_members} members</div>
        </div>
        <div className="bg-gradient-primary text-white rounded-2xl p-5 shadow-sm">
          <div className="text-xs font-semibold opacity-90">Platform Fee Revenue (15%)</div>
          <div className="font-display font-extrabold text-2xl mt-1">{formatINR(a.platform_revenue_inr)}</div>
          <div className="text-xs mt-1 opacity-90">85% paid: {formatINR(a.companion_payouts_inr)}</div>
        </div>
        <div className="bg-[#D6AD72] text-[#241329] rounded-2xl p-5 shadow-xs">
          <div className="text-xs font-semibold">Escrow Currently Held</div>
          <div className="font-display font-extrabold text-2xl mt-1">{formatINR(a.escrow_held_inr)}</div>
          <div className="text-xs mt-1">Pending IDs: {a.pending_verifications}</div>
        </div>
        <div className="bg-gradient-premium text-[#FFF8F0] rounded-2xl p-5 shadow-sm">
          <div className="text-xs font-semibold text-[#F4A6B8]">Active Safety Queue</div>
          <div className="font-display font-extrabold text-2xl mt-1">
            {a.open_reports + a.open_disputes}
          </div>
          <div className="text-xs mt-1 text-[#F4A6B8]">
            {a.open_reports} reports · {a.open_disputes} disputes
          </div>
        </div>
      </section>

      {/* Companion Roster Management (Add / Publish-Hide / Remove) */}
      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-xl m-0 flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-[#E85D8F]" aria-hidden="true" />
              <span>Companion Roster Management ({(overview.companions || []).length})</span>
            </h2>
            <p className="text-xs text-[var(--muted)] m-0 mt-1">
              Add verified 18+ Jagdalpur companions directly, pause/publish listings on Browse, or safely remove profiles.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddCompanionDialog}
            className="px-5 py-2.5 rounded-xl bg-[#E85D8F] hover:bg-[#CF4779] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            <span>Add Companion</span>
          </button>
        </div>

        {(overview.companions || []).length === 0 ? (
          <div className="p-6 rounded-2xl bg-[var(--bg)] border border-dashed border-[var(--line)] text-center space-y-2">
            <p className="text-sm font-semibold m-0">No Jagdalpur companions added yet.</p>
            <p className="text-xs text-[var(--muted)] m-0">
              Click <strong>Add Companion</strong> above to onboard your first 18+ companion, or approve someone who registers on /auth.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <caption className="visually-hidden">Managed Jagdalpur companions</caption>
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                  <th scope="col" className="py-2.5 pr-3">Companion</th>
                  <th scope="col" className="py-2.5 px-3">Jagdalpur Area &amp; Age</th>
                  <th scope="col" className="py-2.5 px-3">Rate / Slots</th>
                  <th scope="col" className="py-2.5 px-3">Visibility</th>
                  <th scope="col" className="py-2.5 pl-3">Companion Controls</th>
                </tr>
              </thead>
              <tbody>
                {(overview.companions || []).map((c) => (
                  <tr key={c.id} className="border-b border-[var(--line)] last:border-b-0">
                    <th scope="row" className="py-3 pr-3 font-semibold">
                      <div className="flex items-center gap-2">
                        <span>{c.display_name}</span>
                        {c.booking_count > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-[var(--bg)] border border-[var(--line)] text-[10px] font-normal">
                            {c.booking_count} bookings
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-normal text-[var(--muted)]">
                        {c.full_name} · {c.email}
                      </div>
                    </th>
                    <td className="py-3 px-3">
                      <div className="font-semibold">{c.area}, Jagdalpur</div>
                      <div className="text-[11px] text-[var(--muted)]">{c.age} yrs · {(c.occasions || []).slice(0, 2).join(', ')}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold">{formatINR(c.hourly_rate_inr)}/hr</div>
                      <div className="text-[11px] text-[var(--muted)]">{c.open_slots} open slots</div>
                    </td>
                    <td className="py-3 px-3">
                      {c.live_on_browse ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--mint)] font-bold">Live on Browse</span>
                      ) : !c.is_active ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--bg)] border border-[var(--line)] text-[var(--muted)] font-bold">
                          Hidden
                        </span>
                      ) : c.is_banned || c.is_suspended ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--danger-bg)] text-[var(--danger)] font-bold">
                          Suspended / Banned
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--butter)] font-bold">
                          Pending 18+ ID
                        </span>
                      )}
                    </td>
                    <td className="py-3 pl-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleCompanionStatus(c)}
                          className="px-2.5 py-1 rounded-full border border-[var(--line)] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          {c.is_active ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                              Hide Listing
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              Publish Listing
                            </>
                          )}
                        </button>
                        {c.live_on_browse && (
                          <Link
                            to={`/companions/${c.id}`}
                            className="px-2.5 py-1 rounded-full bg-[var(--bg)] border border-[var(--line)] font-semibold no-underline text-current"
                          >
                            View
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => openRemoveCompanionDialog(c)}
                          className="px-2.5 py-1 rounded-full bg-[var(--danger)] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Members Directory & Maintenance */}
      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display font-bold text-xl m-0 flex items-center gap-2">
            <Users className="w-5 h-5" aria-hidden="true" />
            <span>Member Maintenance Directory ({filteredMembers.length})</span>
          </h2>
          <div className="flex flex-wrap gap-2 items-center">
            <label htmlFor="adm-mem-search" className="visually-hidden">
              Search members
            </label>
            <input
              id="adm-mem-search"
              type="search"
              placeholder="Search name, email, phone..."
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              className="max-w-[240px] min-h-[42px]"
            />
            <label htmlFor="adm-mem-role" className="visually-hidden">
              Filter role
            </label>
            <select
              id="adm-mem-role"
              value={memberRoleFilter}
              onChange={(e) => setMemberRoleFilter(e.target.value)}
              className="max-w-[150px] min-h-[42px]"
            >
              <option value="all">All roles</option>
              <option value="client">Clients</option>
              <option value="companion">Companions</option>
              <option value="admin">Admins</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <caption className="visually-hidden">Registered members and moderation controls</caption>
            <thead>
              <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                <th scope="col" className="py-2.5 pr-3">Member</th>
                <th scope="col" className="py-2.5 px-3">Role</th>
                <th scope="col" className="py-2.5 px-3">Verification</th>
                <th scope="col" className="py-2.5 px-3">Flags / Status</th>
                <th scope="col" className="py-2.5 pl-3">Maintenance Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredMembers.map((m) => (
                <tr key={m.id} className="border-b border-[var(--line)] last:border-b-0">
                  <th scope="row" className="py-3 pr-3 font-semibold">
                    <div>{m.full_name}</div>
                    <div className="text-[11px] font-normal text-[var(--muted)]">
                      {m.email} · {m.phone}
                    </div>
                  </th>
                  <td className="py-3 px-3 uppercase font-bold">{m.role}</td>
                  <td className="py-3 px-3">
                    {m.id_verified ? (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--mint)] font-bold">ID Verified</span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--butter)] font-bold">
                        {m.id_verification_status}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    {m.is_banned ? (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--danger-bg)] text-[var(--danger)] font-bold">
                        BANNED
                      </span>
                    ) : m.is_suspended ? (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--butter)] font-bold">
                        SUSPENDED ({m.offense_count})
                      </span>
                    ) : (
                      <span className="text-[var(--muted)]">Active ({m.offense_count} flags)</span>
                    )}
                  </td>
                  <td className="py-3 pl-3">
                    <div className="flex flex-wrap gap-1.5">
                      {!m.id_verified && (
                        <button
                          type="button"
                          onClick={() => handleMemberAction(m.id, 'verify_id')}
                          className="px-2.5 py-1 rounded-full bg-[var(--mint)] font-bold cursor-pointer"
                        >
                          Verify ID
                        </button>
                      )}
                      {m.id_verified && m.role !== 'admin' && (
                        <button
                          type="button"
                          onClick={() => handleMemberAction(m.id, 'reject_id')}
                          className="px-2.5 py-1 rounded-full border border-[var(--line)] font-semibold cursor-pointer"
                        >
                          Revoke ID
                        </button>
                      )}
                      {m.role !== 'admin' && !m.is_suspended && !m.is_banned && (
                        <button
                          type="button"
                          onClick={() => handleMemberAction(m.id, 'suspend')}
                          className="px-2.5 py-1 rounded-full bg-[var(--butter)] font-bold cursor-pointer"
                        >
                          Suspend
                        </button>
                      )}
                      {m.is_suspended && !m.is_banned && (
                        <button
                          type="button"
                          onClick={() => handleMemberAction(m.id, 'unsuspend')}
                          className="px-2.5 py-1 rounded-full border border-[var(--line)] font-semibold cursor-pointer"
                        >
                          Unsuspend
                        </button>
                      )}
                      {m.role !== 'admin' && !m.is_banned && (
                        <button
                          type="button"
                          onClick={() => handleMemberAction(m.id, 'ban')}
                          className="px-2.5 py-1 rounded-full bg-[var(--danger)] text-white font-bold cursor-pointer"
                        >
                          Ban
                        </button>
                      )}
                      {m.is_banned && (
                        <button
                          type="button"
                          onClick={() => handleMemberAction(m.id, 'unban')}
                          className="px-2.5 py-1 rounded-full border border-[var(--line)] font-semibold cursor-pointer"
                        >
                          Unban
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        {/* ID Verification Queue */}
        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-6 space-y-4">
          <h2 className="font-display font-bold text-xl m-0 flex items-center gap-2">
            <BadgeCheck className="w-5 h-5" aria-hidden="true" />
            <span>ID Verification Queue ({overview.verifications.length})</span>
          </h2>
          {overview.verifications.length === 0 ? (
            <p className="text-sm text-[var(--muted)] m-0">All submitted IDs have been reviewed.</p>
          ) : (
            <div className="space-y-3">
              {overview.verifications.map((v) => (
                <div key={v.id} className="p-4 rounded-2xl bg-[var(--bg)] border border-[var(--line)] space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold">{v.user_name} ({v.user_role})</div>
                      <div className="text-xs text-[var(--muted)]">
                        {v.document_type} · Ref: <code className="font-mono">{v.document_ref}</code>
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--butter)] text-xs font-bold uppercase">
                      {v.status}
                    </span>
                  </div>
                  {(v.has_id_file || v.has_selfie_file) && (
                    <div className="text-xs flex flex-wrap gap-2">
                      {v.has_id_file && (
                        <button
                          type="button"
                          onClick={() => handleOpenPrivateFile(v.id, 'id', `${v.user_name} — Govt ID`)}
                          className="px-3 py-1 rounded-full border border-[var(--line)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          Inspect Private ID
                        </button>
                      )}
                      {v.has_selfie_file && (
                        <button
                          type="button"
                          onClick={() => handleOpenPrivateFile(v.id, 'selfie', `${v.user_name} — Selfie`)}
                          className="px-3 py-1 rounded-full border border-[var(--line)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          Inspect Selfie
                        </button>
                      )}
                    </div>
                  )}
                  {v.status === 'pending' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleVerifyDecision(v.id, 'approved')}
                        className="px-4 py-1.5 rounded-full bg-[var(--mint)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Approve 18+ ID
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVerifyDecision(v.id, 'rejected')}
                        className="px-4 py-1.5 rounded-full border border-[var(--danger)] text-[var(--danger)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Reports & Chat Flag Queue */}
        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-6 space-y-4">
          <h2 className="font-display font-bold text-xl m-0 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            <span>Safety Alerts, Chat Flags &amp; Bans ({overview.reports.length})</span>
          </h2>
          {overview.reports.length === 0 ? (
            <p className="text-sm text-[var(--muted)] m-0">No safety incidents or chat flags logged.</p>
          ) : (
            <div className="space-y-3">
              {overview.reports.map((r) => (
                <div key={r.id} className="p-4 rounded-2xl bg-[var(--bg)] border border-[var(--line)] space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm">
                        {r.category} · Target: {r.reported_user_name}
                      </div>
                      <div className="text-xs text-[var(--muted)] mt-0.5">{r.details}</div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--danger-bg)] text-[var(--danger)] text-xs font-bold uppercase">
                      {r.status}
                    </span>
                  </div>
                  {r.status === 'open' && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleReportAction(r.id, 'ban')}
                        className="px-3.5 py-1.5 rounded-full bg-[var(--danger)] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                        Ban User
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReportAction(r.id, 'unsuspend_dismiss')}
                        className="px-3.5 py-1.5 rounded-full border border-[var(--line)] text-xs font-semibold cursor-pointer"
                      >
                        Dismiss &amp; Un-suspend
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Disputes */}
        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-6 space-y-4">
          <h2 className="font-display font-bold text-xl m-0 flex items-center gap-2">
            <Gavel className="w-5 h-5" aria-hidden="true" />
            <span>24h Escrow Disputes ({overview.disputes.length})</span>
          </h2>
          {overview.disputes.length === 0 ? (
            <p className="text-sm text-[var(--muted)] m-0">No active escrow disputes.</p>
          ) : (
            <div className="space-y-3">
              {overview.disputes.map((d) => (
                <div key={d.id} className="p-4 rounded-2xl bg-[var(--bg)] border border-[var(--line)] space-y-2.5">
                  <div className="flex justify-between gap-2">
                    <div className="font-bold text-sm">
                      Booking #{d.booking_id} · {formatINR(d.amount_inr)}
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--butter)] text-xs font-bold uppercase">
                      {d.status}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--muted)] m-0">{d.reason}</p>
                  {d.status === 'open' && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleResolveDispute(d.id, 'refund_client')}
                        className="px-3.5 py-1.5 rounded-full border border-[var(--line)] text-xs font-bold cursor-pointer"
                      >
                        Refund Client
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveDispute(d.id, 'release_companion')}
                        className="px-3.5 py-1.5 rounded-full bg-[var(--mint)] text-xs font-bold cursor-pointer"
                      >
                        Release Escrow to Companion
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Payouts ledger */}
        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-6 space-y-4">
          <h2 className="font-display font-bold text-xl m-0 flex items-center gap-2">
            <IndianRupee className="w-5 h-5" aria-hidden="true" />
            <span>Escrow &amp; Payouts Ledger</span>
          </h2>
          {overview.payouts.length === 0 ? (
            <p className="text-sm text-[var(--muted)] m-0">No escrow records yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <caption className="visually-hidden">Escrow payout ledger</caption>
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                    <th scope="col" className="py-2 pr-2">Booking</th>
                    <th scope="col" className="py-2 px-2">Companion</th>
                    <th scope="col" className="py-2 px-2">85% Payout</th>
                    <th scope="col" className="py-2 px-2">15% Fee</th>
                    <th scope="col" className="py-2 pl-2">Status / Ref</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.payouts.map((p) => (
                    <tr key={p.id} className="border-b border-[var(--line)] last:border-b-0">
                      <th scope="row" className="py-2 pr-2 font-semibold">#{p.booking_id}</th>
                      <td className="py-2 px-2">{p.companion_name}</td>
                      <td className="py-2 px-2 font-bold">{formatINR(p.companion_amount_inr)}</td>
                      <td className="py-2 px-2">{formatINR(p.platform_fee_inr)}</td>
                      <td className="py-2 pl-2">
                        <span className="uppercase font-bold">{p.status}</span>
                        {p.payout_reference && (
                          <div className="text-[10px] font-mono text-[var(--muted)]">{p.payout_reference}</div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Suspension Appeals */}
        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-3xl p-6 space-y-4 lg:col-span-2">
          <h2 className="font-display font-bold text-xl m-0">
            Suspension Appeals ({(overview.appeals || []).length})
          </h2>
          {(overview.appeals || []).length === 0 ? (
            <p className="text-sm text-[var(--muted)] m-0">No suspension appeals submitted.</p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {(overview.appeals || []).map((ap) => (
                <div key={ap.id} className="p-4 rounded-2xl bg-[var(--bg)] border border-[var(--line)] space-y-2">
                  <div className="flex justify-between gap-2 text-sm">
                    <strong>{ap.user_name}</strong>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--butter)] text-xs font-bold uppercase">
                      {ap.status}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--muted)] m-0">{ap.reason}</p>
                  {ap.status === 'open' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleAppealDecision(ap.id, 'approved')}
                        className="px-3.5 py-1.5 rounded-full bg-[var(--mint)] text-xs font-bold cursor-pointer"
                      >
                        Approve &amp; Reinstate
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAppealDecision(ap.id, 'rejected')}
                        className="px-3.5 py-1.5 rounded-full border border-[var(--danger)] text-[var(--danger)] text-xs font-bold cursor-pointer"
                      >
                        Reject Appeal
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Add Companion Modal */}
      <dialog ref={addDialogRef} aria-labelledby={addTitleId} onClose={closeAddCompanionDialog} className="max-w-xl w-full">
        <form onSubmit={handleAddCompanion} className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h1 id={addTitleId} className="font-display font-bold text-xl m-0">
              Add Jagdalpur Companion (18+)
            </h1>
            <button
              type="button"
              onClick={closeAddCompanionDialog}
              aria-label="Close add companion form"
              className="w-9 h-9 rounded-full border border-[var(--line)] grid place-items-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {companionFormError && (
            <div role="alert" className="p-3 rounded-xl bg-[var(--danger-bg)] text-[var(--danger)] text-xs font-semibold">
              {companionFormError}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 font-semibold">
              <span>Full Name *</span>
              <input
                required
                minLength={2}
                value={newCompanion.full_name}
                onChange={(e) => setNewCompanion((p) => ({ ...p, full_name: e.target.value }))}
                placeholder="e.g. Aarav Verma"
              />
            </label>
            <label className="space-y-1 font-semibold">
              <span>Public Display Name (optional)</span>
              <input
                value={newCompanion.display_name}
                onChange={(e) => setNewCompanion((p) => ({ ...p, display_name: e.target.value }))}
                placeholder="Auto e.g. Aarav V."
              />
            </label>
            <label className="space-y-1 font-semibold">
              <span>Email *</span>
              <input
                required
                type="email"
                value={newCompanion.email}
                onChange={(e) => setNewCompanion((p) => ({ ...p, email: e.target.value }))}
                placeholder="companion@meetzy.in"
              />
            </label>
            <label className="space-y-1 font-semibold">
              <span>Phone Number *</span>
              <input
                required
                minLength={8}
                value={newCompanion.phone}
                onChange={(e) => setNewCompanion((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+919800000001"
              />
            </label>
            <label className="space-y-1 font-semibold">
              <span>Initial Password (min 8 chars) *</span>
              <input
                required
                type="password"
                minLength={8}
                value={newCompanion.password}
                onChange={(e) => setNewCompanion((p) => ({ ...p, password: e.target.value }))}
                placeholder="At least 8 characters"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 font-semibold">
                <span>Age (18+) *</span>
                <input
                  required
                  type="number"
                  min={18}
                  max={90}
                  value={newCompanion.age}
                  onChange={(e) => setNewCompanion((p) => ({ ...p, age: e.target.value }))}
                />
              </label>
              <label className="space-y-1 font-semibold">
                <span>Hourly Rate (₹) *</span>
                <input
                  required
                  type="number"
                  min={200}
                  max={10000}
                  value={newCompanion.hourly_rate_inr}
                  onChange={(e) => setNewCompanion((p) => ({ ...p, hourly_rate_inr: e.target.value }))}
                />
              </label>
            </div>
          </div>

          <label className="block space-y-1 text-xs font-semibold">
            <span>Jagdalpur Neighbourhood *</span>
            <select
              value={newCompanion.area}
              onChange={(e) => setNewCompanion((p) => ({ ...p, area: e.target.value }))}
            >
              {JAGDALPUR_AREAS.map((area) => (
                <option key={area} value={area}>
                  {area}, Jagdalpur
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-xs font-semibold">
            <span>Platonic Bio *</span>
            <textarea
              required
              minLength={5}
              rows={2}
              value={newCompanion.bio}
              onChange={(e) => setNewCompanion((p) => ({ ...p, bio: e.target.value }))}
            />
          </label>

          <div className="space-y-1.5 text-xs">
            <span className="font-semibold block">Occasions</span>
            <div className="flex flex-wrap gap-1.5">
              {OCCASIONS.map((occ) => {
                const selected = newCompanion.occasions.includes(occ);
                return (
                  <button
                    key={occ}
                    type="button"
                    onClick={() => toggleCompanionListValue('occasions', occ)}
                    className={`px-3 py-1 rounded-full font-semibold cursor-pointer border ${
                      selected
                        ? 'bg-[#E85D8F] text-white border-[#E85D8F]'
                        : 'bg-[var(--bg)] border-[var(--line)]'
                    }`}
                  >
                    {occ}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            <span className="font-semibold block">Languages</span>
            <div className="flex flex-wrap gap-1.5">
              {LANGUAGES.map((lang) => {
                const selected = newCompanion.languages.includes(lang);
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => toggleCompanionListValue('languages', lang)}
                    className={`px-3 py-1 rounded-full font-semibold cursor-pointer border ${
                      selected
                        ? 'bg-[#241329] text-[#FFF8F0] border-[#241329]'
                        : 'bg-[var(--bg)] border-[var(--line)]'
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 text-xs pt-1">
            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                className="w-auto min-h-0"
                checked={newCompanion.auto_verify_id}
                onChange={(e) => setNewCompanion((p) => ({ ...p, auto_verify_id: e.target.checked }))}
              />
              <span>Mark 18+ ID &amp; Phone verified immediately (publish live on /browse)</span>
            </label>
            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                className="w-auto min-h-0"
                checked={newCompanion.add_starter_slot}
                onChange={(e) => setNewCompanion((p) => ({ ...p, add_starter_slot: e.target.checked }))}
              />
              <span>Add starter availability slot (tomorrow 15:00–19:00)</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeAddCompanionDialog}
              className="px-4 py-2 rounded-xl border border-[var(--line)] text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={companionBusy}
              className="px-5 py-2 rounded-xl bg-[#E85D8F] hover:bg-[#CF4779] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {companionBusy ? 'Saving...' : 'Create Companion'}
            </button>
          </div>
        </form>
      </dialog>

      {/* Remove Companion Confirmation Modal */}
      <dialog ref={removeDialogRef} aria-labelledby={removeTitleId} onClose={closeRemoveCompanionDialog} className="max-w-md w-full">
        <div className="p-6 space-y-4">
          <h1 id={removeTitleId} className="font-display font-bold text-lg m-0 text-[var(--danger)]">
            Remove Companion
          </h1>
          {companionToRemove && (
            <p className="text-sm text-[var(--muted)] m-0">
              Remove <strong>{companionToRemove.display_name}</strong> ({companionToRemove.email}) from Meetzy?
              {companionToRemove.booking_count > 0
                ? ' Because this companion has historical bookings, their listing will be delisted & anonymized while preserving payout audit records. Active held/disputed escrows block removal.'
                : ' With zero bookings, their profile and account will be permanently removed.'}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={closeRemoveCompanionDialog}
              className="px-4 py-2 rounded-xl border border-[var(--line)] text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={companionBusy}
              onClick={handleConfirmRemoveCompanion}
              className="px-4 py-2 rounded-xl bg-[var(--danger)] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {companionBusy ? 'Removing...' : 'Confirm Remove'}
            </button>
          </div>
        </div>
      </dialog>

      {/* Private KYC Image Dialog */}
      <dialog ref={previewDialogRef} aria-labelledby={previewTitleId} onClose={closePreview}>
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h1 id={previewTitleId} className="font-display font-bold text-lg m-0">
              {previewFile.title || 'Private Verification Document'}
            </h1>
            <button
              type="button"
              onClick={closePreview}
              aria-label="Close document preview"
              className="w-9 h-9 rounded-full border border-[var(--line)] grid place-items-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          {previewFile.url && (
            <img
              src={previewFile.url}
              alt={previewFile.title}
              className="w-full max-h-[65dvh] object-contain rounded-2xl border border-[var(--line)] bg-[var(--bg)]"
            />
          )}
        </div>
      </dialog>
    </div>
  );
}
