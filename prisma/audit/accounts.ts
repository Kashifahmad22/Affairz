/**
 * Creates the two dedicated audit accounts (admin + student) straight in the database, because admin accounts must never be creatable over HTTP.
 * Passwords are random, hashed with the same bcrypt cost as registration, and written only to the gitignored audit-credentials.local.md.
 * An existing account is never modified unless --rotate is passed AND it is one of the two audit emails.
 */
import './env';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomInt } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { AUDIT_USERS, CREDENTIALS_FILE, assertSafeTarget } from './lib';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const SYMBOLS = '!#$%*+-=?@';
function strongPassword(): string {
  const pick = (set: string) => set[randomInt(set.length)]!;
  const chars = Array.from({ length: 20 }, () => pick(ALPHABET));
  chars.splice(randomInt(chars.length), 0, pick(SYMBOLS), pick(SYMBOLS));
  return chars.join('');
}

async function main() {
  const host = assertSafeTarget(process.env.DATABASE_URL);
  const rotate = process.argv.includes('--rotate');
  const prisma = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
  const previous = existsSync(CREDENTIALS_FILE) ? readFileSync(CREDENTIALS_FILE, 'utf8') : '';
  const lines: string[] = [];
  let wroteAny = false;
  for (const spec of AUDIT_USERS) {
    const existing = await prisma.user.findFirst({ where: { email: { equals: spec.email, mode: 'insensitive' } } });
    if (existing && existing.role !== spec.role) throw new Error(`${spec.email} already exists with role ${existing.role}; refusing to change it.`);
    const keep = existing && !rotate;
    const reuse = new RegExp(`<!-- ${spec.key} -->[\\s\\S]*?password: (\\S+)`).exec(previous);
    if (keep && reuse) {
      lines.push(block(spec, reuse[1]!));
      console.log(`${spec.email}: already exists, unchanged`);
      continue;
    }
    if (keep && !reuse) {
      console.log(`${spec.email}: exists but its password is not in ${CREDENTIALS_FILE}. Re-run with --rotate to set a new one (only audit accounts are ever rotated).`);
      continue;
    }
    const password = strongPassword();
    const passwordHash = await bcrypt.hash(password, 12);
    if (existing) await prisma.user.update({ where: { id: existing.id }, data: { passwordHash } });
    else await prisma.user.create({ data: { email: spec.email, name: spec.name, role: spec.role, passwordHash } });
    lines.push(block(spec, password));
    wroteAny = true;
    console.log(`${spec.email}: ${existing ? 'password rotated' : 'created'} (${spec.role})`);
  }
  if (lines.length) {
    writeFileSync(CREDENTIALS_FILE, `# Affairz audit credentials (LOCAL ONLY, gitignored: never commit, never paste into public places)\n\nDatabase host: ${host}\nGenerated: ${new Date().toISOString()}\n\n${lines.join('\n')}\n`, { mode: 0o600 });
    console.log(`Credentials ${wroteAny ? 'written' : 'kept'} in ${CREDENTIALS_FILE}`);
  }
  await prisma.$disconnect();
}
const block = (spec: (typeof AUDIT_USERS)[number], password: string) => `<!-- ${spec.key} -->\n## ${spec.role}\nemail: ${spec.email}\nname: ${spec.name}\npassword: ${password}\n`;
main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
