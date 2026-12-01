import { describe, expect, it } from "vitest";

import {
  normalizeTenantCandidates,
  parseAccessibleTenant,
  selectInitialTenantId,
} from "./tenantAccess";

const timestamp = (millis: number) => ({ toMillis: () => millis });

const access = (overrides: Record<string, unknown> = {}) =>
  parseAccessibleTenant({
    candidateTenantId: "tenant-a",
    uid: "worker-1",
    tenant: { tenant_id: "tenant-a", display_name: "A 복지관", status: "active" },
    membership: {
      tenant_id: "tenant-a",
      firebase_uid: "worker-1",
      roles: ["case_worker"],
      status: "active",
      valid_from: timestamp(100),
      ...overrides,
    },
    now: 200,
  });

describe("tenant access composition", () => {
  it("normalizes configured exact-get candidates", () => {
    expect(normalizeTenantCandidates(" tenant-a,tenant-b, tenant-a ,,"))
      .toEqual(["tenant-a", "tenant-b"]);
  });

  it("accepts active console staff and preserves only that tenant's roles", () => {
    expect(access()).toEqual({
      tenantId: "tenant-a",
      displayName: "A 복지관",
      roles: ["case_worker"],
    });
  });

  it.each([
    ["different UID", { firebase_uid: "worker-2" }],
    ["different tenant", { tenant_id: "tenant-b" }],
    ["beneficiary-only role", { roles: ["beneficiary"] }],
    ["inactive membership", { status: "disabled" }],
    ["not-yet-valid membership", { valid_from: timestamp(201) }],
    ["expired membership", { valid_to: timestamp(200) }],
  ])("rejects %s", (_label, overrides) => {
    expect(access(overrides)).toBeNull();
  });

  it("uses a preferred tenant only when it is accessible", () => {
    const tenants = [
      { tenantId: "tenant-a", displayName: "A", roles: ["case_worker"] },
      { tenantId: "tenant-b", displayName: "B", roles: ["tenant_admin"] },
    ];
    expect(selectInitialTenantId(tenants, "tenant-b")).toBe("tenant-b");
    expect(selectInitialTenantId(tenants, "tenant-secret")).toBe("tenant-a");
  });
});
