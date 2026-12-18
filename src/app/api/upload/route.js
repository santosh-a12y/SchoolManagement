import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { isSupabaseStorageConfigured, uploadToSupabaseStorage } from "@/lib/supabaseStorage.js";

export async function POST(request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || typeof file === "string") {
      return NextResponse.json({ success: false, error: "No image file provided" }, { status: 400 });
    }

    // Validate mime type
    const validMimes = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
    if (!validMimes.includes(file.type)) {
      return NextResponse.json(
        { success: false, error: "Only JPEG, PNG, and WebP images are allowed" },
        { status: 400 }
      );
    }

    // Validate size (max 5MB)
    const MAX_SIZE = 5 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { success: false, error: "Image size must be under 5MB" },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const ext = file.name?.split(".").pop() || "jpg";
    const cleanFileName = `photo-${Date.now()}-${Math.random().toString(36).substring(2, 7)}.${ext}`;

    // 1. Primary cloud storage: Supabase Storage
    if (isSupabaseStorageConfigured()) {
      try {
        const publicUrl = await uploadToSupabaseStorage(buffer, cleanFileName, file.type);
        return NextResponse.json({ success: true, url: publicUrl, storage: "supabase" });
      } catch (err) {
        console.warn("Supabase Storage upload failed, trying local/fallback:", err.message);
      }
    }

    // 2. Local development fallback: public/uploads/
    try {
      const uploadsDir = path.join(process.cwd(), "public", "uploads");
      await fs.mkdir(uploadsDir, { recursive: true });
      const localFilePath = path.join(uploadsDir, cleanFileName);
      await fs.writeFile(localFilePath, buffer);

      const publicUrl = `/uploads/${cleanFileName}`;
      return NextResponse.json({ success: true, url: publicUrl, storage: "local" });
    } catch (fsErr) {
      // 3. Serverless read-only filesystem fallback (Netlify / Render ephemeral FS)
      if (fsErr.code === "EROFS" || fsErr.code === "EACCES" || fsErr.message?.includes("read-only")) {
        const base64Str = buffer.toString("base64");
        const dataUrl = `data:${file.type || "image/jpeg"};base64,${base64Str}`;
        return NextResponse.json({ success: true, url: dataUrl, storage: "inline_base64" });
      }
      throw fsErr;
    }
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
