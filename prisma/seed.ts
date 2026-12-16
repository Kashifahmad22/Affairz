import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { existsSync } from 'node:fs';
import path from 'node:path';

// `tsx` does not load .env the way the Prisma CLI does. Load the root .env so
// `pnpm db:seed` works as documented; variables already set in the shell win.
const envPath = path.resolve(__dirname, '../.env');
if (existsSync(envPath)) process.loadEnvFile(envPath);
const prisma = new PrismaClient();
async function main() {
  await prisma.examination.upsert({ where: { code: 'UPPCS' }, update: {}, create: { code: 'UPPCS', name: 'Uttar Pradesh Combined State/Upper Subordinate Services', state: 'Uttar Pradesh' } });
  await prisma.source.upsert({ where: { name: 'UPPSC' }, update: {}, create: { name: 'UPPSC', kind: 'OFFICIAL_COMMISSION', homepageUrl: 'https://uppsc.up.nic.in', language: 'HI' } });
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    await prisma.user.upsert({
      where: { email: process.env.ADMIN_EMAIL },
      update: { role: 'ADMIN' },
      create: { email: process.env.ADMIN_EMAIL, name: process.env.ADMIN_NAME ?? 'Affairz Admin', passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12), role: 'ADMIN' },
    });
  }
}
main()
  .catch((error) => { console.error(error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
