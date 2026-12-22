export type SpeakerRole = 'agent' | 'person';

export type FirstSpeakerOption = 'agent' | 'person' | 'alternate';

export type DurationRangePreset = 'short' | 'medium' | 'long' | 'extended' | 'custom';

export interface DurationRangeOption {
  id: DurationRangePreset;
  label: string;
  description: string;
  minMinutes: number;
  maxMinutes: number;
}

export const DURATION_PRESETS: DurationRangeOption[] = [
  { id: 'short', label: '1 – 2 min', description: 'Brief inquiry', minMinutes: 1, maxMinutes: 2 },
  { id: 'medium', label: '2 – 4 min', description: 'Standard call', minMinutes: 2, maxMinutes: 4 },
  { id: 'long', label: '5 – 8 min', description: 'Detailed conversation', minMinutes: 5, maxMinutes: 8 },
  { id: 'extended', label: '8 – 12 min', description: 'Extended session', minMinutes: 8, maxMinutes: 12 },
  { id: 'custom', label: 'Custom', description: 'Set min and max', minMinutes: 3, maxMinutes: 6 },
];

export interface CallLanguageOption {
  code: string;
  label: string;
  promptDirective: string;
  callHeadingWord: string;
  agentLabel: string;
  defaultPersonLabel: string;
}

export const DEFAULT_CALL_LANGUAGE = 'es-ES';

export const PRIMARY_CALL_LANGUAGES: CallLanguageOption[] = [
  {
    code: 'es-ES',
    label: 'Spanish (Spain)',
    promptDirective: 'Peninsular Spanish from Spain (español de España), using natural Castilian vocabulary, phrasing, and Spanish names.',
    callHeadingWord: 'Llamada',
    agentLabel: 'Agente',
    defaultPersonLabel: 'Persona',
  },
  {
    code: 'es-419',
    label: 'Spanish (Latin America)',
    promptDirective: 'Neutral Latin American Spanish (español latinoamericano), using natural Latin American vocabulary, ustedeo/tuteo phrasing, and Latin American names.',
    callHeadingWord: 'Llamada',
    agentLabel: 'Agente',
    defaultPersonLabel: 'Persona',
  },
  {
    code: 'en',
    label: 'English',
    promptDirective: 'Natural spoken English with realistic English-speaking names and natural phone conversation phrasing.',
    callHeadingWord: 'Call',
    agentLabel: 'Agent',
    defaultPersonLabel: 'Person',
  },
];

