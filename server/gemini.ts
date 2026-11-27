import { GoogleGenAI, Type } from '@google/genai';
import { db } from './db.ts';
import type { EmergencyCategory, EmergencyResource, UrgencyLevel } from '../src/types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface TriageHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

export interface TriageInput {
  message: string;
  preferredLanguage: 'en' | 'ta';
  history?: TriageHistoryItem[];
  locationText?: string;
}

export interface TriageResult {
  language: 'en' | 'ta';
  category: EmergencyCategory;
  urgency: UrgencyLevel;
  reply: string;
  followUpQuestions: string[];
  safetyGuidance: string[];
  recommendedResourceIds: number[];
  recommendedResources: EmergencyResource[];
  disclaimer: string;
}

export async function runEmergencyTriage(input: TriageInput): Promise<TriageResult> {
  const ai = getGeminiClient();

  const verifiedRows = db
    .prepare('SELECT id, name, type, address, city, phone, emergency_phone, latitude, longitude, verified, operating_hours, notes, created_at FROM resources WHERE verified = 1')
    .all() as Array<Omit<EmergencyResource, 'verified'> & { verified: number }>;

  const verifiedResources: EmergencyResource[] = verifiedRows.map((r) => ({
    ...r,
    verified: Boolean(r.verified),
  }));

  const resourceCatalog = verifiedResources
    .map(
      (r) =>
        `ID ${r.id}: ${r.name} | Type: ${r.type} | City: ${r.city} | Address: ${r.address} | Phone: ${r.phone}${
          r.emergency_phone ? ` (Emergency: ${r.emergency_phone})` : ''
        } | Hours: ${r.operating_hours}`
    )
    .join('\n');

  const historyText = (input.history ?? [])
    .slice(-8)
    .map((h) => `${h.role === 'user' ? 'User' : 'Agent'}: ${h.text}`)
    .join('\n');

  const systemInstruction = `You are the AI Emergency Report Agent ("Report. Respond. Protect."), a calm, precise, bilingual (English and Tamil) emergency triage assistant.

CRITICAL SAFETY RULES:
1. NEVER claim help, ambulances, police, or fire units have been dispatched. You do NOT dispatch emergency services directly. Always make clear that this is guidance and report preparation, and for immediate life-threatening emergencies the user must call local emergency numbers directly (112 National Emergency, 108 Ambulance, 100 Police, 101 Fire).
2. NEVER invent emergency service availability, bed counts, wait times, or fictional facilities. ONLY recommend facilities from the VERIFIED RESOURCE CATALOG below using their exact numeric IDs in recommendedResourceIds. If none in the catalog match the user's location/need, return an empty recommendedResourceIds array and advise calling 112 / 108 / 100 / 101.
3. LANGUAGE SUPPORT:
   - If the user writes in Tamil script or Tamil transliteration, OR preferredLanguage is 'ta' when the user asks in Tamil/general, reply naturally in clear Tamil (தமிழ்) and set language to "ta".
   - If the user writes in English and preferredLanguage is 'en', reply in clear English and set language to "en".
   - If preferredLanguage is 'ta' and user writes in English, respond in Tamil unless they explicitly ask for English.
4. Classify the emergency into one of:
   "Medical", "Fire", "Crime & Safety", "Road Accident", "Natural Disaster", "Utility Hazard", "Missing Person", "Other".
5. Classify urgency into one of: "Critical", "High", "Moderate", "Low".
6. Provide:
   - A calm, empathetic, concise main response ("reply", 2-4 sentences).
   - 2-3 focused, relevant follow-up questions ("followUpQuestions") to clarify injuries, exact location, or immediate hazards.
   - 3-4 short, clear, actionable safety guidance steps ("safetyGuidance").
   - A short factual "disclaimer" reminding them to dial 112/108/100/101 for immediate dispatch and noting that no unit has been automatically dispatched.

VERIFIED RESOURCE CATALOG:
${resourceCatalog || 'No verified resources currently registered.'}`;

  const promptParts = [
    input.locationText ? `User stated location context: ${input.locationText}` : '',
    historyText ? `Previous conversation:\n${historyText}` : '',
    `Preferred UI language: ${input.preferredLanguage}`,
    `Current user message: ${input.message}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: promptParts,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          language: {
            type: Type.STRING,
            description: 'Must be "en" or "ta".',
          },
          category: {
            type: Type.STRING,
            description:
              'One of: Medical, Fire, Crime & Safety, Road Accident, Natural Disaster, Utility Hazard, Missing Person, Other.',
          },
          urgency: {
            type: Type.STRING,
            description: 'One of: Critical, High, Moderate, Low.',
          },
          reply: {
            type: Type.STRING,
            description: 'Clear, calm triage response in English or Tamil.',
          },
          followUpQuestions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 to 3 focused follow-up questions.',
          },
          safetyGuidance: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3 to 4 short, clear immediate safety steps.',
          },
          recommendedResourceIds: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
            description: 'Numeric IDs strictly from the VERIFIED RESOURCE CATALOG.',
          },
          disclaimer: {
            type: Type.STRING,
            description: 'Clear reminder that help is not automatically dispatched and to dial 112/108 for immediate danger.',
          },
        },
        required: [
          'language',
          'category',
          'urgency',
          'reply',
          'followUpQuestions',
          'safetyGuidance',
          'recommendedResourceIds',
          'disclaimer',
        ],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Empty response received from Gemini API.');
  }

  const parsed = JSON.parse(rawText) as {
    language?: string;
    category?: string;
    urgency?: string;
    reply?: string;
    followUpQuestions?: string[];
    safetyGuidance?: string[];
    recommendedResourceIds?: number[];
    disclaimer?: string;
  };

  const validCategories: EmergencyCategory[] = [
    'Medical',
    'Fire',
    'Crime & Safety',
    'Road Accident',
    'Natural Disaster',
    'Utility Hazard',
    'Missing Person',
    'Other',
  ];
  const validUrgencies: UrgencyLevel[] = ['Critical', 'High', 'Moderate', 'Low'];

  const category: EmergencyCategory = validCategories.includes(parsed.category as EmergencyCategory)
    ? (parsed.category as EmergencyCategory)
    : 'Other';
  const urgency: UrgencyLevel = validUrgencies.includes(parsed.urgency as UrgencyLevel)
    ? (parsed.urgency as UrgencyLevel)
    : 'High';

  const allowedIds = new Set(verifiedResources.map((r) => r.id));
  const recommendedResourceIds = Array.isArray(parsed.recommendedResourceIds)
    ? parsed.recommendedResourceIds.filter((id) => Number.isInteger(id) && allowedIds.has(id)).slice(0, 4)
    : [];

  const recommendedResources = verifiedResources.filter((r) => recommendedResourceIds.includes(r.id));

  return {
    language: parsed.language === 'ta' ? 'ta' : 'en',
    category,
    urgency,
    reply: parsed.reply || '',
    followUpQuestions: Array.isArray(parsed.followUpQuestions) ? parsed.followUpQuestions.slice(0, 4) : [],
    safetyGuidance: Array.isArray(parsed.safetyGuidance) ? parsed.safetyGuidance.slice(0, 5) : [],
    recommendedResourceIds,
    recommendedResources,
    disclaimer:
      parsed.disclaimer ||
      (parsed.language === 'ta'
        ? 'முக்கியம்: உதவி தானாக அனுப்பப்படவில்லை. உயிருக்கு ஆபத்தான நிலையில் 112 / 108 ஐ உடனடியாக அழைக்கவும்.'
        : 'Important: No emergency unit has been automatically dispatched. Call 112 / 108 / 100 / 101 immediately for active danger.'),
  };
}
