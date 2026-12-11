import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  ClipboardList,
  Database,
  Download,
  FileText,
  LayoutDashboard,
  Lock,
  LogIn,
  MapPin,
  MessageSquareWarning,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
  Warehouse,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  adminAddMandal,
  adminAddVillage,
  adminDeleteStorage,
  adminSeedClearlyLabelledSampleStorages,
  adminSetOwnerVerification,
  adminSetStorageApproval,
  adminUpdateComplaint,
  fetchAdminDashboardBundle,
} from '../services/firestoreService';
import type {
  AuditLogRecord,
  ChilliStorage,
  ComplaintRecord,
  FarmerProfile,
  StorageBooking,
  StorageOwnerProfile,
} from '../types';

type AdminTab = 'overview' | 'storages' | 'owners' | 'farmers' | 'bookings' | 'locations' | 'complaints' | 'audit';

export const AdminPortalPage: React.FC = () => {
  const {
    user,
    authReady,
    isAdmin,
    adminChecking,
    refreshAdminSession,
    signInWithGoogle,
    signingIn,
    authError,
    signOutUser,
    districts,
    refreshLocations,
  } = useApp();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const [farmers, setFarmers] = useState<FarmerProfile[]>([]);
  const [owners, setOwners] = useState<StorageOwnerProfile[]>([]);
  const [storages, setStorages] = useState<ChilliStorage[]>([]);
  const [bookings, setBookings] = useState<StorageBooking[]>([]);
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  // AP Location management form
  const [locDistrict, setLocDistrict] = useState('Guntur');
  const [newMandal, setNewMandal] = useState('');
  const [villageMandal, setVillageMandal] = useState('');
  const [newVillage, setNewVillage] = useState('');
  const [newPincode, setNewPincode] = useState('');

  // Complaint notes map
  const [complaintNotes, setComplaintNotes] = useState<Record<string, string>>({});
  const [seedingSamples, setSeedingSamples] = useState(false);

  const loadBundle = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const data = await fetchAdminDashboardBundle();
      setFarmers(data.farmers);
      setOwners(data.owners);
      setStorages(data.storages);
      setBookings(data.bookings);
      setComplaints(data.complaints);
      setAuditLogs(data.auditLogs);
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Failed to load admin data.' });
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (authReady && isAdmin) {
      void loadBundle();
    }
  }, [authReady, isAdmin, loadBundle]);

  const stats = useMemo(() => {
    const totalCapacity = storages.reduce((a, s) => a + s.totalCapacity, 0);
    const occupiedBags = storages.reduce((a, s) => a + s.occupiedBags, 0);
    const reservedBags = storages.reduce((a, s) => a + s.reservedBags, 0);
    const availableBags = storages.reduce((a, s) => a + s.availableBags, 0);
    const pendingOwnerVerifications = owners.filter((o) => o.verificationStatus === 'pending').length;
    const pendingFacilityApprovals = storages.filter((s) => s.approvalStatus === 'pending').length;
    return {
      totalFarmers: farmers.length,
      totalOwners: owners.length,
      totalFacilities: storages.length,
      totalCapacity,
      occupiedBags,
      reservedBags,
      availableBags,
      pendingOwnerVerifications,
      pendingFacilityApprovals,
      totalBookings: bookings.length,
    };
  }, [farmers, owners, storages, bookings]);

  const handleExportCsv = () => {
    const headers = [
      'Storage ID',
      'Storage Name',
      'Type',
      'District',
      'Mandal',
      'Village',
      'Approval Status',
      'Verification Status',
      'Sample Data',
      'Total Capacity',
      'Occupied',
      'Reserved',
      'Available',
      'Daily Rent (INR)',
      'Monthly Rent (INR)',
      'Photos Count',
    ];
    const rows = storages.map((s) =>
      [
        s.storageId || s.id,
        `"${s.storageName.replace(/"/g, '""')}"`,
        s.storageType,
        s.district,
        s.mandal,
        s.village,
        s.approvalStatus,
        s.verificationStatus,
        s.isSample ? 'YES' : 'NO',
        s.totalCapacity,
        s.occupiedBags,
        s.reservedBags,
        s.availableBags,
        s.dailyPricePerBag,
        s.monthlyPricePerBag,
        s.imageUrls.length,
      ].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ap-chilli-storage-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!authReady || adminChecking) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-sm text-stone-500">
        Verifying administrator token and custom claims...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center">
          <Lock className="w-8 h-8 text-[#14532D] mx-auto mb-3" />
          <p className="text-xs font-mono text-stone-500 mb-1">/admin-portal</p>
          <h1 className="font-display text-2xl font-bold text-[#0B2616] mb-3">Restricted Admin Portal</h1>
          <p className="text-sm text-stone-600 mb-6">
            Sign in with your verified administrator Google account. Admin privileges are verified server-side via Firebase ID tokens and enforced by Firestore security rules.
          </p>
          {authError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 text-left">
              {authError}
            </div>
          )}
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void signInWithGoogle()}
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#0B2616] hover:bg-[#14532D] text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" />
            {signingIn ? 'Opening Google Sign-In...' : 'Admin Google Sign In'}
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white border border-red-200 rounded-2xl p-8 text-center space-y-4">
          <Lock className="w-8 h-8 text-red-700 mx-auto" />
          <h1 className="font-display text-xl font-bold text-stone-900">Administrator Access Required</h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            Your account (<strong>{user.email}</strong>) does not have administrator privileges. For platform security, users cannot assign themselves an admin role.
          </p>
          {refreshStatus && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              {refreshStatus}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={async () => {
                setRefreshStatus(null);
                const verified = await refreshAdminSession();
                if (!verified) {
                  setRefreshStatus(
                    'ID token refreshed, but your Firebase Auth account does not carry a verified { "admin": true } custom claim.'
                  );
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#14532D] hover:bg-[#0B2616] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Admin Token
            </button>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold rounded-lg cursor-pointer"
            >
              Sign Out &amp; Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const selectedDistrictObj = districts.find((d) => d.name === locDistrict);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F8FAF8] flex flex-col lg:flex-row">
      {/* Admin Sidebar */}
      <aside className="lg:w-64 bg-[#0B2616] text-emerald-50 p-4 shrink-0">
        <div className="pb-4 mb-4 border-b border-white/15">
          <div className="text-xs font-mono text-emerald-300 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" /> VERIFIED ADMIN
          </div>
          <div className="font-display font-semibold text-white mt-1 truncate">{user.displayName || 'Administrator'}</div>
          <div className="text-xs text-emerald-200/75 truncate">{user.email}</div>
        </div>

        <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
          {[
            { id: 'overview' as const, label: 'Platform Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
            { id: 'storages' as const, label: `Facilities (${stats.pendingFacilityApprovals} pending)`, icon: <Building2 className="w-4 h-4" /> },
            { id: 'owners' as const, label: `Owners (${stats.pendingOwnerVerifications} pending)`, icon: <ShieldCheck className="w-4 h-4" /> },
            { id: 'farmers' as const, label: `Farmers (${stats.totalFarmers})`, icon: <Users className="w-4 h-4" /> },
            { id: 'bookings' as const, label: `Bookings (${stats.totalBookings})`, icon: <ClipboardList className="w-4 h-4" /> },
            { id: 'locations' as const, label: 'AP 26 Districts', icon: <MapPin className="w-4 h-4" /> },
            { id: 'complaints' as const, label: `Complaints (${complaints.length})`, icon: <MessageSquareWarning className="w-4 h-4" /> },
            { id: 'audit' as const, label: 'Audit Logs', icon: <FileText className="w-4 h-4" /> },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === item.id
                  ? 'bg-white text-[#0B2616] font-semibold'
                  : 'text-emerald-100/85 hover:bg-white/10'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>
      </aside>

      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <h1 className="font-display text-2xl font-bold text-[#0B2616]">Statewide Governance Console</h1>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadBundle()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-stone-200 hover:bg-stone-50 text-xs font-medium rounded-lg cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#14532D] hover:bg-[#0B2616] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV Analytics
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`mb-5 p-3.5 rounded-xl text-sm flex items-center justify-between gap-3 ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                : 'bg-red-50 border border-red-200 text-red-800'
            }`}
          >
            <span>{feedback.msg}</span>
            <button type="button" onClick={() => setFeedback(null)} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
              {[
                { label: 'Total Farmers', value: stats.totalFarmers },
                { label: 'Total Owners', value: stats.totalOwners },
                { label: 'Storage Facilities', value: stats.totalFacilities },
                { label: 'Pending Verifications', value: stats.pendingOwnerVerifications },
                { label: 'Pending Approvals', value: stats.pendingFacilityApprovals },
                { label: 'Total Capacity (Bags)', value: stats.totalCapacity },
                { label: 'Occupied Bags', value: stats.occupiedBags },
                { label: 'Reserved Bags', value: stats.reservedBags },
                { label: 'Available Bags', value: stats.availableBags },
                { label: 'Total Bookings', value: stats.totalBookings },
              ].map((s) => (
                <div key={s.label} className="bg-white border border-stone-200 rounded-xl p-4">
                  <div className="text-xs text-stone-500">{s.label}</div>
                  <div className="font-mono tabular-nums text-xl font-bold text-[#0B2616] mt-1">
                    {s.value.toLocaleString('en-IN')}
                  </div>
                </div>
              ))}
            </div>

            {/* Testing Helper: Clearly Labelled Sample Facilities */}
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-amber-950 flex items-center gap-2">
                  <Database className="w-4 h-4" />
                  Load Clearly Labelled Sample Facilities (Testing Only)
                </h2>
                <p className="text-xs text-amber-900 mt-1 max-w-2xl">
                  Real storage listings are never fabricated automatically. If you want to test booking transactions, live bag math (e.g. 500 - 445 = 55 bags), and Google Maps pins across Guntur, Palnadu, Kurnool, and NTR districts, load 4 clearly labelled <span className="font-mono">[SAMPLE TEST]</span> facilities (removable anytime).
                </p>
              </div>
              <button
                type="button"
                disabled={seedingSamples}
                onClick={async () => {
                  setSeedingSamples(true);
                  try {
                    await adminSeedClearlyLabelledSampleStorages(user.uid, user.email || '');
                    await loadBundle();
                    setFeedback({
                      type: 'ok',
                      msg: '4 clearly labelled [SAMPLE TEST] facilities created across Guntur, Palnadu, Kurnool, and NTR.',
                    });
                  } catch (err) {
                    setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Sample seed failed.' });
                  } finally {
                    setSeedingSamples(false);
                  }
                }}
                className="px-4 py-2.5 bg-amber-900 hover:bg-amber-950 text-white text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                {seedingSamples ? 'Creating Samples...' : 'Create 4 Sample Test Facilities'}
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: FACILITY APPROVALS & CAPACITY MONITORING */}
        {activeTab === 'storages' && (
          <div className="space-y-3">
            {storages.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-500">
                No storage facilities registered yet.
              </div>
            ) : (
              storages.map((st) => (
                <div key={st.id} className="bg-white border border-stone-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="w-24 h-20 rounded-lg overflow-hidden bg-stone-100 border border-stone-200 shrink-0 flex items-center justify-center">
                      {st.imageUrls[0] ? (
                        <img
                          src={st.imageUrls[0]}
                          alt={st.storageName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-center px-1">
                          <Warehouse className="w-5 h-5 text-stone-400 mx-auto" />
                          <span className="text-[10px] text-stone-500 block mt-0.5">No photo</span>
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-stone-500 flex flex-wrap items-center gap-x-2">
                        <span>{st.storageType} · {st.district}, {st.mandal}</span>
                        <span>·</span>
                        <strong
                          className={
                            st.approvalStatus === 'approved' && st.verificationStatus === 'verified'
                              ? 'text-[#15803D]'
                              : st.approvalStatus === 'rejected'
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }
                        >
                          {st.approvalStatus.toUpperCase()} / {st.verificationStatus.toUpperCase()}
                        </strong>
                        <span>·</span>
                        <span className="font-mono">{st.imageUrls.length} photo{st.imageUrls.length === 1 ? '' : 's'}</span>
                        {st.isSample && <span>· [SAMPLE TEST DATA]</span>}
                      </div>
                      <h3 className="font-display text-base font-semibold text-[#0B2616] mt-0.5">{st.storageName}</h3>
                      <div className="text-xs text-stone-600 mt-0.5">
                        Owner: {st.ownerName} ({st.ownerPhone}) · Daily: ₹{st.dailyPricePerBag}/bag · Monthly: ₹{st.monthlyPricePerBag}/bag
                      </div>
                      <div className="text-xs font-mono tabular-nums text-stone-700 mt-1.5">
                        Cap: {st.totalCapacity} | Occ: {st.occupiedBags} | Res: {st.reservedBags} | Avail: {st.availableBags}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {(st.approvalStatus !== 'approved' || st.verificationStatus !== 'verified') && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await adminSetStorageApproval(st, 'approved', user.uid, user.email || '');
                            await loadBundle();
                            setFeedback({
                              type: 'ok',
                              msg: `Approved & verified "${st.storageName}". It is now live in the Farmer Portal.`,
                            });
                          } catch (err) {
                            setFeedback({
                              type: 'err',
                              msg: err instanceof Error ? err.message : 'Failed to approve facility.',
                            });
                          }
                        }}
                        className="px-3.5 py-2 bg-[#14532D] hover:bg-[#0B2616] text-white text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Approve &amp; Verify
                      </button>
                    )}
                    {st.approvalStatus !== 'rejected' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await adminSetStorageApproval(st, 'rejected', user.uid, user.email || '');
                            await loadBundle();
                            setFeedback({ type: 'ok', msg: `Marked "${st.storageName}" as rejected.` });
                          } catch (err) {
                            setFeedback({
                              type: 'err',
                              msg: err instanceof Error ? err.message : 'Failed to reject facility.',
                            });
                          }
                        }}
                        className="px-3.5 py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Reject
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await adminDeleteStorage(st.id, user.uid, user.email || '');
                          await loadBundle();
                          setFeedback({ type: 'ok', msg: `Deleted "${st.storageName}".` });
                        } catch (err) {
                          setFeedback({
                            type: 'err',
                            msg: err instanceof Error ? err.message : 'Failed to delete facility.',
                          });
                        }
                      }}
                      className="p-2 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg cursor-pointer"
                      title="Delete Facility"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 3: OWNER VERIFICATIONS */}
        {activeTab === 'owners' && (
          <div className="space-y-3">
            {owners.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-500">
                No storage owners registered yet.
              </div>
            ) : (
              owners.map((o) => (
                <div key={o.uid} className="bg-white border border-stone-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold">
                      Status:{' '}
                      <span
                        className={
                          o.verificationStatus === 'verified'
                            ? 'text-[#15803D]'
                            : o.verificationStatus === 'rejected'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }
                      >
                        {o.verificationStatus.toUpperCase()}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-[#0B2616] mt-0.5">
                      {o.businessName} — {o.fullName}
                    </h3>
                    <p className="text-xs text-stone-600 mt-0.5">
                      {o.email} · {o.mobile} · {o.village}, {o.mandal}, {o.district}
                    </p>
                    {o.verificationDocUrl && (
                      <a
                        href={o.verificationDocUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block mt-1.5 text-xs font-medium text-[#14532D] underline"
                      >
                        View Uploaded Verification Document ({o.verificationDocName || 'File'})
                      </a>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await adminSetOwnerVerification(o.uid, 'verified', user.uid, user.email || '');
                          await loadBundle();
                          setFeedback({ type: 'ok', msg: `Verified owner "${o.businessName}".` });
                        } catch (err) {
                          setFeedback({
                            type: 'err',
                            msg: err instanceof Error ? err.message : 'Unable to verify owner.',
                          });
                        }
                      }}
                      className="px-3.5 py-2 bg-[#14532D] text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Verify Owner
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await adminSetOwnerVerification(o.uid, 'rejected', user.uid, user.email || '');
                          await loadBundle();
                          setFeedback({ type: 'ok', msg: `Rejected owner "${o.businessName}".` });
                        } catch (err) {
                          setFeedback({
                            type: 'err',
                            msg: err instanceof Error ? err.message : 'Unable to reject owner.',
                          });
                        }
                      }}
                      className="px-3.5 py-2 bg-red-50 text-red-700 text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 4: FARMERS DIRECTORY */}
        {activeTab === 'farmers' && (
          <div className="bg-white border border-stone-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Farmer Name</th>
                  <th className="px-4 py-3 font-semibold">Mobile</th>
                  <th className="px-4 py-3 font-semibold">Email</th>
                  <th className="px-4 py-3 font-semibold">District / Mandal / Village</th>
                  <th className="px-4 py-3 font-semibold">Lang</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {farmers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-stone-500">
                      No registered farmers yet.
                    </td>
                  </tr>
                ) : (
                  farmers.map((f) => (
                    <tr key={f.uid} className="hover:bg-stone-50/70">
                      <td className="px-4 py-3 font-medium text-stone-900">{f.fullName}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">{f.mobile}</td>
                      <td className="px-4 py-3 text-stone-600">{f.email}</td>
                      <td className="px-4 py-3 text-stone-700">
                        {f.district} / {f.mandal} / {f.village}
                      </td>
                      <td className="px-4 py-3 uppercase font-mono">{f.preferredLanguage}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 5: BOOKING REPORTS */}
        {activeTab === 'bookings' && (
          <div className="bg-white border border-stone-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Booking ID</th>
                  <th className="px-4 py-3 font-semibold">Farmer</th>
                  <th className="px-4 py-3 font-semibold">Storage Facility</th>
                  <th className="px-4 py-3 font-semibold text-right">Req / Arrived</th>
                  <th className="px-4 py-3 font-semibold text-right">Est. Total</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {bookings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-stone-500">
                      No bookings recorded yet.
                    </td>
                  </tr>
                ) : (
                  bookings.map((b) => (
                    <tr key={b.id} className="hover:bg-stone-50/70">
                      <td className="px-4 py-3 font-mono text-stone-500">{b.id}</td>
                      <td className="px-4 py-3 font-medium text-stone-900">{b.farmerName}</td>
                      <td className="px-4 py-3 text-stone-700">
                        {b.storageName} ({b.district})
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {b.bagsRequested} / {b.actualBagsArrived}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                        ₹{b.estimatedTotal.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#14532D]">{b.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 6: AP DISTRICTS, MANDALS & VILLAGES MANAGEMENT */}
        {activeTab === 'locations' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
              <h2 className="font-display text-lg font-semibold text-[#0B2616]">
                Add Official Mandal or Village to Firestore
              </h2>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Andhra Pradesh District (26 Official)</label>
                <select
                  value={locDistrict}
                  onChange={(e) => setLocDistrict(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg"
                >
                  {districts.map((d) => (
                    <option key={d.code} value={d.name}>
                      {d.name} ({d.nameTe}) — {d.region}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 border-t border-stone-100 space-y-2">
                <label className="block text-xs font-semibold text-stone-800">Add Mandal under {locDistrict}</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newMandal}
                    onChange={(e) => setNewMandal(e.target.value)}
                    placeholder="Official Mandal name"
                    className="flex-1 px-3 py-2 text-sm border border-stone-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!newMandal.trim()) return;
                      try {
                        const name = newMandal.trim();
                        await adminAddMandal(locDistrict, name);
                        setNewMandal('');
                        await refreshLocations();
                        setFeedback({ type: 'ok', msg: `Added mandal "${name}" under ${locDistrict}.` });
                      } catch (err) {
                        setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Unable to add mandal.' });
                      }
                    }}
                    className="px-4 py-2 bg-[#14532D] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Add Mandal
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100 space-y-2.5">
                <label className="block text-xs font-semibold text-stone-800">Add Village under {locDistrict}</label>
                <input
                  type="text"
                  list="admin-mandal-list"
                  value={villageMandal}
                  onChange={(e) => setVillageMandal(e.target.value)}
                  placeholder="Select or type Mandal"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
                <datalist id="admin-mandal-list">
                  {(selectedDistrictObj?.mandals ?? []).map((m) => (
                    <option key={m.name} value={m.name} />
                  ))}
                </datalist>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newVillage}
                    onChange={(e) => setNewVillage(e.target.value)}
                    placeholder="Official Village name"
                    className="px-3 py-2 text-sm border border-stone-300 rounded-lg"
                  />
                  <input
                    type="text"
                    maxLength={6}
                    value={newPincode}
                    onChange={(e) => setNewPincode(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="PIN Code (6 digits)"
                    className="px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                  />
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (!villageMandal.trim() || !newVillage.trim()) return;
                    try {
                      const vName = newVillage.trim();
                      await adminAddVillage(locDistrict, villageMandal, vName, newPincode);
                      setNewVillage('');
                      setNewPincode('');
                      await refreshLocations();
                      setFeedback({ type: 'ok', msg: `Added village "${vName}" under ${villageMandal}, ${locDistrict}.` });
                    } catch (err) {
                      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Unable to add village.' });
                    }
                  }}
                  className="px-4 py-2 bg-[#0B2616] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Add Village
                </button>
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-6">
              <h2 className="font-display text-lg font-semibold text-[#0B2616] mb-3">
                Current Mandals &amp; Villages in {locDistrict}
              </h2>
              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {(selectedDistrictObj?.mandals ?? []).map((m) => (
                  <div key={m.name} className="pb-3 border-b border-stone-100 last:border-b-0">
                    <div className="text-xs font-semibold text-[#14532D]">{m.name} Mandal</div>
                    <div className="text-xs text-stone-600 mt-1">
                      {m.villages.map((v) => `${v.name}${v.pincode ? ` (${v.pincode})` : ''}`).join(' · ') ||
                        'No villages added yet'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: COMPLAINTS */}
        {activeTab === 'complaints' && (
          <div className="space-y-3">
            {complaints.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-500">
                No open complaints.
              </div>
            ) : (
              complaints.map((c) => (
                <div key={c.id} className="bg-white border border-stone-200 rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-stone-600">
                      {c.reporterName} ({c.reporterRole})
                    </span>
                    <span className="font-mono font-semibold text-amber-800 uppercase">{c.status}</span>
                  </div>
                  <h3 className="font-semibold text-sm text-stone-900">{c.subject}</h3>
                  <p className="text-xs text-stone-600">{c.description}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <input
                      type="text"
                      placeholder="Resolution notes..."
                      value={complaintNotes[c.id] ?? c.adminNotes}
                      onChange={(e) => setComplaintNotes((prev) => ({ ...prev, [c.id]: e.target.value }))}
                      className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-stone-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await adminUpdateComplaint(c.id, 'resolved', complaintNotes[c.id] ?? c.adminNotes);
                          await loadBundle();
                          setFeedback({ type: 'ok', msg: 'Complaint marked resolved.' });
                        } catch (err) {
                          setFeedback({
                            type: 'err',
                            msg: err instanceof Error ? err.message : 'Unable to update complaint.',
                          });
                        }
                      }}
                      className="px-3.5 py-1.5 bg-[#14532D] text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Mark Resolved
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 8: AUDIT LOGS */}
        {activeTab === 'audit' && (
          <div className="bg-white border border-stone-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Target</th>
                  <th className="px-4 py-3 font-semibold">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-stone-500">
                      No audit events logged yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 font-mono font-semibold text-[#14532D]">{log.action}</td>
                      <td className="px-4 py-3 text-stone-600">{log.actorEmail}</td>
                      <td className="px-4 py-3 font-mono text-stone-500">
                        {log.targetCollection}/{log.targetId}
                      </td>
                      <td className="px-4 py-3 text-stone-800">{log.summary}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
};