export const OTHER_CALL_LANGUAGES: CallLanguageOption[] = [
  {
    code: 'ar',
    label: 'Arabic',
    promptDirective: 'Natural Modern Standard or polite conversational Arabic with realistic Arabic names.',
    callHeadingWord: 'Call',
    agentLabel: 'Agent',
    defaultPersonLabel: 'Person',
  },
  {
    code: 'ca',
    label: 'Catalan',
    promptDirective: 'Natural spoken Catalan (català) with realistic Catalan names and phrasing.',
    callHeadingWord: 'Trucada',
    agentLabel: 'Agent',
    defaultPersonLabel: 'Persona',
  },
  {
    code: 'zh-CN',
    label: 'Chinese (Simplified)',
    promptDirective: 'Natural spoken Simplified Mandarin Chinese with realistic Chinese names.',
    callHeadingWord: 'Call',
    agentLabel: 'Agent',
    defaultPersonLabel: 'Person',
  },
  {
    code: 'nl',
    label: 'Dutch',
    promptDirective: 'Natural spoken Dutch with realistic Dutch names and phone phrasing.',
    callHeadingWord: 'Gesprek',
    agentLabel: 'Agent',
    defaultPersonLabel: 'Persoon',
  },
  {
    code: 'fr',
    label: 'French',
    promptDirective: 'Natural spoken French with realistic French names and polite phone phrasing.',
    callHeadingWord: 'Appel',
    agentLabel: 'Agent',
    defaultPersonLabel: 'Personne',
  },
  {
    code: 'de',
    label: 'German',
    promptDirective: 'Natural spoken German with realistic German names and polite phone phrasing.',
    callHeadingWord: 'Anruf',
    agentLabel: 'Agent',
    defaultPersonLabel: 'Person',
  },
  {
    code: 'hi',
    label: 'Hindi',
    promptDirective: 'Natural spoken Hindi with realistic Indian names and conversational phrasing.',
    callHeadingWord: 'Call',
    agentLabel: 'Agent',
    defaultPersonLabel: 'Person',
  },
  {
    code: 'it',
    label: 'Italian',
    promptDirective: 'Natural spoken Italian with realistic Italian names and polite phone phrasing.',
    callHeadingWord: 'Chiamata',
    agentLabel: 'Agente',
    defaultPersonLabel: 'Persona',
  },
  {
    code: 'ja',
    label: 'Japanese',
    promptDirective: 'Natural polite spoken Japanese (desu/masu form) with realistic Japanese names.',
    callHeadingWord: 'Call',
    agentLabel: 'Agent',
    defaultPersonLabel: 'Person',
  },
  {
    code: 'ko',
    label: 'Korean',
    promptDirective: 'Natural polite spoken Korean with realistic Korean names.',
    callHeadingWord: 'Call',
    agentLabel: 'Agent',
    defaultPersonLabel: 'Person',
  },
  {
    code: 'pl',
    label: 'Polish',
    promptDirective: 'Natural spoken Polish with realistic Polish names and polite phone phrasing.',
    callHeadingWord: 'Rozmowa',
    agentLabel: 'Agent',
    defaultPersonLabel: 'Osoba',
  },
  {
    code: 'pt-BR',
    label: 'Portuguese (Brazil)',
    promptDirective: 'Natural Brazilian Portuguese (português do Brasil) with realistic Brazilian names and phrasing.',
    callHeadingWord: 'Chamada',
    agentLabel: 'Agente',
    defaultPersonLabel: 'Pessoa',
  },
  {
    code: 'pt-PT',
    label: 'Portuguese (Portugal)',
    promptDirective: 'Natural European Portuguese (português de Portugal) with realistic Portuguese names and phrasing.',
    callHeadingWord: 'Chamada',
    agentLabel: 'Agente',
    defaultPersonLabel: 'Pessoa',
  },
  {
    code: 'ru',
    label: 'Russian',
    promptDirective: 'Natural polite spoken Russian with realistic Russian names.',
    callHeadingWord: 'Call',
    agentLabel: 'Agent',
    defaultPersonLabel: 'Person',
  },
  {
    code: 'sv',
    label: 'Swedish',
    promptDirective: 'Natural spoken Swedish with realistic Swedish names and phone phrasing.',
    callHeadingWord: 'Samtal',
    agentLabel: 'Agent',
    defaultPersonLabel: 'Person',
  },
  {
    code: 'tr',
    label: 'Turkish',
    promptDirective: 'Natural spoken Turkish with realistic Turkish names and polite phone phrasing.',
    callHeadingWord: 'Call',
    agentLabel: 'Agent',
    defaultPersonLabel: 'Person',
  },
];

export const ALL_CALL_LANGUAGES: CallLanguageOption[] = [
  ...PRIMARY_CALL_LANGUAGES,
  ...OTHER_CALL_LANGUAGES,
];

export function getCallLanguageOption(code?: string): CallLanguageOption {
  return ALL_CALL_LANGUAGES.find(lang => lang.code === code) || PRIMARY_CALL_LANGUAGES[0];
}

export interface CallLine {
  id: string;
  speakerRole: SpeakerRole;
  text: string;
}

export interface GeneratedCall {
  id: string;
  callNumber: number;
  personName: string;
  estimatedDuration: string;
  targetDurationSeconds?: number;
  language?: string;
  lines: CallLine[];
}

export interface MonthlyWorkDraft {
  title: string;
  description: string;
  prompt: string;
  language: string;
  callCount: number;
  durationPreset: DurationRangePreset;
  customMinMinutes: number;
  customMaxMinutes: number;
  firstSpeaker: FirstSpeakerOption;
  calls: GeneratedCall[];
}
