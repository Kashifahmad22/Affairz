import { describe, expect, it } from 'vitest';
import { MISS_CAP, formatMetric, isRateKey, isUntestable, missColumns, missView, safeText, yearCell, yearDetails, yearRows, truncationNotice } from './evalFormat';

describe('isRateKey', () => {
  it('detects rate-like keys', () => {
    expect(isRateKey('recall@5')).toBe(true);
    expect(isRateKey('precision@10')).toBe(true);
    expect(isRateKey('coverage@10')).toBe(true);
    expect(isRateKey('Accuracy')).toBe(true);
    expect(isRateKey('mrr')).toBe(false);
    expect(isRateKey('auc')).toBe(false);
  });
});

describe('formatMetric', () => {
  it('formats rates as percentages with one decimal', () => expect(formatMetric('recall@5', 0.5)).toBe('50.0%'));
  it('formats other numbers to three decimals', () => expect(formatMetric('mrr', 0.31234)).toBe('0.312'));
  it('renders counts as integers', () => expect(formatMetric('articles_evaluated', 120)).toBe('120'));
  it('stringifies non-numbers safely', () => {
    expect(formatMetric('x', null)).toBe('—');
    expect(formatMetric('x', undefined)).toBe('—');
    expect(formatMetric('x', '<b>hi</b>')).toBe('<b>hi</b>');
    expect(formatMetric('x', { a: 1 })).toBe('{"a":1}');
    expect(formatMetric('x', Number.NaN)).toBe('—');
  });
});

describe('safeText', () => {
  it('handles circular and bigint-free values', () => {
    const loop: Record<string, unknown> = {}; loop.self = loop;
    expect(typeof safeText(loop)).toBe('string');
    expect(safeText(true)).toBe('true');
  });
});

describe('yearRows', () => {
  it('returns rows from metrics.years', () => {
    const rows = yearRows({ years: [{ year: 2023, stage: 'PRELIMS', status: 'ok', 'precision@5': 0.4 }, { year: 2022, status: 'untestable', reason: 'only 3 candidates' }] });
    expect(rows).toHaveLength(2);
    expect(rows[1].status).toBe('untestable');
  });
  it('drops non-object entries and tolerates absence', () => {
    expect(yearRows({ years: [1, null, { year: 2020 }] })).toEqual([{ year: 2020 }]);
    expect(yearRows({})).toEqual([]);
    expect(yearRows({ years: 'nope' })).toEqual([]);
    expect(yearRows(undefined)).toEqual([]);
  });
});

describe('missColumns', () => {
  it('returns the union of detail keys in first-seen order', () => expect(missColumns([{ detail: { a: 1, b: 2 } }, { detail: { b: 3, c: 4 } }, { detail: null }])).toEqual(['a', 'b', 'c']));
});

describe('insane values', () => {
  it('never prints NaN/Infinity/undefined', () => {
    for (const v of [Number.NaN, Infinity, -Infinity, 1e308, 1e21, null, undefined]) for (const k of ['recall@5', 'mrr', 'candidates']) {
      expect(formatMetric(k, v)).toBe('—');
    }
    expect(safeText(Number.NaN)).toBe('—');
    expect(safeText(Infinity)).toBe('—');
  });
  it('counts are integers, non-integer counts fall back to 3 decimals', () => { expect(formatMetric('candidates', 42)).toBe('42'); expect(formatMetric('positives', 2.5)).toBe('2.500'); });
});

describe('yearCell', () => {
  const ok = { year: 2023, stage: 'PRELIMS', status: 'ok', candidates: 40, 'precision@5': 0.4, auc: 0.71234 };
  it('formats ok rows', () => { expect(yearCell(ok, 'precision@5')).toBe('40.0%'); expect(yearCell(ok, 'auc')).toBe('0.712'); expect(yearCell(ok, 'candidates')).toBe('40'); expect(yearCell(ok, 'coverage@10')).toBe('—'); });
  it('suppresses scores on untestable rows even when present', () => {
    const bad = { year: 2022, status: 'untestable', reason: 'few', candidates: 3, 'precision@5': 0.9, auc: 0.8 };
    expect(isUntestable(bad)).toBe(true);
    for (const c of ['candidates', 'positives', 'precision@5', 'auc']) expect(yearCell(bad, c)).toBe('—');
    expect(yearCell(bad, 'status')).toBe('untestable');
  });
});

describe('missView', () => {
  it('caps rows and reports the remainder', () => {
    const v = missView(Array.from({ length: MISS_CAP + 7 }, (_, i) => ({ detail: { i } })));
    expect(v.rows).toHaveLength(MISS_CAP); expect(v.hidden).toBe(7);
  });
  it('handles null/undefined misses', () => { expect(missView(undefined)).toEqual({ columns: [], rows: [], hidden: 0 }); expect(missView(null).hidden).toBe(0); });
  it('falls back to a detail column for non-object detail', () => {
    const v = missView([{ detail: 'plain' }, { detail: ['a', 1] }, { detail: { k: 'v' } }, { detail: null }]);
    expect(v.columns).toEqual(['k', 'detail']);
    expect(v.rows).toEqual([['—', 'plain'], ['—', '["a",1]'], ['v', '—'], ['—', '—']]);
  });
  it('never renders undefined/NaN', () => {
    const v = missView([{ detail: { a: undefined, b: Number.NaN, c: Infinity } }]);
    expect(v.rows.flat().join(' ')).not.toMatch(/undefined|NaN|Infinity/);
  });
});

describe('yearDetails', () => {
  it('returns note and plain-integer counts when present', () => {
    expect(yearDetails({ note: 'Synthetic note', candidatesWithSubject: 12, relatedOutsideWindow: 3 })).toEqual({ note: 'Synthetic note', counts: [['candidatesWithSubject', '12'], ['relatedOutsideWindow', '3']] });
  });
  it('omits absent, non-integer, NaN and unknown values', () => {
    expect(yearDetails({ candidatesWithSubject: 1.5, relatedOutsideWindow: Number.NaN, other: 5 })).toEqual({ note: '', counts: [] });
    expect(yearDetails({ candidatesWithSubject: '7', relatedOutsideWindow: -1 })).toEqual({ note: '', counts: [] });
    expect(yearDetails({})).toEqual({ note: '', counts: [] });
  });
  it('never renders undefined or null notes', () => {
    expect(yearDetails({ note: undefined }).note).toBe('');
    expect(yearDetails({ note: null }).note).toBe('');
    expect(yearDetails({ note: { a: 1 } }).note).toBe('{"a":1}');
  });
});

describe('truncationNotice', () => {
  it('describes truncation with shown and total counts', () => {
    expect(truncationNotice({ missesTruncated: true, missesTotal: 2500 }, 2000)).toBe('Showing 2000 of 2500 misses');
  });
  it('is null when not truncated or malformed', () => {
    expect(truncationNotice({ missesTruncated: false, missesTotal: 5 }, 5)).toBeNull();
    expect(truncationNotice({ missesTruncated: 'yes', missesTotal: 5 }, 2)).toBeNull();
    expect(truncationNotice(null, 2)).toBeNull();
    expect(truncationNotice(undefined, 2)).toBeNull();
    expect(truncationNotice([], 2)).toBeNull();
  });
  it('omits the total when it is not a sane integer', () => {
    expect(truncationNotice({ missesTruncated: true, missesTotal: Number.NaN }, 2000)).toBe('Showing 2000 misses (truncated)');
    expect(truncationNotice({ missesTruncated: true }, 2000)).toBe('Showing 2000 misses (truncated)');
  });
});
