export type Dialect = 'es-ES' | 'es-419';

export interface GlossaryTerm {
  id: string;
  english: string;
  spanish: string;
}

export interface TranslationRow {
  id: string;
  original: string;
  speaker?: string;
  timeSource?: string;
  timeDub?: string;
  currentTranslation: string;
  option1?: string;
  option2?: string;
  option3?: string;
  finalTranslation: string;
  isTranslating?: boolean;
  isCopied?: boolean;
}

export interface TranslationTask {
  id: string;
  name: string;
  customName?: string;
  createdAt: number;
  rows: TranslationRow[];
}

export interface Project {
  id: string;
  name: string;
  description: string;
  dialect: Dialect;
  glossary: GlossaryTerm[];
  tasks: TranslationTask[];
}
