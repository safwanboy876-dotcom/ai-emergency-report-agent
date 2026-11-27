import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  KeyRound,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CATEGORY_LABELS, RESOURCE_TYPE_LABELS, STATUS_LABELS, UI_COPY } from '../i18n/translations';
import type {
  AdminStats,
  EmergencyCategory,
  EmergencyReport,
  EmergencyResource,
  Language,
  ReportStatus,
  ResourceType,
  UrgencyLevel,
} from '../types';
import { apiFetch, formatDateTime } from '../utils/api';

interface AdminStatusInfo {
  configured: boolean;
  hasEnvOverride: boolean;
  configuredEmail: string | null;
  authenticated: boolean;
  email: string | null;
}

interface AdminDashboardViewProps {
  language: Language;
  adminToken: string | null;
  adminEmail: string | null;
  onLoginSuccess: (token: string, email: string) => void;
  onLogout: () => void;
  onDataMutated: () => void;
}

const REPORT_STATUSES: ReportStatus[] = ['Pending', 'In Progress', 'Resolved', 'Closed'];
const RESOURCE_TYPES: ResourceType[] = [
  'Hospital',
  'Ambulance',
  'Fire Station',
  'Police Station',
  'Blood Bank',
  'Disaster Relief Center',
];

export function AdminDashboardView({
  language,
  adminToken,
  adminEmail,
  onLoginSuccess,
  onLogout,
  onDataMutated,
}: AdminDashboardViewProps) {
  const t = UI_COPY[language];

  const [authStatus, setAuthStatus] = useState<AdminStatusInfo | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState('admin@emergency-agent.local');
  const [passwordInput, setPasswordInput] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

  const [activeTab, setActiveTab] = useState<'reports' | 'resources'>('reports');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [reports, setReports] = useState<EmergencyReport[]>([]);
  const [resources, setResources] = useState<EmergencyResource[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Selected report edit state
  const [editingReport, setEditingReport] = useState<EmergencyReport | null>(null);
  const [nextStatus, setNextStatus] = useState<ReportStatus>('In Progress');
  const [nextUrgency, setNextUrgency] = useState<UrgencyLevel>('High');
  const [assignedUnit, setAssignedUnit] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [savingReport, setSavingReport] = useState(false);

  // Add resource state
  const [showAddResource, setShowAddResource] = useState(false);
  const [resName, setResName] = useState('');
  const [resType, setResType] = useState<ResourceType>('Hospital');
  const [resAddress, setResAddress] = useState('');
  const [resCity, setResCity] = useState('Chennai');
  const [resPhone, setResPhone] = useState('');
  const [resEmergencyPhone, setResEmergencyPhone] = useState('');
  const [resLat, setResLat] = useState('13.0827');
  const [resLng, setResLng] = useState('80.2707');
  const [resVerified, setResVerified] = useState(true);
  const [resHours, setResHours] = useState('24/7');
  const [savingResource, setSavingResource] = useState(false);

  const checkAdminStatus = useCallback(async () => {
    setAuthLoading(true);
    try {
      const data = await apiFetch<AdminStatusInfo>('/api/admin/status', { token: adminToken });
      setAuthStatus(data);
      if (data.configuredEmail) {
        setEmailInput(data.configuredEmail);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to check admin status.');
    } finally {
      setAuthLoading(false);
    }
  }, [adminToken]);

  useEffect(() => {
    void checkAdminStatus();
  }, [checkAdminStatus]);

  const loadDashboardData = useCallback(async () => {
    if (!adminToken) return;
    setLoadingData(true);
    setAuthError(null);
    try {
      const [statsRes, reportsRes, resourcesRes] = await Promise.all([
        apiFetch<AdminStats>('/api/admin/stats', { token: adminToken }),
        apiFetch<{ reports: EmergencyReport[] }>(
          `/api/admin/reports${statusFilter !== 'All' ? `?status=${encodeURIComponent(statusFilter)}` : ''}`,
          { token: adminToken }
        ),
        apiFetch<{ resources: EmergencyResource[] }>('/api/resources'),
      ]);
      setStats(statsRes);
      setReports(reportsRes.reports);
      setResources(resourcesRes.resources);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to load dashboard data.');
    } finally {
      setLoadingData(false);
    }
  }, [adminToken, statusFilter]);

  useEffect(() => {
    if (adminToken) {
      void loadDashboardData();
    }
  }, [adminToken, loadDashboardData]);

  const handleBootstrapSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmittingAuth(true);
    try {
      const res = await apiFetch<{ token: string; email: string }>('/api/admin/bootstrap', {
        method: 'POST',
        body: JSON.stringify({ email: emailInput.trim(), password: passwordInput }),
      });
      setPasswordInput('');
      onLoginSuccess(res.token, res.email);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmittingAuth(true);
    try {
      const res = await apiFetch<{ token: string; email: string }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email: emailInput.trim(), password: passwordInput }),
      });
      setPasswordInput('');
      onLoginSuccess(res.token, res.email);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid credentials.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const openReportEditor = (rep: EmergencyReport) => {
    setEditingReport(rep);
    setNextStatus(rep.status);
    setNextUrgency(rep.urgency);
    setAssignedUnit(rep.assigned_unit || '');
    setStatusNote('');
  };

  const handleSaveReportUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingReport || !adminToken) return;
    setSavingReport(true);
    setAuthError(null);
    try {
      await apiFetch(`/api/admin/reports/${encodeURIComponent(editingReport.id)}`, {
        method: 'PATCH',
        token: adminToken,
        body: JSON.stringify({
          status: nextStatus,
          urgency: nextUrgency,
          assigned_unit: assignedUnit.trim() || null,
          note: statusNote.trim() || `Status updated to ${nextStatus}.`,
        }),
      });
      setEditingReport(null);
      setFeedbackMsg(`Report ${editingReport.id} updated to ${nextStatus}.`);
      await loadDashboardData();
      onDataMutated();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to update report.');
    } finally {
      setSavingReport(false);
    }
  };

  const handleToggleVerifyResource = async (res: EmergencyResource) => {
    if (!adminToken) return;
    try {
      await apiFetch(`/api/admin/resources/${res.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: JSON.stringify({ verified: !res.verified }),
      });
      setFeedbackMsg(`${res.name} marked as ${!res.verified ? 'Verified' : 'Unverified'}.`);
      await loadDashboardData();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to update resource.');
    }
  };

  const handleDeleteResource = async (res: EmergencyResource) => {
    if (!adminToken) return;
    try {
      await apiFetch(`/api/admin/resources/${res.id}`, {
        method: 'DELETE',
        token: adminToken,
      });
      setFeedbackMsg(`Removed resource "${res.name}".`);
      await loadDashboardData();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to delete resource.');
    }
  };

  const handleAddResource = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setSavingResource(true);
    setAuthError(null);
    try {
      await apiFetch('/api/admin/resources', {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          name: resName.trim(),
          type: resType,
          address: resAddress.trim(),
          city: resCity.trim(),
          phone: resPhone.trim(),
          emergency_phone: resEmergencyPhone.trim() || null,
          latitude: Number(resLat),
          longitude: Number(resLng),
          verified: resVerified,
          operating_hours: resHours.trim() || '24/7',
        }),
      });
      setResName('');
      setResAddress('');
      setResPhone('');
      setResEmergencyPhone('');
      setShowAddResource(false);
      setFeedbackMsg('Emergency resource added successfully.');
      await loadDashboardData();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to add resource.');
    } finally {
      setSavingResource(false);
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-lg mx-auto bg-white text-slate-900 rounded-2xl border border-slate-200 p-8 flex items-center justify-center gap-3">
        <Loader2 className="w-5 h-5 animate-spin text-red-600" />
        <span className="text-sm font-medium">Checking administrator session...</span>
      </div>
    );
  }

  if (!adminToken) {
    const needsFirstRunSetup = authStatus && !authStatus.configured && !authStatus.hasEnvOverride;
    return (
      <div className="max-w-md mx-auto bg-white text-slate-900 rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#0A1628] text-white flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5 text-red-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {needsFirstRunSetup ? 'Claim Administrator Access' : 'Administrator Sign In'}
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              {needsFirstRunSetup
                ? 'First-run setup: register the primary coordinator email and passcode (min. 8 characters).'
                : 'Restricted to authorized operations coordinators.'}
            </p>
          </div>
        </div>

        {authError && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}

        <form onSubmit={needsFirstRunSetup ? handleBootstrapSubmit : handleLoginSubmit} className="space-y-4">
          {!authStatus?.hasEnvOverride && (
            <div className="space-y-1.5">
              <label htmlFor="adminEmail" className="block text-xs font-semibold text-slate-800">
                Administrator Email
              </label>
              <input
                id="adminEmail"
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="adminPass" className="block text-xs font-semibold text-slate-800">
              {needsFirstRunSetup ? 'Create Passcode (min 8 chars)' : 'Administrator Passcode'}
            </label>
            <input
              id="adminPass"
              type="password"
              required
              minLength={needsFirstRunSetup ? 8 : 1}
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>

          <button
            type="submit"
            disabled={submittingAuth}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            {submittingAuth && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{needsFirstRunSetup ? 'Save Admin Account & Sign In' : 'Sign In to Dashboard'}</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Admin Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">{t.adminTitle}</h1>
          <p className="text-sm text-slate-300">
            Signed in as <span className="font-semibold text-white">{adminEmail}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadDashboardData()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#162C4E] hover:bg-[#1E3963] border border-slate-700 text-white text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
            <span>{t.refresh}</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.logout}</span>
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div className="bg-white border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{feedbackMsg}</span>
          </span>
          <button type="button" onClick={() => setFeedbackMsg(null)} className="text-xs font-semibold underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {authError && (
        <div className="bg-white border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{authError}</span>
        </div>
      )}

      {/* KPI Metrics Row */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total Reports', value: stats.total, accent: 'text-slate-900' },
            { label: 'Pending Review', value: stats.pending, accent: 'text-amber-700' },
            { label: 'In Progress', value: stats.inProgress, accent: 'text-red-600' },
            { label: 'Resolved', value: stats.resolved + stats.closed, accent: 'text-emerald-700' },
          ].map((kpi) => (
            <div key={kpi.label} className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-5">
              <p className="text-xs font-semibold text-slate-500">{kpi.label}</p>
              <p className={`text-3xl font-bold font-mono tabular-nums mt-1.5 ${kpi.accent}`}>{kpi.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Category Statistics */}
      {stats && stats.byCategory.length > 0 && (
        <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">Emergency Category Statistics</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.byCategory.map((item) => {
              const pct = stats.total > 0 ? Math.round((item.count / stats.total) * 100) : 0;
              return (
                <div key={item.category} className="space-y-1.5 border border-slate-200 rounded-xl p-3.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                    <span>{CATEGORY_LABELS[item.category as EmergencyCategory]?.[language] || item.category}</span>
                    <span className="font-mono tabular-nums">{item.count}</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-[#0A1628]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab Switcher */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('reports')}
          className={`px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer ${
            activeTab === 'reports' ? 'bg-white text-slate-900' : 'bg-[#162C4E] text-slate-200 hover:bg-[#1E3963]'
          }`}
        >
          Recent Emergency Reports ({reports.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('resources')}
          className={`px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer ${
            activeTab === 'resources' ? 'bg-white text-slate-900' : 'bg-[#162C4E] text-slate-200 hover:bg-[#1E3963]'
          }`}
        >
          Resource Management ({resources.length})
        </button>
      </div>

      {/* Reports Management Tab */}
      {activeTab === 'reports' && (
        <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <h2 className="text-lg font-bold text-slate-900">Incident Reports Queue</h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {['All', ...REPORT_STATUSES].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    statusFilter === st ? 'bg-[#0A1628] text-white' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {editingReport && (
            <form
              onSubmit={handleSaveReportUpdate}
              className="border border-red-200 bg-red-50/40 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">
                  Update Report <span className="font-mono">{editingReport.id}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingReport(null)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as ReportStatus)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {REPORT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Urgency</label>
                  <select
                    value={nextUrgency}
                    onChange={(e) => setNextUrgency(e.target.value as UrgencyLevel)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {(['Critical', 'High', 'Moderate', 'Low'] as UrgencyLevel[]).map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Assigned Unit</label>
                  <input
                    type="text"
                    value={assignedUnit}
                    onChange={(e) => setAssignedUnit(e.target.value)}
                    placeholder="e.g. 108 Unit 04 / Fire Engine 2"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Timeline Update Note</label>
                <input
                  type="text"
                  required
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Enter verified action or dispatch update..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={savingReport}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                {savingReport ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClipboardCheck className="w-4 h-4" />}
                <span>Save Status Update</span>
              </button>
            </form>
          )}

          <div className="divide-y divide-slate-200">
            {reports.length === 0 ? (
              <p className="py-8 text-sm text-slate-500 text-center">No reports found for this filter.</p>
            ) : (
              reports.map((rep) => (
                <div key={rep.id} className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-slate-900">{rep.id}</span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className="font-semibold text-slate-700">{rep.category}</span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className="font-semibold text-red-600">{rep.urgency}</span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className="font-mono tabular-nums text-slate-500">{formatDateTime(rep.created_at)}</span>
                    </div>
                    <p className="text-sm text-slate-800 line-clamp-2">{rep.description}</p>
                    <p className="text-xs text-slate-500">
                      Location: {rep.location_text}
                      {rep.contact_info ? ` · Contact: ${rep.contact_info}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <span className="text-xs font-bold text-slate-900">
                      {STATUS_LABELS[rep.status][language]}
                    </span>
                    <button
                      type="button"
                      onClick={() => openReportEditor(rep)}
                      className="px-3.5 py-2 rounded-lg bg-[#0A1628] hover:bg-[#132644] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Manage Status
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Resource Management Tab */}
      {activeTab === 'resources' && (
        <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <h2 className="text-lg font-bold text-slate-900">Emergency Resources Directory</h2>
            <button
              type="button"
              onClick={() => setShowAddResource((p) => !p)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{showAddResource ? 'Close Form' : 'Add Resource'}</span>
            </button>
          </div>

          {showAddResource && (
            <form onSubmit={handleAddResource} className="border border-slate-200 bg-slate-50 rounded-xl p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Facility Name</label>
                  <input
                    type="text"
                    required
                    value={resName}
                    onChange={(e) => setResName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
                  <select
                    value={resType}
                    onChange={(e) => setResType(e.target.value as ResourceType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {RESOURCE_TYPES.map((rt) => (
                      <option key={rt} value={rt}>
                        {RESOURCE_TYPE_LABELS[rt].en}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Street Address</label>
                  <input
                    type="text"
                    required
                    value={resAddress}
                    onChange={(e) => setResAddress(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
                  <input
                    type="text"
                    required
                    value={resCity}
                    onChange={(e) => setResCity(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    required
                    value={resPhone}
                    onChange={(e) => setResPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Emergency Shortcode (Optional)</label>
                  <input
                    type="text"
                    value={resEmergencyPhone}
                    onChange={(e) => setResEmergencyPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Latitude</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={resLat}
                    onChange={(e) => setResLat(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Longitude</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={resLng}
                    onChange={(e) => setResLng(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Operating Hours</label>
                  <input
                    type="text"
                    value={resHours}
                    onChange={(e) => setResHours(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex items-center gap-2 pt-5">
                  <input
                    id="resVerified"
                    type="checkbox"
                    checked={resVerified}
                    onChange={(e) => setResVerified(e.target.checked)}
                    className="w-4 h-4 accent-red-600"
                  />
                  <label htmlFor="resVerified" className="text-xs font-semibold text-slate-800">
                    Mark as Verified Official Resource
                  </label>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingResource}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0A1628] hover:bg-[#132644] text-white text-xs font-semibold cursor-pointer"
              >
                {savingResource && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save Emergency Resource</span>
              </button>
            </form>
          )}

          <div className="divide-y divide-slate-200">
            {resources.map((res) => (
              <div key={res.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={res.verified ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                      {res.verified ? 'Verified' : 'Unverified'}
                    </span>
                    <span aria-hidden="true" className="text-slate-400">·</span>
                    <span className="text-slate-600">{res.type}</span>
                    <span aria-hidden="true" className="text-slate-400">·</span>
                    <span className="text-slate-600">{res.city}</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900">{res.name}</p>
                  <p className="text-xs text-slate-500">
                    {res.address} · Tel: {res.phone}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleVerifyResource(res)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    {res.verified ? <ShieldAlert className="w-3.5 h-3.5 text-amber-600" /> : <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />}
                    <span>{res.verified ? 'Set Unverified' : 'Verify'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteResource(res)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-xs font-semibold text-red-600 cursor-pointer"
                    aria-label={`Delete ${res.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
