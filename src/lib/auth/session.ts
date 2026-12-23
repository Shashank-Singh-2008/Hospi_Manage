import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { SessionUser, UserRole } from "@/types/hms";

export const SESSION_COOKIE = "carewell_session";
const DEFAULT_DURATION_SEC = 60 * 60 * 12; // 12 hours
const REMEMBER_DURATION_SEC = 60 * 60 * 24 * 14; // 14 days

const globalForSecret = globalThis as unknown as {
  __carewellSessionSecret?: string;
  __carewellSecretWarned?: boolean;
};

function getSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  if (!globalForSecret.__carewellSessionSecret) {
    if (process.env.NODE_ENV === "production") {
      globalForSecret.__carewellSessionSecret = crypto.randomBytes(32).toString("hex");
      if (!globalForSecret.__carewellSecretWarned) {
        globalForSecret.__carewellSecretWarned = true;
        console.warn(
          "[Security] SESSION_SECRET env var is not set (or <16 chars). Using a random per-process secret; set SESSION_SECRET in production to keep sessions valid across restarts."
        );
      }
    } else {
      globalForSecret.__carewellSessionSecret = "carewell-hms-local-dev-only-secret-key";
    }
  }
  return globalForSecret.__carewellSessionSecret;
}

interface TokenPayload {
  sub: number;
  email: string;
  name: string;
  role: UserRole;
  department: string | null;
  phone: string | null;
  exp: number;
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, "base64url").toString("utf8");
}

function sign(data: string): string {
  return crypto.createHmac("sha256", getSecret()).update(data).digest("base64url");
}

export function createSessionToken(user: SessionUser, remember = false): { token: string; maxAge: number } {
  const maxAge = remember ? REMEMBER_DURATION_SEC : DEFAULT_DURATION_SEC;
  const payload: TokenPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    department: user.department,
    phone: user.phone,
    exp: Math.floor(Date.now() / 1000) + maxAge,
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const signature = sign(encoded);
  return { token: `${encoded}.${signature}`, maxAge };
}

export function verifySessionToken(token: string | undefined | null): SessionUser | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expected = sign(encoded);
  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(encoded)) as TokenPayload;
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      department: payload.department ?? null,
      phone: payload.phone ?? null,
    };
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  return verifySessionToken(token);
}

export async function requireSession(allowedRoles?: UserRole[]): Promise<
  | { user: SessionUser; error: null; status: 200 }
  | { user: null; error: string; status: 401 | 403 }
> {
  const user = await getSession();
  if (!user) {
    return { user: null, error: "Authentication required", status: 401 };
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return { user: null, error: "You do not have permission to perform this action", status: 403 };
  }
  return { user, error: null, status: 200 };
}
