import crypto from 'crypto';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { auth } from './auth.js';
import { getPool, query } from './db.js';
import { matchPhotosToItems, parseVoiceTranscript } from './gemini.js';
import { createPhotoReadUrl, createPhotoUploadUrl, deletePhoto } from './s3.js';

type AuthUser = { id: string; email: string; name: string };
type Variables = {
  user: AuthUser;
  householdId: string | null;
};

export const app = new Hono<{ Variables: Variables }>();

const allowedOrigins = new Set([
  'http://localhost:8081',
  'http://localhost:3000',
  'http://localhost:19006',
  'https://app.nextsize.clothing',
  'https://nextsize.clothing',
]);
if (process.env.CORS_ORIGINS) {
  for (const o of process.env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)) {
    allowedOrigins.add(o);
  }
}

app.use(
  '*',
  cors({
    origin: (origin) => {
      if (!origin) return '*';
      if (allowedOrigins.has(origin) || origin.endsWith('.cloudfront.net')) return origin;
      return origin;
    },
    allowHeaders: ['Content-Type', 'Authorization'],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    exposeHeaders: ['set-auth-token'],
    credentials: true,
  })
);

app.get('/health', (c) => c.json({ ok: true }));

// Better Auth routes (/api/auth/sign-up/email, /api/auth/sign-in/email, /api/auth/sign-out, /api/auth/get-session)
app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw));

// Auth middleware for all /api/* routes (except /api/auth/* and /api/sizes)
async function getAuthUser(headers: Headers): Promise<AuthUser | null> {
  const session = await auth.api.getSession({ headers });
  if (!session?.user) return null;
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
  };
}

async function getUserHousehold(userId: string) {
  const res = await query<{ id: string; name: string; plan: string; created_at: string }>(
    `select h.id, h.name, h.plan, h.created_at
     from public.household_member hm
     join public.household h on h.id = hm.household_id
     where hm.user_id = $1
     limit 1`,
    [userId]
  );
  return res.rows[0] ?? null;
}

// Public sizes lookup (system reference data)
app.get('/api/sizes', async (c) => {
  const group = c.req.query('group');
  if (group === 'shoe') {
    const res = await query(
      `select * from public.size where item_group_id = '00000000-0000-0000-0000-000000000002' order by sort_order asc`
    );
    return c.json({ sizes: res.rows });
  }
  if (group === 'all') {
    const res = await query(`select * from public.size order by item_group_id, sort_order asc`);
    return c.json({ sizes: res.rows });
  }
  const res = await query(
    `select * from public.size where unit in ('months', 'T', 'kids') order by sort_order asc`
  );
  return c.json({ sizes: res.rows });
});

// Protected API middleware
app.use('/api/*', async (c, next) => {
  if (c.req.path.startsWith('/api/auth/') || c.req.path === '/api/sizes') {
    return next();
  }
  const user = await getAuthUser(c.req.raw.headers);
  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  const household = await getUserHousehold(user.id);
  c.set('user', user);
  c.set('householdId', household?.id ?? null);
  return next();
});

// ── Current user & household ──────────────────────────────────────────────────

app.get('/api/me', async (c) => {
  const user = c.get('user');
  const household = await getUserHousehold(user.id);
  return c.json({ user, household });
});

app.post('/api/households', async (c) => {
  const user = c.get('user');
  const { name } = await c.req.json();
  if (!name?.trim()) return c.json({ error: 'Household name required' }, 400);

  const client = await getPool().connect();
  try {
    await client.query('begin');
    const hRes = await client.query<{ id: string; name: string; plan: string }>(
      `insert into public.household (name, plan) values ($1, 'pro') returning id, name, plan`,
      [name.trim()]
    );
    const household = hRes.rows[0];

    await client.query(
      `insert into public.household_member (household_id, user_id) values ($1, $2)`,
      [household.id, user.id]
    );

    await client.query(`select public.seed_household_staples($1)`, [household.id]);
    await client.query('commit');
    return c.json({ household }, { status: 201 });
  } catch (err) {
    await client.query('rollback');
    console.error('POST /api/households error:', err);
    return c.json({ error: 'Failed to create household' }, 500);
  } finally {
    client.release();
  }
});

