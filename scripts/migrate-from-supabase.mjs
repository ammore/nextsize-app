#!/usr/bin/env node
/**
 * One-time migration from Supabase (Next Size) to Neon/Postgres + AWS S3.
 *
 * Reads SOURCE_SUPABASE_* (and optional MIGRATED_USER_PASSWORD) from .env.migration
 * and DATABASE_URL + S3_* from api/.env.local.
 * Safe to re-run (uses ON CONFLICT DO NOTHING).
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const requireFromApi = createRequire(path.join(repoRoot, 'api/package.json'));
const pg = requireFromApi('pg');
const bcrypt = requireFromApi('bcryptjs');
const { S3Client, PutObjectCommand, HeadObjectCommand } = requireFromApi('@aws-sdk/client-s3');

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key] && val) process.env[key] = val;
  }
}

loadEnvFile(path.join(repoRoot, '.env.migration'));
loadEnvFile(path.join(repoRoot, 'api/.env.local'));

const sourceDbUrl = process.env.SOURCE_SUPABASE_DB_URL;
const targetDbUrl = process.env.TARGET_DATABASE_URL || process.env.DATABASE_URL;
const supabaseUrl = process.env.SOURCE_SUPABASE_URL;
const supabaseServiceKey = process.env.SOURCE_SUPABASE_SERVICE_ROLE_KEY;
const defaultPassword = process.env.MIGRATED_USER_PASSWORD || '';
const s3Bucket = process.env.S3_BUCKET_NAME;
const s3Region = process.env.S3_REGION || 'us-east-2';

if (!sourceDbUrl || !targetDbUrl) {
  console.error('Missing SOURCE_SUPABASE_DB_URL or DATABASE_URL.');
  process.exit(1);
}

const source = new pg.Client({ connectionString: sourceDbUrl, ssl: { rejectUnauthorized: false } });
const target = new pg.Client({ connectionString: targetDbUrl, ssl: { rejectUnauthorized: false } });

await source.connect();
await target.connect();

try {
  // 1. Users -> Better Auth "user" + "account"
  const { rows: users } = await source.query(`
    select id::text as id, email, encrypted_password, email_confirmed_at,
           raw_user_meta_data->>'full_name' as full_name, created_at, updated_at
    from auth.users
    where email is not null
  `);
  const defaultHash = defaultPassword ? await bcrypt.hash(defaultPassword, 10) : null;

  console.log(`Migrating ${users.length} user(s)...`);
  for (const u of users) {
    const name = u.full_name || u.email.split('@')[0];
    await target.query(
      `insert into public."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
       values ($1, $2, $3, $4, coalesce($5, now()), coalesce($6, now()))
       on conflict (id) do nothing`,
      [u.id, name, u.email, Boolean(u.email_confirmed_at), u.created_at, u.updated_at]
    );

    const passwordHash = u.encrypted_password || defaultHash;
    if (passwordHash) {
      await target.query(
        `insert into public."account" (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
         values ($1, $2, 'credential', $3, $4, coalesce($5, now()), coalesce($6, now()))
         on conflict (id) do update set password = coalesce(public."account".password, excluded.password)`,
        [
          crypto.createHash('sha256').update(`credential:${u.id}`).digest('hex').slice(0, 32),
          u.id,
          u.id,
          passwordHash,
          u.created_at,
          u.updated_at,
        ]
      );
    }
  }

  // 2. user_profile
  const { rows: profiles } = await source.query(
    `select id::text, email, display_name, avatar_url, created_at from public.user_profile`
  );
  console.log(`Migrating ${profiles.length} user_profile(s)...`);
  for (const p of profiles) {
    await target.query(
      `insert into public.user_profile (id, email, display_name, avatar_url, created_at)
       values ($1,$2,$3,$4,$5) on conflict (id) do nothing`,
      [p.id, p.email, p.display_name ?? '', p.avatar_url ?? '', p.created_at]
    );
  }

  // 3. household & household_member & household_invite
  const { rows: households } = await source.query(`select id, name, plan, created_at from public.household`);
  console.log(`Migrating ${households.length} household(s)...`);
  for (const h of households) {
    await target.query(
      `insert into public.household (id, name, plan, created_at)
       values ($1,$2,coalesce($3,'free'),$4) on conflict (id) do nothing`,
      [h.id, h.name, h.plan, h.created_at]
    );
  }

  const { rows: members } = await source.query(
    `select id, household_id, user_id::text, joined_at from public.household_member`
  );
  console.log(`Migrating ${members.length} household_member(s)...`);
  for (const m of members) {
    await target.query(
      `insert into public.household_member (id, household_id, user_id, joined_at)
       values ($1,$2,$3,$4) on conflict (household_id, user_id) do nothing`,
      [m.id, m.household_id, m.user_id, m.joined_at]
    );
  }

  const { rows: invites } = await source.query(
    `select id, household_id, invited_by::text, token, expires_at, accepted_at from public.household_invite`
  );
  for (const inv of invites) {
    await target.query(
      `insert into public.household_invite (id, household_id, invited_by, token, expires_at, accepted_at)
       values ($1,$2,$3,$4,$5,$6) on conflict (id) do nothing`,
      [inv.id, inv.household_id, inv.invited_by, inv.token, inv.expires_at, inv.accepted_at]
    );
  }

  // 4. Custom brands, sources, item_types (household_id IS NOT NULL)
  const { rows: brands } = await source.query(
    `select id, household_id, label, user_created from public.brand where household_id is not null`
  );
  for (const b of brands) {
    await target.query(
      `insert into public.brand (id, household_id, label, user_created)
       values ($1,$2,$3,$4) on conflict (id) do nothing`,
      [b.id, b.household_id, b.label, b.user_created]
    );
  }

  const { rows: sources } = await source.query(
    `select id, household_id, label, user_created from public.source where household_id is not null`
  );
  for (const s of sources) {
    await target.query(
      `insert into public.source (id, household_id, label, user_created)
       values ($1,$2,$3,$4) on conflict (id) do nothing`,
      [s.id, s.household_id, s.label, s.user_created]
    );
  }

  const { rows: itemTypes } = await source.query(
    `select id, household_id, category_id, label, default_target_qty, per_child, thrift_ok, gender
     from public.item_type where household_id is not null`
  );
  console.log(`Migrating ${itemTypes.length} household staple(s)...`);
  for (const it of itemTypes) {
    await target.query(
      `insert into public.item_type (id, household_id, category_id, label, default_target_qty, per_child, thrift_ok, gender)
       values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (id) do nothing`,
      [it.id, it.household_id, it.category_id, it.label, it.default_target_qty, it.per_child, it.thrift_ok, it.gender]
    );
  }

  // 5. item_type_size_target
  const { rows: targets } = await source.query(
    `select id, item_type_id, size_id, target_qty from public.item_type_size_target`
  );
  console.log(`Migrating ${targets.length} size target override(s)...`);
  for (const t of targets) {
    await target.query(
      `insert into public.item_type_size_target (id, item_type_id, size_id, target_qty)
       values ($1,$2,$3,$4) on conflict (item_type_id, size_id) do nothing`,
      [t.id, t.item_type_id, t.size_id, t.target_qty]
    );
  }

  // 6. children
  const { rows: children } = await source.query(
    `select id, household_id, name, birth_date, current_clothing_size_id, current_shoe_size_id, look_ahead_count
     from public.child`
  );
  console.log(`Migrating ${children.length} child(ren)...`);
  for (const ch of children) {
    await target.query(
      `insert into public.child (id, household_id, name, birth_date, current_clothing_size_id, current_shoe_size_id, look_ahead_count)
       values ($1,$2,$3,$4,$5,$6,$7) on conflict (id) do nothing`,
      [ch.id, ch.household_id, ch.name, ch.birth_date, ch.current_clothing_size_id, ch.current_shoe_size_id, ch.look_ahead_count]
    );
  }

  // 7. items
  const { rows: items } = await source.query(
    `select id, household_id, item_type_id, size_id, fit_size_id, child_id, brand_id, source_id,
            condition, gender, photo_url, notes, created_at
     from public.item`
  );
  console.log(`Migrating ${items.length} inventory item(s)...`);
  for (const it of items) {
    await target.query(
      `insert into public.item
         (id, household_id, item_type_id, size_id, fit_size_id, child_id, brand_id, source_id, condition, gender, photo_url, notes, created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) on conflict (id) do nothing`,
      [
        it.id, it.household_id, it.item_type_id, it.size_id, it.fit_size_id, it.child_id,
        it.brand_id, it.source_id, it.condition, it.gender, it.photo_url, it.notes, it.created_at,
      ]
    );
  }

  // 8. tester_feedback (if table exists in source)
  try {
    const { rows: feedback } = await source.query(
      `select id, user_id::text, household_id, message, platform, app_version, created_at
       from public.tester_feedback`
    );
    for (const fb of feedback) {
      await target.query(
        `insert into public.tester_feedback (id, user_id, household_id, message, platform, app_version, created_at)
         values ($1,$2,$3,$4,$5,$6,$7) on conflict (id) do nothing`,
        [fb.id, fb.user_id, fb.household_id, fb.message, fb.platform, fb.app_version, fb.created_at]
      );
    }
  } catch {
    // tester_feedback table may not exist in older instances
  }

  // 9. Copy any item-photos from Supabase Storage -> AWS S3
  const photosToCopy = items.filter((it) => it.photo_url && !it.photo_url.startsWith('http'));
  if (photosToCopy.length > 0 && supabaseUrl && supabaseServiceKey && s3Bucket) {
    const s3 = new S3Client({
      region: s3Region,
      ...(process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
        ? {
            credentials: {
              accessKeyId: process.env.S3_ACCESS_KEY_ID,
              secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
            },
          }
        : {}),
    });

    console.log(`Copying ${photosToCopy.length} photo(s) to S3 (${s3Bucket})...`);
    for (const it of photosToCopy) {
      const key = it.photo_url;
      try {
        await s3.send(new HeadObjectCommand({ Bucket: s3Bucket, Key: key }));
        continue;
      } catch {}

      const encodedPath = key.split('/').map(encodeURIComponent).join('/');
      const url = `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/item-photos/${encodedPath}`;
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${supabaseServiceKey}`,
          apikey: supabaseServiceKey,
        },
      });
      if (!res.ok) {
        console.warn(`  WARN: failed to download ${key} (${res.status})`);
        continue;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      await s3.send(
        new PutObjectCommand({
          Bucket: s3Bucket,
          Key: key,
          Body: buf,
          ContentType: res.headers.get('content-type') || 'image/jpeg',
        })
      );
      console.log(`  copied: ${key} (${buf.length} bytes)`);
    }
  }

  console.log('Next Size migration complete!');
} finally {
  await source.end();
  await target.end();
}
