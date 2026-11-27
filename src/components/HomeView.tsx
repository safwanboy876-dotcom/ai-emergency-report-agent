import {
  AlertTriangle,
  Bot,
  Check,
  Compass,
  Copy,
  FileWarning,
  MapPin,
  PhoneCall,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import { UI_COPY } from '../i18n/translations';
import type { AppView, Language } from '../types';

interface HomeViewProps {
  language: Language;
  onNavigate: (view: AppView) => void;
}

const HELPLINES = [
  { code: '112', labelEn: 'National Emergency', labelTa: 'தேசிய அவசர எண்', noteEn: 'Police · Fire · Medical unified dispatch', noteTa: 'காவல் · தீ · மருத்துவ ஒருங்கிணைப்பு' },
  { code: '108', labelEn: 'Emergency Ambulance', labelTa: 'அவசர ஆம்புலன்ஸ்', noteEn: 'Free 24/7 medical transport & trauma', noteTa: '24/7 இலவச மருத்துவ ஆம்புலன்ஸ்' },
  { code: '100', labelEn: 'Police Control', labelTa: 'காவல் கட்டுப்பாடு', noteEn: 'Crime, assault, and public safety', noteTa: 'குற்றம் மற்றும் பொது பாதுகாப்பு' },
  { code: '101', labelEn: 'Fire & Rescue', labelTa: 'தீயணைப்பு & மீட்பு', noteEn: 'Fire outbreaks, gas leaks, entrapment', noteTa: 'தீ விபத்து மற்றும் மீட்புப் பணி' },
  { code: '1070', labelEn: 'Disaster Helpline', labelTa: 'பேரிடர் உதவி மையம்', noteEn: 'Floods, cyclones, and shelter relief', noteTa: 'வெள்ளம், புயல் மற்றும் நிவாரணம்' },
  { code: '1091', labelEn: 'Women Helpline', labelTa: 'பெண்கள் உதவி எண்', noteEn: 'Immediate safety and crisis assistance', noteTa: 'உடனடி பாதுகாப்பு மற்றும் உதவி' },
];

export function HomeView({ language, onNavigate }: HomeViewProps) {
  const t = UI_COPY[language];
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [teamImgFailed, setTeamImgFailed] = useState(false);

  const handleCopyNumber = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1800);
    }
  };

  return (
    <div className="space-y-16 pb-12">
      {/* Hero Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between bg-[#0F213D] border border-slate-800 rounded-2xl p-6 sm:p-8 lg:p-10">
          <div className="space-y-6">
            <div className="flex items-center gap-3 text-xs font-medium text-slate-300">
              <span>{t.brandName}</span>
              <span aria-hidden="true">·</span>
              <span className="text-red-400 font-semibold">24/7 Civic Incident Intake</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-tight [text-wrap:balance]">
              {t.heroTitle}
            </h1>

            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
              {t.heroSubtitle}
            </p>
          </div>

          <div className="pt-8 space-y-4">
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('report')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"
              >
                <FileWarning className="w-4 h-4" />
                <span>{t.btnReportEmergency}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('assistant')}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <Bot className="w-4 h-4 text-red-600" />
                <span>{t.btnAiAssistant}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('resources')}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#162C4E] hover:bg-[#1E3963] border border-slate-700 text-slate-100 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <MapPin className="w-4 h-4 text-red-400" />
                <span>{t.btnFindResources}</span>
              </button>
            </div>

            <div className="pt-2 flex items-center gap-4 text-sm text-slate-300">
              <button
                type="button"
                onClick={() => onNavigate('track')}
                className="inline-flex items-center gap-1.5 text-slate-200 hover:text-white underline underline-offset-4 cursor-pointer"
              >
                <Search className="w-4 h-4 text-red-400" />
                <span>{t.btnTrackReport}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-slate-800 bg-[#0F213D] min-h-[280px] lg:min-h-[420px]">
          {!heroImgFailed ? (
            <img
              src="/src/assets/images/hero_command_center_1795759875506.jpg"
              alt="Emergency coordination and dispatch operations center"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#0F213D] to-[#081222]">
              <ShieldCheck className="w-12 h-12 text-red-500 mb-3" />
              <p className="text-white font-semibold text-lg">{t.brandName}</p>
              <p className="text-slate-300 text-sm mt-1">{t.tagline}</p>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A1628]/90 via-[#0A1628]/25 to-transparent pointer-events-none" />
          <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-center justify-between gap-4 text-white">
            <div>
              <p className="text-xs font-medium text-red-300">English &amp; தமிழ் Bilingual Support</p>
              <p className="text-sm sm:text-base font-semibold mt-0.5">
                {language === 'ta'
                  ? 'நேரடி அவசர அறிக்கை மற்றும் சரிபார்க்கப்பட்ட வளங்கள்'
                  : 'Verified Emergency Directory & Structured Incident Intake'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Safety Disclaimer */}
      <section className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-5 sm:p-6 flex items-start gap-4">
        <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-slate-900">
            {language === 'ta' ? 'முக்கிய பாதுகாப்பு அறிவிப்பு' : 'Emergency Dispatch Notice'}
          </p>
          <p className="text-sm text-slate-700 leading-relaxed">{t.disclaimerBanner}</p>
        </div>
      </section>

      {/* How It Works */}
      <section className="space-y-6">
        <div className="space-y-2">
          <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">{t.howItWorksTitle}</h2>
          <p className="text-slate-300 text-sm sm:text-base">{t.howItWorksSubtitle}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { title: t.step1Title, desc: t.step1Desc, action: () => onNavigate('report'), cta: t.btnReportEmergency },
            { title: t.step2Title, desc: t.step2Desc, action: () => onNavigate('assistant'), cta: t.btnAiAssistant },
            { title: t.step3Title, desc: t.step3Desc, action: () => onNavigate('resources'), cta: t.btnFindResources },
            { title: t.step4Title, desc: t.step4Desc, action: () => onNavigate('track'), cta: t.btnTrackReport },
          ].map((step) => (
            <div
              key={step.title}
              className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-2.5">
                <h3 className="text-lg font-bold text-slate-900">{step.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{step.desc}</p>
              </div>
              <button
                type="button"
                onClick={step.action}
                className="self-start text-xs font-semibold text-red-600 hover:text-red-700 underline underline-offset-4 cursor-pointer"
              >
                {step.cta}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Emergency Helplines */}
      <section className="bg-white text-slate-900 rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">{t.emergencyContactsTitle}</h2>
            <p className="text-sm text-slate-600 mt-1">{t.emergencyContactsSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('resources')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0A1628] hover:bg-[#132644] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Compass className="w-4 h-4 text-red-400" />
            <span>{t.btnFindResources}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {HELPLINES.map((item) => (
            <div
              key={item.code}
              className="border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4 hover:border-slate-300 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-500">
                  {language === 'ta' ? item.labelTa : item.labelEn}
                </p>
                <p className="text-2xl font-bold font-mono tabular-nums text-red-600 mt-0.5">{item.code}</p>
                <p className="text-xs text-slate-600 mt-1">
                  {language === 'ta' ? item.noteTa : item.noteEn}
                </p>
              </div>
              <div className="flex flex-col gap-2 shrink-0">
                <a
                  href={`tel:${item.code}`}
                  className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-red-600 hover:bg-red-700 text-white transition-colors"
                  aria-label={`Call ${item.code}`}
                >
                  <PhoneCall className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => handleCopyNumber(item.code)}
                  className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                  aria-label={`Copy ${item.code}`}
                >
                  {copiedCode === item.code ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* About Us Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-slate-800 bg-[#0F213D] min-h-[260px]">
          {!teamImgFailed ? (
            <img
              src="/src/assets/images/about_response_team_1795759876698.jpg"
              alt="Emergency medical and fire rescue response crew"
              referrerPolicy="no-referrer"
              onError={() => setTeamImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center p-8 text-slate-300">
              <ShieldCheck className="w-12 h-12 text-red-500" />
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white text-slate-900 rounded-2xl border border-slate-200 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">{t.aboutTitle}</h2>
            <p className="text-base font-semibold text-red-600">{t.aboutLead}</p>
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed">{t.aboutBody}</p>
          </div>

          <ul className="space-y-3 border-t border-slate-200 pt-5 text-sm text-slate-700">
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
              <span>{t.aboutPoint1}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
              <span>{t.aboutPoint2}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
              <span>{t.aboutPoint3}</span>
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
