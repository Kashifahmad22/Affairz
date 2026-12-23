import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';
import { applyDisabled } from './modules/admin/users/accountRoutes';

const suffix = `role-${Date.now()}`;
const password = 'staff-roles-123';
const ROLES = ['ADMIN', 'SUPER_ADMIN', 'EDITOR', 'REVIEWER', 'ANALYST', 'STUDENT'] as const;
const ids: Record<string, string> = {}; const tokens: Record<string, string> = {};
const get = (path: string, role: string) => request(app).get(`/api/v1${path}`).set({ Authorization: `Bearer ${tokens[role]}` });

describe('staff roles (C5B.1: added, but routes behave as before)', () => {
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(password, 4);
    for (const role of ROLES) {
      ids[role] = (await prisma.user.create({ data: { email: `${role.toLowerCase()}-${suffix}@example.com`, name: `${role} ${suffix}`, passwordHash, role } })).id;
      tokens[role] = (await request(app).post('/api/v1/auth/login').send({ email: `${role.toLowerCase()}-${suffix}@example.com`, password })).body.data.token;
    }
  });
  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: Object.values(ids) } }, { entityId: { in: Object.values(ids) } }] } });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await prisma.$disconnect();
  });

  it('lets in ADMIN and SUPER_ADMIN exactly as before, and keeps the other staff roles out for now', async () => {
    for (const role of ['ADMIN', 'SUPER_ADMIN']) expect((await get('/admin/dashboard', role)).status, role).toBe(200);
    for (const role of ['EDITOR', 'REVIEWER', 'ANALYST', 'STUDENT']) expect((await get('/admin/dashboard', role)).status, role).toBe(403);
  });

  it('reports the role the database holds, and registration still makes only students', async () => {
    for (const role of ROLES) expect((await get('/auth/me', role)).body.data.role, role).toBe(role);
    const created = await request(app).post('/api/v1/auth/register').send({ email: `reg-${suffix}@example.com`, password, name: 'Reg', role: 'SUPER_ADMIN' });
    expect([201, 400, 429]).toContain(created.status);
    if (created.status === 201) { expect(created.body.data.user.role).toBe('STUDENT'); ids.reg = created.body.data.user.id; }
  });

  it('counts SUPER_ADMIN as an administrator for "the last active administrator"', async () => {
    class Rollback extends Error {}
    const attempt = async (target: string, keepActive: string[]) => {
      let message = '';
      await prisma.$transaction(async (tx) => {
        await tx.user.updateMany({ where: { role: { in: ['ADMIN', 'SUPER_ADMIN'] }, id: { notIn: keepActive } }, data: { disabledAt: new Date() } });
        try { await applyDisabled(tx, ids.STUDENT!, target, true); } catch (error) { message = (error as Error).message; }
        throw new Rollback();
      }).catch((error) => { if (!(error instanceof Rollback)) throw error; });
      return message;
    };
    expect(await attempt(ids.SUPER_ADMIN!, [ids.SUPER_ADMIN!])).toBe('This is the last active administrator and cannot be disabled');
    expect(await attempt(ids.ADMIN!, [ids.ADMIN!, ids.SUPER_ADMIN!])).toBe('');           // another administrator-level account stays active
    expect((await prisma.user.findUnique({ where: { id: ids.SUPER_ADMIN! } }))?.disabledAt).toBeNull(); // everything was rolled back
  });

  it('lists SUPER_ADMIN under the administrator filter and keeps staff out of the student counts', async () => {
    const list = await get(`/admin/users?role=ADMIN&q=${suffix}&limit=50`, 'ADMIN');
    expect(list.body.data.map((u: { role: string }) => u.role).sort()).toEqual(['ADMIN', 'SUPER_ADMIN']);
    const students = await get(`/admin/users?role=STUDENT&q=${suffix}&limit=50`, 'ADMIN');
    expect(students.body.data.every((u: { role: string }) => u.role === 'STUDENT')).toBe(true);
  });
});
