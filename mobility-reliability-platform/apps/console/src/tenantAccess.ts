export const consoleRoles = ["case_worker", "tenant_admin"] as const;

export type TenantOption = {
  tenantId: string;
  displayName: string;
  roles: string[];
};

type TimestampLike = {
  toMillis(): number;
};

const recordOf = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const timestampMillis = (value: unknown): number | null => {
  if (!value || typeof value !== "object" || !("toMillis" in value)) return null;
  const toMillis = (value as TimestampLike).toMillis;
  if (typeof toMillis !== "function") return null;
  const millis = toMillis.call(value);
  return Number.isFinite(millis) ? millis : null;
};

export function normalizeTenantCandidates(value: string | undefined): string[] {
  return [...new Set((value ?? "").split(",").map((item) => item.trim()).filter(Boolean))];
}

export function parseAccessibleTenant(input: {
  candidateTenantId: string;
  uid: string;
  tenant: unknown;
  membership: unknown;
  now?: number;
}): TenantOption | null {
  const tenant = recordOf(input.tenant);
  const membership = recordOf(input.membership);
  if (!tenant || !membership) return null;

  const roles = Array.isArray(membership.roles)
    ? membership.roles.filter((role): role is string => typeof role === "string")
    : [];
  const validFrom = timestampMillis(membership.valid_from);
  const validTo = membership.valid_to == null ? Number.POSITIVE_INFINITY : timestampMillis(membership.valid_to);
  const now = input.now ?? Date.now();

  if (
    tenant.tenant_id !== input.candidateTenantId ||
    tenant.status !== "active" ||
    membership.tenant_id !== input.candidateTenantId ||
    membership.firebase_uid !== input.uid ||
    membership.status !== "active" ||
    validFrom === null ||
    validFrom > now ||
    validTo === null ||
    validTo <= now ||
    !roles.some((role) => (consoleRoles as readonly string[]).includes(role))
  ) {
    return null;
  }

  return {
    tenantId: input.candidateTenantId,
    displayName:
      typeof tenant.display_name === "string" && tenant.display_name.trim()
        ? tenant.display_name.trim()
        : input.candidateTenantId,
    roles,
  };
}

export function selectInitialTenantId(
  accessibleTenants: TenantOption[],
  preferredTenantId?: string | null,
): string | null {
  if (preferredTenantId && accessibleTenants.some((tenant) => tenant.tenantId === preferredTenantId)) {
    return preferredTenantId;
  }
  return accessibleTenants[0]?.tenantId ?? null;
}
