import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mobilityDemoRows, mobilityDemoScenario, predictMobilityDemo, mobilityDemoEvaluation } from '../src/mobility-demo.js';
test('usage changes predictions and repair only resets repaired parts', () => {
  const usual = mobilityDemoScenario('usual'), increased = mobilityDemoScenario('increased'), repaired = mobilityDemoScenario('after_repair');
  assert.equal(usual.km30, 60); assert.equal(increased.km30, 180);
  assert.equal(usual.activeDays, 24);
  for (let i = 0; i < 3; i++) assert.ok(increased.parts[i].probability > usual.parts[i].probability);
  assert.ok(repaired.parts[0].probability < increased.parts[0].probability);
  assert.ok(repaired.parts[1].probability < increased.parts[1].probability);
  assert.equal(repaired.parts[2].probability, increased.parts[2].probability);
  assert.deepEqual(mobilityDemoScenario('usual'), usual);
});
test('unsupported data is suppressed instead of silently extrapolated', () => {
  for (const invalid of [NaN, Infinity, -1, 401]) assert.equal(predictMobilityDemo({ part: 'brakes', km30: invalid, daysSinceRepair: 10, priorRepairs: 1 }), null);
  assert.throws(() => mobilityDemoScenario('unknown'));
});
test('features derive from past trips and repairs shared across parts', () => {
  for (const row of mobilityDemoRows) {
    assert.equal(row.trips.length, 30);
    assert.equal(row.km30, row.trips.reduce((s, trip) => s + trip.km, 0));
    assert.ok(row.repairs.every((repair) => repair.date <= row.asOf && repair.part === row.part));
    assert.equal(row.priorRepairs, row.repairs.length);
    assert.equal(row.daysSinceRepair, (Date.parse(row.asOf) - Date.parse(row.repairs[0].date)) / 86400000);
    assert.ok(predictMobilityDemo(row) !== null);
  }
  for (let device = 0; device < 120; device++) {
    const rows = mobilityDemoRows.filter((r) => r.device === device);
    for (const row of rows) {
      assert.deepEqual(row.trips, rows.find((other) => other.observation === row.observation && other.part !== row.part).trips);
      const next = rows.find((other) => other.part === row.part && other.observation === row.observation + 1);
      if (next) assert.ok(next.priorRepairs >= row.priorRepairs);
    }
  }
});
test('evaluation splits devices and measures synthetic data only', () => {
  assert.equal(mobilityDemoRows.length, 2160);
  const training = new Set(mobilityDemoRows.filter((r) => r.device < 96).map((r) => r.device));
  assert.ok(mobilityDemoRows.filter((r) => r.device >= 96).every((r) => !training.has(r.device)));
  assert.equal(mobilityDemoEvaluation.source, 'synthetic');
  assert.ok(Number.isFinite(mobilityDemoEvaluation.brier));
});
