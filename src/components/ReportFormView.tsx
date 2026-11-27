import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  FileUp,
  Loader2,
  MapPin,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { CATEGORY_LABELS, STATUS_LABELS, UI_COPY, URGENCY_LABELS } from '../i18n/translations';
import type { EmergencyCategory, EmergencyReport, Language, UrgencyLevel } from '../types';
import { apiFetch, formatDateTime } from '../utils/api';

export interface PrefillReportData {
  category?: EmergencyCategory;
  urgency?: UrgencyLevel;
  description?: string;
  aiSummary?: string;
}

interface ReportFormViewProps {
  language: Language;
  locationConsent: boolean;
  onRequestLocationConsent: () => Promise<boolean>;
  prefill: PrefillReportData | null;
  onClearPrefill: () => void;
  onReportSubmitted: (report: EmergencyReport) => void;
  onTrackReport: (reportId: string) => void;
  onOpenMyReports: () => void;
}

const CATEGORIES: EmergencyCategory[] = [
  'Medical',
  'Fire',
  'Crime & Safety',
  'Road Accident',
  'Natural Disaster',
  'Utility Hazard',
  'Missing Person',
  'Other',
];

const URGENCIES: UrgencyLevel[] = ['Critical', 'High', 'Moderate', 'Low'];

function toLocalDatetimeValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}`;
}

export function ReportFormView({
  language,
  locationConsent,
  onRequestLocationConsent,
  prefill,
  onClearPrefill,
  onReportSubmitted,
  onTrackReport,
  onOpenMyReports,
}: ReportFormViewProps) {
  const t = UI_COPY[language];

  const [reporterName, setReporterName] = useState('');
  const [category, setCategory] = useState<EmergencyCategory>(prefill?.category || 'Medical');
  const [urgency, setUrgency] = useState<UrgencyLevel>(prefill?.urgency || 'High');
  const [description, setDescription] = useState(prefill?.description || '');
  const [aiSummary, setAiSummary] = useState(prefill?.aiSummary || '');
  const [locationText, setLocationText] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [incidentDatetime, setIncidentDatetime] = useState(() => toLocalDatetimeValue(new Date()));
  const [contactInfo, setContactInfo] = useState('');
  const [imageData, setImageData] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string | null>(null);

  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedReport, setSubmittedReport] = useState<EmergencyReport | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (prefill) {
      if (prefill.category) setCategory(prefill.category);
      if (prefill.urgency) setUrgency(prefill.urgency);
      if (prefill.description) setDescription(prefill.description);
      if (prefill.aiSummary) setAiSummary(prefill.aiSummary);
      onClearPrefill();
    }
  }, [prefill, onClearPrefill]);

  const handleUseLocation = async () => {
    setErrorMsg(null);
    const granted = locationConsent || (await onRequestLocationConsent());
    if (!granted) return;

    if (!navigator.geolocation) {
      setErrorMsg('Geolocation is not supported by this browser. Please enter your address manually.');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setLatitude(lat);
        setLongitude(lng);
        try {
          const geo = await apiFetch<{ displayName: string }>(
            `/api/reverse-geocode?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
          );
          setLocationText(geo.displayName);
        } catch {
          setLocationText(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        setErrorMsg(`Unable to access location (${err.message}). Please type the street or landmark manually.`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorMsg('Please upload a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setErrorMsg('Selected image exceeds 3 MB. Please choose a smaller photo.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageData(reader.result);
        setImageName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (description.trim().length < 10) {
      setErrorMsg('Please describe the emergency in at least 10 characters.');
      return;
    }
    if (locationText.trim().length < 3) {
      setErrorMsg('Please enter the incident location or share GPS coordinates.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiFetch<EmergencyReport>('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          reporter_name: reporterName.trim() || null,
          category,
          urgency,
          description: description.trim(),
          location_text: locationText.trim(),
          latitude,
          longitude,
          incident_datetime: incidentDatetime ? new Date(incidentDatetime).toISOString() : new Date().toISOString(),
          contact_info: contactInfo.trim() || null,
          image_data: imageData,
          ai_summary: aiSummary.trim() || null,
        }),
      });
      setSubmittedReport(created);
      onReportSubmitted(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
    } catch {
      // ignore clipboard fallback
    }
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const handleResetForm = () => {
    setSubmittedReport(null);
    setReporterName('');
    setDescription('');
    setAiSummary('');
    setLocationText('');
    setLatitude(null);
    setLongitude(null);
    setIncidentDatetime(toLocalDatetimeValue(new Date()));
    setContactInfo('');
    setImageData(null);
    setImageName(null);
    setErrorMsg(null);
  };

  if (submittedReport) {
    return (
      <div className="max-w-2xl mx-auto bg-white text-slate-900 rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-2xl font-bold text-slate-900">{t.reportSuccessTitle}</h2>
            <p className="text-sm text-slate-600">{t.reportSuccessNote}</p>
          </div>
        </div>

        <div className="border-y border-slate-200 py-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Unique Report ID</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">{submittedReport.id}</p>
            </div>
            <button
              type="button"
              onClick={() => handleCopyId(submittedReport.id)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer"
            >
              {copiedId ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              <span>{copiedId ? 'Copied' : 'Copy ID'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 text-sm">
            <div>
              <p className="text-xs text-slate-500">Status</p>
              <p className="font-semibold text-amber-700 mt-0.5">{STATUS_LABELS[submittedReport.status][language]}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Category</p>
              <p className="font-semibold text-slate-900 mt-0.5">{CATEGORY_LABELS[submittedReport.category][language]}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Logged At</p>
              <p className="font-mono text-xs tabular-nums text-slate-800 mt-1">{formatDateTime(submittedReport.created_at)}</p>
            </div>
          </div>

          <div className="text-sm text-slate-700">
            <p className="text-xs text-slate-500">Location</p>
            <p className="mt-0.5">{submittedReport.location_text}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onTrackReport(submittedReport.id)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>{t.btnTrackReport}</span>
          </button>

          <button
            type="button"
            onClick={onOpenMyReports}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0A1628] hover:bg-[#132644] text-white text-sm font-semibold cursor-pointer"
          >
            <ClipboardList className="w-4 h-4" />
            <span>View My Reports</span>
          </button>

          <button
            type="button"
            onClick={handleResetForm}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-800 text-sm font-medium cursor-pointer"
          >
            <span>Submit Another Report</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">{t.reportTitle}</h1>
        <p className="text-sm sm:text-base text-slate-300">{t.reportSubtitle}</p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6"
      >
        {errorMsg && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label htmlFor="category" className="block text-sm font-semibold text-slate-800">
              {t.emergencyCategory} <span className="text-red-600">*</span>
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value as EmergencyCategory)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat][language]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="urgency" className="block text-sm font-semibold text-slate-800">
              {t.urgencyLevel} <span className="text-red-600">*</span>
            </label>
            <select
              id="urgency"
              value={urgency}
              onChange={(e) => setUrgency(e.target.value as UrgencyLevel)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600"
            >
              {URGENCIES.map((u) => (
                <option key={u} value={u}>
                  {URGENCY_LABELS[u][language]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="description" className="block text-sm font-semibold text-slate-800">
            {t.incidentDescription} <span className="text-red-600">*</span>
          </label>
          <textarea
            id="description"
            rows={4}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t.incidentDescriptionPlaceholder}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-600"
          />
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="location" className="block text-sm font-semibold text-slate-800">
              {t.locationLabel} <span className="text-red-600">*</span>
            </label>
            <button
              type="button"
              onClick={handleUseLocation}
              disabled={locating}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A1628] hover:bg-[#132644] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5 text-red-400" />}
              <span>{t.useMyLocation}</span>
            </button>
          </div>
          <input
            id="location"
            type="text"
            required
            value={locationText}
            onChange={(e) => setLocationText(e.target.value)}
            placeholder={t.locationPlaceholder}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-600"
          />
          {latitude !== null && longitude !== null && (
            <p className="text-xs font-mono tabular-nums text-emerald-700">
              GPS Verified: {latitude.toFixed(5)}, {longitude.toFixed(5)}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label htmlFor="incidentDatetime" className="block text-sm font-semibold text-slate-800">
              {t.dateTimeLabel}
            </label>
            <input
              id="incidentDatetime"
              type="datetime-local"
              value={incidentDatetime}
              onChange={(e) => setIncidentDatetime(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reporterName" className="block text-sm font-semibold text-slate-800">
              {t.reporterName}
            </label>
            <input
              id="reporterName"
              type="text"
              value={reporterName}
              onChange={(e) => setReporterName(e.target.value)}
              placeholder={t.reporterNamePlaceholder}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label htmlFor="contactInfo" className="block text-sm font-semibold text-slate-800">
              {t.contactInfoLabel}
            </label>
            <input
              id="contactInfo"
              type="text"
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              placeholder={t.contactInfoPlaceholder}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="imageUpload" className="block text-sm font-semibold text-slate-800">
              {t.imageUploadLabel}
            </label>
            <div className="flex items-center gap-3">
              <label
                htmlFor="imageUpload"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium cursor-pointer"
              >
                <FileUp className="w-4 h-4 text-slate-500" />
                <span>{imageName ? 'Change Photo' : 'Upload Photo'}</span>
              </label>
              <input
                id="imageUpload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageChange}
                className="sr-only"
              />
              <span className="text-xs text-slate-500 truncate">{imageName || t.imageUploadHint}</span>
            </div>
          </div>
        </div>

        {imageData && (
          <div className="flex items-center gap-4 border border-slate-200 rounded-xl p-3 bg-slate-50">
            <img
              src={imageData}
              alt="Uploaded incident preview"
              className="w-20 h-20 object-cover rounded-lg border border-slate-200"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-800 truncate">{imageName}</p>
              <p className="text-xs text-slate-500">Ready to attach securely to report</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setImageData(null);
                setImageName(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Remove</span>
            </button>
          </div>
        )}

        <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-slate-500 max-w-md">
            For life-threatening emergencies, also dial <strong className="text-slate-900">112</strong> or{' '}
            <strong className="text-slate-900">108</strong> immediately.
          </p>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{submitting ? t.submitting : t.submitReport}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
