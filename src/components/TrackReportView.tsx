import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Shield,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CATEGORY_LABELS, STATUS_LABELS, UI_COPY, URGENCY_LABELS } from '../i18n/translations';
import type { EmergencyReport, Language, ReportStatus } from '../types';
import { apiFetch, buildOsmDirectionsUrl, formatDateTime } from '../utils/api';

interface TrackReportViewProps {
  language: Language;
  initialReportId: string | null;
  myReportIds: string[];
  adminToken: string | null;
}

const SAMPLE_IDS = ['EMG-2026-1042A', 'EMG-2026-1043B', 'EMG-2026-1039C'];

function getStatusBadgeInfo(status: ReportStatus) {
  switch (status) {
    case 'Pending':
      return { color: 'text-amber-700', Icon: Clock };
    case 'In Progress':
      return { color: 'text-red-600', Icon: Shield };
    case 'Resolved':
    case 'Closed':
      return { color: 'text-emerald-700', Icon: CheckCircle2 };
  }
}

export function TrackReportView({
  language,
  initialReportId,
  myReportIds,
  adminToken,
}: TrackReportViewProps) {
  const t = UI_COPY[language];
  const [queryId, setQueryId] = useState(initialReportId || myReportIds[0] || 'EMG-2026-1042A');
  const [report, setReport] = useState<EmergencyReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const lookupReport = useCallback(
    async (idToFind: string) => {
      const cleaned = idToFind.trim().toUpperCase();
      if (!cleaned) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const data = await apiFetch<EmergencyReport>(`/api/reports/track/${encodeURIComponent(cleaned)}`, {
          token: adminToken,
        });
        setReport(data);
      } catch (err) {
        setReport(null);
        setErrorMsg(err instanceof Error ? err.message : 'Unable to locate report.');
      } finally {
        setLoading(false);
      }
    },
    [adminToken]
  );

  useEffect(() => {
    if (initialReportId) {
      setQueryId(initialReportId);
      void lookupReport(initialReportId);
    } else if (!report && queryId) {
      void lookupReport(queryId);
    }
  }, [initialReportId]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void lookupReport(queryId);
  };

  const quickIds = Array.from(new Set([...myReportIds, ...SAMPLE_IDS])).slice(0, 6);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">{t.trackTitle}</h1>
        <p className="text-sm sm:text-base text-slate-300">{t.trackSubtitle}</p>
      </div>

      {/* Search Card */}
      <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-6 space-y-4">
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={queryId}
              onChange={(e) => setQueryId(e.target.value)}
              placeholder={t.trackPlaceholder}
              aria-label={t.trackPlaceholder}
              className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-3 text-sm font-mono uppercase text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>{t.trackSearchBtn}</span>
          </button>

          {report && (
            <button
              type="button"
              onClick={() => void lookupReport(report.id)}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-800 text-sm font-medium cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>{t.refresh}</span>
            </button>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 font-medium">Quick lookup:</span>
          {quickIds.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setQueryId(id);
                void lookupReport(id);
              }}
              className={`px-2.5 py-1.5 rounded-lg font-mono tabular-nums font-semibold transition-colors cursor-pointer ${
                report?.id === id
                  ? 'bg-[#0A1628] text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              {id}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="bg-white rounded-2xl border border-red-200 p-5 text-red-800 text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {report && (
        <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
          {/* Header summary */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>{CATEGORY_LABELS[report.category][language]}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-red-600">{URGENCY_LABELS[report.urgency][language]}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{formatDateTime(report.created_at)}</span>
              </div>
              <h2 className="text-2xl font-bold font-mono tabular-nums text-slate-900">{report.id}</h2>
            </div>

            {(() => {
              const info = getStatusBadgeInfo(report.status);
              const StatusIcon = info.Icon;
              return (
                <div className={`inline-flex items-center gap-2 text-sm font-bold ${info.color}`}>
                  <StatusIcon className="w-5 h-5" />
                  <span>{STATUS_LABELS[report.status][language]}</span>
                </div>
              );
            })()}
          </div>

          {/* Details grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div className="space-y-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">Incident Description</p>
                <p className="text-slate-800 mt-1 leading-relaxed">{report.description}</p>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-500">Location</p>
                <p className="text-slate-800 mt-1 flex items-start gap-1.5">
                  <MapPin className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{report.location_text}</span>
                </p>
                {typeof report.latitude === 'number' && typeof report.longitude === 'number' && (
                  <a
                    href={buildOsmDirectionsUrl(report.latitude, report.longitude)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline mt-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="font-mono tabular-nums">
                      View on Map ({report.latitude.toFixed(4)}, {report.longitude.toFixed(4)})
                    </span>
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">Reporter</p>
                <p className="text-slate-800 mt-0.5">{report.reporter_name || 'Anonymous'}</p>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-500">Assigned Response Unit</p>
                <p className="text-slate-800 mt-0.5 font-medium">
                  {report.assigned_unit || 'Pending coordinator assignment'}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-500">Incident Timestamp</p>
                <p className="font-mono text-xs tabular-nums text-slate-800 mt-0.5">
                  {formatDateTime(report.incident_datetime)}
                </p>
              </div>

              {report.image_path && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 mb-1.5">Attached Photo</p>
                  <img
                    src={report.image_path}
                    alt={`Uploaded evidence for ${report.id}`}
                    className="w-48 h-32 object-cover rounded-xl border border-slate-200"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Status History Timeline */}
          <div className="border-t border-slate-200 pt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">Status History</h3>
              <span className="text-xs text-slate-500">
                Status updates are restricted to authorized administrators.
              </span>
            </div>

            <ol className="space-y-4">
              {(report.history || []).map((entry) => (
                <li key={entry.id} className="flex items-start gap-3.5 border-b border-slate-100 pb-3.5 last:border-0 last:pb-0">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#0A1628] mt-1.5 shrink-0" />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">{STATUS_LABELS[entry.status][language]}</span>
                      <span className="text-xs font-mono tabular-nums text-slate-500">
                        {formatDateTime(entry.created_at)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700">{entry.note}</p>
                    <p className="text-xs text-slate-500">Updated by: {entry.updated_by}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
