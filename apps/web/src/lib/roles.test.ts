import { describe, expect, it } from 'vitest';
import { isAdminLevel } from './roles';

describe('isAdminLevel', () => {
  it('is true only for ADMIN and SUPER_ADMIN', () => {
    for (const role of ['ADMIN', 'SUPER_ADMIN']) expect(isAdminLevel(role), role).toBe(true);
    for (const role of ['STUDENT', 'EDITOR', 'REVIEWER', 'ANALYST', '', 'admin', undefined]) expect(isAdminLevel(role), String(role)).toBe(false);
  });
});
