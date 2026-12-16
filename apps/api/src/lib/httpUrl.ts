import { z } from 'zod';

// A URL that students may be linked to: only http(s), never javascript:, data: and the like.
export const httpUrl = z.string().url().refine((value) => /^https?:\/\//i.test(value), 'URL must start with http:// or https://');
