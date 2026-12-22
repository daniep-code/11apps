export const DURATION_STEP_SECONDS = 5;

const CJK_LANGUAGE_CODES = new Set(['ja', 'zh', 'zh-CN', 'zh-TW']);

// Spoken telephone pacing calibrated for natural dialogue with turn-taking pauses
const WORDS_PER_MINUTE = 135;
const CJK_CHARS_PER_MINUTE = 275;
const PAUSE_SECONDS_PER_TURN = 0.8;

export interface DurationPromptBudget {
  targetSeconds: number;
  targetMinutes: number;
  formattedTarget: string;
  isCjk: boolean;
  unitLabel: 'words' | 'characters';
  targetUnits: number;
  minUnits: number;
  maxUnits: number;
  minTurns: number;
  maxTurns: number;
}

export function isCjkLanguage(language?: string): boolean {
  if (!language) return false;
  const normalized = language.trim();
  return CJK_LANGUAGE_CODES.has(normalized) || normalized.startsWith('ja') || normalized.startsWith('zh');
}

export function normalizeDurationBoundsSeconds(
  minMinutes: number,
  maxMinutes: number
): { minSeconds: number; maxSeconds: number } {
  const safeMinMin = Math.max(0.5, Number.isFinite(minMinutes) ? minMinutes : 1);
  const safeMaxMin = Math.max(safeMinMin, Number.isFinite(maxMinutes) ? maxMinutes : safeMinMin);
  const minSeconds = Math.max(30, Math.round(safeMinMin * 60));
  const maxSeconds = Math.max(minSeconds, Math.round(safeMaxMin * 60));
  return { minSeconds, maxSeconds };
}

function buildDurationGrid(minSeconds: number, maxSeconds: number): number[] {
  if (maxSeconds <= minSeconds) return [minSeconds];
  const slots = new Set<number>();
  const firstStep = Math.ceil(minSeconds / DURATION_STEP_SECONDS) * DURATION_STEP_SECONDS;
  for (let s = firstStep; s <= maxSeconds; s += DURATION_STEP_SECONDS) {
    slots.add(s);
  }
  if (slots.size === 0) {
    slots.add(minSeconds);
    slots.add(maxSeconds);
  }
  return Array.from(slots).sort((a, b) => a - b);
}

function pickNearestSlot(candidates: number[], target: number): number {
  let best = candidates[0];
  let bestDist = Math.abs(best - target);
  for (let i = 1; i < candidates.length; i++) {
    const dist = Math.abs(candidates[i] - target);
    if (dist < bestDist) {
      best = candidates[i];
      bestDist = dist;
    }
  }
  return best;
}

