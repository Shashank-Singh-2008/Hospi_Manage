import { NextRequest, NextResponse } from "next/server";
import { getDb, logActivity, nextCode } from "@/db";
import { requireSession } from "@/lib/auth";
import { todayISO } from "@/lib/utils";
import { patientSchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const auth = await requireSession();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = getDb();
    const sp = req.nextUrl.searchParams;
    const search = (sp.get("search") || "").trim();
    const gender = (sp.get("gender") || "").trim();
    const bloodGroup = (sp.get("blood_group") || "").trim();
    const sortByRaw = sp.get("sortBy") || "registration_date";
    const sortDir = sp.get("sortDir") === "asc" ? "ASC" : "DESC";
    const page = Math.max(1, Number(sp.get("page") || 1));
    const pageSize = Math.min(100, Math.max(5, Number(sp.get("pageSize") || 10)));

    const allowedSort: Record<string, string> = {
      patient_code: "patient_code",
      full_name: "full_name",
      dob: "dob",
      registration_date: "registration_date",
      gender: "gender",
      id: "id",
    };
    const sortCol = allowedSort[sortByRaw] || "registration_date";

    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (search) {
      const like = `%${search}%`;
      conditions.push("(full_name LIKE ? OR patient_code LIKE ? OR phone LIKE ? OR COALESCE(email,'') LIKE ?)");
      params.push(like, like, like, like);
    }
    if (gender && ["Male", "Female", "Other"].includes(gender)) {
      conditions.push("gender = ?");
      params.push(gender);
    }
    if (bloodGroup) {
      conditions.push("blood_group = ?");
      params.push(bloodGroup);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const total = (
      db.prepare(`SELECT COUNT(*) as c FROM patients ${where}`).get(...params) as { c: number }
    ).c;

    const offset = (page - 1) * pageSize;
    const patients = db
      .prepare(
        `SELECT * FROM patients ${where} ORDER BY ${sortCol} ${sortDir}, id DESC LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, offset);

    return NextResponse.json({
      patients,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  } catch (err) {
    console.error("Patients GET error:", err);
    return NextResponse.json({ error: "Failed to load patients" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireSession(["admin", "doctor", "receptionist"]);
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = await req.json();
    const parsed = patientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid patient details" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const db = getDb();

    // Prevent duplicate patient record with same full name + phone
    const normalizedPhone = data.phone.replace(/\s|-/g, "");
    const dup = db
      .prepare(
        "SELECT patient_code, full_name FROM patients WHERE lower(full_name) = lower(?) AND replace(replace(phone,' ',''),'-','') = ?"
      )
      .get(data.full_name, normalizedPhone) as { patient_code: string; full_name: string } | undefined;

    if (dup) {
      return NextResponse.json(
        {
          error: `A patient record already exists for ${dup.full_name} with this phone number (${dup.patient_code}).`,
        },
        { status: 409 }
      );
    }

    const patientCode = nextCode("patients", "patient_code", "PT", 1001);
    const regDate = data.registration_date || todayISO();

    const result = db
      .prepare(
        `INSERT INTO patients (
          patient_code, full_name, dob, gender, blood_group, phone, email,
          address, emergency_contact_name, emergency_contact_phone, registration_date, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        patientCode,
        data.full_name,
        data.dob,
        data.gender,
        data.blood_group,
        data.phone,
        data.email || null,
        data.address,
        data.emergency_contact_name,
        data.emergency_contact_phone,
        regDate,
        data.notes || null
      );

    const created = db.prepare("SELECT * FROM patients WHERE id = ?").get(result.lastInsertRowid);
    logActivity(
      "patient",
      patientCode,
      "CREATE",
      `Registered new patient ${data.full_name} (${patientCode})`,
      auth.user.name
    );

    return NextResponse.json({ patient: created }, { status: 201 });
  } catch (err) {
    console.error("Patients POST error:", err);
    return NextResponse.json({ error: "Failed to register patient" }, { status: 500 });
  }
}