app.post('/api/households/invites', async (c) => {
  const user = c.get('user');
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ error: 'No household' }, 400);

  const token = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  await query(
    `insert into public.household_invite (household_id, invited_by, token, expires_at)
     values ($1, $2, $3, $4)`,
    [householdId, user.id, token, expiresAt]
  );

  return c.json({ token, expiresAt }, { status: 201 });
});

app.post('/api/households/invites/:token/accept', async (c) => {
  const user = c.get('user');
  const token = c.req.param('token');

  const invRes = await query<{ id: string; household_id: string }>(
    `select id, household_id from public.household_invite
     where token = $1 and accepted_at is null and expires_at > now()`,
    [token]
  );
  const invite = invRes.rows[0];
  if (!invite) return c.json({ error: 'Invalid or expired invite' }, 400);

  await query(
    `insert into public.household_member (household_id, user_id)
     values ($1, $2) on conflict (household_id, user_id) do nothing`,
    [invite.household_id, user.id]
  );
  await query(`update public.household_invite set accepted_at = now() where id = $1`, [invite.id]);

  return c.json({ householdId: invite.household_id });
});

// ── Lookups ───────────────────────────────────────────────────────────────────

app.get('/api/lookups', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ error: 'No household' }, 400);

  const [brands, sources, itemTypes, sizes] = await Promise.all([
    query(
      `select id, label from public.brand
       where household_id is null or household_id = $1
       order by label asc`,
      [householdId]
    ),
    query(
      `select id, label from public.source
       where household_id is null or household_id = $1
       order by label asc`,
      [householdId]
    ),
    query(
      `select id, label from public.item_type
       where household_id = $1
       order by label asc`,
      [householdId]
    ),
    query(
      `select id, label, sort_order from public.size
       where unit in ('months', 'T', 'kids')
       order by sort_order asc`
    ),
  ]);

  return c.json({
    brands: brands.rows,
    sources: sources.rows,
    itemTypes: itemTypes.rows,
    sizes: sizes.rows,
  });
});

// ── Children ──────────────────────────────────────────────────────────────────

app.get('/api/children', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ children: [] });

  const res = await query(
    `select id, household_id, name,
            to_char(birth_date, 'YYYY-MM-DD') as birth_date,
            current_clothing_size_id, current_shoe_size_id, look_ahead_count
     from public.child
     where household_id = $1
     order by name asc`,
    [householdId]
  );
  return c.json({ children: res.rows });
});

app.post('/api/children', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ error: 'No household' }, 400);

  const body = await c.req.json();
  const res = await query(
    `insert into public.child
       (household_id, name, birth_date, current_clothing_size_id, current_shoe_size_id, look_ahead_count)
     values ($1, $2, $3, $4, $5, $6)
     returning id, household_id, name,
               to_char(birth_date, 'YYYY-MM-DD') as birth_date,
               current_clothing_size_id, current_shoe_size_id, look_ahead_count`,
    [
      householdId,
      body.name,
      body.birth_date || null,
      body.current_clothing_size_id || null,
      body.current_shoe_size_id || null,
      body.look_ahead_count ?? 3,
    ]
  );
  return c.json({ child: res.rows[0] }, { status: 201 });
});

app.patch('/api/children/:id', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ error: 'No household' }, 400);

  const id = c.req.param('id');
  const patch = await c.req.json();
  const allowed = [
    'name',
    'birth_date',
    'current_clothing_size_id',
    'current_shoe_size_id',
    'look_ahead_count',
  ] as const;

  const sets: string[] = [];
  const values: unknown[] = [];
  for (const field of allowed) {
    if (field in patch) {
      values.push(patch[field] === '' ? null : patch[field]);
      sets.push(`${field} = $${values.length}`);
    }
  }

  if (sets.length === 0) return c.json({ error: 'Nothing to update' }, 400);
  values.push(id, householdId);

  const res = await query(
    `update public.child set ${sets.join(', ')}
     where id = $${values.length - 1} and household_id = $${values.length}
     returning id, household_id, name,
               to_char(birth_date, 'YYYY-MM-DD') as birth_date,
               current_clothing_size_id, current_shoe_size_id, look_ahead_count`,
    values
  );
  if (!res.rows[0]) return c.json({ error: 'Child not found' }, 404);
  return c.json({ child: res.rows[0] });
});

