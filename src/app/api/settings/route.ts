import { NextRequest, NextResponse } from "next/server";
import { getDb, logActivity, nextCode, withTransaction } from "@/db";
import { hashPassword, requireSession } from "@/lib/auth";
import { doctorSchema, staffUserSchema } from "@/lib/validation";

export async function GET() {
  const auth = await requireSession();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = await getDb();
    const settingsRows = await db.all<{ key: string; value: string }>(
      "SELECT key, value FROM hospital_settings"
    );
    const settings: Record<string, string> = {};
    for (const r of settingsRows) settings[r.key] = r.value;

    const isAdmin = auth.user.role === "admin";
    const users = isAdmin
      ? await db.all(
          "SELECT id, email, name, role, department, phone, active, created_at FROM users ORDER BY id ASC"
        )
      : [];

    const doctors = await db.all(
      `SELECT d.*, dep.name as department_name
       FROM doctors d JOIN departments dep ON dep.id = d.department_id
       ORDER BY d.name ASC`
    );

    const departments = await db.all("SELECT * FROM departments ORDER BY name ASC");
    const activity = isAdmin
      ? await db.all("SELECT * FROM activity_logs ORDER BY id DESC LIMIT 20")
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
    if (typeof body.default_tax_rate === "string") {
      const rate = Number(body.default_tax_rate);
      if (!Number.isFinite(rate) || rate < 0 || rate > 50) {
        return NextResponse.json(
          { error: "Default tax rate must be a number between 0 and 50" },
          { status: 400 }
        );
      }
    }

    await withTransaction(async (tx) => {
      for (const k of allowedKeys) {
        if (typeof body[k] === "string") {
          await tx.run(
            `INSERT INTO hospital_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
            [k, body[k].trim()]
          );
        }
      }
    });

    await logActivity("settings", "hospital", "UPDATE", "Updated hospital configuration", auth.user.name);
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
    const db = await getDb();

    if (body?.entity === "user") {
      const parsed = staffUserSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid staff data" }, { status: 400 });
      }
      const existing = await db.get("SELECT id FROM users WHERE lower(email) = lower(?)", [
        parsed.data.email,
      ]);
      if (existing) {
        return NextResponse.json({ error: "A user with this email already exists" }, { status: 409 });
      }
      await db.insert(
        "INSERT INTO users (email, name, role, department, phone, password_hash, active) VALUES (?, ?, ?, ?, ?, ?, 1)",
        [
          parsed.data.email,
          parsed.data.name,
          parsed.data.role,
          parsed.data.department || null,
          parsed.data.phone || null,
          hashPassword(parsed.data.password),
        ]
      );
      await logActivity("user", parsed.data.email, "CREATE", `Added staff user ${parsed.data.name} (${parsed.data.role})`, auth.user.name);
      return NextResponse.json({ ok: true }, { status: 201 });
    }

    if (body?.entity === "doctor") {
      const parsed = doctorSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid doctor data" }, { status: 400 });
      }
      const dept = await db.get("SELECT id FROM departments WHERE id = ?", [
        parsed.data.department_id,
      ]);
      if (!dept) {
        return NextResponse.json({ error: "Selected department not found" }, { status: 404 });
      }
      const existingDoc = await db.get("SELECT id FROM doctors WHERE lower(email) = lower(?)", [
        parsed.data.email,
      ]);
      if (existingDoc) {
        return NextResponse.json({ error: "A doctor with this email already exists" }, { status: 409 });
      }
      const code = await nextCode("doctors", "code", "DR", 101, db);
      await db.insert(
        `INSERT INTO doctors (code, name, department_id, specialization, phone, email, consultation_fee, available_days, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          code,
          parsed.data.name,
          parsed.data.department_id,
          parsed.data.specialization,
          parsed.data.phone,
          parsed.data.email,
          parsed.data.consultation_fee,
          parsed.data.available_days,
          parsed.data.status || "Active",
        ]
      );
      await logActivity("doctor", code, "CREATE", `Added doctor ${parsed.data.name} (${code})`, auth.user.name);
      return NextResponse.json({ ok: true }, { status: 201 });
    }

    return NextResponse.json({ error: "Unknown entity type" }, { status: 400 });
  } catch (err) {
    console.error("Settings POST error:", err);
    return NextResponse.json({ error: "Failed to save record" }, { status: 500 });
  }
}
