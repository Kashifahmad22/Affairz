/** `month=YYYY-MM` becomes a publishedAt range (UTC); anything else is ignored. */
export const monthRange = (value: unknown) => {
  const match = typeof value === 'string' ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value) : null;
  if (!match) return {};
  const start = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return { publishedAt: { gte: start, lt: new Date(Date.UTC(Number(match[1]), Number(match[2]), 1)) } };
};
