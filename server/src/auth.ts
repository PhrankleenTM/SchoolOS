import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { twoFactor, username } from 'better-auth/plugins';
import { createAccessControl } from 'better-auth/plugins/access';
import { admin } from 'better-auth/plugins/admin';
import { adminAc, defaultStatements } from 'better-auth/plugins/admin/access';
import argon2 from 'argon2';
import { drizzle } from 'drizzle-orm/node-postgres';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { env } from './env.js';
import * as schema from './db/schema/index.js';
import { requestContext } from './request-context.js';

const authPool = new Pool({ connectionString: env.DIRECT_DATABASE_URL, max: 5 });
authPool.on('error', (error) => {
  console.error('Auth database pool error', error);
});
export const authDb = drizzle(authPool, { schema });

const ac = createAccessControl(defaultStatements);
const noAccess = ac.newRole({ user: [], session: [] });
const adminAccess = ac.newRole(adminAc.statements);
const adminRoles = {
  super_admin: adminAccess,
  school_admin: noAccess,
  bursar: noAccess,
  exam_officer: noAccess,
  teacher: noAccess,
  student: noAccess,
  parent: noAccess,
};

export const auth = betterAuth({
  baseURL: env.APP_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.APP_URL, env.WEB_URL],
  database: drizzleAdapter(authDb, {
    provider: 'pg',
    schema,
    usePlural: true,
  }),
  advanced: {
    database: {
      generateId: () => randomUUID(),
    },
  },
  socialProviders: {
    ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
          },
        }
      : {}),
    ...(env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET
      ? {
          microsoft: {
            clientId: env.MICROSOFT_CLIENT_ID,
            clientSecret: env.MICROSOFT_CLIENT_SECRET,
            ...(env.MICROSOFT_TENANT_ID ? { tenantId: env.MICROSOFT_TENANT_ID } : {}),
          },
        }
      : {}),
  },
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ['google', 'microsoft'],
    },
  },
  plugins: [
    username({
      minUsernameLength: 3,
      maxUsernameLength: 64,
      usernameValidator: (value) => /^[A-Za-z0-9/_.@-]+$/.test(value),
      usernameNormalization: (value) => value.trim().toUpperCase(),
    }),
    admin({
      ac,
      roles: adminRoles,
      adminRoles: ['super_admin'],
      defaultRole: 'student',
    }),
    twoFactor({ issuer: 'SchoolOS' }),
  ],
  emailAndPassword: {
    enabled: true,
    password: {
      hash: (password) => argon2.hash(password, { type: argon2.argon2id }),
      verify: ({ hash, password }) => argon2.verify(hash, password),
    },
  },
  user: {
    additionalFields: {
      schoolId: { type: 'string', required: false, input: false },
      role: { type: 'string', required: false, input: false, defaultValue: 'student' },
      regNumber: { type: 'string', required: false, input: true },
      phone: { type: 'string', required: false, input: true },
      mustChangePassword: {
        type: 'boolean',
        required: false,
        input: false,
        defaultValue: false,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const context = requestContext.getStore();
          return { data: { ...user, schoolId: context?.schoolId } };
        },
      },
    },
  },
});
