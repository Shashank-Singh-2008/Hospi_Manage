import { NextResponse } from "next/server";
import { getDb, isPostgres } from "@/db";

export async function GET() {
  try {
    const db = await getDb();
    await db.get("SELECT 1 as ok");
    return NextResponse.json(
      {
        status: "ok",
        service: "carewell-hms",
        database: isPostgres() ? "postgres" : "sqlite",
        timestamp: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Health check error:", err);
    return NextResponse.json(
      {
        status: "error",
        service: "carewell-hms",
        database: isPostgres() ? "postgres" : "sqlite",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
