
export enum Category {
  TRANSCRIPTION = "Transcription",
  T_REVIEW = "T. Review",
  DUBBING = "Dubbing",
  D_REVIEW = "D. Review",
  QC_TASK = "Qc Task",
  AUDIOBOOK = "Audiobook",
  A_REVIEW = "A. Review",
  SUBTITLE = "Subtitle",
  S_REVIEW = "S. Review",
  CAPTION = "Caption",
  C_REVIEW = "C. Review",
  LABELLING = "Labelling",
  OTHER = "Other",
}

export type ProductionType = 'Regular' | 'Extra';

export interface Job {
  id: string;
  productionId: string;
  amount: number;
  category: Category;
  date: Date;
  productionType: ProductionType;
  duration?: string; // e.g., "mm:ss"
  description?: string;
}

export interface Note {
  id: string;
  date: Date;
  description: string;
}

export interface Holiday {
    date: string;
    name: string;
}

export interface HolidayData {
    holidays: Holiday[];
    timezone: string; // IANA timezone name (e.g., "Europe/Warsaw")
}

export type MonthlyGoals = {
  [key: string]: number; // Key is "YYYY-MM"
};

export interface TimeLog {
  date: string; // YYYY-MM-DD
  effectiveTime: number; // in seconds
  totalTime: number; // in seconds
}

export interface Allocation {
  id: string;
  name: string;
  amount: number;
  percentage: number;
  isLocked: boolean;
  lockedExchangeRate?: number;
}