app.delete('/api/children/:id', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ error: 'No household' }, 400);

  await query(`delete from public.child where id = $1 and household_id = $2`, [
    c.req.param('id'),
    householdId,
  ]);
  return c.json({ ok: true });
});

// ── Inventory Items ───────────────────────────────────────────────────────────

async function attachSignedPhotoUrl<T extends { photo_url?: string | null }>(
  row: T
): Promise<T & { photo_signed_url: string | null }> {
  if (!row.photo_url) {
    return { ...row, photo_signed_url: null };
  }
  try {
    const signed = await createPhotoReadUrl(row.photo_url);
    return { ...row, photo_signed_url: signed };
  } catch (err) {
    console.error('Failed to sign photo URL:', err);
    return { ...row, photo_signed_url: null };
  }
}

app.get('/api/items', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ items: [] });

  const res = await query(
    `select * from public.item where household_id = $1 order by created_at desc`,
    [householdId]
  );
  const items = await Promise.all(res.rows.map((row) => attachSignedPhotoUrl(row)));
  return c.json({ items });
});

app.post('/api/items', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ error: 'No household' }, 400);

  const b = await c.req.json();
  const res = await query(
    `insert into public.item
       (household_id, item_type_id, size_id, fit_size_id, child_id, brand_id, source_id, condition, gender, photo_url, notes)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     returning *`,
    [
      householdId,
      b.item_type_id,
      b.size_id,
      b.fit_size_id || null,
      b.child_id || null,
      b.brand_id,
      b.source_id,
      b.condition,
      b.gender || null,
      b.photo_url || null,
      b.notes || null,
    ]
  );
  const item = await attachSignedPhotoUrl(res.rows[0]);
  return c.json({ item }, { status: 201 });
});

app.patch('/api/items/:id', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ error: 'No household' }, 400);

  const id = c.req.param('id');
  const patch = await c.req.json();
  const allowed = [
    'item_type_id',
    'size_id',
    'fit_size_id',
    'child_id',
    'brand_id',
    'source_id',
    'condition',
    'gender',
    'photo_url',
    'notes',
  ] as const;

  let previousPhotoUrl: string | null = null;
  if ('photo_url' in patch) {
    const prev = await query<{ photo_url: string | null }>(
      `select photo_url from public.item where id = $1 and household_id = $2`,
      [id, householdId]
    );
    previousPhotoUrl = prev.rows[0]?.photo_url ?? null;
  }

  const sets: string[] = [];
  const values: unknown[] = [];
  for (const field of allowed) {
    if (field in patch) {
      values.push(patch[field] === '' ? null : patch[field]);
      sets.push(`${field} = $${values.length}`);
    }
  }
  if (sets.length === 0) return c.json({ error: 'Nothing to update' }, 400);
  values.push(id, householdId);

  const res = await query(
    `update public.item set ${sets.join(', ')}
     where id = $${values.length - 1} and household_id = $${values.length}
     returning *`,
    values
  );
  if (!res.rows[0]) return c.json({ error: 'Item not found' }, 404);

  // Best-effort cleanup of replaced/removed S3 photo
  const nextPhotoUrl = res.rows[0].photo_url as string | null;
  if (
    previousPhotoUrl &&
    previousPhotoUrl !== nextPhotoUrl &&
    previousPhotoUrl.startsWith(`households/${householdId}/`)
  ) {
    deletePhoto(previousPhotoUrl).catch((err) =>
      console.error('Failed to delete replaced photo:', err)
    );
  }

  const item = await attachSignedPhotoUrl(res.rows[0]);
  return c.json({ item });
});

