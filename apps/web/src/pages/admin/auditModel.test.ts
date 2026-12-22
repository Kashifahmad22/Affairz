import { describe, expect, it } from 'vitest';
import { ACTIONS, actionLabel, auditPath, detailsText, whenText } from './auditModel';

describe('actionLabel', () => {
  it('describes each recorded action in plain words', () => {
    expect(actionLabel('news.publish')).toBe('Published an article');
    expect(actionLabel('import.batch.approve')).toBe('Approved an import batch');
    expect(actionLabel('student.view', { view: 'summary' })).toBe("Opened a student's summary");
    expect(actionLabel('student.view', { view: 'answers' })).toBe("Opened a student's answers");
  });
  it('shows an unknown action as its own code rather than hiding it', () => { expect(actionLabel('something.new')).toBe('something.new'); });
  it('has a label for every action the API can record, with no two the same', () => {
    expect(ACTIONS.length).toBe(35);
    expect(new Set(ACTIONS.map((a) => a.label)).size).toBe(ACTIONS.length);
  });
});

describe('detailsText', () => {
  it('names the fields that changed, counts and codes, and nothing else', () => {
    expect(detailsText({ fields: ['summaryEn', 'headlineEn'] })).toBe('Changed: headlineEn, summaryEn');
    expect(detailsText({ added: 2, duplicates: 0, unmatchedCount: 1 })).toBe('added 2 · duplicates 0 · unmatched count 1');
    expect(detailsText({ count: 3, ids: ['a', 'b', 'c'] })).toBe('count 3 · 3 ids');
    expect(detailsText({ label: 'HIGH', pyqQuestionId: '0b4e9d0e-1f5f-4a50-8f0d-7b1c9f9a0001' })).toBe('label HIGH · pyq question id 0b4e9d0e');
    expect(detailsText({ view: 'summary' })).toBe('');
    expect(detailsText({ dropped: ['name'] })).toBe('');
  });
  it('is empty for no metadata', () => { expect(detailsText(null)).toBe(''); });
});

describe('whenText', () => {
  it('prints the day and time in India time', () => { expect(whenText('2026-12-22T09:05:00.000Z')).toBe('22 Dec 2026, 2:35 pm'); });
});

describe('auditPath', () => {
  const none = { action: '', from: '', to: '', entityId: '' };
  it('is just the path with the page size when nothing is filtered', () => { expect(auditPath(none)).toBe('/admin/audit-log?limit=50'); });
  it('adds only the filters that are set, and the cursor', () => {
    expect(auditPath({ action: 'news.publish', from: '2026-12-01', to: '2026-12-22', entityId: ' abc ' }, 'next page'))
      .toBe('/admin/audit-log?limit=50&action=news.publish&from=2026-12-01&to=2026-12-22&entityId=abc&cursor=next+page');
  });
});
