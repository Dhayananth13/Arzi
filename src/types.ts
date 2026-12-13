export type DocType =
  | 'rti_application'
  | 'public_grievance'
  | 'pension_complaint'
  | 'ration_card_request'
  | 'land_record_correction'
  | 'police_complaint'
  | 'consumer_complaint'
  | 'bank_complaint'
  | 'scholarship_appeal'
  | 'wage_complaint'
  | 'health_service_complaint'
  | 'other_application';

export const DOC_TYPE_LABELS: Record<DocType, string> = {
  rti_application: 'RTI Application',
  public_grievance: 'Public Grievance',
  pension_complaint: 'Pension Complaint',
  ration_card_request: 'Ration Card Request',
  land_record_correction: 'Land Record Correction',
  police_complaint: 'Police Complaint',
  consumer_complaint: 'Consumer Complaint',
  bank_complaint: 'Bank Complaint',
  scholarship_appeal: 'Scholarship Appeal',
  wage_complaint: 'Wage Complaint',
  health_service_complaint: 'Health Service Complaint',
  other_application: 'Civic Application',
};

export type LanguageCode = 'hi' | 'en' | 'ta' | 'bn' | 'te' | 'mr';

export interface LanguageOption {
  code: LanguageCode;
  name: string;
  nativeName: string;
  bcp47: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', bcp47: 'hi-IN' },
  { code: 'en', name: 'English', nativeName: 'English', bcp47: 'en-IN' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', bcp47: 'ta-IN' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', bcp47: 'bn-IN' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', bcp47: 'te-IN' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', bcp47: 'mr-IN' },
];

export const LANGUAGE_OPTIONS_BY_CODE: ReadonlyMap<LanguageCode, LanguageOption> =
  new Map(LANGUAGE_OPTIONS.map((option) => [option.code, option]));

export interface CaseField {
  label: string;
  value: string;
}

export type LetterSource = 'ai' | 'template';

export interface CaseState {
  doc_type: DocType;
  authority: string;
  fields: CaseField[];
  missing: string[];
  ready: boolean;
  letter: string;
  summary_spoken: string;
  reply_language: string;
  letterSource?: LetterSource;
  officeReason?: string;
}

export interface DemoSegment {
  text: string;
  isFiller?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  language?: string;
  isEditNote?: boolean;
  hiddenInChat?: boolean;
  isOptimistic?: boolean;
  status?: 'sending' | 'sent' | 'error';
  demoSegments?: DemoSegment[];
  fadeFillers?: boolean;
}

export type SpeechEnginePreference = 'auto' | 'gemini' | 'browser';
export type LetterLanguageSetting = 'en' | 'hi' | 'speaker';

export interface AppSettings {
  speechEngine: SpeechEnginePreference;
  geminiModel: string;
  letterLanguage: LetterLanguageSetting;
  speakReplies: boolean;
}

export interface HealthStatus {
  gemini: boolean;
  model?: string;
}

export interface LetterSelection {
  start: number;
  end: number;
  selectedText: string;
  beforeText: string;
  afterText: string;
}

export type ApplicationStatus = 'Submitted' | 'Follow-up drafted';

export interface SavedApplication {
  id: string;
  doc_type: DocType;
  authority: string;
  submittedAt: string;
  dateLabel: string;
  status: ApplicationStatus;
  letter: string;
  summary_spoken: string;
  reply_language: string;
  fields: CaseField[];
  isDemo?: boolean;
  followUpStage?: number;
}
