export type ApiResponse<T> = { success: true; data: T; meta?: { page: number; pageSize: number; total: number; totalPages: number } };
export type Language = 'EN' | 'HI';
export type VerificationStatus = 'DRAFT' | 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED';
