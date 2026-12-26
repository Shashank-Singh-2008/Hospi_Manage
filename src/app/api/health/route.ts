import { NextResponse } from "next/server";
import { getDb, isPostgres } from "@/db";

/**
 * Lightweight uptime & database connectivity check for Vercel and monitors.
 * Returns HTTP 200 `{ status: "ok", database: "postgres" | "sqlite" }` when healthy,
 * or HTTP 503 if the database cannot be reached. Never exposes secrets or PHI.
 */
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
