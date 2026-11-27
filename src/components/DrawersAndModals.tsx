import {
  Bell,
  CheckCheck,
  ClipboardList,
  Globe,
  LogOut,
  MapPin,
  Search,
  Settings,
  Shield,
  User,
  X,
} from 'lucide-react';
import { UI_COPY } from '../i18n/translations';
import type { AppView, Language, PlatformNotification, UserPreferences } from '../types';
import { formatDateTime } from '../utils/api';

interface LocationConsentModalProps {
  open: boolean;
  language: Language;
  onAccept: () => void;
  onDecline: () => void;
}

export function LocationConsentModal({ open, language, onAccept, onDecline }: LocationConsentModalProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-[#0A1628]/80 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
            <MapPin className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {language === 'ta' ? 'இருப்பிடப் பகிர்வு ஒப்புதல்' : 'Location Sharing Consent'}
            </h2>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              {language === 'ta'
                ? 'உங்கள் துல்லியமான ஆயத்தொலைவுகளை அறிக்கையில் இணைக்க அல்லது அருகிலுள்ள அவசர வளங்களைக் கண்டறிய மட்டுமே உங்கள் இருப்பிடம் பயன்படுத்தப்படும்.'
                : 'Your browser GPS coordinates will only be used to attach your location to an emergency report or calculate distances to nearby verified emergency facilities.'}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onDecline}
            className="px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 text-sm font-semibold cursor-pointer"
          >
            {language === 'ta' ? 'வேண்டாம்' : 'Decline'}
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
          >
            {language === 'ta' ? 'அனுமதி & பகிர்' : 'Allow & Share Location'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface NotificationsDrawerProps {
  open: boolean;
  language: Language;
  notifications: PlatformNotification[];
  onClose: () => void;
  onMarkRead: (id: number) => void;
  onMarkAllRead: () => void;
  onTrackReport: (reportId: string) => void;
}

export function NotificationsDrawer({
  open,
  language,
  notifications,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onTrackReport,
}: NotificationsDrawerProps) {
  if (!open) return null;
  const t = UI_COPY[language];

  return (
    <div className="fixed inset-0 z-50 bg-[#0A1628]/70 backdrop-blur-xs flex justify-end" role="dialog" aria-modal="true">
      <div className="bg-white text-slate-900 w-full max-w-md h-full border-l border-slate-200 flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-red-600" />
            <h2 className="text-base font-bold text-slate-900">{t.notificationsTitle}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>{t.markAllRead}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
          {notifications.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 text-center">No notifications yet.</p>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 space-y-1.5 ${n.is_read ? 'bg-white' : 'bg-red-50/35'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">{n.title}</p>
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(n.id)}
                      className="text-xs font-semibold text-red-600 hover:underline shrink-0 cursor-pointer"
                    >
                      Mark read
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{n.message}</p>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs font-mono tabular-nums text-slate-500">{formatDateTime(n.created_at)}</span>
                  {n.report_id && (
                    <button
                      type="button"
                      onClick={() => {
                        onMarkRead(n.id);
                        onTrackReport(n.report_id!);
                        onClose();
                      }}
                      className="text-xs font-semibold text-[#0A1628] hover:underline cursor-pointer"
                    >
                      Track {n.report_id}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

interface ProfileDrawerProps {
  open: boolean;
  language: Language;
  myReportIds: string[];
  adminEmail: string | null;
  onClose: () => void;
  onTrackReport: (id: string) => void;
  onNavigate: (view: AppView) => void;
  onLogout: () => void;
}

export function ProfileDrawer({
  open,
  language,
  myReportIds,
  adminEmail,
  onClose,
  onTrackReport,
  onNavigate,
  onLogout,
}: ProfileDrawerProps) {
  if (!open) return null;
  const t = UI_COPY[language];

  return (
    <div className="fixed inset-0 z-50 bg-[#0A1628]/70 backdrop-blur-xs flex justify-end" role="dialog" aria-modal="true">
      <div className="bg-white text-slate-900 w-full max-w-md h-full border-l border-slate-200 flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <User className="w-5 h-5 text-red-600" />
            <h2 className="text-base font-bold text-slate-900">{t.profileTitle}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-6 overflow-y-auto flex-1">
          <div className="border border-slate-200 rounded-xl p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-500">Current Access Role</p>
            <p className="text-sm font-bold text-slate-900">
              {adminEmail ? `Authorized Administrator (${adminEmail})` : 'Public Citizen Reporter'}
            </p>
            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onNavigate('admin');
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0A1628] text-white text-xs font-semibold cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-red-400" />
                <span>{adminEmail ? 'Open Admin Dashboard' : 'Administrator Sign In'}</span>
              </button>
              {adminEmail && (
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t.logout}</span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <ClipboardList className="w-4 h-4 text-red-600" />
                <span>Submitted Reports (This Browser)</span>
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">{myReportIds.length}</span>
            </div>

            {myReportIds.length === 0 ? (
              <div className="border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-3">
                <p>You have not submitted an emergency report from this browser session yet.</p>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('report');
                    onClose();
                  }}
                  className="px-3.5 py-2 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                >
                  {t.btnReportEmergency}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl">
                {myReportIds.map((id) => (
                  <div key={id} className="p-3.5 flex items-center justify-between gap-3">
                    <span className="font-mono text-sm font-bold text-slate-900">{id}</span>
                    <button
                      type="button"
                      onClick={() => {
                        onTrackReport(id);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-900 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Track</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface SettingsModalProps {
  open: boolean;
  preferences: UserPreferences;
  onUpdate: (next: UserPreferences) => void;
  onClose: () => void;
}

export function SettingsModal({ open, preferences, onUpdate, onClose }: SettingsModalProps) {
  if (!open) return null;
  const t = UI_COPY[preferences.language];

  return (
    <div className="fixed inset-0 z-50 bg-[#0A1628]/75 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-5 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-red-600" />
            <h2 className="text-lg font-bold text-slate-900">{t.settingsTitle}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 text-sm">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-slate-600" />
                <span>Interface &amp; AI Language</span>
              </p>
              <p className="text-xs text-slate-500">Switch between English and Tamil</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => onUpdate({ ...preferences, language: 'en' })}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  preferences.language === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ ...preferences, language: 'ta' })}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  preferences.language === 'ta' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                தமிழ்
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <div>
              <p className="font-semibold text-slate-900">GPS Location Consent</p>
              <p className="text-xs text-slate-500">Allow sharing browser coordinates on request</p>
            </div>
            <input
              type="checkbox"
              checked={preferences.locationConsent}
              onChange={(e) => onUpdate({ ...preferences, locationConsent: e.target.checked })}
              aria-label="Allow GPS Location Consent"
              className="w-4 h-4 accent-red-600 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <div>
              <p className="font-semibold text-slate-900">Submission Confirmation Chime</p>
              <p className="text-xs text-slate-500">Audio cue when a report ID is generated</p>
            </div>
            <input
              type="checkbox"
              checked={preferences.alertSounds}
              onChange={(e) => onUpdate({ ...preferences, alertSounds: e.target.checked })}
              aria-label="Enable submission confirmation chime"
              className="w-4 h-4 accent-red-600 cursor-pointer"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#0A1628] text-white text-sm font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
