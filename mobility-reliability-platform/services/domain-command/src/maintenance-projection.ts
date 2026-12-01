/** Conditional recorded repair intervals, never failure probabilities or service deadlines. */
export const maintenanceComponents = ['wheel_tire', 'brakes', 'battery', 'controls', 'seat_frame', 'other'] as const;
export type MaintenanceComponent = typeof maintenanceComponents[number];
export type MaintenanceEvent = {
  id: string; tenantId: string; deviceId: string; occurredAt: string;
  components: MaintenanceComponent[]; quality: 'verified' | 'legacy_unverified';
};
export type MaintenancePart = {
  component: MaintenanceComponent; historyCount: number; lastRepairAt: string | null;
  includesLegacyHistory: boolean; referencePairs: number; referenceDevices: number;
  medianDays: number | null; rangeDays: [number, number] | null;
  regressionDays: number | null;
};
export type MaintenanceSnapshot = {
  mobilityDemo?: boolean;
  version: 'maintenance.v1'; asOf: string; deviceId: string;
  referenceStatus: 'available' | 'limited' | 'unavailable';
  dataThrough: string | null; parts: MaintenancePart[];
};
type Pair = { deviceId: string; component: MaintenanceComponent; target: number; priorCount: number; priorGap: number | null };
const day = 86400000;
const median = (values: number[]) => quantile(values, .5);
function quantile(values: number[], q: number) {
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * q;
  const lo = Math.floor(position);
  return sorted[lo]! + (sorted[Math.ceil(position)]! - sorted[lo]!) * (position - lo);
}
const rounded = (value: number) => Math.round(value * 10) / 10;
const features = (row: Omit<Pair, 'target' | 'deviceId'>) => [1, Math.log1p(row.priorCount), Math.log1p(row.priorGap ?? 0), Number(row.priorGap === null), ...maintenanceComponents.slice(0, -1).map((part) => Number(row.component === part))];

function fitRidge(rows: Pair[]): number[] | null {
  if (rows.length < 20 || new Set(rows.map((row) => row.deviceId)).size < 3) return null;
  const x = rows.map(features), size = x[0]!.length;
  const a = Array.from({ length: size }, (_, i) => Array.from({ length: size }, (_, j) => x.reduce((sum, v) => sum + v[i]! * v[j]!, 0) + (i === j && i ? 10 : 0)));
  const b = Array.from({ length: size }, (_, i) => x.reduce((sum, v, index) => sum + v[i]! * Math.log1p(rows[index]!.target), 0));
  for (let i = 0; i < size; i++) {
    let pivot = i;
    for (let j = i + 1; j < size; j++) if (Math.abs(a[j]![i]!) > Math.abs(a[pivot]![i]!)) pivot = j;
    [a[i], a[pivot]] = [a[pivot]!, a[i]!]; [b[i], b[pivot]] = [b[pivot]!, b[i]!];
    const scale = a[i]![i]!;
    if (Math.abs(scale) < 1e-12) return null;
    a[i] = a[i]!.map((value) => value / scale); b[i] = b[i]! / scale;
    for (let j = 0; j < size; j++) {
      if (j === i) continue;
      const factor = a[j]![i]!;
      a[j] = a[j]!.map((value, k) => value - factor * a[i]![k]!); b[j] = b[j]! - factor * b[i]!;
    }
  }
  return b.every(Number.isFinite) ? b : null;
}

export function projectMaintenance(input: {
  tenantId: string; deviceId: string; asOf: string; ownEvents: MaintenanceEvent[];
  referenceEvents: MaintenanceEvent[]; referenceStatus: MaintenanceSnapshot['referenceStatus'];
}): MaintenanceSnapshot {
  const at = Date.parse(input.asOf);
  if (!Number.isFinite(at)) throw new Error('INVALID_MAINTENANCE_DATE');
  const allowed = (event: MaintenanceEvent) => event.tenantId === input.tenantId && Number.isFinite(Date.parse(event.occurredAt)) && Date.parse(event.occurredAt) <= at;
  // Exact timestamp duplicates become a single visit within each component.
  const unique = (events: MaintenanceEvent[], component: MaintenanceComponent) => [...new Map(events.filter((event) => event.components.includes(component)).map((event) => [Date.parse(event.occurredAt), event])).values()].sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));
  const own = input.ownEvents.filter((event) => allowed(event) && event.deviceId === input.deviceId);
  const reference = input.referenceStatus === 'available' ? input.referenceEvents.filter(allowed) : [];
  const devices = new Set(reference.map((event) => event.deviceId));
  const pairs: Pair[] = [];
  for (const deviceId of devices) for (const component of maintenanceComponents) {
    const history = unique(reference.filter((event) => event.deviceId === deviceId), component);
    for (let i = 0; i + 1 < history.length; i++) pairs.push({ deviceId, component, target: (Date.parse(history[i + 1]!.occurredAt) - Date.parse(history[i]!.occurredAt)) / day, priorCount: i + 1, priorGap: i ? (Date.parse(history[i]!.occurredAt) - Date.parse(history[i - 1]!.occurredAt)) / day : null });
  }
  const coefficients = fitRidge(pairs);
  const snapshot: MaintenanceSnapshot = {
    version: 'maintenance.v1', deviceId: input.deviceId, asOf: input.asOf,
    referenceStatus: input.referenceStatus,
    dataThrough: reference.length ? new Date(Math.max(...reference.map((event) => Date.parse(event.occurredAt)))).toISOString() : null,
    parts: maintenanceComponents.map((component) => {
      const history = unique(own, component), intervals = pairs.filter((pair) => pair.component === component);
      const groups = new Set(intervals.map((pair) => pair.deviceId)).size;
      // Product reporting/privacy floor, not a claim of statistical sufficiency.
      const supported = component !== 'other' && intervals.length >= 10 && groups >= 5;
      const values = intervals.map((pair) => pair.target);
      const last = history.at(-1), previous = history.at(-2);
      const priorGap = last && previous ? (Date.parse(last.occurredAt) - Date.parse(previous.occurredAt)) / day : null;
      const x = features({ component, priorCount: history.length, priorGap });
      const raw = supported && coefficients && history.length >= 2 ? Math.expm1(x.reduce((sum, value, i) => sum + value * coefficients[i]!, 0)) : null;
      const inRange = raw !== null && Number.isFinite(raw) && raw >= Math.min(...values) && raw <= Math.max(...values);
      return { component, historyCount: history.length, lastRepairAt: last?.occurredAt ?? null,
        includesLegacyHistory: history.some((event) => event.quality === 'legacy_unverified'),
        referencePairs: supported ? intervals.length : 0, referenceDevices: supported ? groups : 0,
        medianDays: supported ? rounded(median(values)) : null,
        rangeDays: supported ? [rounded(quantile(values, .25)), rounded(quantile(values, .75))] : null,
        regressionDays: inRange ? rounded(raw!) : null };
    }),
  };
  // Metadata must obey the same small-group floor as the aggregates themselves.
  const supported = new Set(snapshot.parts.filter((part) => part.medianDays !== null).map((part) => part.component));
  const reportedEvents = reference.filter((event) => event.components.some((component) => supported.has(component)));
  snapshot.dataThrough = reportedEvents.length ? new Date(Math.max(...reportedEvents.map((event) => Date.parse(event.occurredAt)))).toISOString() : null;
  return snapshot;
}
