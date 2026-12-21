import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from './lib/prisma';
import { app } from './server';

/** The practice list must have one fixed order: newest paper, then question number (unnumbered last), then id. */
const suffix = `order-${Date.now()}`;
const paperIds: string[] = [];
const expectedOrder: string[] = [];
const ownIds = new Set<string>();
type Row = { id: string; questionNumber: number | null; paper: { year: number } };

async function walk(pageSize: number): Promise<Row[][]> {
  const pages: Row[][] = [];
  for (let page = 1, total = 1; page <= total; page += 1) {
    const response = await request(app).get(`/api/v1/practice/questions?pageSize=${pageSize}&page=${page}`);
    expect(response.status).toBe(200);
    total = response.body.meta.totalPages; pages.push(response.body.data);
  }
  return pages;
}
const compare = (a: Row, b: Row) => b.paper.year - a.paper.year || (a.questionNumber ?? Infinity) - (b.questionNumber ?? Infinity) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

describe('GET /practice/questions order', () => {
  beforeAll(async () => {
    const examination = await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } });
    const newer = await prisma.pYQPaper.create({ data: { examinationId: examination.id, year: 2089, paperName: `Order newer ${suffix}`, stage: 'PRELIMS' } });
    const older = await prisma.pYQPaper.create({ data: { examinationId: examination.id, year: 2088, paperName: `Order older ${suffix}`, stage: 'PRELIMS' } });
    paperIds.push(newer.id, older.id);
    const make = async (paperId: string, questionNumber: number | null, label: string) => {
      const row = await prisma.pYQQuestion.create({ data: { paperId, questionNumber, questionEn: `Order ${label} ${suffix}`, format: 'SINGLE_CORRECT', verificationStatus: 'VERIFIED', publicationStatus: 'PUBLISHED', options: { create: [{ label: 'A', textEn: 'A' }, { label: 'B', textEn: 'B' }] } } });
      ownIds.add(row.id); return row;
    };
    // Created deliberately out of order, with a tie on question number, so only an explicit order can put them right.
    const unnumbered = await make(newer.id, null, 'none');
    const second = await make(newer.id, 2, 'two');
    const olderFirst = await make(older.id, 1, 'older');
    const tieB = await make(newer.id, 1, 'tie b');
    const tieA = await make(newer.id, 1, 'tie a');
    // Touch a row after creating the rest: an update moves it in storage, which used to move it in the list.
    await prisma.pYQQuestion.update({ where: { id: second.id }, data: { questionEn: `Order two edited ${suffix}` } });
    const ties = [tieA.id, tieB.id].sort();
    expectedOrder.push(...ties, second.id, unnumbered.id, olderFirst.id);
  });
  afterAll(async () => {
    // Take the rows out of every published/verified read first, so a request running in another test file does not meet a question whose paper is gone.
    await prisma.pYQQuestion.updateMany({ where: { id: { in: [...ownIds] } }, data: { publicationStatus: 'DRAFT', verificationStatus: 'DRAFT' } });
    await prisma.pYQQuestion.deleteMany({ where: { id: { in: [...ownIds] } } });
    await prisma.pYQPaper.deleteMany({ where: { id: { in: paperIds } } });
    await prisma.$disconnect();
  });

  // Each walk reads the whole pool, so take each one once: other test files create and delete questions at the same time, and every extra read is another chance to meet one of them half-deleted.
  it('lists newest paper first, then question number, unnumbered last, then id', async () => {
    const pages = await walk(50);
    expect(pages.flat().filter((row) => ownIds.has(row.id)).map((row) => row.id)).toEqual(expectedOrder);
    for (const page of pages) expect([...page].sort(compare).map((row) => row.id)).toEqual(page.map((row) => row.id));
  });

  it('never repeats or skips a question between small pages, in the same order', async () => {
    const pages = await walk(7);
    const rows = pages.flat();
    expect(rows.filter((row) => ownIds.has(row.id)).map((row) => row.id)).toEqual(expectedOrder);
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
    for (const page of pages) expect([...page].sort(compare).map((row) => row.id)).toEqual(page.map((row) => row.id));
  });

  it('returns the same order on a repeated request', async () => {
    const first = await request(app).get('/api/v1/practice/questions?pageSize=50');
    const again = await request(app).get('/api/v1/practice/questions?pageSize=50');
    const own = (response: { body: { data: Row[] } }) => response.body.data.filter((row) => ownIds.has(row.id)).map((row) => row.id);
    expect(own(again)).toEqual(own(first));
  });
});
