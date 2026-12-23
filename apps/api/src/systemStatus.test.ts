import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

const suffix = `sys-${Date.now()}`;
const password = 'system-status-123';
let adminToken = ''; let studentToken = ''; const ids: string[] = [];
const get = (token?: string) => { const r = request(app).get('/api/v1/admin/system'); return token ? r.set({ Authorization: `Bearer ${token}` }) : r; };

describe('admin system status', () => {
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(password, 4);
    ids.push((await prisma.user.create({ data: { email: `adm-${suffix}@example.com`, name: 'System Admin', passwordHash, role: 'ADMIN' } })).id);
    ids.push((await prisma.user.create({ data: { email: `stu-${suffix}@example.com`, name: 'System Student', passwordHash } })).id);
    adminToken = (await request(app).post('/api/v1/auth/login').send({ email: `adm-${suffix}@example.com`, password })).body.data.token;
    studentToken = (await request(app).post('/api/v1/auth/login').send({ email: `stu-${suffix}@example.com`, password })).body.data.token;
  });
  afterAll(async () => { await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } }); await prisma.user.deleteMany({ where: { id: { in: ids } } }); await prisma.$disconnect(); });

  it('is closed to visitors (401) and students (403)', async () => {
    expect((await get()).status).toBe(401);
    expect((await get(studentToken)).status).toBe(403);
  });

  it('reports the database check, the migrations applied and the time it was checked', async () => {
    const res = await get(adminToken);
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.database).toEqual({ ok: true, roundTripMs: expect.any(Number) });
    expect(data.database.roundTripMs).toBeGreaterThanOrEqual(0);
    const [{ count }] = await prisma.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*) AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`;
    expect(data.migrations.applied).toBe(Number(count));
    expect(data.migrations.latest).toMatch(/^\d{14}_/);
    expect(Math.abs(Date.now() - Date.parse(data.asOf))).toBeLessThan(10_000);
  });

  it('gives the build version only when the host provides a plain one, shortened', async () => {
    const original = { render: process.env.RENDER_GIT_COMMIT, app: process.env.APP_VERSION };
    try {
      delete process.env.APP_VERSION; delete process.env.RENDER_GIT_COMMIT;
      expect((await get(adminToken)).body.data.version).toBeNull();
      process.env.RENDER_GIT_COMMIT = '0123456789abcdef0123456789abcdef01234567';
      expect((await get(adminToken)).body.data.version).toBe('0123456');
      process.env.RENDER_GIT_COMMIT = 'not a plain value; drop table';
      expect((await get(adminToken)).body.data.version).toBeNull();
    } finally {
      if (original.render === undefined) delete process.env.RENDER_GIT_COMMIT; else process.env.RENDER_GIT_COMMIT = original.render;
      if (original.app === undefined) delete process.env.APP_VERSION; else process.env.APP_VERSION = original.app;
    }
  });

  it('shows the latest import and the latest admin change, and says null when there are none to show', async () => {
    await prisma.auditLog.create({ data: { actorId: ids[0]!, action: 'news.publish', entityType: 'news', entityId: 'x', at: new Date('2090-01-01T00:00:00Z') } });
    const data = (await get(adminToken)).body.data;
    expect(data.lastAdminChange).toEqual({ at: '2090-01-01T00:00:00.000Z', action: 'news.publish' });
    if (data.lastImport) expect(data.lastImport).toEqual({ at: expect.any(String), kind: expect.stringMatching(/^(PYQ|ARTICLE)$/), items: expect.any(Number) });
    if (data.lastEdition) expect(data.lastEdition).toEqual({ editionDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), source: expect.any(String), publicationStatus: expect.any(String) });
  });

  it('never leaks configuration, credentials, e-mail addresses or hashes', async () => {
    const text = JSON.stringify((await get(adminToken)).body);
    for (const secret of [process.env.DATABASE_URL, process.env.JWT_SECRET, process.env.ADMIN_PASSWORD].filter(Boolean) as string[]) expect(text).not.toContain(secret);
    expect(text).not.toMatch(/@example\.com|passwordHash|postgres(ql)?:\/\//);
  });
});

describe('daily edition freshness (LR3.3)', () => {
  const sourceIds: string[] = []; const adminIds: string[] = []; let token = ''; const tag = `fresh-${Date.now()}`;
  const day = (offset: number) => { const d = new Date(Date.now() + 5.5 * 3_600_000 + offset * 86_400_000); return d.toISOString().slice(0, 10); };
  const edition = (sourceId: string, offset: number, publicationStatus: 'PUBLISHED' | 'DRAFT' | 'ARCHIVED') => prisma.dailyEdition.create({ data: { sourceId, editionDate: new Date(`${day(offset)}T00:00:00Z`), brief: {}, publicationStatus } });
  const names = { today: `Today ${tag}`, behind: `Behind ${tag}`, draftOnly: `DraftOnly ${tag}`, mixed: `Mixed ${tag}` };
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(password, 4);
    adminIds.push((await prisma.user.create({ data: { email: `fr-${tag}@example.com`, name: 'Freshness Admin', passwordHash, role: 'ADMIN' } })).id);
    token = (await request(app).post('/api/v1/auth/login').send({ email: `fr-${tag}@example.com`, password })).body.data.token;
    for (const name of Object.values(names)) sourceIds.push((await prisma.source.create({ data: { name, kind: 'NEWSPAPER_EDITORIAL' } })).id);
    await edition(sourceIds[0]!, 0, 'PUBLISHED');                                   // today
    await edition(sourceIds[1]!, -3, 'PUBLISHED'); await edition(sourceIds[1]!, -5, 'PUBLISHED'); // newest published is 3 days back
    await edition(sourceIds[2]!, 0, 'DRAFT');                                       // only a draft: nothing published
    await edition(sourceIds[3]!, -1, 'PUBLISHED'); await edition(sourceIds[3]!, 0, 'DRAFT'); await edition(sourceIds[3]!, 1, 'ARCHIVED'); // drafts and archived do not count
  });
  afterAll(async () => {
    await prisma.dailyEdition.deleteMany({ where: { sourceId: { in: sourceIds } } });
    await prisma.source.deleteMany({ where: { id: { in: sourceIds } } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: adminIds } } });
    await prisma.user.deleteMany({ where: { id: { in: adminIds } } });
  });
  const expected = () => ({
    [names.today]: { latestPublishedDate: day(0), state: 'today', daysBehind: 0 },
    [names.behind]: { latestPublishedDate: day(-3), state: 'behind', daysBehind: 3 },
    [names.draftOnly]: { latestPublishedDate: null, state: 'none', daysBehind: null },
    [names.mixed]: { latestPublishedDate: day(-1), state: 'behind', daysBehind: 1 },
  });
  type Row = { paper: string; latestPublishedDate: string | null; state: string; daysBehind: number | null };
  const pick = (rows: Row[]) => Object.fromEntries(rows.filter((r) => r.paper.endsWith(tag)).map(({ paper, ...rest }) => [paper, rest]));

  it('System reports, per paper, whether a published edition exists for today (India time); drafts and archived do not count', async () => {
    const res = await request(app).get('/api/v1/admin/system').set({ Authorization: `Bearer ${token}` });
    expect(res.status).toBe(200);
    expect(pick(res.body.data.editionFreshness)).toEqual(expected());
  });

  it('the Overview reports the same per-paper freshness', async () => {
    const res = await request(app).get('/api/v1/admin/insights/overview').set({ Authorization: `Bearer ${token}` });
    expect(res.status).toBe(200);
    expect(pick(res.body.data.editionFreshness)).toEqual(expected());
  });
});
