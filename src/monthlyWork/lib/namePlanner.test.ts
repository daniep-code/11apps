import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_GAP_BETWEEN_REPEATS,
  NO_REPEAT_BEFORE_INDEX,
  getNamePoolForLanguage,
  normalizeNameKey,
  pickSingleRandomName,
  planRandomCallNames,
} from './namePlanner.ts';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function assertNameConstraints(names: string[]) {
  const firstFourteen = names.slice(0, NO_REPEAT_BEFORE_INDEX).map(normalizeNameKey);
  assert.equal(
    new Set(firstFourteen).size,
    firstFourteen.length,
    `Expected first ${NO_REPEAT_BEFORE_INDEX} calls to have unique names, got: ${names.slice(0, NO_REPEAT_BEFORE_INDEX).join(', ')}`
  );

  const lastSeen = new Map<string, number>();
  for (let i = 0; i < names.length; i++) {
    const key = normalizeNameKey(names[i]);
    if (lastSeen.has(key)) {
      const prev = lastSeen.get(key)!;
      assert.ok(
        i >= NO_REPEAT_BEFORE_INDEX,
        `Repeat of "${names[i]}" at call #${i + 1} happened before call #${NO_REPEAT_BEFORE_INDEX + 1}`
      );
      const callsBetween = i - prev - 1;
      assert.ok(
        callsBetween >= MIN_GAP_BETWEEN_REPEATS,
        `Repeat of "${names[i]}" at call #${i + 1} (prev #${prev + 1}) had only ${callsBetween} calls between (min ${MIN_GAP_BETWEEN_REPEATS})`
      );
    }
    lastSeen.set(key, i);
  }
}

test('planRandomCallNames produces 100% unique randomized names for small batches (5 and 14 calls)', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const batch5 = planRandomCallNames(5, 'es-ES', [], createSeededRng(seed));
    assert.equal(batch5.length, 5);
    assertNameConstraints(batch5);

    const batch14 = planRandomCallNames(14, 'es-ES', [], createSeededRng(seed + 100));
    assert.equal(batch14.length, 14);
    assertNameConstraints(batch14);
  }

  // Different seeds produce different randomized orders
  const runA = planRandomCallNames(5, 'es-ES', [], createSeededRng(1));
  const runB = planRandomCallNames(5, 'es-ES', [], createSeededRng(2));
  assert.notDeepEqual(runA, runB);
});

test('planRandomCallNames allows repeats only from call #15 onward with at least 5 transcripts in between (50 calls)', () => {
  for (const lang of ['es-ES', 'es-419', 'en', 'fr', 'ja', 'pl']) {
    const names = planRandomCallNames(50, lang, [], createSeededRng(99));
    assert.equal(names.length, 50);
    assertNameConstraints(names);
  }
});

test('planRandomCallNames respects constraints when appending calls incrementally across the #15 boundary', () => {
  const rng = createSeededRng(555);
  let calls = planRandomCallNames(5, 'es-ES', [], rng);
  calls = [...calls, ...planRandomCallNames(5, 'es-ES', calls, rng)]; // total 10
  calls = [...calls, ...planRandomCallNames(5, 'es-ES', calls, rng)]; // total 15
  calls = [...calls, ...planRandomCallNames(25, 'es-ES', calls, rng)]; // total 40

  assert.equal(calls.length, 40);
  assertNameConstraints(calls);
});

test('pickSingleRandomName changes the name and preserves uniqueness and >= 5 gap in both directions', () => {
  const rng = createSeededRng(777);
  const calls = planRandomCallNames(35, 'es-ES', [], rng);

  // Test regenerating inside #1..#14 and inside #15..#35
  for (const idx of [0, 4, 10, 13, 14, 15, 22, 34]) {
    const oldName = calls[idx];
    const replacement = pickSingleRandomName(idx, calls, 'es-ES', rng);
    assert.notEqual(
      normalizeNameKey(replacement),
      normalizeNameKey(oldName),
      `Regenerating index ${idx} should not keep the same name`
    );
    const updated = [...calls];
    updated[idx] = replacement;
    assertNameConstraints(updated);
  }
});

test('every language pool has at least 24 unique normalized names', () => {
  const languages = [
    'es-ES', 'es-419', 'en', 'ca', 'fr', 'de', 'it', 'pt-BR', 'pt-PT',
    'nl', 'pl', 'sv', 'tr', 'ru', 'ar', 'zh-CN', 'ja', 'ko', 'hi',
  ];
  for (const lang of languages) {
    const pool = getNamePoolForLanguage(lang);
    const uniqueNormalized = new Set(pool.map(normalizeNameKey));
    assert.ok(uniqueNormalized.size >= 24, `Pool for ${lang} has only ${uniqueNormalized.size} unique names`);
  }
});
