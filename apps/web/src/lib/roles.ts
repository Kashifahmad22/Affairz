/** Every account role the API can report. Students and the staff roles. */
export type Role = 'STUDENT' | 'ADMIN' | 'SUPER_ADMIN' | 'EDITOR' | 'REVIEWER' | 'ANALYST';

/** Administrator level: full access to the admin screens (the API is what actually refuses everyone else). */
export const isAdminLevel = (role: string | undefined): boolean => role === 'ADMIN' || role === 'SUPER_ADMIN';
