export type Dialect = 'es-ES' | 'es-LA' | 'es-MX' | 'es-AR' | 'es-CO';

export interface GlossaryTerm {
  id: string;
  source: string;
  target: string;
  notes?: string;
}

export interface Alternative {
  text: string;
  label?: string;
  rationale?: string;
}

export interface TranslationRow {
  id: string;
  speaker: string;
  timeSource: string;
  transcription: string;
  timeDub: string;
  translation: string;
  alternatives?: Alternative[];
  selectedAlternative?: string;
  notes?: string;
  isModified?: boolean;
}

export interface TranslationTask {
  id: string;
  name: string;
  createdAt: string;
  rows: TranslationRow[];
  rawCsv?: string;
  videoFileName?: string;
  videoFileSize?: number;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  dialect: string;
  glossary: GlossaryTerm[];
  tasks: TranslationTask[];
}
