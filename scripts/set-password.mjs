#!/usr/bin/env node
/**
 * Set or reset the password for an existing Next Size user in Neon/Postgres
 * (useful for accounts migrated from Supabase magic-link auth).
 *
 * Usage:
 *   node scripts/set-password.mjs user@example.com 'YourNewPassword123'
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';

const [emailArg, passwordArg] = process.argv.slice(2);
if (!emailArg || !passwordArg || passwordArg.length < 8) {
  console.error('Usage: node scripts/set-password.mjs <email> <password (min 8 chars)>');
  process.exit(1);
}

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const envPath = path.join(repoRoot, 'api/.env.local');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (!process.env[k] && v) process.env[k] = v;
  }
}

const requireFromApi = createRequire(path.join(repoRoot, 'api/package.json'));
const pg = requireFromApi('pg');
const bcrypt = requireFromApi('bcryptjs');

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await client.connect();

try {
  const email = emailArg.trim().toLowerCase();
  const res = await client.query(`select id from public."user" where lower(email) = $1`, [email]);
  const user = res.rows[0];
  if (!user) {
    console.error(`No user found with email ${email}`);
    process.exit(1);
  }

  const hash = await bcrypt.hash(passwordArg, 10);
  const accId = crypto.createHash('sha256').update(`credential:${user.id}`).digest('hex').slice(0, 32);

  await client.query(
    `insert into public."account" (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
     values ($1, $2, 'credential', $3, $4, now(), now())
     on conflict (id) do update set password = excluded.password, "updatedAt" = now()`,
    [accId, user.id, user.id, hash]
  );

  console.log(`Password updated for ${email}.`);
} finally {
  await client.end();
}
