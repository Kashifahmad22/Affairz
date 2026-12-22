import { describe, expect, it } from 'vitest';
import { chooseNextAction, weakestSubject, type NextActionInput } from './nextAction';

const edition = { paper: 'the-hindu', paperName: 'The Hindu', date: '2026-12-19' };
const subjects = [{ id: 'id-polity', nameEn: 'Polity' }, { id: 'id-hist', nameEn: 'History' }];
const progress = (bySubject: { subject: string; correct: number; wrong: number }[], attempted = 20) => ({ totals: { attempted }, bySubject });
const choose = (input: Partial<NextActionInput>) => chooseNextAction({ signedIn: true, ...input });

describe('weakestSubject', () => {
  it('needs at least 5 scored answers', () => {
    expect(weakestSubject([{ subject: 'Polity', correct: 0, wrong: 4 }])).toBeUndefined();
    expect(weakestSubject([{ subject: 'Polity', correct: 1, wrong: 4 }])?.subject).toBe('Polity');
  });
  it('needs strictly below 60%: exactly 60% is not weak, 59.9% is', () => {
    expect(weakestSubject([{ subject: 'Polity', correct: 6, wrong: 4 }])).toBeUndefined();
    expect(weakestSubject([{ subject: 'Polity', correct: 3, wrong: 2 }])).toBeUndefined();
    expect(weakestSubject([{ subject: 'Polity', correct: 600, wrong: 400 }])).toBeUndefined();
    expect(weakestSubject([{ subject: 'Polity', correct: 5, wrong: 4 }])?.subject).toBe('Polity');
    expect(weakestSubject([{ subject: 'Polity', correct: 599, wrong: 401 }])?.subject).toBe('Polity');
  });
  it('does not round: 59.6% is below 60 even though it displays as 60', () => {
    // 298 of 500 is 59.6%: the server rounds it to 60, the rule must not.
    expect(weakestSubject([{ subject: 'Polity', correct: 298, wrong: 202 }])?.subject).toBe('Polity');
  });
  it('ignores skipped and unscored answers (only right and wrong count)', () => {
    expect(weakestSubject([{ subject: 'Polity', correct: 1, wrong: 3 }])).toBeUndefined();
  });
  it('picks the lowest share, then more answers, then the earlier name', () => {
    const rows = [{ subject: 'Economy', correct: 3, wrong: 7 }, { subject: 'History', correct: 2, wrong: 8 }, { subject: 'Polity', correct: 2, wrong: 8 }, { subject: 'Geography', correct: 4, wrong: 16 }];
    expect(weakestSubject(rows)?.subject).toBe('Geography');
    expect(weakestSubject(rows.slice(0, 3))?.subject).toBe('History');
  });
  it('never suggests Unclassified, which cannot be practised by subject', () => {
    expect(weakestSubject([{ subject: 'Unclassified', correct: 0, wrong: 20 }])).toBeUndefined();
  });
});

describe('chooseNextAction', () => {
  it('rule 1: a weak subject wins over everything and links to practice for that subject', () => {
    const action = choose({ progress: progress([{ subject: 'Polity', correct: 4, wrong: 6 }]), subjects, latestEdition: edition });
    expect(action).toMatchObject({ rule: 'weak-subject', title: 'Practise Polity', button: 'Practise 10 questions', to: '/practice?source=MIXED&count=10&subjectId=id-polity' });
    expect(action.reason).toBe('You answered 4 of 10 Polity questions correctly. A short set will help.');
  });
  it('links without a subject when the name matches no subject or more than one', () => {
    const rows = [{ subject: 'Polity', correct: 4, wrong: 6 }];
    expect(choose({ progress: progress(rows), subjects: [] }).to).toBe('/practice?source=MIXED&count=10');
    expect(choose({ progress: progress(rows) }).to).toBe('/practice?source=MIXED&count=10');
    expect(choose({ progress: progress(rows), subjects: [...subjects, { id: 'other', nameEn: 'Polity' }] }).to).toBe('/practice?source=MIXED&count=10');
  });
  it('rule 2: with no weak subject, the latest edition', () => {
    const action = choose({ progress: progress([{ subject: 'Polity', correct: 8, wrong: 2 }]), subjects, latestEdition: edition });
    expect(action).toMatchObject({ rule: 'latest-edition', title: 'Read the latest edition', button: 'Open the daily brief', to: '/news/edition/the-hindu/2026-12-19' });
    expect(action.reason).toBe('The Hindu, 19 December 2026 is the newest daily brief.');
  });
  it('rule 2 also serves visitors, and a student whose progress did not load', () => {
    expect(chooseNextAction({ signedIn: false, latestEdition: edition }).rule).toBe('latest-edition');
    expect(choose({ latestEdition: edition }).rule).toBe('latest-edition');
  });
  it('a signed-out visitor never gets a personal rule, even if progress data were passed', () => {
    expect(chooseNextAction({ signedIn: false, progress: progress([{ subject: 'Polity', correct: 0, wrong: 10 }]), subjects }).rule).toBe('patterns');
  });
  it('rule 3: a signed-in student with nothing answered and no edition gets a first mixed set', () => {
    expect(choose({ progress: progress([], 0) })).toMatchObject({ rule: 'first-set', to: '/practice?source=MIXED&count=10', button: 'Start a practice set' });
  });
  it('rule 3 is not used when the student has answered, or when progress is unknown', () => {
    expect(choose({ progress: progress([{ subject: 'Polity', correct: 9, wrong: 1 }], 10) }).rule).toBe('patterns');
    expect(choose({}).rule).toBe('patterns');
  });
  it('rule 4: the pattern page when nothing else applies', () => {
    expect(chooseNextAction({ signedIn: false })).toMatchObject({ rule: 'patterns', to: '/patterns' });
  });
  it('is deterministic: the same input always gives the same action', () => {
    const input = { signedIn: true, progress: progress([{ subject: 'Polity', correct: 4, wrong: 6 }, { subject: 'History', correct: 4, wrong: 6 }]), subjects, latestEdition: edition };
    expect(chooseNextAction(input)).toEqual(chooseNextAction(input));
    expect(chooseNextAction(input).title).toBe('Practise History');
  });
});
