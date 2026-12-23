import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';
import { applyDisabled } from './modules/admin/users/accountRoutes';

const suffix = `acct-${Date.now()}`;
const password = 'account-actions-123';
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const ids: string[] = [];
let adminToken = ''; let adminId = ''; let studentToken = ''; let studentId = ''; let otherAdminId = '';
const post = (path: string, body: unknown = {}, token = adminToken) => request(app).post(`/api/v1/admin/users/${path}`).set(auth(token)).send(body as object);
const rows = (action: string, entityId: string) => prisma.auditLog.findMany({ where: { action, entityId }, orderBy: { at: 'asc' } });
const make = async (name: string, role: 'STUDENT' | 'ADMIN') => { const id = (await prisma.user.create({ data: { email: `${name}-${suffix}@example.com`, name: `${name} ${suffix}`, passwordHash: await bcrypt.hash(password, 4), role } })).id; ids.push(id); return id; };

describe('disable and re-enable accounts (C5.1)', () => {
  beforeAll(async () => {
    adminId = await make('adm', 'ADMIN'); otherAdminId = await make('adm2', 'ADMIN'); studentId = await make('stu', 'STUDENT');
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `adm-${suffix}@example.com`, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: `stu-${suffix}@example.com`, password })).body.data.token;
  });
  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { entityId: { in: ids } }] } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it('is closed to visitors (401) and students (403)', async () => {
    expect((await request(app).post(`/api/v1/admin/users/${studentId}/disable`)).status).toBe(401);
    expect((await post(`${studentId}/disable`, {}, studentToken)).status).toBe(403);
    expect((await post(`${studentId}/enable`, {}, studentToken)).status).toBe(403);
    expect((await prisma.user.findUnique({ where: { id: studentId } }))?.disabledAt).toBeNull();
  });

  it('disables a student with a reason code, keeps the account and records who did it, in the audit log', async () => {
    const response = await post(`${studentId}/disable`, { reason: 'SPAM' });
    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe(studentId);
    expect(new Date(response.body.data.disabledAt).getTime()).toBeGreaterThan(Date.now() - 10000);
    const user = await prisma.user.findUnique({ where: { id: studentId } });
    expect(user?.disabledAt).not.toBeNull();
    const logged = await rows('user.disable', studentId);
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({ actorId: adminId, entityType: 'user', metadata: { reason: 'SPAM' } });
  });

  it('refuses a second disable (409) and writes no second audit row', async () => {
    const response = await post(`${studentId}/disable`);
    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe('This account is already disabled');
    expect(await rows('user.disable', studentId)).toHaveLength(1);
  });

  it('re-enables, records it, and refuses enabling an account that is not disabled', async () => {
    expect((await post(`${studentId}/enable`)).body.data.disabledAt).toBeNull();
    expect((await prisma.user.findUnique({ where: { id: studentId } }))?.disabledAt).toBeNull();
    expect(await rows('user.enable', studentId)).toHaveLength(1);
    const again = await post(`${studentId}/enable`);
    expect(again.status).toBe(409);
    expect(await rows('user.enable', studentId)).toHaveLength(1);
  });

  it('records no reason when none is given', async () => {
    await post(`${studentId}/disable`);
    const logged = await rows('user.disable', studentId);
    expect(logged[logged.length - 1]?.metadata).toBeNull();
    await post(`${studentId}/enable`);
  });

  it('accepts only the fixed reason codes: free text, other fields and a reason on enable are refused with 400 and change nothing', async () => {
    for (const body of [{ reason: 'because he was rude' }, { reason: 'spam' }, { reason: 'SPAM', note: 'x' }, { reason: 5 }]) expect((await post(`${studentId}/disable`, body)).status, JSON.stringify(body)).toBe(400);
    expect((await prisma.user.findUnique({ where: { id: studentId } }))?.disabledAt).toBeNull();
    await post(`${studentId}/disable`);
    expect((await post(`${studentId}/enable`, { reason: 'SPAM' })).status).toBe(400);
    await post(`${studentId}/enable`);
  });

  it('answers 404 for an unknown account and 400 for a malformed id', async () => {
    expect((await post('00000000-0000-4000-8000-000000000000/disable')).status).toBe(404);
    expect((await post('not-an-id/disable')).status).toBe(400);
  });

  it('refuses disabling your own account (400), server-side', async () => {
    const response = await post(`${adminId}/disable`);
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('You cannot disable your own account');
    expect((await prisma.user.findUnique({ where: { id: adminId } }))?.disabledAt).toBeNull();
    expect(await rows('user.disable', adminId)).toHaveLength(0);
  });

  it('lets an admin disable and re-enable another admin while another active admin remains', async () => {
    expect((await post(`${otherAdminId}/disable`, { reason: 'COMPROMISED' })).status).toBe(200);
    expect((await post(`${otherAdminId}/enable`)).status).toBe(200);
  });

  it('refuses disabling the last active admin (rolled back, so nothing else changes)', async () => {
    class Rollback extends Error {}
    let message = '';
    await prisma.$transaction(async (tx) => {
      // Inside this transaction every admin except the target and a different actor is already disabled.
      await tx.user.updateMany({ where: { role: { in: ['ADMIN', 'SUPER_ADMIN'] }, id: { not: otherAdminId } }, data: { disabledAt: new Date() } });
      try { await applyDisabled(tx, studentId, otherAdminId, true); } catch (error) { message = (error as Error).message; }
      throw new Rollback();
    }).catch((error) => { if (!(error instanceof Rollback)) throw error; });
    expect(message).toBe('This is the last active administrator and cannot be disabled');
    expect((await prisma.user.findUnique({ where: { id: otherAdminId } }))?.disabledAt).toBeNull();
    expect((await prisma.user.findUnique({ where: { id: adminId } }))?.disabledAt).toBeNull();
  });

  it('serialises account changes: a second change waits for the first to finish before it checks the admins', async () => {
    // Both transactions lock the admin rows first, so "never zero active admins" is checked against a settled state, not a stale one.
    const second = await make('stu2', 'STUDENT');
    class Rollback extends Error {}
    let secondDone = false; let releaseFirst: () => void = () => undefined;
    const held = new Promise<void>((resolve) => { releaseFirst = resolve; });
    let firstLocked: () => void = () => undefined;
    const locked = new Promise<void>((resolve) => { firstLocked = resolve; });
    const first = prisma.$transaction(async (tx) => { await applyDisabled(tx, adminId, studentId, true); firstLocked(); await held; throw new Rollback(); }, { timeout: 20000 }).catch((e) => { if (!(e instanceof Rollback)) throw e; });
    await locked;
    const other = prisma.$transaction((tx) => applyDisabled(tx, adminId, second, true)).then(() => { secondDone = true; });
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(secondDone).toBe(false);
    releaseFirst();
    await first; await other;
    expect(secondDone).toBe(true);
    expect((await prisma.user.findUnique({ where: { id: studentId } }))?.disabledAt).toBeNull();
    expect((await prisma.user.findUnique({ where: { id: second } }))?.disabledAt).not.toBeNull();
  });

  it('shows the state in the account list (disabled flag and a disabled-only filter) and in the summary, without changing counts', async () => {
    const list = (query: string) => request(app).get(`/api/v1/admin/users?q=stu-${suffix}${query}`).set(auth(adminToken));
    const before = await list('');
    expect(before.body.data[0]).toMatchObject({ id: studentId, disabled: false });
    expect((await list('&disabled=true')).body.data).toEqual([]);
    await post(`${studentId}/disable`);
    const after = await list('&disabled=true');
    expect(after.body.data.map((u: { id: string; disabled: boolean }) => [u.id, u.disabled])).toEqual([[studentId, true]]);
    expect((await list('')).body.meta.total).toBe(before.body.meta.total); // a disabled account is still counted
    const summary = await request(app).get(`/api/v1/admin/users/${studentId}/summary`).set(auth(adminToken));
    expect(typeof summary.body.data.user.disabledAt).toBe('string');
    expect(JSON.stringify(after.body)).not.toMatch(/passwordHash/);
    expect((await list('&disabled=false')).status).toBe(400);
    await post(`${studentId}/enable`);
    expect((await request(app).get(`/api/v1/admin/users/${studentId}/summary`).set(auth(adminToken))).body.data.user.disabledAt).toBeNull();
  });

  it('rolls the change back when the audit row cannot be written', async () => {
    class Boom extends Error {}
    const before = await rows('user.disable', studentId);
    await prisma.$transaction(async (tx) => {
      await applyDisabled(tx, adminId, studentId, true);
      throw new Boom();
    }).catch((error) => { if (!(error instanceof Boom)) throw error; });
    expect((await prisma.user.findUnique({ where: { id: studentId } }))?.disabledAt).toBeNull();
    expect(await rows('user.disable', studentId)).toHaveLength(before.length);
  });
});
