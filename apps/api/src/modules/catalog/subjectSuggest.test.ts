import { describe, expect, it } from 'vitest';
import { suggestSubject } from './subjectSuggest';

describe('suggestSubject', () => {
  it('picks the subject whose keywords dominate', () => {
    expect(suggestSubject(['Which Mughal emperor built the temple-like tomb?', 'Akbar', 'Babur'])?.subjectName).toBe('History');
    expect(suggestSubject(['Which article of the Constitution deals with the Supreme Court and the Parliament?'])?.subjectName).toBe('Indian Polity & Governance');
    expect(suggestSubject(['The Ramsar wetland and national park protect an endangered species'])?.subjectName).toBe('Environment & Ecology');
  });
  it('returns null for text with no keywords', () => {
    expect(suggestSubject(['Synthetic placeholder text with nothing to match'])).toBeNull();
  });
  it('returns null on an exact tie so a person decides', () => {
    expect(suggestSubject(['parliament mountain'])).toBeNull();
  });
  it('reports the runner-up for reviewers', () => {
    const result = suggestSubject(['Akbar Mughal and the river delta']);
    expect(result?.subjectName).toBe('History');
    expect(result?.runnerUp?.subjectName).toBe('Geography');
  });
  it('marks only strong, clear-margin suggestions as confident', () => {
    expect(suggestSubject(['Which Mughal emperor was Akbar son of Humayun'])?.confident).toBe(true);
    expect(suggestSubject(['Which river is mentioned'])?.confident).toBe(false);
    expect(suggestSubject(['Akbar Mughal and the Constitution and the Parliament'])?.confident).toBe(false);
  });
});
