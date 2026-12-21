import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';
import { primarySubject } from './modules/practice/attemptRows';

/**
 * D3 (B5): a current-affairs answer for an article tagged with several subjects counts toward ONE subject, chosen by a
 * fixed rule: the alphabetically first subject name (case-insensitive), ties broken by subject id. Before D3 the
 * choice was whichever tag the database returned first.
 */
const suffix = `d3-${Date.now()}`;
const password = 'attribution-pass-123';
const api = (path: string) => `/api/v1${path}`;
let userId = ''; let token = '';
const subjectIds: string[] = []; const articleIds: string[] = [];
const sub = async (nameEn: string) => { const id = (await prisma.subject.create({ data: { nameEn } })).id; subjectIds.push(id); return id; };
const article = async (label: string, subjects: string[], minutes: number) => {
  const a = await prisma.currentAffair.create({ data: { headlineEn: `D3 ${label} ${suffix}`, summaryEn: 'S', contentEn: 'C', sourceName: 'src', publishedAt: new Date('2031-04-15T00:00:00Z'), publicationStatus: 'PUBLISHED' } });
  articleIds.push(a.id);
  for (const subjectId of subjects) await prisma.currentAffairSubject.create({ data: { currentAffairId: a.id, subjectId } });
  const q = await prisma.newsPracticeQuestion.create({ data: { currentAffairId: a.id, format: 'SINGLE_CORRECT', questionEn: `D3 Q ${label} ${suffix}`, options: [{ label: 'A', textEn: 'one' }, { label: 'B', textEn: 'two' }], correctLabel: 'B', explanationEn: 'e', published: true } });
  await prisma.newsQuestionAttempt.create({ data: { userId, newsQuestionId: q.id, selectedLabel: 'B', isCorrect: true, createdAt: new Date(Date.UTC(2031, 3, 16, 5, minutes)) } });
};
const bySubject = async () => { const r = await request(app).get(api('/practice/progress?tzOffset=0')).set({ Authorization: `Bearer ${token}` }); expect(r.status).toBe(200); return Object.fromEntries((r.body.data.bySubject as { subject: string; attempted: number }[]).map((s) => [s.subject, s.attempted])); };

describe('primarySubject (the rule)', () => {
  const s = (id: string, nameEn: string) => ({ subject: { id, nameEn } });
  it('picks the alphabetically first name, ignoring case and the order given', () => {
    expect(primarySubject([s('1', 'Zulu'), s('2', 'alpha'), s('3', 'Mike')])).toEqual({ nameEn: 'alpha' });
    expect(primarySubject([s('3', 'Mike'), s('2', 'alpha'), s('1', 'Zulu')])).toEqual({ nameEn: 'alpha' });
  });
  it('breaks a tie on name by the smaller subject id, and returns null with no subjects', () => {
    expect(primarySubject([s('b', 'Same'), s('a', 'Same')])).toEqual({ nameEn: 'Same' });
    expect(primarySubject([])).toBeNull();
  });
});

describe('current-affairs subject attribution over the database', () => {
  beforeAll(async () => {
    const user = await prisma.user.create({ data: { email: `u-${suffix}@example.com`, name: 'D3', passwordHash: await bcrypt.hash(password, 4), role: 'STUDENT' } });
    userId = user.id; token = (await request(app).post(api('/auth/login')).send({ email: user.email, password })).body.data.token as string;
    // Tags are stored so that insertion order is the REVERSE of alphabetical on one article and mixed on another.
    const zulu = await sub(`Zulu ${suffix}`); const alpha = await sub(`Alpha ${suffix}`); const mike = await sub(`mike ${suffix}`); const beta = await sub(`Beta ${suffix}`);
    await article('one', [zulu, alpha], 1);          // Alpha wins although Zulu was tagged first
    await article('two', [mike, zulu, beta], 2);     // Beta wins (lower-case mike must not sort after Zulu)
    await article('three', [alpha, zulu], 3);        // Alpha again, in the other insertion order
  });
  afterAll(async () => {
    await prisma.newsQuestionAttempt.deleteMany({ where: { userId } });
    await prisma.currentAffair.deleteMany({ where: { id: { in: articleIds } } });
    await prisma.subject.deleteMany({ where: { id: { in: subjectIds } } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it('attributes each answer to the alphabetically first subject of its article, every time', async () => {
    for (let i = 0; i < 3; i++) {
      const tally = await bySubject();
      expect(tally[`Alpha ${suffix}`]).toBe(2); expect(tally[`Beta ${suffix}`]).toBe(1);
      expect(tally[`Zulu ${suffix}`]).toBeUndefined(); expect(tally[`mike ${suffix}`]).toBeUndefined();
    }
  });
  it('changes only the subject label: the answers are still counted once each in the totals', async () => {
    const r = await request(app).get(api('/practice/progress?tzOffset=0')).set({ Authorization: `Bearer ${token}` });
    expect(r.body.data.totals).toMatchObject({ attempted: 3, correct: 3, accuracy: 100 }); expect(r.body.data.repeats).toBe(0);
    expect(r.body.data.days).toEqual([{ date: '2031-04-16', answered: 3, correct: 3 }]);
  });
});
