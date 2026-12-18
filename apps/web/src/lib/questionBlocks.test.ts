import { describe, expect, it } from 'vitest';
import { parseQuestion } from './questionBlocks';

describe('parseQuestion', () => {
  it('reads a printed match question with two columns read across and wrapped cells', () => {
    const raw = 'Match List-I with List-II and select the correct\nanswer using the codes given below the lists.\nList-I  List-II\n(Scheme)  (Year of Launch)\nA. Aam Aadmi  1. 2021\nBima Yojna\nB. P.M. Aatmanirbhar  2. 2016\nSwasthya Bharat Yojna\nC. Tropical cyclones  3. Philippines\nD. Willy-Willies  4. United States of\nAmerica\nCodes:\nA  B  C  D';
    const [stem, match] = parseQuestion(raw);
    expect(stem).toMatchObject({ kind: 'stem' });
    expect(match).toMatchObject({ kind: 'match', subtitles: ['Scheme', 'Year of Launch'] });
    if (match.kind !== 'match') throw new Error('not a match');
    expect(match.rows).toHaveLength(4);
    expect(match.rows[0]).toEqual({ left: { key: 'A', text: 'Aam Aadmi Bima Yojna' }, right: { key: '1', text: '2021' } });
    expect(match.rows[3].right.text).toBe('United States of America');
    expect(parseQuestion(raw).some((block) => block.kind === 'note' && /Codes/.test(block.text))).toBe(false);
  });
  it('reads draft matches written as List-I: ... and List-II: ... lines', () => {
    const blocks = parseQuestion('Match List-I (country) with List-II (rate):\nList-I: 1. Bangladesh  2. China  3. Pakistan\nList-II: A. 20%  B. 10%  C. 12%\nWhich one is correct?');
    const match = blocks.find((block) => block.kind === 'match');
    expect(match && match.kind === 'match' && match.rows.map((row) => `${row.left.key}${row.left.text}-${row.right.key}${row.right.text}`)).toEqual(['1Bangladesh-A20%', '2China-B10%', '3Pakistan-C12%']);
    expect(blocks[blocks.length - 1]).toEqual({ kind: 'note', text: 'Which one is correct?' });
  });
  it('splits assertion and reason, on several lines or one', () => {
    const multi = parseQuestion('Given below are two statements, one is labelled as\nAssertion (A) and other as Reason (R):\nAssertion (A): Teesta river was earlier a tributary\nof Ganga.\nReason (R): River capturing is a major feature.\nSelect the correct answer using the codes given\nbelow.\nCodes:');
    expect(multi.map((block) => block.kind)).toEqual(['stem', 'ar', 'note']);
    expect(multi[1]).toEqual({ kind: 'ar', assertion: 'Teesta river was earlier a tributary of Ganga.', reason: 'River capturing is a major feature.' });
    const one = parseQuestion('Consider the following Assertion and Reason: Assertion (A): The Act designates Session Courts. Reason (R): It requires trials within three months.');
    expect(one[1]).toMatchObject({ kind: 'ar', reason: 'It requires trials within three months.' });
  });
  it('lists numbered statements and keeps the closing question separate', () => {
    const blocks = parseQuestion('With reference to the Tenth Schedule, consider the following statements:\n1. It was added by the 52nd Amendment.\n2. The Speaker decides disqualification.\nWhich of the statements given above is/are correct?');
    expect(blocks.map((block) => block.kind)).toEqual(['stem', 'statements', 'note']);
    expect(blocks[1]).toMatchObject({ items: [{ key: '1' }, { key: '2' }] });
    const inline = parseQuestion('Arrange the events: 1. Launch of the Abhiyan 2. India\'s BRICS Chairship 3. Release of the Report Which of the following sequence is correct?');
    expect(inline.map((block) => block.kind)).toEqual(['stem', 'statements', 'note']);
  });
  it('does not mistake an Article number for a numbered item and leaves plain questions alone', () => {
    expect(parseQuestion('Which Article of the Constitution deals with Article 21. Right to life?').map((block) => block.kind)).toEqual(['stem']);
    expect(parseQuestion('')).toEqual([]);
  });
});