function shuffleInPlace<T>(items: T[], rng: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/**
 * Generates `count` randomized target durations (in seconds) within [minMinutes, maxMinutes].
 * Uses stratified random sampling across the range followed by a Fisher-Yates shuffle so
 * calls cover short, medium, and long durations in random order without repeating the same value.
 */
export function planRandomCallDurations(
  count: number,
  minMinutes: number,
  maxMinutes: number,
  existingSeconds: number[] = [],
  rng: () => number = Math.random
): number[] {
  const safeCount = Math.max(0, Math.floor(count));
  if (safeCount === 0) return [];

  const { minSeconds, maxSeconds } = normalizeDurationBoundsSeconds(minMinutes, maxMinutes);
  if (maxSeconds <= minSeconds) {
    return Array.from({ length: safeCount }, () => minSeconds);
  }

  const grid = buildDurationGrid(minSeconds, maxSeconds);
  const existingSet = new Set(
    existingSeconds
      .filter((s) => Number.isFinite(s))
      .map((s) => Math.round(s / DURATION_STEP_SECONDS) * DURATION_STEP_SECONDS)
  );
  const batchUsed = new Set<number>();
  const planned: number[] = [];
  const span = maxSeconds - minSeconds;

  for (let i = 0; i < safeCount; i++) {
    const stratumStart = minSeconds + (i * span) / safeCount;
    const stratumEnd = minSeconds + ((i + 1) * span) / safeCount;
    const rawTarget = stratumStart + rng() * (stratumEnd - stratumStart);

    const stratumCandidates = grid.filter(
      (slot) => slot >= Math.floor(stratumStart) && slot <= Math.ceil(stratumEnd)
    );

    const freshInStratum = stratumCandidates.filter(
      (slot) => !batchUsed.has(slot) && !existingSet.has(slot)
    );
    const freshInRange = grid.filter(
      (slot) => !batchUsed.has(slot) && !existingSet.has(slot)
    );
    const unusedInBatchStratum = stratumCandidates.filter((slot) => !batchUsed.has(slot));
    const unusedInBatch = grid.filter((slot) => !batchUsed.has(slot));

    let chosen: number;
    if (freshInStratum.length > 0) {
      chosen = pickNearestSlot(freshInStratum, rawTarget);
    } else if (freshInRange.length > 0) {
      chosen = pickNearestSlot(freshInRange, rawTarget);
    } else if (unusedInBatchStratum.length > 0) {
      chosen = pickNearestSlot(unusedInBatchStratum, rawTarget);
    } else if (unusedInBatch.length > 0) {
      chosen = pickNearestSlot(unusedInBatch, rawTarget);
    } else {
      chosen = pickNearestSlot(grid, rawTarget);
    }

    batchUsed.add(chosen);
    planned.push(chosen);
  }

  return shuffleInPlace(planned, rng);
}

/**
 * Picks a single randomized duration (in seconds) within [minMinutes, maxMinutes],
 * preferring values distinct and noticeably separated from `existingSeconds`.
 */
export function pickSingleRandomDuration(
  minMinutes: number,
  maxMinutes: number,
  existingSeconds: number[] = [],
  rng: () => number = Math.random
): number {
  const { minSeconds, maxSeconds } = normalizeDurationBoundsSeconds(minMinutes, maxMinutes);
  if (maxSeconds <= minSeconds) return minSeconds;

  const grid = buildDurationGrid(minSeconds, maxSeconds);
  const validExisting = existingSeconds.filter((s) => Number.isFinite(s));

  if (validExisting.length === 0) {
    return grid[Math.floor(rng() * grid.length)];
  }

  const minGap = Math.min(20, Math.max(DURATION_STEP_SECONDS, Math.floor((maxSeconds - minSeconds) / 4)));
  const wellSeparated = grid.filter((slot) =>
    validExisting.every((ex) => Math.abs(slot - ex) >= minGap)
  );
  if (wellSeparated.length > 0) {
    return wellSeparated[Math.floor(rng() * wellSeparated.length)];
  }

  const existingRounded = new Set(
    validExisting.map((s) => Math.round(s / DURATION_STEP_SECONDS) * DURATION_STEP_SECONDS)
  );
  const distinct = grid.filter((slot) => !existingRounded.has(slot));
  if (distinct.length > 0) {
    return distinct[Math.floor(rng() * distinct.length)];
  }

  return grid[Math.floor(rng() * grid.length)];
}

export function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(DURATION_STEP_SECONDS, Math.round(totalSeconds / DURATION_STEP_SECONDS) * DURATION_STEP_SECONDS);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs}s`;
  if (secs === 0) return `${mins} min`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function parseDurationToSeconds(label?: string): number | null {
  if (!label || typeof label !== 'string') return null;
  const cleaned = label.trim().toLowerCase().replace(/^~\s*/, '');
  if (!cleaned) return null;

  // Match formats like "2m 35s", "2 min 35 s"
  const minSecMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*(?:m|min|mins|minuto|minutos)\s+(\d+)\s*(?:s|sec|secs|seg)?$/);
  if (minSecMatch) {
    return Math.round(parseFloat(minSecMatch[1]) * 60 + parseInt(minSecMatch[2], 10));
  }

  // Match "MM:SS"
  const colonMatch = cleaned.match(/^(\d+):(\d{1,2})$/);
  if (colonMatch) {
    return parseInt(colonMatch[1], 10) * 60 + parseInt(colonMatch[2], 10);
  }

  // Match "2.5 min" or "3 min"
  const minOnlyMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*(?:m|min|mins|minuto|minutos)$/);
  if (minOnlyMatch) {
    return Math.round(parseFloat(minOnlyMatch[1]) * 60);
  }

  // Match "45s"
  const secOnlyMatch = cleaned.match(/^(\d+)\s*(?:s|sec|secs|seg)$/);
  if (secOnlyMatch) {
    return parseInt(secOnlyMatch[1], 10);
  }

  return null;
}

/**
 * Computes concrete word/character and turn count budgets so an LLM transcript
 * genuinely matches a specific target spoken duration.
 */
export function buildDurationPromptBudget(
  targetSeconds: number,
  language?: string
): DurationPromptBudget {
  const safeSeconds = Math.max(30, Math.round(targetSeconds));
  const targetMinutes = safeSeconds / 60;
  const isCjk = isCjkLanguage(language);

  const targetTurns = Math.max(4, Math.round(targetMinutes * 7));
  const minTurns = Math.max(4, Math.round(targetTurns * 0.82));
  const maxTurns = Math.max(minTurns + 2, Math.round(targetTurns * 1.18));

  const pauseBudgetSeconds = targetTurns * PAUSE_SECONDS_PER_TURN;
  const activeSpeechSeconds = Math.max(15, safeSeconds - pauseBudgetSeconds);
  const ratePerSecond = (isCjk ? CJK_CHARS_PER_MINUTE : WORDS_PER_MINUTE) / 60;

  const targetUnits = Math.max(isCjk ? 90 : 45, Math.round(activeSpeechSeconds * ratePerSecond));
  const minUnits = Math.max(isCjk ? 70 : 35, Math.round(targetUnits * 0.88));
  const maxUnits = Math.max(minUnits + 20, Math.round(targetUnits * 1.12));

  return {
    targetSeconds: safeSeconds,
    targetMinutes,
    formattedTarget: formatDurationSeconds(safeSeconds),
    isCjk,
    unitLabel: isCjk ? 'characters' : 'words',
    targetUnits,
    minUnits,
    maxUnits,
    minTurns,
    maxTurns,
  };
}

/**
 * Estimates the spoken phone duration (in seconds, rounded to 5s) directly from
 * the generated dialogue lines using natural speech pacing + turn-taking pauses.
 */
export function estimateCallDurationSeconds(
  lines: Array<{ text: string }>,
  language?: string
): number {
  if (!Array.isArray(lines) || lines.length === 0) return DURATION_STEP_SECONDS;
  const isCjk = isCjkLanguage(language);
  let totalUnits = 0;

  for (const line of lines) {
    const text = String(line?.text || '').trim();
    if (!text) continue;
    if (isCjk) {
      totalUnits += text.replace(/\s+/g, '').length;
    } else {
      const words = text.split(/\s+/).filter(Boolean);
      totalUnits += words.length;
    }
  }

  const ratePerSecond = (isCjk ? CJK_CHARS_PER_MINUTE : WORDS_PER_MINUTE) / 60;
  const rawSeconds = totalUnits / ratePerSecond + lines.length * PAUSE_SECONDS_PER_TURN;
  return Math.max(15, Math.round(rawSeconds / DURATION_STEP_SECONDS) * DURATION_STEP_SECONDS);
}
