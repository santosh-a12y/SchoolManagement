import crypto from "crypto";

/**
 * Enterprise-grade Security & Encryption Module for Google Sheets & Database
 *
 * Provides:
 * 1. Passwords: One-way salted hashing via scrypt (NIST-recommended, zero dependencies).
 * 2. Sensitive Data Fields: Authenticated symmetric encryption via AES-256-GCM.
 * 3. Backward Compatibility: Transparent handling of legacy plaintext & automatic upgrades.
 */

const HASH_PREFIX = "scrypt:";
const ENC_PREFIX = "enc:v1:";

/**
 * Get or derive a 32-byte (256-bit) encryption key
 * If ENCRYPTION_KEY is provided in env, use it.
 * Otherwise, derive a stable deterministic key from GOOGLE_PRIVATE_KEY or app secret.
 */
export function getEncryptionKey() {
  const envKey = process.env.ENCRYPTION_KEY || process.env.DATA_ENCRYPTION_KEY;
  if (envKey) {
    if (envKey.length === 64 && /^[0-9a-fA-F]+$/.test(envKey)) {
      return Buffer.from(envKey, "hex");
    }
    return crypto.createHash("sha256").update(envKey).digest();
  }

  // Fallback: derive a deterministic key from server secrets so it works seamlessly out-of-the-box
  const seed =
    process.env.GOOGLE_PRIVATE_KEY ||
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ||
    "oxford-school-default-secure-seed-key-2026";
  return crypto.createHmac("sha256", "school-data-encryption-salt").update(seed).digest();
}

/**
 * One-way Salted Password Hashing using scrypt
 * Format: scrypt:<salt_hex>:<hash_hex>
 */
export function hashPassword(plainPassword) {
  if (!plainPassword || typeof plainPassword !== "string") {
    plainPassword = "staff123";
  }
  if (isPasswordHashed(plainPassword)) {
    return plainPassword;
  }

  const salt = crypto.randomBytes(16);
  const derivedKey = crypto.scryptSync(plainPassword.trim(), salt, 64);
  return `${HASH_PREFIX}${salt.toString("hex")}:${derivedKey.toString("hex")}`;
}

/**
 * Check whether a password string is already in scrypt hashed format
 */
export function isPasswordHashed(str) {
  return typeof str === "string" && str.startsWith(HASH_PREFIX);
}

/**
 * Verify a plaintext password attempt against stored hash (or legacy plaintext)
 */
export function verifyPassword(passwordAttempt, storedPassword) {
  if (!passwordAttempt || !storedPassword) return false;

  const attemptStr = String(passwordAttempt).trim();
  const storedStr = String(storedPassword).trim();

  // If stored password is in scrypt format
  if (isPasswordHashed(storedStr)) {
    try {
      const parts = storedStr.slice(HASH_PREFIX.length).split(":");
      if (parts.length !== 2) return false;

      const [saltHex, expectedHashHex] = parts;
      const salt = Buffer.from(saltHex, "hex");
      const expectedBuffer = Buffer.from(expectedHashHex, "hex");
      const derivedKey = crypto.scryptSync(attemptStr, salt, expectedBuffer.length);

      return crypto.timingSafeEqual(derivedKey, expectedBuffer);
    } catch (err) {
      console.error("Password verification error:", err.message);
      return false;
    }
  }

  // Legacy plaintext fallback
  return attemptStr === storedStr;
}

/**
 * Authenticated Encryption (AES-256-GCM)
 * Output Format: enc:v1:<iv_hex>:<authTag_hex>:<ciphertext_hex>
 */
export function encryptValue(val) {
  if (val === undefined || val === null || val === "") return "";
  const str = String(val);

  if (isEncrypted(str)) return str;

  try {
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(12); // Standard 96-bit IV for GCM
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

    let ciphertext = cipher.update(str, "utf8", "hex");
    ciphertext += cipher.final("hex");
    const authTag = cipher.getAuthTag();

    return `${ENC_PREFIX}${iv.toString("hex")}:${authTag.toString("hex")}:${ciphertext}`;
  } catch (err) {
    console.error("Encryption error:", err.message);
    return str;
  }
}

/**
 * Check whether a value is encrypted with enc:v1:
 */
export function isEncrypted(val) {
  return typeof val === "string" && val.startsWith(ENC_PREFIX);
}

/**
 * Authenticated Decryption (AES-256-GCM)
 */
export function decryptValue(val) {
  if (val === undefined || val === null || val === "") return "";
  const str = String(val);

  // If not encrypted, return as-is (backward compatible)
  if (!isEncrypted(str)) return str;

  try {
    const raw = str.slice(ENC_PREFIX.length);
    const parts = raw.split(":");
    if (parts.length !== 3) return str;

    const [ivHex, tagHex, ciphertextHex] = parts;
    const key = getEncryptionKey();
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(tagHex, "hex");

    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(ciphertextHex, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
  } catch (err) {
    console.warn("Decryption error (returning raw string):", err.message);
    return str;
  }
}

/**
 * Helper to encrypt designated fields of a record object before saving to Google Sheets
 */
export function encryptRecord(record, fieldsToEncrypt = []) {
  if (!record || typeof record !== "object") return record;
  const copy = { ...record };
  for (const field of fieldsToEncrypt) {
    if (copy[field] !== undefined && copy[field] !== null) {
      copy[field] = encryptValue(copy[field]);
    }
  }
  return copy;
}

/**
 * Helper to decrypt designated fields of a record object after fetching from Google Sheets
 */
export function decryptRecord(record, fieldsToDecrypt = []) {
  if (!record || typeof record !== "object") return record;
  const copy = { ...record };
  for (const field of fieldsToDecrypt) {
    if (copy[field] !== undefined && copy[field] !== null) {
      copy[field] = decryptValue(copy[field]);
    }
  }
  return copy;
}
