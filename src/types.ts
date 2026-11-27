export type Language = 'en' | 'ta';

export type EmergencyCategory =
  | 'Medical'
  | 'Fire'
  | 'Crime & Safety'
  | 'Road Accident'
  | 'Natural Disaster'
  | 'Utility Hazard'
  | 'Missing Person'
  | 'Other';

export type UrgencyLevel = 'Critical' | 'High' | 'Moderate' | 'Low';

export type ReportStatus = 'Pending' | 'In Progress' | 'Resolved' | 'Closed';

export type ResourceType =
  | 'Hospital'
  | 'Ambulance'
  | 'Fire Station'
  | 'Police Station'
  | 'Blood Bank'
  | 'Disaster Relief Center';

export interface ReportHistoryEntry {
  id: number;
  report_id: string;
  status: ReportStatus;
  note: string;
  updated_by: string;
  created_at: string;
}

export interface EmergencyReport {
  id: string;
  reporter_name: string | null;
  category: EmergencyCategory;
  urgency: UrgencyLevel;
  description: string;
  location_text: string;
  latitude: number | null;
  longitude: number | null;
  incident_datetime: string;
  contact_info?: string | null;
  image_path: string | null;
  status: ReportStatus;
  assigned_unit: string | null;
  ai_summary: string | null;
  created_at: string;
  updated_at: string;
  history?: ReportHistoryEntry[];
}

export interface EmergencyResource {
  id: number;
  name: string;
  type: ResourceType;
  address: string;
  city: string;
  phone: string;
  emergency_phone: string | null;
  latitude: number;
  longitude: number;
  verified: boolean;
  operating_hours: string;
  notes: string | null;
  created_at: string;
  distanceKm?: number;
}

export interface PlatformNotification {
  id: number;
  title: string;
  message: string;
  level: 'alert' | 'info' | 'success';
  report_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AdminStats {
  total: number;
  pending: number;
  inProgress: number;
  resolved: number;
  closed: number;
  byCategory: Array<{ category: string; count: number }>;
  byUrgency: Array<{ urgency: string; count: number }>;
}

export interface AiTriageResponse {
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

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  triage?: AiTriageResponse;
  timestamp: string;
}

export type AppView =
  | 'home'
  | 'report'
  | 'assistant'
  | 'resources'
  | 'track'
  | 'admin';

export interface UserPreferences {
  language: Language;
  locationConsent: boolean;
  alertSounds: boolean;
  preferredCity: string;
}
