import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDurationPromptBudget,
  estimateCallDurationSeconds,
  formatDurationSeconds,
  parseDurationToSeconds,
  pickSingleRandomDuration,
  planRandomCallDurations,
} from './durationPlanner.ts';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('planRandomCallDurations stays within bounds and produces distinct randomized values', () => {
  const rng = createSeededRng(42);
  const planned = planRandomCallDurations(5, 2, 4, [], rng);

  assert.equal(planned.length, 5);
  for (const sec of planned) {
    assert.ok(sec >= 120 && sec <= 240, `Expected ${sec} within [120, 240]`);
    assert.equal(sec % 5, 0, `Expected ${sec} to be a multiple of 5`);
  }

  const uniqueCount = new Set(planned).size;
  assert.equal(uniqueCount, 5, 'All 5 planned durations should be distinct');

  // Verify it is not strictly ascending across multiple seeds (shuffled order)
  const isStrictlySorted = planned.every((v, i) => i === 0 || planned[i - 1] <= v);
  assert.equal(isStrictlySorted, false, 'Planned durations should be shuffled, not sorted');
});

test('planRandomCallDurations avoids colliding with existing call durations when appending', () => {
  const rng = createSeededRng(7);
  const existing = [130, 180, 225];
  const appended = planRandomCallDurations(3, 2, 4, existing, rng);

  assert.equal(appended.length, 3);
  for (const sec of appended) {
    assert.ok(sec >= 120 && sec <= 240);
    assert.equal(existing.includes(sec), false, `Expected ${sec} not to repeat existing durations`);
  }
  assert.equal(new Set(appended).size, 3);
});

test('planRandomCallDurations handles equal min and max gracefully', () => {
  const planned = planRandomCallDurations(3, 3, 3);
  assert.deepEqual(planned, [180, 180, 180]);
});

test('pickSingleRandomDuration avoids existing duration when regenerating a call', () => {
  const rng = createSeededRng(123);
  for (let i = 0; i < 20; i++) {
    const picked = pickSingleRandomDuration(2, 4, [180], rng);
    assert.ok(picked >= 120 && picked <= 240);
    assert.notEqual(picked, 180);
  }
});

test('buildDurationPromptBudget scales word and turn budgets monotonically with duration', () => {
  const shortBudget = buildDurationPromptBudget(90, 'es-ES');
  const longBudget = buildDurationPromptBudget(240, 'es-ES');

  assert.ok(longBudget.targetUnits > shortBudget.targetUnits * 2);
  assert.ok(longBudget.minTurns > shortBudget.maxTurns);
  assert.equal(shortBudget.unitLabel, 'words');

  const jaBudget = buildDurationPromptBudget(120, 'ja');
  assert.equal(jaBudget.isCjk, true);
  assert.equal(jaBudget.unitLabel, 'characters');
});

test('estimateCallDurationSeconds aligns closely with buildDurationPromptBudget', () => {
  const budget = buildDurationPromptBudget(180, 'es-ES');
  const turnCount = Math.round((budget.minTurns + budget.maxTurns) / 2);
  const wordsPerTurn = Math.round(budget.targetUnits / turnCount);
  const sampleLine = Array.from({ length: wordsPerTurn }, () => 'hola').join(' ');
  const lines = Array.from({ length: turnCount }, () => ({ text: sampleLine }));

  const estimated = estimateCallDurationSeconds(lines, 'es-ES');
  assert.ok(Math.abs(estimated - 180) <= 15, `Expected ${estimated}s to be within 15s of 180s`);
});

test('formatDurationSeconds and parseDurationToSeconds round-trip cleanly', () => {
  assert.equal(formatDurationSeconds(120), '2 min');
  assert.equal(formatDurationSeconds(155), '2m 35s');
  assert.equal(formatDurationSeconds(45), '45s');

  assert.equal(parseDurationToSeconds('2 min'), 120);
  assert.equal(parseDurationToSeconds('~2m 35s'), 155);
  assert.equal(parseDurationToSeconds('2.5 min'), 150);
  assert.equal(parseDurationToSeconds('3:15'), 195);
});
