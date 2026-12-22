import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as recordModule from './record';
import { audited, recordAudit } from './record';
import { prisma } from '../../lib/prisma';

const suffix = `aud-${Date.now()}`;
let actorId = ''; let sourceId = '';
const rows = () => prisma.auditLog.findMany({ where: { entityType: `test-${suffix}` }, orderBy: { at: 'asc' } });

describe('audit log helper', () => {
  beforeAll(async () => { actorId = (await prisma.user.create({ data: { email: `a-${suffix}@example.com`, name: 'Audit Actor', passwordHash: await bcrypt.hash('x', 4), role: 'ADMIN' } })).id; });
  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { entityType: `test-${suffix}` } });
    await prisma.source.deleteMany({ where: { name: { startsWith: `Audit ${suffix}` } } });
    await prisma.user.deleteMany({ where: { id: actorId } });
    await prisma.$disconnect();
  });

  it('writes the change and its audit row together, with ids only in the metadata', async () => {
    const source = await audited({ id: actorId }, (tx) => tx.source.create({ data: { name: `Audit ${suffix} one`, kind: 'OTHER' } }),
      (created) => ({ action: 'source.create', entityType: `test-${suffix}`, entityId: created.id, metadata: { name: 'Audit a source with a long human name', kind: 'OTHER' } }));
    sourceId = source.id;
    const [row] = await rows();
    expect(row).toMatchObject({ actorId, action: 'source.create', entityId: source.id });
    expect(row!.metadata).toEqual({ kind: 'OTHER', dropped: ['name'] }); // free text is never stored
    expect(row!.at.getTime()).toBeGreaterThan(Date.now() - 60_000);
  });

  it('rolls the change back when the audit row cannot be written', async () => {
    await expect(audited({ id: actorId }, (tx) => tx.source.create({ data: { name: `Audit ${suffix} two`, kind: 'OTHER' } }),
      () => ({ action: 'x', entityType: `test-${suffix}`, entityId: 'bad', metadata: { n: 1 }, at: new Date('not a date') }))).rejects.toThrow();
    expect(await prisma.source.count({ where: { name: `Audit ${suffix} two` } })).toBe(0); // the change did not survive its failed audit row
  });

  it('writes no audit row when the change itself fails', async () => {
    const before = (await rows()).length;
    await expect(audited({ id: actorId }, async () => { throw new Error('boom'); }, () => ({ action: 'source.create', entityType: `test-${suffix}` }))).rejects.toThrow('boom');
    expect((await rows()).length).toBe(before);
  });

  it('can record inside a transaction the caller already has', async () => {
    await prisma.$transaction(async (tx) => { await recordAudit(tx, { actorId, action: 'source.update', entityType: `test-${suffix}`, entityId: sourceId, metadata: { fields: ['name'] } }); });
    expect((await rows()).map((r) => r.action)).toContain('source.update');
  });

  it('only ever inserts: the module offers no way to update or delete a row', () => {
    expect(Object.keys(recordModule).sort()).toEqual(['audited', 'recordAudit']);
  });
});
