import { Category, Job } from '../types';

export interface ParsedTsvProduction {
  rowIndex: number;
  rawCategory: string;
  category: Category;
  productionId: string;
  amount: number;
  description: string;
  isDuplicate: boolean;
  duplicateReason?: 'existing' | 'in-clipboard';
}

export interface PasteHistoryParseResult {
  entries: ParsedTsvProduction[];
  toRegister: ParsedTsvProduction[];
  duplicates: ParsedTsvProduction[];
  totalProductions: number;
  totalToRegister: number;
  totalDuplicates: number;
  totalAmountToRegister: number;
  totalAmountAll: number;
  invalidRowsCount: number;
  error?: string;
}

/**
 * Maps a raw category label from a pasted TSV into our internal Category enum.
 * Any unrecognized category defaults to Category.LABELLING.
 */
export function mapTsvCategory(rawCategory: string): Category {
  const normalized = rawCategory.trim().replace(/\s+/g, ' ').toLowerCase();
  switch (normalized) {
    case 'transcription':
      return Category.TRANSCRIPTION;
    case 'transcription review':
      return Category.T_REVIEW;
    case 'dub':
      return Category.DUBBING;
    case 'subtitles':
      return Category.SUBTITLE;
    default:
      return Category.LABELLING;
  }
}

/**
 * Parses a numeric amount string from TSV cells (handles $, commas, spaces, etc.).
 * Returns null if the value cannot be parsed into a finite number.
 */
export function parseTsvAmount(rawAmount: string): number | null {
  const cleaned = rawAmount
    .trim()
    .replace(/[$€£¥]/g, '')
    .replace(/\bUSD\b/gi, '')
    .replace(/\s+/g, '');

  if (!cleaned) return null;

  let normalized = cleaned;
  const lastComma = normalized.lastIndexOf(',');
  const lastDot = normalized.lastIndexOf('.');

  if (lastComma !== -1 && lastDot !== -1) {
    // Whichever separator appears last is the decimal separator
    if (lastComma > lastDot) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = normalized.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    const digitsAfterComma = normalized.length - lastComma - 1;
    // Treat comma as decimal if 1 or 2 decimal places (e.g. "12,50" or "12,5"); otherwise thousands separator
    if (digitsAfterComma === 1 || digitsAfterComma === 2) {
      normalized = normalized.replace(',', '.');
    } else {
      normalized = normalized.replace(/,/g, '');
    }
  }

  // Strictly accept standard signed decimal numbers only
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    return null;
  }

  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 100) / 100;
}

function unquoteTsvCell(cell: string): string {
  const trimmed = cell.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replace(/""/g, '"').trim();
  }
  return trimmed;
}

function normalizeHeader(header: string): string {
  return unquoteTsvCell(header)
    .replace(/^\uFEFF/, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  return headers.findIndex((h) => candidates.includes(h));
}

/**
 * Parses TSV text copied to the clipboard into production entries and identifies
 * duplicates against existing table entries as well as within the pasted TSV itself.
 */
export function parseHistoryTsv(
  rawTsv: string,
  existingJobs: Pick<Job, 'productionId'>[]
): PasteHistoryParseResult {
  const emptyResult = (error: string): PasteHistoryParseResult => ({
    entries: [],
    toRegister: [],
    duplicates: [],
    totalProductions: 0,
    totalToRegister: 0,
    totalDuplicates: 0,
    totalAmountToRegister: 0,
    totalAmountAll: 0,
    invalidRowsCount: 0,
    error,
  });

  if (!rawTsv || !rawTsv.trim()) {
    return emptyResult('Clipboard is empty. Copy a TSV table containing Category, Production ID, and Amount columns first.');
  }

  const rawLines = rawTsv
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line) => line.trim().length > 0);

  if (rawLines.length < 2) {
    return emptyResult('No data rows found. Make sure you copied the TSV header row along with at least one production row.');
  }

  const headerCells = rawLines[0].split('\t').map(normalizeHeader);

  const categoryCol = findColumnIndex(headerCells, ['category']);
  const productionIdCol = findColumnIndex(headerCells, ['production id', 'production_id', 'productionid']);
  const amountCol = findColumnIndex(headerCells, ['amount', '$ amount', 'amount ($)', 'amount (usd)']);
  const descriptionCol = findColumnIndex(headerCells, ['description', 'notes']);

  const missingColumns: string[] = [];
  if (categoryCol === -1) missingColumns.push('Category');
  if (productionIdCol === -1) missingColumns.push('Production ID');
  if (amountCol === -1) missingColumns.push('Amount');

  if (missingColumns.length > 0) {
    return emptyResult(
      `Missing required TSV column(s): ${missingColumns.join(', ')}. Make sure your clipboard contains tab-separated data with headers.`
    );
  }

  const existingIds = new Set(
    existingJobs.map((job) => job.productionId.trim().toLowerCase()).filter(Boolean)
  );
  const seenInClipboard = new Set<string>();

  const entries: ParsedTsvProduction[] = [];
  let invalidRowsCount = 0;

  for (let i = 1; i < rawLines.length; i++) {
    const cells = rawLines[i].split('\t').map(unquoteTsvCell);
    const rawCategory = cells[categoryCol] ?? '';
    const productionId = (cells[productionIdCol] ?? '').trim();
    const rawAmount = cells[amountCol] ?? '';
    const description = descriptionCol !== -1 ? (cells[descriptionCol] ?? '').trim() : '';

    const parsedAmount = parseTsvAmount(rawAmount);
    if (!productionId || parsedAmount === null) {
      invalidRowsCount++;
      continue;
    }

    const normalizedId = productionId.toLowerCase();
    let isDuplicate = false;
    let duplicateReason: 'existing' | 'in-clipboard' | undefined;

    if (existingIds.has(normalizedId)) {
      isDuplicate = true;
      duplicateReason = 'existing';
    } else if (seenInClipboard.has(normalizedId)) {
      isDuplicate = true;
      duplicateReason = 'in-clipboard';
    } else {
      seenInClipboard.add(normalizedId);
    }

    entries.push({
      rowIndex: i,
      rawCategory,
      category: mapTsvCategory(rawCategory),
      productionId,
      amount: parsedAmount,
      description,
      isDuplicate,
      duplicateReason,
    });
  }

  if (entries.length === 0) {
    return emptyResult('No valid production entries could be parsed from the TSV. Check that Production ID and Amount values are valid.');
  }

  const toRegister = entries.filter((entry) => !entry.isDuplicate);
  const duplicates = entries.filter((entry) => entry.isDuplicate);

  const totalAmountToRegister =
    Math.round(toRegister.reduce((sum, item) => sum + item.amount, 0) * 100) / 100;
  const totalAmountAll =
    Math.round(entries.reduce((sum, item) => sum + item.amount, 0) * 100) / 100;

  return {
    entries,
    toRegister,
    duplicates,
    totalProductions: entries.length,
    totalToRegister: toRegister.length,
    totalDuplicates: duplicates.length,
    totalAmountToRegister,
    totalAmountAll,
    invalidRowsCount,
  };
}
