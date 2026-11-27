import {
  AlertTriangle,
  Bot,
  ExternalLink,
  FilePlus2,
  Loader2,
  PhoneCall,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { CATEGORY_LABELS, RESOURCE_TYPE_LABELS, UI_COPY, URGENCY_LABELS } from '../i18n/translations';
import type { AiChatMessage, AiTriageResponse, Language } from '../types';
import { apiFetch, buildOsmDirectionsUrl } from '../utils/api';
import type { PrefillReportData } from './ReportFormView';

interface AiAssistantViewProps {
  language: Language;
  onCreateReportFromTriage: (prefill: PrefillReportData) => void;
}

const SAMPLE_PROMPTS: Record<Language, string[]> = {
  en: [
    'Someone collapsed at Chennai Central station and is breathing slowly. What should I do?',
    'Electrical transformer sparking and smoking near our apartment gate.',
    'Road accident on highway with a person bleeding from the arm.',
  ],
  ta: [
    'சென்னை சென்ட்ரல் அருகே ஒருவர் மயங்கி விழுந்துவிட்டார், மூச்சு மெதுவாக உள்ளது. என்ன செய்ய வேண்டும்?',
    'எங்கள் தெருவில் மின்மாற்றியில் தீப்பொறி மற்றும் புகை வருகிறது.',
    'சாலை விபத்தில் ஒருவருக்கு கையில் பலத்த காயம் ஏற்பட்டுள்ளது.',
  ],
};

export function AiAssistantView({ language, onCreateReportFromTriage }: AiAssistantViewProps) {
  const t = UI_COPY[language];
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (trimmed.length < 3 || loading) return;

    setErrorMsg(null);
    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const triage = await apiFetch<AiTriageResponse>('/api/ai/triage', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          preferredLanguage: language,
          history: messages.map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const assistantMsg: AiChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: triage.reply,
        triage,
        timestamp: new Date().toISOString(),
      };
      setMessages([...nextMessages, assistantMsg]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach AI Emergency Assistant.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">{t.assistantTitle}</h1>
        <p className="text-sm sm:text-base text-slate-300">{t.assistantSubtitle}</p>
      </div>

      <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 overflow-hidden flex flex-col min-h-[540px]">
        {/* Notice Bar */}
        <div className="bg-slate-50 border-b border-slate-200 px-5 py-3 flex items-center justify-between gap-4 text-xs text-slate-700">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
            <span>
              {language === 'ta'
                ? 'AI வழிகாட்டுதல் மட்டுமே · உடனடி உதவிக்கு 112 / 108 அழைக்கவும்'
                : 'AI guidance only · Never claims dispatch without confirmation · Dial 112 / 108 for active danger'}
            </span>
          </div>
          <span className="font-semibold text-slate-900 whitespace-nowrap shrink-0">
            {language === 'ta' ? 'தமிழ் / EN' : 'EN / தமிழ்'}
          </span>
        </div>

        {/* Conversation Area */}
        <div className="flex-1 p-5 sm:p-6 space-y-5 overflow-y-auto max-h-[600px]">
          {messages.length === 0 && (
            <div className="space-y-5 py-6">
              <div className="flex items-start gap-3 max-w-2xl">
                <div className="w-9 h-9 rounded-xl bg-[#0A1628] text-white flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5 text-red-400" />
                </div>
                <div className="space-y-2 text-sm text-slate-700">
                  <p className="font-semibold text-slate-900">
                    {language === 'ta'
                      ? 'வணக்கம். உங்கள் அவசர நிலையை இங்கே விவரிக்கவும்.'
                      : 'Describe the emergency situation in English or Tamil.'}
                  </p>
                  <p>
                    {language === 'ta'
                      ? 'நான் அவசர வகை, தீவிர நிலை, உடனடி பாதுகாப்பு படிகள் மற்றும் சரிபார்க்கப்பட்ட வளங்களை வழங்குவேன்.'
                      : 'I will identify the emergency category, classify urgency, ask clarifying questions, share immediate safety steps, and match verified facilities.'}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500">
                  {language === 'ta' ? 'மாதிரி சூழ்நிலைகள்:' : 'Quick Example Scenarios:'}
                </p>
                <div className="flex flex-col sm:flex-row flex-wrap gap-2">
                  {SAMPLE_PROMPTS[language].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => void sendPrompt(sample)}
                      className="text-left text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 hover:border-red-300 hover:bg-red-50/50 text-slate-700 transition-colors cursor-pointer"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {msg.role === 'user' ? (
                <div className="max-w-xl rounded-2xl bg-[#0A1628] text-white px-4 py-3 text-sm leading-relaxed">
                  {msg.text}
                </div>
              ) : (
                <div className="w-full max-w-3xl space-y-4 border border-slate-200 rounded-2xl p-5 bg-slate-50/70">
                  {msg.triage && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span className="text-slate-900">{CATEGORY_LABELS[msg.triage.category][msg.triage.language]}</span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span
                          className={
                            msg.triage.urgency === 'Critical' || msg.triage.urgency === 'High'
                              ? 'text-red-600 inline-flex items-center gap-1'
                              : 'text-amber-700 inline-flex items-center gap-1'
                          }
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>{URGENCY_LABELS[msg.triage.urgency][msg.triage.language]}</span>
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          onCreateReportFromTriage({
                            category: msg.triage!.category,
                            urgency: msg.triage!.urgency,
                            description: `${messages.find((m) => m.role === 'user')?.text || ''}\n\nAI Assessment: ${msg.triage!.reply}`.trim(),
                            aiSummary: msg.triage!.reply,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <FilePlus2 className="w-3.5 h-3.5" />
                        <span>{t.prefillReport}</span>
                      </button>
                    </div>
                  )}

                  <p className="text-sm text-slate-900 leading-relaxed whitespace-pre-line">{msg.text}</p>

                  {msg.triage && msg.triage.safetyGuidance.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-slate-800">
                        {msg.triage.language === 'ta' ? 'உடனடி பாதுகாப்பு வழிகாட்டல்:' : 'Immediate Safety Guidance:'}
                      </p>
                      <ul className="space-y-1 text-sm text-slate-700 list-disc pl-5">
                        {msg.triage.safetyGuidance.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {msg.triage && msg.triage.followUpQuestions.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-slate-800">
                        {msg.triage.language === 'ta' ? 'பதில் அளிக்க உதவும் கேள்விகள்:' : 'Follow-up Questions (click to answer):'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {msg.triage.followUpQuestions.map((q, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setInput(q + ' ')}
                            className="text-left text-xs px-3 py-2 rounded-lg bg-white border border-slate-200 hover:border-slate-400 text-slate-800 cursor-pointer"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {msg.triage && msg.triage.recommendedResources.length > 0 && (
                    <div className="space-y-2 border-t border-slate-200 pt-3">
                      <p className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4" />
                        <span>
                          {msg.triage.language === 'ta'
                            ? 'பரிந்துரைக்கப்படும் சரிபார்க்கப்பட்ட வளங்கள்:'
                            : 'Recommended Verified Resources:'}
                        </span>
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {msg.triage.recommendedResources.map((res) => (
                          <div key={res.id} className="bg-white border border-slate-200 rounded-xl p-3 text-xs space-y-1.5">
                            <p className="font-bold text-slate-900">{res.name}</p>
                            <p className="text-slate-600">
                              {RESOURCE_TYPE_LABELS[res.type][language]} · {res.city}
                            </p>
                            <p className="text-slate-600">{res.address}</p>
                            <div className="flex items-center gap-3 pt-1">
                              <a
                                href={`tel:${res.phone}`}
                                className="inline-flex items-center gap-1 font-semibold text-red-600 hover:underline"
                              >
                                <PhoneCall className="w-3.5 h-3.5" />
                                <span>{res.phone}</span>
                              </a>
                              <a
                                href={buildOsmDirectionsUrl(res.latitude, res.longitude)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-[#0A1628] hover:underline"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>{t.getDirections}</span>
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {msg.triage?.disclaimer && (
                    <p className="text-xs text-slate-500 border-t border-slate-200 pt-2">{msg.triage.disclaimer}</p>
                  )}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Loader2 className="w-4 h-4 animate-spin text-red-600" />
              <span>{language === 'ta' ? 'AI பகுப்பாய்வு செய்கிறது...' : 'Analyzing emergency details...'}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">{errorMsg}</div>
          )}
        </div>

        {/* Input Composer */}
        <form onSubmit={handleSubmit} className="border-t border-slate-200 p-4 bg-white flex items-center gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.assistantPlaceholder}
            aria-label={t.assistantPlaceholder}
            className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-600"
          />
          <button
            type="submit"
            disabled={loading || input.trim().length < 3}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{t.sendMessage}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
