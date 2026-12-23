-- Additive: four staff roles. Existing rows and the meaning of ADMIN are unchanged. Enum values cannot be removed once added.
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'SUPER_ADMIN';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'EDITOR';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'REVIEWER';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'ANALYST';
