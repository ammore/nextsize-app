import { betterAuth } from 'better-auth';
import { bearer } from 'better-auth/plugins';
import bcrypt from 'bcryptjs';
import { getPool } from './db.js';

const trustedOrigins = [
  'http://localhost:8081',
  'http://localhost:3000',
  'http://localhost:4000',
  'https://app.nextsize.clothing',
  'https://nextsize.clothing',
];

if (process.env.BETTER_AUTH_URL && !trustedOrigins.includes(process.env.BETTER_AUTH_URL)) {
  trustedOrigins.push(process.env.BETTER_AUTH_URL);
}
if (process.env.CORS_ORIGINS) {
  for (const origin of process.env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)) {
    if (!trustedOrigins.includes(origin)) trustedOrigins.push(origin);
  }
}

export const auth = betterAuth({
  database: getPool(),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL || 'http://localhost:4000',
  trustedOrigins,
  plugins: [bearer()],
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    password: {
      hash: async (password) => bcrypt.hash(password, 10),
      verify: async ({ hash, password }) => bcrypt.compare(password, hash),
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          try {
            await getPool().query(
              `insert into public.user_profile (id, email, display_name)
               values ($1, $2, $3)
               on conflict (id) do nothing`,
              [user.id, user.email, user.name || '']
            );
          } catch (err) {
            console.error('Failed to auto-create user_profile:', err);
          }
        },
      },
    },
  },
});
