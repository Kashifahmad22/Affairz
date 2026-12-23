import { describe, expect, it } from 'vitest';
import { ADMIN_LEVEL_ROLES, PERMISSIONS, ROLE_PERMISSIONS, can, isAdminLevel } from './permissions';

const ROLES = ['STUDENT', 'ADMIN', 'SUPER_ADMIN', 'EDITOR', 'REVIEWER', 'ANALYST'] as const;

describe('permissions', () => {
  it('lists the eight permissions', () => {
    expect([...PERMISSIONS].sort()).toEqual(['accounts.manage', 'content.read', 'content.review', 'content.write', 'insights.read', 'ops.read', 'roles.manage', 'students.read']);
  });

  it('gives ADMIN everything it has today and SUPER_ADMIN everything, so nothing changes for existing admins', () => {
    for (const permission of PERMISSIONS) {
      expect(can('SUPER_ADMIN', permission), permission).toBe(true);
      expect(can('ADMIN', permission), permission).toBe(permission !== 'roles.manage');
    }
  });

  it('keeps editing, reviewing and reading figures apart (separation of duties)', () => {
    expect(ROLE_PERMISSIONS.EDITOR).toEqual(['content.read', 'content.write']);
    expect(ROLE_PERMISSIONS.REVIEWER).toEqual(['content.read', 'content.review']);
    expect(ROLE_PERMISSIONS.ANALYST).toEqual(['insights.read']);
    expect(can('EDITOR', 'content.review')).toBe(false);
    expect(can('REVIEWER', 'content.write')).toBe(false);
    for (const role of ['EDITOR', 'REVIEWER', 'ANALYST'] as const) for (const permission of ['students.read', 'ops.read', 'accounts.manage', 'roles.manage'] as const) expect(can(role, permission), `${role} ${permission}`).toBe(false);
  });

  it('gives a student nothing, and an unknown role nothing', () => {
    for (const permission of PERMISSIONS) { expect(can('STUDENT', permission)).toBe(false); expect(can('NOBODY', permission)).toBe(false); expect(can(undefined, permission)).toBe(false); }
  });

  it('defines a permission list for every role', () => {
    expect(Object.keys(ROLE_PERMISSIONS).sort()).toEqual([...ROLES].sort());
  });

  it('treats only ADMIN and SUPER_ADMIN as administrator level', () => {
    expect([...ADMIN_LEVEL_ROLES]).toEqual(['ADMIN', 'SUPER_ADMIN']);
    for (const role of ROLES) expect(isAdminLevel(role), role).toBe(role === 'ADMIN' || role === 'SUPER_ADMIN');
    expect(isAdminLevel(undefined)).toBe(false);
  });
});
