import { createClient } from "@supabase/supabase-js";

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ""
  ).trim();
  const bucket = (process.env.SUPABASE_STORAGE_BUCKET || "student-uploads").trim();

  return { url, key, bucket };
}

/**
 * Check if Supabase Storage credentials are configured.
 */
export function isSupabaseStorageConfigured() {
  const { url, key } = getSupabaseConfig();
  return Boolean(url && key);
}

/**
 * Get Supabase Storage status metadata.
 */
export function getSupabaseStorageStatus() {
  const { url, bucket } = getSupabaseConfig();
  const configured = isSupabaseStorageConfigured();
  return {
    configured,
    provider: configured ? "Supabase Storage" : "Local / Inline Fallback",
    bucket: configured ? bucket : null,
    url: configured ? url : null,
  };
}

/**
 * Upload a binary buffer (student/parent photo or document) to Supabase Storage.
 * Returns the public URL of the uploaded asset.
 */
export async function uploadToSupabaseStorage(buffer, fileName, mimeType = "image/jpeg") {
  const { url, key, bucket } = getSupabaseConfig();
  if (!url || !key) {
    throw new Error("Supabase Storage environment variables (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) are missing.");
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Ensure bucket exists when using a privileged key (safe no-op if already created)
  try {
    const { data: buckets } = await supabase.storage.listBuckets();
    if (Array.isArray(buckets) && !buckets.some((b) => b.name === bucket)) {
      await supabase.storage.createBucket(bucket, { public: true });
    }
  } catch {
    // Non-admin/anon keys cannot listBuckets; proceed directly to upload
  }

  const objectPath = `photos/${fileName}`;
  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(objectPath, buffer, {
      contentType: mimeType,
      upsert: true,
    });

  if (uploadError) {
    throw new Error(`Supabase Storage upload failed: ${uploadError.message}`);
  }

  const { data: publicData } = supabase.storage.from(bucket).getPublicUrl(objectPath);
  if (!publicData?.publicUrl) {
    throw new Error("Failed to resolve public URL from Supabase Storage.");
  }

  return publicData.publicUrl;
}
