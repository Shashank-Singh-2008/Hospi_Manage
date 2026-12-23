import { NextRequest, NextResponse } from "next/server";
import { getDb, logActivity, nextCode } from "@/db";
import { hashPassword } from "@/lib/auth";
import { requireSession } from "@/lib/auth";
import { doctorSchema, staffUserSchema } from "@/lib/validation";

export async function GET() {
  const auth = await requireSession();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = getDb();
    const settingsRows = db.prepare("SELECT key, value FROM hospital_settings").all() as {
      key: string;
      value: string;
    }[];
    const settings: Record<string, string> = {};
    for (const r of settingsRows) settings[r.key] = r.value;

    const isAdmin = auth.user.role === "admin";
    const users = isAdmin
      ? db
          .prepare("SELECT id, email, name, role, department, phone, active, created_at FROM users ORDER BY id ASC")
          .all()
      : [];

    const doctors = db
      .prepare(
        `SELECT d.*, dep.name as department_name
         FROM doctors d JOIN departments dep ON dep.id = d.department_id
         ORDER BY d.name ASC`
      )
      .all();

    const departments = db.prepare("SELECT * FROM departments ORDER BY name ASC").all();
    const activity = isAdmin
      ? db.prepare("SELECT * FROM activity_logs ORDER BY id DESC LIMIT 20").all()
      : [];

    return NextResponse.json({ settings, users, doctors, departments, activity });
  } catch (err) {
    console.error("Settings GET error:", err);
    return NextResponse.json({ error: "Failed to load settings" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requireSession(["admin"]);
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = await req.json();
    const allowedKeys = [
      "hospital_name",
      "hospital_tagline",
      "address",
      "phone",
      "email",
      "gst_number",
      "default_tax_rate",
      "shift_handover_note",
    ];
    const db = getDb();
    const upsert = db.prepare(
      `INSERT INTO hospital_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
    );

    db.exec("BEGIN TRANSACTION");
    try {
      for (const k of allowedKeys) {
        if (typeof body[k] === "string") {
          upsert.run(k, body[k].trim());
        }
      }
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }

    logActivity("settings", "hospital", "UPDATE", "Updated hospital configuration", auth.user.name);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Settings PUT error:", err);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireSession(["admin"]);
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = await req.json();
    const db = getDb();

    if (body?.entity === "user") {
      const parsed = staffUserSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid staff data" }, { status: 400 });
      }
      const existing = db
        .prepare("SELECT id FROM users WHERE lower(email) = lower(?)")
        .get(parsed.data.email);
      if (existing) {
        return NextResponse.json({ error: "A user with this email already exists" }, { status: 409 });
      }
      db.prepare(
        "INSERT INTO users (email, name, role, department, phone, password_hash, active) VALUES (?, ?, ?, ?, ?, ?, 1)"
      ).run(
        parsed.data.email,
        parsed.data.name,
        parsed.data.role,
        parsed.data.department || null,
        parsed.data.phone || null,
        hashPassword(parsed.data.password)
      );
      logActivity("user", parsed.data.email, "CREATE", `Added staff user ${parsed.data.name} (${parsed.data.role})`, auth.user.name);
      return NextResponse.json({ ok: true }, { status: 201 });
    }

    if (body?.entity === "doctor") {
      const parsed = doctorSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid doctor data" }, { status: 400 });
      }
      const code = nextCode("doctors", "code", "DR", 101);
      db.prepare(
        `INSERT INTO doctors (code, name, department_id, specialization, phone, email, consultation_fee, available_days, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        code,
        parsed.data.name,
        parsed.data.department_id,
        parsed.data.specialization,
        parsed.data.phone,
        parsed.data.email,
        parsed.data.consultation_fee,
        parsed.data.available_days,
        parsed.data.status || "Active"
      );
      logActivity("doctor", code, "CREATE", `Added doctor ${parsed.data.name} (${code})`, auth.user.name);
      return NextResponse.json({ ok: true }, { status: 201 });
    }

    return NextResponse.json({ error: "Unknown entity type" }, { status: 400 });
  } catch (err) {
    console.error("Settings POST error:", err);
    return NextResponse.json({ error: "Failed to save record" }, { status: 500 });
  }
}
