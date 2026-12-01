
import { Category } from './types';

export const CATEGORIES: Category[] = [
  Category.TRANSCRIPTION,
  Category.T_REVIEW,
  Category.DUBBING,
  Category.D_REVIEW,
  Category.QC_TASK,
  Category.AUDIOBOOK,
  Category.A_REVIEW,
  Category.SUBTITLE,
  Category.S_REVIEW,
  Category.CAPTION,
  Category.C_REVIEW,
  Category.LABELLING,
  Category.OTHER,
];

export const CATEGORY_COLORS: Record<Category, string> = {
  [Category.TRANSCRIPTION]: "bg-blue-50 text-blue-700 border border-blue-200/80 font-medium",
  [Category.T_REVIEW]: "bg-amber-50 text-amber-800 border border-amber-200/80 font-medium",
  [Category.DUBBING]: "bg-rose-50 text-rose-700 border border-rose-200/80 font-medium",
  [Category.D_REVIEW]: "bg-purple-50 text-purple-700 border border-purple-200/80 font-medium",
  [Category.QC_TASK]: "bg-indigo-50 text-indigo-700 border border-indigo-200/80 font-medium",
  [Category.AUDIOBOOK]: "bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-medium",
  [Category.A_REVIEW]: "bg-teal-50 text-teal-700 border border-teal-200/80 font-medium",
  [Category.SUBTITLE]: "bg-cyan-50 text-cyan-800 border border-cyan-200/80 font-medium",
  [Category.S_REVIEW]: "bg-sky-50 text-sky-700 border border-sky-200/80 font-medium",
  [Category.CAPTION]: "bg-lime-50 text-lime-800 border border-lime-200/80 font-medium",
  [Category.C_REVIEW]: "bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200/80 font-medium",
  [Category.LABELLING]: "bg-orange-50 text-orange-800 border border-orange-200/80 font-medium",
  [Category.OTHER]: "bg-slate-100 text-slate-700 border border-slate-300/80 font-medium",
};

export const CATEGORY_BAR_STYLES: Record<Category, { fill: string; stroke: string }> = {
    [Category.TRANSCRIPTION]: { fill: "rgba(59, 130, 246, 0.6)", stroke: "#2563eb" }, // Blue
    [Category.T_REVIEW]: { fill: "rgba(245, 158, 11, 0.6)", stroke: "#d97706" }, // Amber
    [Category.DUBBING]: { fill: "rgba(244, 63, 94, 0.6)", stroke: "#e11d48" }, // Rose
    [Category.D_REVIEW]: { fill: "rgba(168, 85, 247, 0.6)", stroke: "#9333ea" }, // Purple
    [Category.QC_TASK]: { fill: "rgba(99, 102, 241, 0.6)", stroke: "#4f46e5" }, // Indigo
    [Category.AUDIOBOOK]: { fill: "rgba(16, 185, 129, 0.6)", stroke: "#059669" }, // Emerald
    [Category.A_REVIEW]: { fill: "rgba(20, 184, 166, 0.6)", stroke: "#0d9488" }, // Teal
    [Category.SUBTITLE]: { fill: "rgba(6, 182, 212, 0.6)", stroke: "#0891b2" }, // Cyan
    [Category.S_REVIEW]: { fill: "rgba(14, 165, 233, 0.6)", stroke: "#0284c7" }, // Sky
    [Category.CAPTION]: { fill: "rgba(132, 204, 22, 0.6)", stroke: "#65a30d" }, // Lime
    [Category.C_REVIEW]: { fill: "rgba(217, 70, 239, 0.6)", stroke: "#c026d3" }, // Fuchsia
    [Category.LABELLING]: { fill: "rgba(249, 115, 22, 0.6)", stroke: "#ea580c" }, // Orange
    [Category.OTHER]: { fill: "rgba(148, 163, 184, 0.6)", stroke: "#64748b" }, // Gray
};
