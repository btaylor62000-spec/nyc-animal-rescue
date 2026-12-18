/**
 * What a person gets for every everyday wording, animal and place: the right
 * guide for the animal, the found or lost side, ACC last (owner, 2026-12-18:
 * "check everything, not the 3 situations I pointed out").
 * scripts/dev/full-audit.ts has the checks and prints the details.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { runAudit } from '../scripts/dev/full-audit.ts';

test('every everyday question gets a guide for its animal, the right side of it, and ACC last', () => {
  const { asked, failures } = runAudit();
  assert.ok(asked > 6000, `${asked} questions`);
  const summary = Object.entries(failures).map(([k, v]) => `${k}: ${v.length}, e.g. ${v[0]}`);
  assert.deepEqual(summary, [], 'run npx tsx scripts/dev/full-audit.ts for every case');
});
