import { describe, expect, it } from 'vitest';
import { archiveConfirmText, archiveRequest, blankNewsForm, saveRequest, statusRequest, validateNewsForm } from './adminNews';
import { schemeBody, validatePyqForm } from './AdminPyqDesk';

const valid = { ...blankNewsForm(), headlineEn: 'Headline', summaryEn: 'Summary', contentEn: 'Content', sourceId: 'src-1' };

describe('news desk requests', () => {
  it('archives with DELETE /admin/news/:id (the API has no /archive route) and republishes with POST /publish', () => {
    expect(archiveRequest('abc')).toEqual({ path: '/admin/news/abc', init: { method: 'DELETE' } });
    expect(statusRequest('abc', 'publish')).toEqual({ path: '/admin/news/abc/publish', init: { method: 'POST' } });
    expect(statusRequest('abc', 'verify').path).toBe('/admin/news/abc/verify');
  });
  it('warns that students lose access and says how to undo', () => { expect(archiveConfirmText('X')).toMatch(/no longer see it[\s\S]*Publish/); });
  it('builds create and update requests with classifications and null for emptied optional fields', () => {
    const form = { ...valid, subjectIds: ['s1'], topicIds: ['t1'], examinationIds: ['e1'], headlineHi: '  ' };
    const create = saveRequest(form);
    expect(create).toMatchObject({ path: '/admin/news', init: { method: 'POST' } });
    expect(JSON.parse(create.init.body!)).toMatchObject({ subjectIds: ['s1'], topicIds: ['t1'], examinationIds: ['e1'], headlineHi: null, originalUrl: null, sourceId: 'src-1' });
    expect(saveRequest(form, 'id9')).toMatchObject({ path: '/admin/news/id9', init: { method: 'PATCH' } });
  });
});

describe('validateNewsForm', () => {
  it('requires the English fields and a source, but not Hindi ones', () => {
    expect(validateNewsForm(valid)).toEqual({});
    expect(Object.keys(validateNewsForm(blankNewsForm())).sort()).toEqual(['contentEn', 'headlineEn', 'sourceId', 'summaryEn']);
  });
  it('checks link format only when a link is given', () => {
    expect(validateNewsForm({ ...valid, originalUrl: 'not a url' }).originalUrl).toMatch(/http/);
    expect(validateNewsForm({ ...valid, sourceUrl: 'javascript:alert(1)' }).sourceUrl).toBeDefined();
    expect(validateNewsForm({ ...valid, originalUrl: 'https://example.com/a' })).toEqual({});
  });
  it('flags topics outside the chosen subjects', () => {
    const owner = (topic: string) => (topic === 't1' ? 's1' : undefined);
    expect(validateNewsForm({ ...valid, subjectIds: ['s2'], topicIds: ['t1'] }, owner).topicIds).toBeDefined();
    expect(validateNewsForm({ ...valid, subjectIds: ['s1'], topicIds: ['t1'] }, owner)).toEqual({});
  });
});

describe('PYQ marking scheme form', () => {
  const pyq = { examinationId: 'e', year: '2023', paperName: 'P', questionNumber: '', questionEn: 'Q', questionHi: '', originalLanguage: 'EN', format: 'SINGLE_CORRECT', explanationEn: '', explanationHi: '', sourceDocument: '', structuredData: '', options: 'A|x\nB|y', correctLabel: 'A', marks: '', wordLimit: '', paperMarks: '', paperNegative: '', paperNote: '' };
  it('sends nothing when the scheme is unknown', () => { expect(schemeBody(pyq, false)).toEqual({}); });
  it('sends the scheme and the explicit change flag', () => { expect(schemeBody({ ...pyq, paperMarks: '2', paperNegative: '0.5', paperNote: ' n ' }, true)).toEqual({ marksPerQuestion: 2, negativeMarks: 0.5, markingNote: 'n', changeScheme: true }); });
  it('validates marks and penalty', () => {
    expect(validatePyqForm({ ...pyq, paperMarks: '0' }).paperMarks).toBeDefined();
    expect(validatePyqForm({ ...pyq, paperNegative: '1' }).paperNegative).toBeDefined();
    expect(validatePyqForm({ ...pyq, paperMarks: '1', paperNegative: '2' }).paperNegative).toBeDefined();
    expect(validatePyqForm({ ...pyq, paperMarks: '2', paperNegative: '0.5' })).toEqual({});
  });
});
