// Synthetic end-to-end example. No production telemetry or research exports are read.
const sigmoid = (x) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, x))));
const features = (r) => [1, r.km30 / 100, r.daysSinceRepair / 180, r.priorRepairs / 5, Number(r.part === 'brakes'), Number(r.part === 'battery')];
let seed = 20261105;
const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
export const mobilityDemoRows = [];
const parts = ['wheel_tire', 'brakes', 'battery'], dayMs = 86400000;
for (let device = 0; device < 120; device++) {
  const start = Date.UTC(2025, 11, 1), end = Date.UTC(2026, 6, 31), averageKm = .5 + random() * 10;
  const trips = [], repairs = [];
  for (const part of parts) {
    const count = 1 + Math.floor(random() * 3), last = start - (1 + Math.floor(random() * 60)) * dayMs;
    for (let i = 0; i < count; i++) repairs.push({ part, date: new Date(last - i * 120 * dayMs).toISOString() });
  }
  for (let time = start, day = 0; time <= end; time += dayMs, day++) {
    const date = new Date(time).toISOString();
    trips.push({ date, km: day % 5 === 0 ? 0 : Math.round(averageKm * (.7 + .6 * random()) * 10) / 10 });
    const km30 = trips.slice(-30).reduce((sum, trip) => sum + trip.km, 0);
    for (const part of parts) {
      const history = repairs.filter((r) => r.part === part), last = Math.max(...history.map((r) => Date.parse(r.date)));
      const days = (time - last) / dayMs;
      // Explicit simulation assumption, not a scientifically established wear law.
      const dailyHazard = sigmoid(-4 + 1.25 * km30 / 100 + 1.1 * days / 180 + .5 * history.length / 5 + (part === 'brakes' ? .25 : part === 'battery' ? -.35 : 0)) / 30;
      if (random() < dailyHazard) repairs.push({ part, date });
    }
  }
  for (let observation = 0; observation < 6; observation++) {
    const at = Date.UTC(2026, observation + 1, 0), asOf = new Date(at).toISOString();
    const window = trips.filter((trip) => Date.parse(trip.date) > at - 30 * dayMs && Date.parse(trip.date) <= at);
    for (const part of parts) {
      const past = repairs.filter((r) => r.part === part && Date.parse(r.date) <= at).sort((a, b) => b.date.localeCompare(a.date));
      mobilityDemoRows.push({ device, observation, asOf, part, trips: window, repairs: past, km30: window.reduce((sum, trip) => sum + trip.km, 0), daysSinceRepair: (at - Date.parse(past[0].date)) / dayMs, priorRepairs: past.length,
        repairedWithin30Days: Number(repairs.some((r) => r.part === part && Date.parse(r.date) > at && Date.parse(r.date) <= at + 30 * dayMs)) });
    }
  }
}
const train = mobilityDemoRows.filter((r) => r.device < 96);
const test = mobilityDemoRows.filter((r) => r.device >= 96);
function fit(rows, withDistance = true) {
const weights = Array(6).fill(0);
for (let epoch = 0; epoch < 800; epoch++) {
  const gradient = Array(6).fill(0);
  for (const row of rows) {
    const x = features(row); if (!withDistance) x[1] = 0;
    const residual = sigmoid(x.reduce((sum, v, i) => sum + v * weights[i], 0)) - row.repairedWithin30Days;
    x.forEach((v, i) => { gradient[i] += residual * v; });
  }
  weights.forEach((_, i) => { weights[i] -= .15 * (gradient[i] / rows.length + (i ? .002 * weights[i] : 0)); });
}
return weights;
}
const weights = fit(train);
// Call offline for reports; not invoked by the mobile screen.
export function evaluateMobilityAblations() {
  const historyWeights = fit(train, false);
  const evaluate = (rows, predict) => {
    const predictions = rows.map(predict), positives = rows.filter((r) => r.repairedWithin30Days).length;
    let concordance = 0;
    rows.forEach((a, i) => { if (a.repairedWithin30Days) rows.forEach((b, j) => { if (!b.repairedWithin30Days) concordance += predictions[i] > predictions[j] ? 1 : predictions[i] === predictions[j] ? .5 : 0; }); });
    const ranked = rows.map((r, i) => ({ y: r.repairedWithin30Days, p: predictions[i] })).sort((a, b) => b.p - a.p);
    const top = ranked.slice(0, Math.ceil(rows.length * .2));
    return { n: rows.length, positives, prevalence: positives / rows.length, brier: rows.reduce((s, r, i) => s + (predictions[i] - r.repairedWithin30Days) ** 2, 0) / rows.length,
      auc: positives && positives < rows.length ? concordance / (positives * (rows.length - positives)) : null,
      top20Precision: top.reduce((s, r) => s + r.y, 0) / top.length,
      top20Recall: positives ? top.reduce((s, r) => s + r.y, 0) / positives : null };
  };
  const history = (r) => sigmoid(features(r).reduce((sum, v, i) => sum + (i === 1 ? 0 : v) * historyWeights[i], 0));
  const full = (r) => predictMobilityDemo(r);
  const baseline = () => prevalence;
  const perDevice = Array.from({ length: 24 }, (_, i) => test.filter((r) => r.device === i + 96)).map((rows) => rows.reduce((sum, r) => sum + (history(r) - r.repairedWithin30Days) ** 2 - (full(r) - r.repairedWithin30Days) ** 2, 0) / rows.length);
  let bootstrapSeed = 81;
  const gains = Array.from({ length: 2000 }, () => perDevice.reduce((sum) => { bootstrapSeed = (Math.imul(bootstrapSeed, 1664525) + 1013904223) >>> 0; return sum + perDevice[bootstrapSeed % perDevice.length]; }, 0) / perDevice.length).sort((a, b) => a - b);
  return { source: 'synthetic', seed: 20261105, target: 'synthetic repair occurrence in next 30 days', validation: 'held-out devices; not prospective real-world validation', rows: mobilityDemoRows.length, trainDevices: 96, testDevices: 24,
    constant: evaluate(test, baseline), historyOnly: evaluate(test, history), mobilityAndHistory: evaluate(test, full),
    brierGainDeviceBootstrap95: [gains[49], gains[1949]],
    parts: ['wheel_tire', 'brakes', 'battery'].map((part) => ({ part, ...evaluate(test.filter((r) => r.part === part), full) })) };
}
export function predictMobilityDemo(row) {
  if (!parts.includes(row.part) || !Number.isFinite(row.km30) || row.km30 < 0 || row.km30 > 400 || !Number.isFinite(row.daysSinceRepair) || row.daysSinceRepair < 0 || row.daysSinceRepair > 500 || !Number.isInteger(row.priorRepairs) || row.priorRepairs < 0 || row.priorRepairs > 12) return null;
  return sigmoid(features(row).reduce((sum, v, i) => sum + v * weights[i], 0));
}
const prevalence = train.reduce((s, r) => s + r.repairedWithin30Days, 0) / train.length;
export const mobilityDemoEvaluation = {
  source: 'synthetic', model: 'logistic-regression', trainDevices: 96, testDevices: 24,
  trainRows: train.length, testRows: test.length,
  brier: test.reduce((s, r) => s + (predictMobilityDemo(r) - r.repairedWithin30Days) ** 2, 0) / test.length,
  baselineBrier: test.reduce((s, r) => s + (prevalence - r.repairedWithin30Days) ** 2, 0) / test.length,
};
// Shared dated mock trips and repair events drive every displayed input.
export function mobilityDemoScenario(key) {
  if (!['usual', 'increased', 'after_repair'].includes(key)) throw new Error('UNKNOWN_SCENARIO');
  const increased = key !== 'usual', asOf = '2026-11-05T00:00:00.000Z';
  const trips = Array.from({ length: 30 }, (_, day) => ({ date: new Date(Date.parse(asOf) - (29 - day) * 86400000).toISOString(), km: day % 5 === 0 ? 0 : increased ? 7.5 : 2.5 }));
  const km30 = trips.reduce((s, trip) => s + trip.km, 0);
  const parts = ['wheel_tire', 'brakes', 'battery'].map((part, index) => {
    const daysSinceRepair = key === 'after_repair' && part !== 'battery' ? 3 : 120 + index * 30;
    const repairs = Array.from({ length: key === 'after_repair' && part !== 'battery' ? 3 : 2 }, (_, i) => ({ date: new Date(Date.parse(asOf) - (daysSinceRepair + i * 120) * 86400000).toISOString(), part }));
    const input = { part, km30, daysSinceRepair, priorRepairs: repairs.length };
    const probability = predictMobilityDemo(input);
    return { ...input, repairs, probability, action: probability >= .4 ? 'consult' : probability >= .2 ? 'check' : 'routine' };
  });
  return { source: 'synthetic', asOf, trips, km30, activeDays: trips.filter((t) => t.km > 0).length, parts };
}
