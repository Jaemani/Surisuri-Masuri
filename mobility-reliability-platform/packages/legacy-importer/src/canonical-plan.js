import { createHash } from 'node:crypto';

import { canonicalHash } from './index.js';

export const CANONICAL_MAPPING_VERSION = 'soo-ri-firestore-to-canonical.v1';
export const DEFAULT_MIGRATION_EPOCH = '2026-08-26T00:00:00.000Z';

const inspectionItems = Object.freeze({
  motorNoise: 'drive.motor_noise', abnormalSpeed: 'drive.abnormal_speed',
  batteryBlinking: 'controls.battery_indicator', chargingNotStart: 'controls.charge_start',
  breakDelay: 'brakes.delayed_response', breakPadIssue: 'brakes.pad_condition',
  tubePunctureFrequent: 'wheel_tire.frequent_puncture', tireWearFrequent: 'wheel_tire.frequent_wear',
  batteryDischargeFast: 'battery.fast_discharge', incompleteCharging: 'battery.incomplete_charge',
  seatUnstable: 'seat.unstable', seatCoverIssue: 'seat.cover_condition',
  footRestLoose: 'footrest.loose', antislipWorn: 'footrest.antislip_wear',
  frameNoise: 'frame.noise', frameCrack: 'frame.crack',
});

const repairCategoryMap = Object.freeze({
  '기타': 'other', '타이어&튜브': 'wheel_tire', '타이어': 'wheel_tire',
  '프레임': 'seat_frame', '시트': 'seat_frame', '배터리': 'battery',
  '제동장치': 'brakes', '브레이크': 'brakes', '구동장치': 'other', '전자제어': 'controls',
});

const recipientTypeMap = Object.freeze({
  '일반': 'general', '수급': 'public_assistance_recipient', '수급자': 'public_assistance_recipient',
  '미등록': 'unregistered',
});

const cleanText = (value) => typeof value === 'string' && value.trim() ? value.trim() : null;
const finiteNumber = (value) => typeof value === 'number' && Number.isFinite(value) ? value : null;

export function dateIso(value) {
  if (value && typeof value.toDate === 'function') value = value.toDate();
  const date = value instanceof Date ? value : (typeof value === 'string' || typeof value === 'number' ? new Date(value) : null);
  return date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}

export function deterministicUuidV7(namespace, value, epoch = DEFAULT_MIGRATION_EPOCH) {
  const timestamp = Date.parse(epoch);
  if (!Number.isSafeInteger(timestamp) || timestamp < 0 || timestamp > 0xffffffffffff) throw new Error('MIGRATION_EPOCH_INVALID');
  const timeHex = timestamp.toString(16).padStart(12, '0');
  const entropy = createHash('sha256').update(`${namespace}\u001f${value}`).digest('hex');
  return `${timeHex.slice(0, 8)}-${timeHex.slice(8)}-7${entropy.slice(0, 3)}-a${entropy.slice(3, 6)}-${entropy.slice(6, 18)}`;
}

const phoneE164 = (value) => {
  const digits = cleanText(value)?.replace(/\D/g, '') ?? '';
  if (/^010\d{8}$/.test(digits)) return `+82${digits.slice(1)}`;
  if (/^82\d{9,10}$/.test(digits)) return `+${digits}`;
  return null;
};

const sourceSnapshot = (doc) => Object.fromEntries(Object.entries(doc).filter(([key]) => key !== 'sourceDocId'));
const sourceId = (doc) => cleanText(doc?.sourceDocId);
const sourceHash = (doc) => canonicalHash(sourceSnapshot(doc));
const idFor = (tenantId, collection, id, targetType, epoch) => deterministicUuidV7(`${tenantId}:${collection}:${targetType}`, id, epoch);

function canonicalWrite(path, data) {
  const migrationContentHash = canonicalHash(data);
  return { path, data: { ...data, migration_content_hash: migrationContentHash }, contentHash: migrationContentHash };
}

function common(tenantId, source, createdAt, updatedAt = createdAt) {
  return {
    tenant_id: tenantId, schema_version: 1, source,
    created_at: createdAt, updated_at: updatedAt, revision: 1,
    created_by: 'legacy-importer', updated_by: 'legacy-importer',
  };
}

