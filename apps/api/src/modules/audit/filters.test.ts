import { describe, expect, it } from 'vitest';
import { parseAuditFilters } from './filters';

describe('parseAuditFilters', () => {
  it('accepts no filters', () => { expect(parseAuditFilters({})).toEqual({}); });
  it('accepts a known action prefix, an actor id, an entity and a date range', () => {
    const id = '0b4e9d0e-1f5f-4a50-8f0d-7b1c9f9a0001';
    expect(parseAuditFilters({ action: 'news.publish', actorId: id, entityType: 'news', entityId: id, from: '2026-12-01', to: '2026-12-22' }))
      .toEqual({ action: 'news.publish', actorId: id, entityType: 'news', entityId: id, from: new Date('2026-12-01T00:00:00.000Z'), to: new Date('2026-12-23T00:00:00.000Z') });
  });
  it('treats the end date as the whole day (up to the next midnight)', () => {
    expect((parseAuditFilters({ to: '2026-12-22' }) as { to: Date }).to.toISOString()).toBe('2026-12-23T00:00:00.000Z');
  });
  it('refuses anything that is not plain: odd characters, bad ids, bad or backwards dates, repeated parameters', () => {
    for (const query of [{ action: 'a b' }, { action: 'x'.repeat(65) }, { actorId: 'nope' }, { entityId: 'a;drop' }, { from: 'yesterday' }, { to: '2026-13-40' }, { from: '2026-12-22', to: '2026-12-01' }, { action: ['a', 'b'] }]) {
      expect(parseAuditFilters(query as never), JSON.stringify(query)).toHaveProperty('error');
    }
  });
  it('treats blank values as not given', () => { expect(parseAuditFilters({ action: '', actorId: '  ' })).toEqual({}); });
});
