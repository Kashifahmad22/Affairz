import { describe, expect, it } from 'vitest';
import { formatMetric, isRateKey, missColumns, safeText, yearRows } from './evalFormat';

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
  it('keeps integers readable', () => expect(formatMetric('articles_evaluated', 120)).toBe('120.000'));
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