function importRecord({ tenantId, collection, doc, targetType, targetId = null, targetPath = null, disposition, reasons = [], epoch }) {
  const id = sourceId(doc) ?? 'missing';
  const recordId = idFor(tenantId, collection, id, `import_record:${targetType}`, epoch);
  const data = {
    import_record_id: recordId, tenant_id: tenantId, schema_version: 1,
    source_system: 'firestore_legacy', source_collection: collection, source_id: id,
    source_snapshot_hash: sourceHash(doc), target_entity_type: targetType,
    target_id: targetId, target_path: targetPath, disposition,
    reason_codes: [...new Set(reasons)].sort(), mapping_version: CANONICAL_MAPPING_VERSION,
  };
  return canonicalWrite(`tenants/${tenantId}/importRecords/${recordId}`, data);
}

function crosswalk({ tenantId, collection, doc, targetType, targetId, targetPath, epoch }) {
  const id = sourceId(doc);
  const crosswalkId = idFor(tenantId, collection, id, `crosswalk:${targetType}`, epoch);
  return canonicalWrite(`tenants/${tenantId}/externalIdentifiers/${crosswalkId}`, {
    crosswalk_id: crosswalkId, tenant_id: tenantId, schema_version: 1,
    source_system: 'firestore_legacy', source_collection: collection,
    source_id_type: 'firestore_document_id', source_id: id,
    target_entity_type: targetType, target_id: targetId, target_path: targetPath,
    match_method: 'exact_source_document_id', confidence: 'exact',
    source_snapshot_hash: sourceHash(doc), mapping_version: CANONICAL_MAPPING_VERSION,
  });
}

const indexBySourceId = (docs) => new Map(docs.map((doc) => [sourceId(doc), doc]).filter(([id]) => id));
const uniqueValueIndex = (docs, field) => {
  const grouped = new Map();
  for (const doc of docs) {
    const value = cleanText(doc[field]);
    if (!value) continue;
    const values = grouped.get(value) ?? [];
    values.push(doc);
    grouped.set(value, values);
  }
  return new Map([...grouped].filter(([, values]) => values.length === 1).map(([value, values]) => [value, values[0]]));
};

