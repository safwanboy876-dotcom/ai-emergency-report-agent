import {
  ArrowLeft,
  Bell,
  Bot,
  FileWarning,
  Home,
  Languages,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  MapPin,
  Menu,
  RefreshCw,
  Search,
  Settings,
  Shield,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AiAssistantView } from './components/AiAssistantView';
import {
  LocationConsentModal,
  NotificationsDrawer,
  ProfileDrawer,
  SettingsModal,
} from './components/DrawersAndModals';
import { HomeView } from './components/HomeView';
import { ReportFormView, type PrefillReportData } from './components/ReportFormView';
import { ResourceFinderView } from './components/ResourceFinderView';
import { TrackReportView } from './components/TrackReportView';
import { UI_COPY } from './i18n/translations';
import type { AppView, EmergencyReport, PlatformNotification, UserPreferences } from './types';
import { apiFetch } from './utils/api';

const MY_REPORTS_STORAGE_KEY = 'aera_my_report_ids_v1';
const PREFS_STORAGE_KEY = 'aera_prefs_v1';

function loadMyReportIds(): string[] {
  try {
    const raw = localStorage.getItem(MY_REPORTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) {
      return { language: 'en', locationConsent: false, alertSounds: true, preferredCity: 'Chennai' };
    }
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      language: parsed.language === 'ta' ? 'ta' : 'en',
      locationConsent: Boolean(parsed.locationConsent),
      alertSounds: parsed.alertSounds !== false,
      preferredCity: typeof parsed.preferredCity === 'string' ? parsed.preferredCity : 'Chennai',
    };
  } catch {
    return { language: 'en', locationConsent: false, alertSounds: true, preferredCity: 'Chennai' };
  }
}

