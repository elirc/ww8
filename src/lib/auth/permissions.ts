/**
 * What this file does:
 * Defines the application permission map and keeps RBAC decisions out of UI components.
 * What calls it:
 * Auth guards and service-layer permission checks call hasPermission() or assertPermission().
 * What it calls:
 * The AuthorizationError class and shared role types.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Hard-coding role names inside routes, which turns authorization into scattered string comparisons.
 */

import { AuthorizationError } from "@/lib/errors";
import type { SessionUser, UserRole } from "@/lib/types/domain";

export const permissions = {
  "document:read": ["ADMIN", "OPS", "REVIEWER", "VIEWER"],
  "document:create": ["ADMIN", "OPS", "REVIEWER"],
  "document:request-extraction": ["ADMIN", "OPS"],
  "document:review": ["ADMIN", "REVIEWER"],
  "document:export": ["ADMIN", "OPS"],
  "worker:run": ["ADMIN", "OPS"],
  "session:read": ["ADMIN", "OPS", "REVIEWER", "VIEWER"],
} as const satisfies Record<string, UserRole[]>;

export type Permission = keyof typeof permissions;

export function hasPermission(role: UserRole, permission: Permission) {
  return (permissions[permission] as readonly UserRole[]).includes(role);
}

export function assertPermission(user: SessionUser, permission: Permission) {
  if (!hasPermission(user.role, permission)) {
    throw new AuthorizationError(
      `${user.role} cannot perform permission ${permission}`,
    );
  }
}