app.delete('/api/items/:id', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ error: 'No household' }, 400);

  const res = await query<{ photo_url: string | null }>(
    `delete from public.item where id = $1 and household_id = $2 returning photo_url`,
    [c.req.param('id'), householdId]
  );
  const deletedPhotoUrl = res.rows[0]?.photo_url;
  if (deletedPhotoUrl && deletedPhotoUrl.startsWith(`households/${householdId}/`)) {
    deletePhoto(deletedPhotoUrl).catch((err) =>
      console.error('Failed to delete item photo:', err)
    );
  }
  return c.json({ ok: true });
});

// ── Staples (item_type + item_type_size_target) ───────────────────────────────

app.get('/api/staples', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ staples: [] });

  const res = await query(
    `select it.*, jsonb_build_object('label', cat.label, 'item_group_id', cat.item_group_id) as category
     from public.item_type it
     join public.category cat on cat.id = it.category_id
     where it.household_id = $1
     order by it.label asc`,
    [householdId]
  );
  return c.json({ staples: res.rows });
});

app.get('/api/staples/library', async (c) => {
  const res = await query(
    `select it.*, jsonb_build_object('label', cat.label, 'item_group_id', cat.item_group_id) as category
     from public.item_type it
     join public.category cat on cat.id = it.category_id
     where it.household_id is null
     order by it.label asc`
  );
  return c.json({ staples: res.rows });
});

app.post('/api/staples', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ error: 'No household' }, 400);

  const b = await c.req.json();
  if (!b.label?.trim()) return c.json({ error: 'Label required' }, 400);

  const res = await query(
    `insert into public.item_type (household_id, category_id, label, default_target_qty, per_child, thrift_ok, gender)
     values ($1, coalesce($2::uuid, '10000000-0000-0000-0000-000000000001'), $3, coalesce($4, 1), coalesce($5, true), coalesce($6, true), $7)
     returning *`,
    [
      householdId,
      b.category_id || null,
      b.label.trim(),
      b.default_target_qty ?? null,
      b.per_child ?? null,
      b.thrift_ok ?? null,
      b.gender || null,
    ]
  );
  return c.json({ staple: res.rows[0] }, { status: 201 });
});

app.post('/api/staples/from-library', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ error: 'No household' }, 400);

  const { systemItemTypeId } = await c.req.json();
  const src = await query(`select * from public.item_type where id = $1 and household_id is null`, [
    systemItemTypeId,
  ]);
  const s = src.rows[0];
  if (!s) return c.json({ error: 'System staple not found' }, 404);

  const res = await query(
    `insert into public.item_type (household_id, category_id, label, default_target_qty, per_child, thrift_ok)
     values ($1, $2, $3, $4, $5, $6)
     returning *`,
    [householdId, s.category_id, s.label, s.default_target_qty, s.per_child, s.thrift_ok]
  );
  return c.json({ staple: res.rows[0] }, { status: 201 });
});

app.patch('/api/staples/:id', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ error: 'No household' }, 400);

  const id = c.req.param('id');
  const patch = await c.req.json();
  const allowed = ['label', 'default_target_qty', 'per_child', 'thrift_ok', 'gender'] as const;

  const sets: string[] = [];
  const values: unknown[] = [];
  for (const field of allowed) {
    if (field in patch) {
      values.push(patch[field]);
      sets.push(`${field} = $${values.length}`);
    }
  }
  if (sets.length === 0) return c.json({ error: 'Nothing to update' }, 400);
  values.push(id, householdId);

  const res = await query(
    `update public.item_type set ${sets.join(', ')}
     where id = $${values.length - 1} and household_id = $${values.length}
     returning *`,
    values
  );
  if (!res.rows[0]) return c.json({ error: 'Staple not found' }, 404);
  return c.json({ staple: res.rows[0] });
});

app.delete('/api/staples/:id', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ error: 'No household' }, 400);

  await query(`delete from public.item_type where id = $1 and household_id = $2`, [
    c.req.param('id'),
    householdId,
  ]);
  return c.json({ ok: true });
});

