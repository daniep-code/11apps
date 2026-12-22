import test from 'node:test';
import assert from 'node:assert/strict';
import { Category } from '../types';
import {
  mapTsvCategory,
  parseHistoryTsv,
  parseTsvAmount,
} from './pasteHistoryParser';

test('mapTsvCategory maps specified TSV categories and defaults others to Labelling', () => {
  assert.equal(mapTsvCategory('Transcription'), Category.TRANSCRIPTION);
  assert.equal(mapTsvCategory('  transcription  '), Category.TRANSCRIPTION);
  assert.equal(mapTsvCategory('Transcription Review'), Category.T_REVIEW);
  assert.equal(mapTsvCategory('Transcription   Review'), Category.T_REVIEW);
  assert.equal(mapTsvCategory('Dub'), Category.DUBBING);
  assert.equal(mapTsvCategory('dub'), Category.DUBBING);
  assert.equal(mapTsvCategory('Subtitles'), Category.SUBTITLE);
  assert.equal(mapTsvCategory('SUBTITLES'), Category.SUBTITLE);

  // Any other category defaults to Labelling
  assert.equal(mapTsvCategory('Quality Check'), Category.LABELLING);
  assert.equal(mapTsvCategory('Audio Classification'), Category.LABELLING);
  assert.equal(mapTsvCategory(''), Category.LABELLING);
});

test('parseTsvAmount parses currency formats accurately', () => {
  assert.equal(parseTsvAmount('12.50'), 12.5);
  assert.equal(parseTsvAmount('$24.75'), 24.75);
  assert.equal(parseTsvAmount('$ 1,234.56'), 1234.56);
  assert.equal(parseTsvAmount('18,40'), 18.4);
  assert.equal(parseTsvAmount('1.250,50'), 1250.5);
  assert.equal(parseTsvAmount('0'), 0);
  assert.equal(parseTsvAmount('not-a-number'), null);
  assert.equal(parseTsvAmount(''), null);
});

test('parseHistoryTsv parses columns in any order, skips existing & intra-clipboard duplicates, and sums totals accurately', () => {
  const tsv = [
    'Date\tCategory\tProduction ID\tStatus\tAmount',
    '2026-12-20\tTranscription\tPROD-001\tApproved\t$10.50',
    '2026-12-20\tTranscription Review\tPROD-002\tApproved\t$15.25',
    '2026-12-21\tDub\tPROD-003\tApproved\t$42.00',
    '2026-12-21\tSubtitles\tPROD-004\tApproved\t8.25',
    '2026-12-22\tVoice Annotation\tPROD-005\tApproved\t$20.00',
    '2026-12-22\tDub\tprod-003\tApproved\t$42.00', // duplicate inside clipboard
  ].join('\n');

  const existingJobs = [{ productionId: 'PROD-001' }];
  const result = parseHistoryTsv(tsv, existingJobs);

  assert.equal(result.error, undefined);
  assert.equal(result.totalProductions, 6);
  assert.equal(result.totalToRegister, 4);
  assert.equal(result.totalDuplicates, 2);
  assert.equal(result.totalAmountToRegister, 85.5); // 15.25 + 42.00 + 8.25 + 20.00
  assert.equal(result.totalAmountAll, 138); // 10.50 + 85.50 + 42.00

  assert.equal(result.entries[0].isDuplicate, true);
  assert.equal(result.entries[0].duplicateReason, 'existing');
  assert.equal(result.entries[0].category, Category.TRANSCRIPTION);

  assert.equal(result.entries[1].category, Category.T_REVIEW);
  assert.equal(result.entries[2].category, Category.DUBBING);
  assert.equal(result.entries[3].category, Category.SUBTITLE);
  assert.equal(result.entries[4].category, Category.LABELLING);

  assert.equal(result.entries[5].isDuplicate, true);
  assert.equal(result.entries[5].duplicateReason, 'in-clipboard');
});

test('parseHistoryTsv reports clear error when required columns are missing', () => {
  const badTsv = 'Name\tAmount\nTest\t12.00';
  const result = parseHistoryTsv(badTsv, []);
  assert.ok(result.error);
  assert.match(result.error!, /Category/);
  assert.match(result.error!, /Production ID/);
});
