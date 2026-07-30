import { PrismaAdapter } from '@auth/prisma-adapter';
import type { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import type { NextAuthOptions, Session } from 'next-auth';
import { getServerSession } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';

import { prisma } from './db';
import { env } from './env';
import { log } from './logger';

/**
 * Demo mode has no database, so it has no user table. A single read-only
 * account is accepted instead, and the credentials are printed on the sign-in
 * page — the deployment holds nothing private, only the bundled dataset.
 */
function demoModeEnabled(): boolean {
  const e = env();
  return e.DEMO_MODE === true || !e.DATABASE_URL || e.DATABASE_URL.trim() === '';
}

const DEMO_USER = {
  id: 'demo-analyst',
  email: 'analyst@indiamacro.dev',
  name: 'Demo Analyst',
  image: null,
  role: 'VIEWER' as Role,
  organisation: 'Demo deployment',
};

/** Password accepted in demo mode. Deliberately not a secret. */
const DEMO_PASSWORD = 'terminal';

/**
 * Authentication.
 *
 * Credentials-based with bcrypt hashes and JWT sessions. JWT rather than
 * database sessions because the terminal polls several endpoints a minute and
 * a session lookup per request is wasted database work.
 *
 * The adapter is still wired so an OAuth provider can be added without a
 * migration.
 */

const logger = log('auth');

declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      email: string;
      name?: string | null;
      image?: string | null;
      role: Role;
      organisation?: string | null;
    };
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id: string;
    role: Role;
    organisation?: string | null;
  }
}

export const authOptions: NextAuthOptions = {
  // The adapter needs a database; demo mode runs on JWTs alone.
  ...(demoModeEnabled() ? {} : { adapter: PrismaAdapter(prisma) }),
  secret: env().NEXTAUTH_SECRET,
  session: { strategy: 'jwt', maxAge: 12 * 60 * 60 },
  pages: { signIn: '/login', error: '/login' },

  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password;
        if (!email || !password) return null;

        if (demoModeEnabled()) {
          if (email === DEMO_USER.email && password === DEMO_PASSWORD) return DEMO_USER;
          logger.warn({ email }, 'failed demo sign-in attempt');
          return null;
        }

        const user = await prisma.user.findUnique({
          where: { email },
          select: {
            id: true,
            email: true,
            name: true,
            image: true,
            role: true,
            organisation: true,
            passwordHash: true,
          },
        });

        // Compare unconditionally against a dummy hash when the account does
        // not exist, so response time does not reveal registered addresses.
        const hash = user?.passwordHash ?? '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva';
        const ok = await bcrypt.compare(password, hash);

        if (!user || !user.passwordHash || !ok) {
          logger.warn({ email }, 'failed sign-in attempt');
          return null;
        }

        await prisma.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        });

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          role: user.role,
          organisation: user.organisation,
        };
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as { role?: Role }).role ?? 'ANALYST';
        token.organisation = (user as { organisation?: string | null }).organisation ?? null;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.organisation = token.organisation ?? null;
      }
      return session;
    },
  },
};

export function auth(): Promise<Session | null> {
  return getServerSession(authOptions);
}

/** Session or throw — for API routes that must not serve anonymous traffic. */
export async function requireSession(): Promise<Session> {
  const session = await auth();
  if (!session?.user) throw new UnauthorizedError();
  return session;
}

export async function requireRole(...roles: Role[]): Promise<Session> {
  const session = await requireSession();
  if (!roles.includes(session.user.role)) throw new ForbiddenError();
  return session;
}

export class UnauthorizedError extends Error {
  readonly status = 401;
  constructor() {
    super('Authentication required');
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor() {
    super('Insufficient permissions');
    this.name = 'ForbiddenError';
  }
}