app.get('/api/staples/:id/targets', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ targets: [] });

  const res = await query(
    `select t.*
     from public.item_type_size_target t
     join public.item_type it on it.id = t.item_type_id
     where t.item_type_id = $1 and (it.household_id is null or it.household_id = $2)`,
    [c.req.param('id'), householdId]
  );
  return c.json({ targets: res.rows });
});

app.put('/api/staples/:id/targets/:sizeId', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ error: 'No household' }, 400);

  const itemTypeId = c.req.param('id');
  const sizeId = c.req.param('sizeId');
  const { target_qty } = await c.req.json();

  const owned = await query(
    `select id from public.item_type where id = $1 and household_id = $2`,
    [itemTypeId, householdId]
  );
  if (!owned.rows[0]) return c.json({ error: 'Staple not found' }, 404);

  await query(
    `insert into public.item_type_size_target (item_type_id, size_id, target_qty)
     values ($1, $2, $3)
     on conflict (item_type_id, size_id) do update set target_qty = excluded.target_qty`,
    [itemTypeId, sizeId, target_qty]
  );
  return c.json({ ok: true });
});

app.delete('/api/staples/:id/targets/:sizeId', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ error: 'No household' }, 400);

  const itemTypeId = c.req.param('id');
  const sizeId = c.req.param('sizeId');

  await query(
    `delete from public.item_type_size_target t
     using public.item_type it
     where t.item_type_id = it.id
       and t.item_type_id = $1
       and t.size_id = $2
       and it.household_id = $3`,
    [itemTypeId, sizeId, householdId]
  );
  return c.json({ ok: true });
});

// ── Gaps input bundle (keeps computeGaps logic reusable on client) ────────────

app.get('/api/gaps-data', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ children: [], sizes: [], staples: [], sizeTargets: [], items: [] });

  const childId = c.req.query('childId');

  const [children, sizes, staples, items] = await Promise.all([
    childId
      ? query(
          `select id, current_clothing_size_id, look_ahead_count, household_id
           from public.child where household_id = $1 and id = $2`,
          [householdId, childId]
        )
      : query(
          `select id, current_clothing_size_id, look_ahead_count, household_id
           from public.child where household_id = $1`,
          [householdId]
        ),
    query(
      `select id, sort_order, label from public.size
       where item_group_id = '00000000-0000-0000-0000-000000000001'
       order by sort_order asc`
    ),
    query(
      `select id, label, default_target_qty, per_child, thrift_ok
       from public.item_type where household_id = $1`,
      [householdId]
    ),
    query(
      `select item_type_id, size_id, fit_size_id, child_id
       from public.item where household_id = $1`,
      [householdId]
    ),
  ]);

  const stapleIds = staples.rows.map((s) => s.id);
  const sizeTargets =
    stapleIds.length > 0
      ? (
          await query(
            `select item_type_id, size_id, target_qty
             from public.item_type_size_target
             where item_type_id = any($1::uuid[])`,
            [stapleIds]
          )
        ).rows
      : [];

  return c.json({
    children: children.rows,
    sizes: sizes.rows,
    staples: staples.rows,
    sizeTargets,
    items: items.rows,
  });
});

// ── Voice Inventory Parsing (Google Gemini) ───────────────────────────────────

app.post('/api/parse-inventory', async (c) => {
  const { transcript } = await c.req.json();
  if (!transcript?.trim()) {
    return c.json({ error: 'Missing transcript' }, 400);
  }

  try {
    const parsed = await parseVoiceTranscript(transcript);
    return c.json(parsed);
  } catch (err) {
    console.error('POST /api/parse-inventory error:', err);
    return c.json(
      { error: err instanceof Error ? err.message : 'Failed to parse transcript' },
      500
    );
  }
});

// ── AI Photo-to-Item Matching (Google Gemini Multimodal) ──────────────────────

