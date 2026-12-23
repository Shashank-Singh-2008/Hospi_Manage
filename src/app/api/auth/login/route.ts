import { NextRequest, NextResponse } from "next/server";
import { getDb, logActivity } from "@/db";
import {
  checkRateLimit,
  createSessionToken,
  getClientIp,
  resetRateLimit,
  SESSION_COOKIE,
  verifyPassword,
} from "@/lib/auth";
import { loginSchema } from "@/lib/validation";
import type { UserRole } from "@/types/hms";

const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOGIN_MAX_ATTEMPTS = 10;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials payload" },
        { status: 400 }
      );
    }

    const { email, password, remember } = parsed.data;
    const rateKey = `login:${getClientIp(req.headers)}:${email.toLowerCase()}`;
    const limit = checkRateLimit(rateKey, LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_MS);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Too many sign-in attempts. Please wait ${limit.retryAfterSec}s before trying again.`,
        },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
      );
    }

    const db = getDb();
    const user = db
      .prepare(
        "SELECT id, email, name, role, department, phone, password_hash, active FROM users WHERE lower(email) = lower(?)"
      )
      .get(email) as
      | {
          id: number;
          email: string;
          name: string;
          role: UserRole;
          department: string | null;
          phone: string | null;
          password_hash: string;
          active: number;
        }
      | undefined;

    if (!user || !user.active || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json(
        { error: "Invalid email address or password. Please try again." },
        { status: 401 }
      );
    }

    resetRateLimit(rateKey);

    const sessionUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      department: user.department,
      phone: user.phone,
    };

    const { token, maxAge } = createSessionToken(sessionUser, remember);
    logActivity("auth", String(user.id), "LOGIN", `${user.name} signed in (${user.role})`, user.name);

    const res = NextResponse.json({ user: sessionUser });
    const isHttps =
      req.nextUrl.protocol === "https:" ||
      req.headers.get("x-forwarded-proto") === "https";
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge,
    });
    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Unable to complete sign-in" }, { status: 500 });
  }
}