export default function App() {
  const [preferences, setPreferences] = useState<UserPreferences>(loadPreferences);
  const [activeView, setActiveView] = useState<AppView>('home');
  const [viewHistory, setViewHistory] = useState<AppView[]>([]);
  const [viewRefreshKey, setViewRefreshKey] = useState(0);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [notifications, setNotifications] = useState<PlatformNotification[]>([]);
  const [myReportIds, setMyReportIds] = useState<string[]>(loadMyReportIds);
  const [trackTargetId, setTrackTargetId] = useState<string | null>(null);
  const [reportPrefill, setReportPrefill] = useState<PrefillReportData | null>(null);

  // Admin auth held strictly in React memory (never persisted in localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);

  // Toast message for Location / Refresh / Language feedback
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [emblemFailed, setEmblemFailed] = useState(false);

  // Location consent modal promise bridge
  const [consentModalOpen, setConsentModalOpen] = useState(false);
  const consentResolverRef = useRef<((allowed: boolean) => void) | null>(null);

  const t = UI_COPY[preferences.language];

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const updatePreferences = (next: UserPreferences) => {
    setPreferences(next);
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const fetchNotifications = useCallback(async () => {
    try {
      const data = await apiFetch<{ notifications: PlatformNotification[] }>('/api/notifications');
      setNotifications(data.notifications);
    } catch {
      // keep existing notifications if offline
    }
  }, []);

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications]);

  const navigateTo = useCallback(
    (next: AppView) => {
      setMobileMenuOpen(false);
      setActiveView((current) => {
        if (current !== next) {
          setViewHistory((hist) => [...hist.slice(-10), current]);
        }
        return next;
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleBack = () => {
    if (viewHistory.length > 0) {
      const previous = viewHistory[viewHistory.length - 1];
      setViewHistory((hist) => hist.slice(0, -1));
      setActiveView(previous);
    } else {
      setActiveView('home');
    }
  };

  const handleRefresh = async () => {
    await fetchNotifications();
    setViewRefreshKey((k) => k + 1);
    showToast(preferences.language === 'ta' ? 'தகவல்கள் புதுப்பிக்கப்பட்டன' : 'Live data refreshed');
  };

  const handleLanguageToggle = () => {
    const nextLang = preferences.language === 'en' ? 'ta' : 'en';
    updatePreferences({ ...preferences, language: nextLang });
    showToast(nextLang === 'ta' ? 'மொழி தமிழ் என மாற்றப்பட்டது' : 'Language switched to English');
  };

  const requestLocationConsent = useCallback((): Promise<boolean> => {
    if (preferences.locationConsent) return Promise.resolve(true);
    setConsentModalOpen(true);
    return new Promise<boolean>((resolve) => {
      consentResolverRef.current = resolve;
    });
  }, [preferences.locationConsent]);

  const handleAcceptConsent = () => {
    setConsentModalOpen(false);
    updatePreferences({ ...preferences, locationConsent: true });
    consentResolverRef.current?.(true);
    consentResolverRef.current = null;
  };

  const handleDeclineConsent = () => {
    setConsentModalOpen(false);
    consentResolverRef.current?.(false);
    consentResolverRef.current = null;
  };

  const handleQuickLocationTrigger = async () => {
    const allowed = await requestLocationConsent();
    if (!allowed) return;
    if (!navigator.geolocation) {
      showToast('Browser geolocation is unavailable.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        showToast(`Location ready: ${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`);
      },
      () => {
        showToast('Could not read GPS location. Check browser permission.');
      },
      { timeout: 8000 }
    );
  };

  const handleReportSubmitted = (report: EmergencyReport) => {
    setMyReportIds((prev) => {
      const updated = [report.id, ...prev.filter((id) => id !== report.id)].slice(0, 20);
      try {
        localStorage.setItem(MY_REPORTS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore storage errors
      }
      return updated;
    });
    void fetchNotifications();
    if (preferences.alertSounds) {
      try {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 660;
        gain.gain.value = 0.05;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.14);
      } catch {
        // ignore audio context block
      }
    }
  };

  const handleTrackReport = (id: string) => {
    setTrackTargetId(id);
    navigateTo('track');
  };

  const handleCreateReportFromTriage = (prefill: PrefillReportData) => {
    setReportPrefill(prefill);
    navigateTo('report');
  };

  const handleMarkNotificationRead = async (id: number) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    } catch {
      // ignore
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
    } catch {
      // ignore
    }
  };

  const handleAdminLogout = async () => {
    if (adminToken) {
      try {
        await apiFetch('/api/admin/logout', { method: 'POST', token: adminToken });
      } catch {
        // ignore
      }
    }
    setAdminToken(null);
    setAdminEmail(null);
    showToast('Signed out from Administrator console.');
    if (activeView === 'admin') {
      navigateTo('home');
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const navItems: Array<{ id: AppView; label: string; Icon: typeof Home }> = [
    { id: 'home', label: t.navHome, Icon: Home },
    { id: 'report', label: t.navReport, Icon: FileWarning },
    { id: 'assistant', label: t.navAssistant, Icon: Bot },
    { id: 'resources', label: t.navResources, Icon: MapPin },
    { id: 'track', label: t.navTrack, Icon: Search },
    { id: 'admin', label: t.navAdmin, Icon: LayoutDashboard },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#0A1628] text-slate-100">
      {/* Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-40 bg-[#0A1628]/95 backdrop-blur-md border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-red-400 rounded-lg"
          >
            {!emblemFailed ? (
              <img
                src="/src/assets/images/agent_shield_emblem_1795759875589.jpg"
                alt="AI Emergency Report Agent emblem"
                referrerPolicy="no-referrer"
                onError={() => setEmblemFailed(true)}
                className="w-8 h-8 rounded-lg object-cover border border-slate-700"
              />
            ) : (
              <Shield className="w-7 h-7 text-red-500" />
            )}
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white">
              {t.brandName}
            </span>
          </button>

          {/* Zone 2: Single-line navigation links */}
          <nav className="hidden lg:flex items-center gap-6" aria-label="Primary Navigation">
            {navItems.map(({ id, label, Icon }) => {
              const active = activeView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigateTo(id)}
                  className={`inline-flex items-center gap-1.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 py-1 border-b-2 ${
                    active
                      ? 'text-white border-red-500'
                      : 'text-slate-300 border-transparent hover:text-white hover:border-slate-500'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-red-400' : 'text-slate-400'}`} />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary CTA + mobile menu toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('report')}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileWarning className="w-3.5 h-3.5" />
              <span>{t.primaryCta}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-800 bg-[#0F213D] px-4 py-3 space-y-1">
            {navItems.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => navigateTo(id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                  activeView === id ? 'bg-red-600 text-white' : 'text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Workspace Utility Toolbar (all functional utility icons) */}
      <div className="border-b border-slate-800/80 bg-[#0D1C33]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBack}
              disabled={activeView === 'home' && viewHistory.length === 0}
              aria-label={t.back}
              title={t.back}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#142847] hover:bg-[#1B345B] disabled:opacity-40 text-xs font-medium text-slate-200 cursor-pointer disabled:cursor-default whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t.back}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleRefresh()}
              aria-label={t.refresh}
              title={t.refresh}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#142847] hover:bg-[#1B345B] text-xs font-medium text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.refresh}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleQuickLocationTrigger()}
              aria-label="Share GPS Location"
              title="Share GPS Location"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#142847] hover:bg-[#1B345B] text-slate-200 cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-red-400" />
            </button>

            <button
              type="button"
              onClick={() => navigateTo('resources')}
              aria-label="Open Emergency Resource Map"
              title="Open Emergency Resource Map"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#142847] hover:bg-[#1B345B] text-slate-200 cursor-pointer"
            >
              <MapIcon className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => navigateTo('track')}
              aria-label="Search Report ID"
              title="Search Report ID"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#142847] hover:bg-[#1B345B] text-slate-200 cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleLanguageToggle}
              aria-label="Switch Language English / Tamil"
              title="Switch Language English / Tamil"
              className="inline-flex items-center gap-1.5 px-3 h-10 rounded-lg bg-[#142847] hover:bg-[#1B345B] text-xs font-semibold text-slate-100 cursor-pointer whitespace-nowrap"
            >
              <Languages className="w-4 h-4 text-red-400" />
              <span>{preferences.language === 'en' ? 'EN / தமிழ்' : 'தமிழ் / EN'}</span>
            </button>

            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label={t.notificationsTitle}
              title={t.notificationsTitle}
              className="relative inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#142847] hover:bg-[#1B345B] text-slate-200 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              aria-label={t.profileTitle}
              title={t.profileTitle}
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#142847] hover:bg-[#1B345B] text-slate-200 cursor-pointer"
            >
              <User className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={t.settingsTitle}
              title={t.settingsTitle}
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#142847] hover:bg-[#1B345B] text-slate-200 cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>

            {adminToken && (
              <button
                type="button"
                onClick={() => void handleAdminLogout()}
                aria-label={t.logout}
                title={t.logout}
                className="inline-flex items-center gap-1.5 px-3 h-10 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">{t.logout}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Transient Feedback Toast */}
      {toastMsg && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4 w-full">
          <div className="bg-white text-slate-900 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-3">
            <span>{toastMsg}</span>
            <button type="button" onClick={() => setToastMsg(null)} className="text-slate-500 hover:text-slate-900 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {activeView === 'home' && <HomeView language={preferences.language} onNavigate={navigateTo} />}

        {activeView === 'report' && (
          <ReportFormView
            key={`report-${viewRefreshKey}`}
            language={preferences.language}
            locationConsent={preferences.locationConsent}
            onRequestLocationConsent={requestLocationConsent}
            prefill={reportPrefill}
            onClearPrefill={() => setReportPrefill(null)}
            onReportSubmitted={handleReportSubmitted}
            onTrackReport={handleTrackReport}
            onOpenMyReports={() => setProfileOpen(true)}
          />
        )}

        {activeView === 'assistant' && (
          <AiAssistantView
            key={`ai-${viewRefreshKey}`}
            language={preferences.language}
            onCreateReportFromTriage={handleCreateReportFromTriage}
          />
        )}

        {activeView === 'resources' && (
          <ResourceFinderView
            key={`res-${viewRefreshKey}`}
            language={preferences.language}
            locationConsent={preferences.locationConsent}
            onRequestLocationConsent={requestLocationConsent}
          />
        )}

        {activeView === 'track' && (
          <TrackReportView
            key={`track-${viewRefreshKey}`}
            language={preferences.language}
            initialReportId={trackTargetId}
            myReportIds={myReportIds}
            adminToken={adminToken}
          />
        )}

        {activeView === 'admin' && (
          <AdminDashboardView
            key={`admin-${viewRefreshKey}`}
            language={preferences.language}
            adminToken={adminToken}
            adminEmail={adminEmail}
            onLoginSuccess={(token, email) => {
              setAdminToken(token);
              setAdminEmail(email);
            }}
            onLogout={() => void handleAdminLogout()}
            onDataMutated={() => void fetchNotifications()}
          />
        )}
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-slate-800 bg-[#081120] py-8 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400">
          <div className="space-y-1">
            <p className="font-semibold text-slate-200">{t.footerCopy}</p>
            <p>Emergency intake &amp; bilingual triage platform. Call 112 / 108 directly for active life threats.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => navigateTo('report')} className="hover:text-white cursor-pointer">
              {t.navReport}
            </button>
            <button type="button" onClick={() => navigateTo('assistant')} className="hover:text-white cursor-pointer">
              {t.navAssistant}
            </button>
            <button type="button" onClick={() => navigateTo('resources')} className="hover:text-white cursor-pointer">
              {t.navResources}
            </button>
            <button type="button" onClick={() => navigateTo('track')} className="hover:text-white cursor-pointer">
              {t.navTrack}
            </button>
            <button type="button" onClick={() => navigateTo('admin')} className="hover:text-white cursor-pointer">
              {t.navAdmin}
            </button>
          </div>
        </div>
      </footer>

      {/* Drawers & Modals */}
      <LocationConsentModal
        open={consentModalOpen}
        language={preferences.language}
        onAccept={handleAcceptConsent}
        onDecline={handleDeclineConsent}
      />

      <NotificationsDrawer
        open={notificationsOpen}
        language={preferences.language}
        notifications={notifications}
        onClose={() => setNotificationsOpen(false)}
        onMarkRead={(id) => void handleMarkNotificationRead(id)}
        onMarkAllRead={() => void handleMarkAllNotificationsRead()}
        onTrackReport={handleTrackReport}
      />

      <ProfileDrawer
        open={profileOpen}
        language={preferences.language}
        myReportIds={myReportIds}
        adminEmail={adminEmail}
        onClose={() => setProfileOpen(false)}
        onTrackReport={handleTrackReport}
        onNavigate={navigateTo}
        onLogout={() => void handleAdminLogout()}
      />

      <SettingsModal
        open={settingsOpen}
        preferences={preferences}
        onUpdate={updatePreferences}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
