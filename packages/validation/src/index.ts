import { z } from 'zod';
export const paginationSchema = z.object({ page: z.coerce.number().int().positive().default(1), pageSize: z.coerce.number().int().min(1).max(50).default(20) });
export const authCredentialsSchema = z.object({ email: z.string().email(), password: z.string().min(8).max(128) });
