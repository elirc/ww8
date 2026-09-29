/**
 * What this file does:
 * Authenticates users, creates sessions, and resolves the current session user from a cookie token.
 * What calls it:
 * Auth routes, page guards, and API guards use makeAuthService().
 * What it calls:
 * User/session repositories, bcryptjs, and session cookie settings.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Storing raw session tokens in the database instead of hashing them like passwords.
 */

import crypto from "node:crypto";
import { compare } from "bcryptjs";
import { db } from "@/lib/db";
import { AuthenticationError } from "@/lib/errors";
import { getSessionTtlHours } from "@/lib/auth/session";
import {
  createSession,
  findActiveSessionByTokenHash,
  revokeSessionByTokenHash,
} from "@/repositories/sessionRepository";
import { findUserByEmail } from "@/repositories/userRepository";

function hashToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

type AuthServiceDeps = {
  now?: () => Date;
};

export function makeAuthService(deps: AuthServiceDeps = {}) {
  const now = deps.now ?? (() => new Date());

  return {
    async authenticate(input: { email: string; password: string }) {
      const user = await findUserByEmail(db, input.email);

      if (!user) {
        throw new AuthenticationError("Invalid email or password");
      }

      const passwordMatches = await compare(input.password, user.passwordHash);

      if (!passwordMatches) {
        throw new AuthenticationError("Invalid email or password");
      }

      const rawToken = crypto.randomUUID();
      const expiresAt = new Date(now().getTime() + getSessionTtlHours() * 60 * 60 * 1000);

      await createSession(db, {
        userId: user.id,
        tokenHash: hashToken(rawToken),
        expiresAt,
      });

      return {
        token: rawToken,
        expiresAt,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
      };
    },

    async getSessionFromToken(token: string | null) {
      if (!token) {
        return null;
      }

      const session = await findActiveSessionByTokenHash(db, hashToken(token));

      if (!session) {
        return null;
      }

      return {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
        role: session.user.role,
      };
    },

    async logout(token: string | null) {
      if (!token) {
        return;
      }

      await revokeSessionByTokenHash(db, hashToken(token));
    },
  };
}
