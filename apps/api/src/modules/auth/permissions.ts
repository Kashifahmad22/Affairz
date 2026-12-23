/**
 * What each role may do. One table, in code, so it cannot be changed from the database or the web.
 * ADMIN keeps everything it has today except changing roles; SUPER_ADMIN has everything.
 */
export const PERMISSIONS = ['insights.read', 'students.read', 'ops.read', 'content.read', 'content.write', 'content.review', 'accounts.manage', 'roles.manage'] as const;
export type Permission = (typeof PERMISSIONS)[number];
export type Role = 'STUDENT' | 'ADMIN' | 'SUPER_ADMIN' | 'EDITOR' | 'REVIEWER' | 'ANALYST';

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  STUDENT: [],
  ADMIN: PERMISSIONS.filter((permission) => permission !== 'roles.manage'),
  SUPER_ADMIN: PERMISSIONS,
  EDITOR: ['content.read', 'content.write'],
  REVIEWER: ['content.read', 'content.review'],
  ANALYST: ['insights.read'],
};

/** True only for a known role that holds the permission. Anything else, including a missing role, is refused. */
export const can = (role: string | undefined, permission: Permission): boolean => Object.hasOwn(ROLE_PERMISSIONS, role ?? '') && ROLE_PERMISSIONS[role as Role].includes(permission);

/** The roles that pass today's `requireAdmin`: full access to every admin route. The other staff roles are given routes one permission at a time later. */
export const ADMIN_LEVEL_ROLES = ['ADMIN', 'SUPER_ADMIN'] as const;
export const isAdminLevel = (role: string | undefined): boolean => (ADMIN_LEVEL_ROLES as readonly (string | undefined)[]).includes(role);
