import type { Router, RequestParamHandler } from 'express';

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID_PATTERN.test(value);

/** Route parameter names that always carry a database uuid in this API. */
const ID_PARAMS = ['id', 'newsId', 'pyqId', 'batchId', 'itemId', 'questionId'];

/**
 * Rejects malformed identifiers before they reach Prisma (which would otherwise raise a database error and a 500).
 * Public detail routes pass `404` ("no such record"); admin and mutation routes keep the default `400`.
 * Apply once per router: `uuidParams(router)`.
 */
export function uuidParams(router: Router, status: 400 | 404 = 400): Router {
  const check: RequestParamHandler = (_req, res, next, value, name) => {
    if (isUuid(value)) return next();
    const message = status === 404 ? 'Not found' : `Invalid ${name}`;
    res.status(status).json({ success: false, error: { message } });
  };
  for (const name of ID_PARAMS) router.param(name, check);
  return router;
}
