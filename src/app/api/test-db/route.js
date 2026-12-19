import { NextResponse, connection } from "next/server";
import { getDatabaseStatus } from "@/lib/db";
import { getSupabaseStorageStatus } from "@/lib/supabaseStorage";
import { storageService } from "@/services/storageService";

export async function GET() {
  await connection();
  try {
    const dbStatus = getDatabaseStatus();
    const storageStatus = getSupabaseStorageStatus();
    const status = await storageService.getConnectionStatus();

    return NextResponse.json({
      success: true,
      message: dbStatus.isConfigured
        ? "Connected to Neon PostgreSQL!"
        : "Running in local JSON fallback (set DATABASE_URL to connect Neon PostgreSQL).",
      database: dbStatus,
      storage: storageStatus,
      stats: status.stats,
    });
  } catch (error) {
    console.error("Database connection check failed:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Database connection test failed.",
        error: error.message,
      },
      { status: 500 }
    );
  }
}