export function buildCanonicalPlan({ tenantId, institutionName = '성동구', migrationEpoch = DEFAULT_MIGRATION_EPOCH, authUids = new Set(), collections }) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)) throw new Error('TENANT_UUIDV7_REQUIRED');
  const source = Object.fromEntries(['users', 'vehicles', 'repairs', 'selfChecks', 'guardians', 'repairStationsLegacy', 'user_welfare_reports', 'welfare_tasks'].map((name) => [name, collections[name] ?? []]));
  const writes = [];
  const issues = [];
  const mapped = { people: 0, memberships: 0, devices: 0, assignments: 0, repairs: 0, repairItems: 0, inspections: 0, observations: 0, stations: 0 };
  const tenantCreatedAt = migrationEpoch;
  writes.push(canonicalWrite(`tenants/${tenantId}`, {
    tenant_id: tenantId, public_code: `SD-${canonicalHash(tenantId).slice(0, 10).toUpperCase()}`,
    organization_type: 'local_government', legal_name: institutionName, display_name: institutionName,
    status: 'active', timezone: 'Asia/Seoul', data_controller_type: 'local_government',
    ...common(tenantId, 'legacy_import', tenantCreatedAt),
  }));

  const usersById = indexBySourceId(source.users);
  const peopleByUserId = new Map();
  for (const user of source.users) {
    const id = sourceId(user);
    const createdAt = dateIso(user.createdAt);
    const updatedAt = dateIso(user.updatedAt) ?? createdAt;
    const recipientType = recipientTypeMap[cleanText(user.recipientType)];
    const name = cleanText(user.name);
    const phone = phoneE164(user.phoneNumber);
    const reasons = [!id && 'ambiguous_id', !createdAt && 'invalid_date', !recipientType && 'unknown_enum', (!name || !phone) && 'pii_review_required'].filter(Boolean);
    if (reasons.length) {
      writes.push(importRecord({ tenantId, collection: 'users', doc: user, targetType: 'person', disposition: 'quarantined', reasons, epoch: migrationEpoch }));
      issues.push({ collection: 'users', reasonCodes: reasons });
      continue;
    }
    const personId = idFor(tenantId, 'users', id, 'person', migrationEpoch);
    const personPath = `tenants/${tenantId}/people/${personId}`;
    peopleByUserId.set(id, personId);
    writes.push(canonicalWrite(personPath, {
      person_id: personId, status: 'active', recipient_type_code: recipientType,
      supported_district_code: cleanText(user.supportedDistrict) === '성동구' ? 'KR-11-200' : 'unknown',
      ...common(tenantId, 'legacy_import', createdAt, updatedAt),
    }));
    writes.push(canonicalWrite(`tenants/${tenantId}/privatePeople/${personId}`, {
      person_id: personId, tenant_id: tenantId, legal_name: name, phone_e164: phone,
      encryption_key_version: 'pending-managed-encryption', pii_revision: 1,
      schema_version: 1, created_at: createdAt, updated_at: updatedAt,
      source: 'legacy_import', migration_content_hash_version: 1,
    }));
    writes.push(crosswalk({ tenantId, collection: 'users', doc: user, targetType: 'person', targetId: personId, targetPath: personPath, epoch: migrationEpoch }));
    writes.push(importRecord({ tenantId, collection: 'users', doc: user, targetType: 'person', targetId: personId, targetPath: personPath, disposition: 'accepted', epoch: migrationEpoch }));
    mapped.people += 1;
    const firebaseUid = cleanText(user.firebaseUid);
    if (firebaseUid && authUids.has(firebaseUid)) {
      writes.push(canonicalWrite(`tenants/${tenantId}/memberships/${firebaseUid}`, {
        tenant_id: tenantId, firebase_uid: firebaseUid, person_id: personId,
        roles: ['beneficiary'], status: 'active', valid_from: migrationEpoch,
        policy_version: 'legacy-beneficiary-membership.v1', schema_version: 1,
        created_at: createdAt, updated_at: updatedAt,
      }));
      mapped.memberships += 1;
    } else {
      issues.push({ collection: 'users', reasonCodes: ['auth_identity_not_found'] });
    }
  }

  const devicesBySourceId = new Map();
  const vehicleByDocId = indexBySourceId(source.vehicles);
  const vehicleByPublicCode = uniqueValueIndex(source.vehicles, 'vehicleId');
  for (const vehicle of source.vehicles) {
    const id = sourceId(vehicle);
    const publicCode = cleanText(vehicle.vehicleId);
    const createdAt = dateIso(vehicle.createdAt);
    const updatedAt = dateIso(vehicle.updatedAt) ?? createdAt;
    const reasons = [!id && 'ambiguous_id', !publicCode && 'ambiguous_id', !createdAt && 'invalid_date'].filter(Boolean);
    if (reasons.length) {
      writes.push(importRecord({ tenantId, collection: 'vehicles', doc: vehicle, targetType: 'device', disposition: 'quarantined', reasons, epoch: migrationEpoch }));
      issues.push({ collection: 'vehicles', reasonCodes: reasons });
      continue;
    }
    const deviceId = idFor(tenantId, 'vehicles', id, 'device', migrationEpoch);
    const devicePath = `tenants/${tenantId}/devices/${deviceId}`;
    devicesBySourceId.set(id, deviceId);
    const ownerSourceId = cleanText(vehicle.userId);
    const personId = ownerSourceId ? peopleByUserId.get(ownerSourceId) : null;
    const device = {
      device_id: deviceId, public_code: publicCode, device_type: 'other',
      model_name: cleanText(vehicle.model), status: personId ? 'active' : 'unassigned',
      source_quality: 'legacy_unverified',
      ...common(tenantId, 'legacy_import', createdAt, updatedAt),
    };
    const purchasedAt = dateIso(vehicle.purchasedAt);
    const manufacturedAt = dateIso(vehicle.manufacturedAt);
    if (purchasedAt) device.purchased_at = purchasedAt;
    if (manufacturedAt) device.manufactured_at = manufacturedAt;
    writes.push(canonicalWrite(devicePath, device));
    writes.push(crosswalk({ tenantId, collection: 'vehicles', doc: vehicle, targetType: 'device', targetId: deviceId, targetPath: devicePath, epoch: migrationEpoch }));
    writes.push(importRecord({ tenantId, collection: 'vehicles', doc: vehicle, targetType: 'device', targetId: deviceId, targetPath: devicePath, disposition: 'accepted', epoch: migrationEpoch }));
    mapped.devices += 1;
    if (personId) {
      const assignmentId = idFor(tenantId, 'vehicles', id, 'device_assignment', migrationEpoch);
      const assignmentPath = `tenants/${tenantId}/deviceAssignments/${assignmentId}`;
      writes.push(canonicalWrite(assignmentPath, {
        assignment_id: assignmentId, device_id: deviceId, person_id: personId,
        assignment_type: 'primary_user', status: 'active', valid_from: createdAt,
        ...common(tenantId, 'legacy_import', createdAt, updatedAt),
      }));
      mapped.assignments += 1;
    } else if (ownerSourceId) {
      issues.push({ collection: 'vehicles', reasonCodes: ['missing_user_reference'] });
    }
  }

  const stationsByCode = new Map();
  for (const station of source.repairStationsLegacy) {
    const id = sourceId(station);
    const code = cleanText(station.code);
    const label = cleanText(station.label);
    const createdAt = dateIso(station.createdAt);
    const updatedAt = dateIso(station.updatedAt) ?? createdAt;
    const reasons = [!id && 'ambiguous_id', (!code || !label) && 'missing_required_value', !createdAt && 'invalid_date'].filter(Boolean);
    if (reasons.length) {
      writes.push(importRecord({ tenantId, collection: 'repairStationsLegacy', doc: station, targetType: 'repair_station', disposition: 'quarantined', reasons, epoch: migrationEpoch }));
      issues.push({ collection: 'repairStationsLegacy', reasonCodes: reasons });
      continue;
    }
    const stationId = idFor(tenantId, 'repairStationsLegacy', id, 'repair_station', migrationEpoch);
    const stationPath = `tenants/${tenantId}/repairStations/${stationId}`;
    stationsByCode.set(code, stationId);
    writes.push(canonicalWrite(stationPath, {
      repair_station_id: stationId, public_code: code, display_name: label,
      status: 'active', source_quality: 'legacy_unverified',
      ...common(tenantId, 'legacy_import', createdAt, updatedAt),
    }));
    const coordinate = station.coordinate;
    const location = coordinate && typeof coordinate === 'object' && Array.isArray(coordinate.coordinates)
      ? { longitude: finiteNumber(coordinate.coordinates[0]), latitude: finiteNumber(coordinate.coordinates[1]) }
      : null;
    writes.push(canonicalWrite(`${stationPath}/privateProfile/contact`, {
      repair_station_id: stationId, tenant_id: tenantId, schema_version: 1,
      telephone: cleanText(station.telephone), address_text: cleanText(station.address),
      state_text: cleanText(station.state), city_text: cleanText(station.city), region_text: cleanText(station.region),
      location: location?.longitude != null && location?.latitude != null ? location : null,
      source: 'legacy_import', created_at: createdAt, updated_at: updatedAt,
    }));
    writes.push(crosswalk({ tenantId, collection: 'repairStationsLegacy', doc: station, targetType: 'repair_station', targetId: stationId, targetPath: stationPath, epoch: migrationEpoch }));
    writes.push(importRecord({ tenantId, collection: 'repairStationsLegacy', doc: station, targetType: 'repair_station', targetId: stationId, targetPath: stationPath, disposition: 'accepted', epoch: migrationEpoch }));
    mapped.stations += 1;
  }

  for (const repair of source.repairs) {
    const id = sourceId(repair);
    const legacyDeviceId = cleanText(repair.vehicleId);
    const deviceId = legacyDeviceId ? devicesBySourceId.get(legacyDeviceId) : null;
    const occurredAt = dateIso(repair.repairedAt);
    const recordedAt = dateIso(repair.createdAt);
    const stationId = stationsByCode.get(cleanText(repair.repairStationCode));
    const rawCategories = Array.isArray(repair.repairCategories) ? repair.repairCategories : [];
    const categories = rawCategories.map((value) => cleanText(value)).filter(Boolean);
    const categoryCodes = categories.map((value) => repairCategoryMap[value]).filter(Boolean);
    const reasons = [!id && 'ambiguous_id', (!deviceId || !stationId) && 'missing_reference', (!occurredAt || !recordedAt) && 'invalid_date', categoryCodes.length !== categories.length && 'unknown_enum'].filter(Boolean);
    if (reasons.length) {
      writes.push(importRecord({ tenantId, collection: 'repairs', doc: repair, targetType: 'repair_event', disposition: 'quarantined', reasons, epoch: migrationEpoch }));
      issues.push({ collection: 'repairs', reasonCodes: reasons });
      continue;
    }
    const repairId = idFor(tenantId, 'repairs', id, 'repair', migrationEpoch);
    const repairPath = `tenants/${tenantId}/repairs/${repairId}`;
    const billedAmount = finiteNumber(repair.billingPrice);
    const header = {
      repair_id: repairId, device_id: deviceId, repair_station_id: stationId,
      occurred_at: occurredAt, recorded_at: recordedAt, repair_kind: repair.isAccident === true ? 'accident' : 'routine',
      status: 'completed', currency: 'KRW', source_quality: 'legacy_unverified',
      cost_verification_status: billedAmount == null ? 'not_recorded' : 'unverified_legacy',
      ...common(tenantId, 'legacy_import', recordedAt, dateIso(repair.updatedAt) ?? recordedAt),
    };
    if (billedAmount != null && billedAmount >= 0) header.billed_amount = Math.round(billedAmount);
    const batteryVoltage = finiteNumber(repair.batteryVoltage);
    if (batteryVoltage != null && batteryVoltage > 0) header.battery_voltage_v = batteryVoltage;
    writes.push(canonicalWrite(repairPath, header));
    categories.forEach((label, index) => {
      const itemId = idFor(tenantId, 'repairs', `${id}:item:${index}`, 'repair_item', migrationEpoch);
      writes.push(canonicalWrite(`${repairPath}/items/${itemId}`, {
        repair_item_id: itemId, tenant_id: tenantId, repair_id: repairId,
        category_code: repairCategoryMap[label], action_code: 'repair', quantity: 1,
        source_quality: 'legacy_unverified', source_label: label, schema_version: 1,
      }));
      mapped.repairItems += 1;
    });
    writes.push(crosswalk({ tenantId, collection: 'repairs', doc: repair, targetType: 'repair_event', targetId: repairId, targetPath: repairPath, epoch: migrationEpoch }));
    writes.push(importRecord({ tenantId, collection: 'repairs', doc: repair, targetType: 'repair_event', targetId: repairId, targetPath: repairPath, disposition: 'accepted', epoch: migrationEpoch }));
    mapped.repairs += 1;
  }

  for (const check of source.selfChecks) {
    const id = sourceId(check);
    const vehicleReference = cleanText(check.vehicleId);
    const vehicle = vehicleByDocId.get(vehicleReference) ?? vehicleByPublicCode.get(vehicleReference);
    const deviceId = vehicle ? devicesBySourceId.get(sourceId(vehicle)) : null;
    const startedAt = dateIso(check.createdAt);
    const reasons = [!id && 'ambiguous_id', !deviceId && 'missing_reference', !startedAt && 'invalid_date'].filter(Boolean);
    if (reasons.length) {
      writes.push(importRecord({ tenantId, collection: 'selfChecks', doc: check, targetType: 'inspection_event', disposition: 'quarantined', reasons, epoch: migrationEpoch }));
      issues.push({ collection: 'selfChecks', reasonCodes: reasons });
      continue;
    }
    const inspectionId = idFor(tenantId, 'selfChecks', id, 'inspection', migrationEpoch);
    const inspectionPath = `tenants/${tenantId}/inspections/${inspectionId}`;
    const hasIssue = Object.keys(inspectionItems).some((field) => check[field] === true);
    writes.push(canonicalWrite(inspectionPath, {
      inspection_id: inspectionId, device_id: deviceId, inspection_type: 'legacy_self_check',
      template_id: 'legacy-self-check-16', template_version: 1,
      started_at: startedAt, completed_at: startedAt,
      overall_result: hasIssue ? 'issue_reported' : 'unknown', status: 'completed',
      source_quality: 'legacy_unverified',
      ...common(tenantId, 'legacy_import', startedAt, dateIso(check.updatedAt) ?? startedAt),
    }));
    for (const [field, itemCode] of Object.entries(inspectionItems)) {
      const observationId = idFor(tenantId, 'selfChecks', `${id}:${field}`, 'inspection_observation', migrationEpoch);
      writes.push(canonicalWrite(`${inspectionPath}/observations/${observationId}`, {
        observation_id: observationId, tenant_id: tenantId, inspection_id: inspectionId,
        item_code: itemCode, response_status: check[field] === true ? 'issue' : 'not_observed',
        source_quality: 'legacy_unverified', source_field: field, schema_version: 1,
      }));
      mapped.observations += 1;
    }
    writes.push(crosswalk({ tenantId, collection: 'selfChecks', doc: check, targetType: 'inspection_event', targetId: inspectionId, targetPath: inspectionPath, epoch: migrationEpoch }));
    writes.push(importRecord({ tenantId, collection: 'selfChecks', doc: check, targetType: 'inspection_event', targetId: inspectionId, targetPath: inspectionPath, disposition: 'accepted', epoch: migrationEpoch }));
    mapped.inspections += 1;
  }

  for (const guardian of source.guardians) {
    writes.push(importRecord({ tenantId, collection: 'guardians', doc: guardian, targetType: 'relationship', disposition: 'quarantined', reasons: ['missing_reference', 'pii_review_required'], epoch: migrationEpoch }));
    issues.push({ collection: 'guardians', reasonCodes: ['missing_reference', 'pii_review_required'] });
  }

  for (const artifact of [...source.user_welfare_reports.map((doc) => ['user_welfare_reports', doc]), ...source.welfare_tasks.map((doc) => ['welfare_tasks', doc])]) {
    issues.push({ collection: artifact[0], reasonCodes: ['unverified_generated_artifact_retained_in_legacy'] });
  }

  const sortedWrites = writes.sort((left, right) => left.path.localeCompare(right.path));
  const duplicatePaths = sortedWrites.filter((write, index) => index > 0 && write.path === sortedWrites[index - 1].path).map((write) => write.path);
  if (duplicatePaths.length) throw new Error(`DUPLICATE_TARGET_PATH:${duplicatePaths[0]}`);
  const manifestHash = canonicalHash(sortedWrites.map(({ path, contentHash }) => ({ path, contentHash })));
  const runId = deterministicUuidV7(`${tenantId}:import_run`, manifestHash, migrationEpoch);
  const reasonCounts = {};
  for (const issue of issues) for (const reason of issue.reasonCodes) reasonCounts[reason] = (reasonCounts[reason] ?? 0) + 1;
  const sourceCounts = Object.fromEntries(Object.entries(source).map(([name, docs]) => [name, docs.length]));
  const runWrite = canonicalWrite(`tenants/${tenantId}/importRuns/${runId}`, {
    import_run_id: runId, tenant_id: tenantId, schema_version: 1,
    source_system: 'firestore_legacy', mapping_version: CANONICAL_MAPPING_VERSION,
    migration_epoch: migrationEpoch, manifest_hash: manifestHash,
    source_counts: sourceCounts, mapped_counts: mapped, issue_reason_counts: reasonCounts,
    dry_run_completed: true, legacy_source_mutated: false,
  });
  return { tenantId, runId, manifestHash, sourceCounts, mappedCounts: mapped, issueReasonCounts: reasonCounts, writes: [...sortedWrites, runWrite] };
}
