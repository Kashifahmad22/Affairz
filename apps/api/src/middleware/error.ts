import type { ErrorRequestHandler } from 'express';
import { z } from 'zod';
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof z.ZodError) return res.status(400).json({ success: false, error: { message: 'Invalid request', issues: error.issues } });
  const bodyError = error as { type?: string; statusCode?: number };
  if (bodyError.type === 'entity.too.large') return res.status(413).json({ success: false, error: { message: 'Request body too large' } });
  if (bodyError.type === 'entity.parse.failed') return res.status(400).json({ success: false, error: { message: 'Malformed JSON body' } });
  const code = (error as { code?: string }).code;
  if (code === 'P2002') return res.status(409).json({ success: false, error: { message: 'A record with these values already exists' } });
  if (code === 'P2003') return res.status(400).json({ success: false, error: { message: 'Referenced record does not exist' } });
  if (code === 'P2025') return res.status(404).json({ success: false, error: { message: 'Record not found' } });
  // Malformed ids or values that slip past route validation surface as Prisma errors: a client mistake, never a 500 and never raw database text.
  if (code === 'P2023' || code === 'P2006' || code === 'P2007' || code === 'P2020' || (error as { name?: string }).name === 'PrismaClientValidationError') return res.status(400).json({ success: false, error: { message: 'Invalid request' } });
  if (code === 'P2001' || code === 'P2015' || code === 'P2018') return res.status(404).json({ success: false, error: { message: 'Record not found' } });
  console.error(error);
  res.status(typeof bodyError.statusCode === 'number' && bodyError.statusCode >= 400 && bodyError.statusCode < 500 ? bodyError.statusCode : 500).json({ success: false, error: { message: 'Internal server error' } });
};