app.post('/api/match-photos', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ error: 'No household' }, 400);

  const body = await c.req.json();
  const photos = Array.isArray(body.photos) ? body.photos : [];
  const itemIds = Array.isArray(body.itemIds)
    ? body.itemIds.filter((id: unknown): id is string => typeof id === 'string' && id.length > 0)
    : [];
  const includeWithPhotos = Boolean(body.includeWithPhotos);

  if (photos.length === 0) {
    return c.json({ error: 'At least one photo is required' }, 400);
  }
  if (photos.length > 15) {
    return c.json({ error: 'Please match up to 15 photos at a time' }, 400);
  }

  for (const p of photos) {
    if (!p?.id || !p?.base64 || typeof p.base64 !== 'string') {
      return c.json({ error: 'Each photo must include id and base64 image data' }, 400);
    }
  }

  const candidateQuery =
    itemIds.length > 0
      ? await query<{
          id: string;
          item_type: string;
          brand: string;
          size: string;
          condition: string;
          gender: string | null;
          notes: string | null;
          photo_url: string | null;
        }>(
          `select i.id,
                  it.label as item_type,
                  b.label as brand,
                  s.label as size,
                  i.condition,
                  i.gender,
                  i.notes,
                  i.photo_url
           from public.item i
           join public.item_type it on it.id = i.item_type_id
           join public.brand b on b.id = i.brand_id
           join public.size s on s.id = i.size_id
           where i.household_id = $1 and i.id = any($2::uuid[])
           order by i.created_at desc`,
          [householdId, itemIds]
        )
      : await query<{
          id: string;
          item_type: string;
          brand: string;
          size: string;
          condition: string;
          gender: string | null;
          notes: string | null;
          photo_url: string | null;
        }>(
          `select i.id,
                  it.label as item_type,
                  b.label as brand,
                  s.label as size,
                  i.condition,
                  i.gender,
                  i.notes,
                  i.photo_url
           from public.item i
           join public.item_type it on it.id = i.item_type_id
           join public.brand b on b.id = i.brand_id
           join public.size s on s.id = i.size_id
           where i.household_id = $1 ${includeWithPhotos ? '' : 'and i.photo_url is null'}
           order by i.created_at desc
           limit 50`,
          [householdId]
        );

  const candidates = candidateQuery.rows.map((r) => ({
    id: r.id,
    itemType: r.item_type,
    brand: r.brand,
    size: r.size,
    condition: r.condition,
    gender: r.gender,
    notes: r.notes,
    hasPhoto: Boolean(r.photo_url),
  }));

  try {
    const matches = await matchPhotosToItems(photos, candidates);
    return c.json({ matches, candidates });
  } catch (err) {
    console.error('POST /api/match-photos error:', err);
    return c.json(
      { error: err instanceof Error ? err.message : 'Failed to match photos' },
      500
    );
  }
});

// ── Item Photo Storage (AWS S3 Presigned URLs) ────────────────────────────────

app.post('/api/photos/upload-url', async (c) => {
  const householdId = c.get('householdId');
  if (!householdId) return c.json({ error: 'No household' }, 400);

  const { itemId, contentType } = await c.req.json();
  if (!itemId) return c.json({ error: 'itemId required' }, 400);

  const key = `households/${householdId}/items/${itemId}-${Date.now()}.jpg`;
  const uploadUrl = await createPhotoUploadUrl(key, contentType || 'image/jpeg');
  return c.json({ path: key, uploadUrl });
});

app.get('/api/photos/url', async (c) => {
  const householdId = c.get('householdId');
  const path = c.req.query('path');
  if (!householdId || !path || !path.startsWith(`households/${householdId}/`)) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const url = await createPhotoReadUrl(path);
  return c.json({ url });
});

// ── Tester Feedback ───────────────────────────────────────────────────────────

app.post('/api/feedback', async (c) => {
  const user = c.get('user');
  const householdId = c.get('householdId');
  const { message, platform, appVersion } = await c.req.json();

  if (!message || typeof message !== 'string' || !message.trim()) {
    return c.json({ error: 'Message is required' }, 400);
  }

  await query(
    `insert into public.tester_feedback (user_id, household_id, message, platform, app_version)
     values ($1, $2, $3, $4, $5)`,
    [user.id, householdId, message.trim().slice(0, 5000), platform ?? null, appVersion ?? null]
  );
  return c.json({ ok: true }, { status: 201 });
});
