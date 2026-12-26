import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, logActivity } from "@/db";
import { checkRateLimit, hashPassword, requireSession, resetRateLimit, verifyPassword } from "@/lib/auth";

const schema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(6, "New password must be at least 6 characters").max(128),
});

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

export async function POST(req: NextRequest) {
  const auth = await requireSession();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const rateKey = `pwd:${auth.user.id}`;
  const limit = checkRateLimit(rateKey, MAX_ATTEMPTS, WINDOW_MS);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many password attempts. Please wait ${limit.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
    }

    const db = await getDb();
    const row = await db.get<{ password_hash: string }>(
      "SELECT password_hash FROM users WHERE id = ?",
      [auth.user.id]
    );

    if (!row || !verifyPassword(parsed.data.currentPassword, row.password_hash)) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 });
    }

    resetRateLimit(rateKey);
    await db.run("UPDATE users SET password_hash = ? WHERE id = ?", [
      hashPassword(parsed.data.newPassword),
      auth.user.id,
    ]);
    await logActivity("auth", String(auth.user.id), "PASSWORD", `${auth.user.name} updated account password`, auth.user.name);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Password update error:", err);
    return NextResponse.json({ error: "Failed to update password" }, { status: 500 });
  }
}
