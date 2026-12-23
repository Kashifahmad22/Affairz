import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { SUBJECTS } from '../apps/api/src/modules/catalog/taxonomy';

// `tsx` does not load .env the way the Prisma CLI does. Load the root .env so
// `pnpm db:seed` works as documented; variables already set in the shell win.
const envPath = path.resolve(__dirname, '../.env');
if (existsSync(envPath)) process.loadEnvFile(envPath);
const prisma = new PrismaClient();
async function main() {
  await prisma.examination.upsert({ where: { code: 'UPPCS' }, update: {}, create: { code: 'UPPCS', name: 'Uttar Pradesh Combined State/Upper Subordinate Services', state: 'Uttar Pradesh' } });
  await prisma.source.upsert({ where: { name: 'UPPSC' }, update: {}, create: { name: 'UPPSC', kind: 'OFFICIAL_COMMISSION', homepageUrl: 'https://uppsc.up.nic.in', language: 'HI' } });
  const uppcs = await prisma.examination.findUniqueOrThrow({ where: { code: 'UPPCS' } });
  for (const spec of SUBJECTS) {
    const subject = (await prisma.subject.findFirst({ where: { nameEn: spec.nameEn } })) ?? (await prisma.subject.create({ data: { nameEn: spec.nameEn, nameHi: spec.nameHi } }));
    await prisma.subjectExamination.upsert({ where: { subjectId_examinationId: { subjectId: subject.id, examinationId: uppcs.id } }, update: {}, create: { subjectId: subject.id, examinationId: uppcs.id } });
    for (const topic of spec.topics) if (!(await prisma.topic.findFirst({ where: { subjectId: subject.id, nameEn: topic } }))) await prisma.topic.create({ data: { subjectId: subject.id, nameEn: topic } });
  }
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    await prisma.user.upsert({
      where: { email: process.env.ADMIN_EMAIL },
      update: { role: 'SUPER_ADMIN', disabledAt: null }, // the owner is always the top role; re-running the seed also restores a disabled owner account
      create: { email: process.env.ADMIN_EMAIL, name: process.env.ADMIN_NAME ?? 'Affairz Admin', passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12), role: 'SUPER_ADMIN' },
    });
  }
}
main()
  .catch((error) => { console.error(error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
