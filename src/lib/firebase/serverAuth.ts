import "server-only";

import type { DecodedIdToken } from "firebase-admin/auth";
import { getAdminAuth } from "./admin";

export class AuthenticationError extends Error {
  readonly status = 401;

  constructor(message = "Sign in with Google to access your account data.") {
    super(message);
    this.name = "AuthenticationError";
  }
}

export async function getOptionalFirebaseUser(
  request: Request
): Promise<DecodedIdToken | null> {
  const authorization = request.headers.get("authorization");
  if (!authorization) return null;

  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match) {
    throw new AuthenticationError("Your sign-in session is invalid. Sign in again.");
  }

  const auth = getAdminAuth();
  try {
    return await auth.verifyIdToken(match[1], true);
  } catch {
    throw new AuthenticationError("Your sign-in session has expired. Sign in again.");
  }
}

export async function requireFirebaseUser(request: Request): Promise<DecodedIdToken> {
  const user = await getOptionalFirebaseUser(request);
  if (!user) throw new AuthenticationError();
  return user;
}
