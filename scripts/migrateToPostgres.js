/**
 * Migration & Seeding Utility: Local JSON / Legacy Data -> Neon PostgreSQL
 *
 * Applies db/schema.sql and safely upserts all existing records into Neon PostgreSQL
 * with duplicate checks, referential integrity, and verification totals.
 *
 * Usage:
 *   npm run migrate
 */

import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { isDatabaseConfigured, ensureSchema, query } from "../src/lib/db.js";
import { hashPassword, isPasswordHashed } from "../src/lib/security.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

async function loadEnvLocal() {
  try {
    const envPath = path.join(rootDir, ".env.local");
    const content = await fs.readFile(envPath, "utf8");
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  } catch {
    // .env.local optional if variables are provided by shell/host
  }
}

async function runMigration() {
  await loadEnvLocal();

  console.log("==================================================================");
  console.log("STUDENT MANAGEMENT SYSTEM — NEON POSTGRESQL MIGRATION");
  console.log("==================================================================");

  const dataPath = path.join(rootDir, "data", "school_database.json");
  const rawData = await fs.readFile(dataPath, "utf8");
  const sourceDb = JSON.parse(rawData);

  console.log("\nSource Dataset Summary:");
  console.log(`  - Academic Sessions   : ${sourceDb.academicSessions?.length || 0}`);
  console.log(`  - Classes             : ${sourceDb.classes?.length || 0}`);
  console.log(`  - Examinations        : ${sourceDb.examinations?.length || 0}`);
  console.log(`  - Exam Schedules      : ${sourceDb.examinationSchedule?.length || 0}`);
  console.log(`  - Fee Structures      : ${sourceDb.feeStructure?.length || 0}`);
  console.log(`  - Students            : ${sourceDb.students?.length || 0}`);
  console.log(`  - Marks Records       : ${sourceDb.marks?.length || 0}`);
  console.log(`  - Fee Payments        : ${sourceDb.feePayments?.length || 0}`);
  console.log(`  - Users (RBAC)        : ${sourceDb.users?.length || 0}`);

  const seenAdmissionNumbers = new Set();
  const seenReceiptNumbers = new Set();
  let totalPaymentsAmount = 0;

  for (const s of sourceDb.students || []) {
    if (!s.admissionNumber) throw new Error("Found student missing admissionNumber");
    if (seenAdmissionNumbers.has(s.admissionNumber)) {
      throw new Error(`Duplicate admissionNumber in source data: ${s.admissionNumber}`);
    }
    seenAdmissionNumbers.add(s.admissionNumber);
  }

  for (const p of sourceDb.feePayments || []) {
    if (p.receiptNumber) seenReceiptNumbers.add(p.receiptNumber);
    totalPaymentsAmount += Number(p.amountPaid || 0);
  }

  console.log(`\nValidation Passed:`);
  console.log(`  - Unique Students     : ${seenAdmissionNumbers.size}`);
  console.log(`  - Unique Receipts     : ${seenReceiptNumbers.size}`);
  console.log(`  - Total Payments Val  : ₹${totalPaymentsAmount.toLocaleString("en-IN")}`);

  if (!isDatabaseConfigured()) {
    console.log("\n[INFO] DATABASE_URL is not set yet. Skipping remote Neon push.");
    console.log("Set DATABASE_URL in .env.local and run `npm run migrate` again to import into Neon PostgreSQL.");
    return;
  }

  console.log("\nConnecting to Neon PostgreSQL and applying db/schema.sql...");
  await ensureSchema();

  // 1. Academic Sessions
  for (const s of sourceDb.academicSessions || []) {
    await query(
      `INSERT INTO academic_sessions (id, name, start_date, end_date, is_active)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date, is_active = EXCLUDED.is_active`,
      [s.id || s.name, s.name, s.startDate, s.endDate, Boolean(s.isActive)]
    );
  }

  // 2. Classes
  for (const c of sourceDb.classes || []) {
    await query(
      `INSERT INTO classes (id, name, level, sections)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (name) DO UPDATE SET level = EXCLUDED.level, sections = EXCLUDED.sections`,
      [c.id || `cls-${Date.now()}`, c.name, c.level || "Primary", c.sections || ["A"]]
    );
  }

  // 3. Subjects
  for (const group of sourceDb.subjects || []) {
    for (const subName of group.subjects || []) {
      await query(
        `INSERT INTO subjects (class_name, subject_name) VALUES ($1, $2) ON CONFLICT (class_name, subject_name) DO NOTHING`,
        [group.className, subName]
      );
    }
  }

  // 4. Examinations
  for (const e of sourceDb.examinations || []) {
    await query(
      `INSERT INTO examinations (id, name, term, weightage)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (name) DO UPDATE SET term = EXCLUDED.term, weightage = EXCLUDED.weightage`,
      [e.id || `exam-${Date.now()}`, e.name, e.term || "Term 1", Number(e.weightage) || 100]
    );
  }

  // 5. Examination Schedules
  for (const item of sourceDb.examinationSchedule || []) {
    await query(
      `INSERT INTO examination_schedule
         (id, examination_name, academic_session, class_name, subject, exam_date, start_time, end_time, room_number, max_marks, pass_marks)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (id) DO NOTHING`,
      [
        item.id || `sch-${Date.now()}`,
        item.examinationName,
        item.academicSession,
        item.className,
        item.subject,
        item.examDate,
        item.startTime || "09:00 AM",
        item.endTime || "12:00 PM",
        item.roomNumber || "",
        Number(item.maxMarks) || 100,
        Number(item.passMarks) || 33,
      ]
    );
  }

  // 6. Fee Structures
  for (const fsItem of sourceDb.feeStructure || []) {
    await query(
      `INSERT INTO fee_structures (id, academic_session, class_name, category, amount, frequency)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (academic_session, class_name, category)
       DO UPDATE SET amount = EXCLUDED.amount, frequency = EXCLUDED.frequency`,
      [
        fsItem.id || `fs-${Date.now()}`,
        fsItem.academicSession,
        fsItem.className,
        fsItem.category,
        Number(fsItem.amount) || 0,
        fsItem.frequency || "Annual",
      ]
    );
  }

  // 7. Students & Enrollments
  for (const st of sourceDb.students || []) {
    await query(
      `INSERT INTO students (
         admission_number, student_name, first_name, middle_name, last_name,
         date_of_birth, gender, blood_group, student_photo, contact_number, email,
         residential_address, academic_session, class_name, section, roll_number,
         admission_date, status, father_name, father_photo, father_occupation,
         mother_name, mother_photo, mother_occupation, guardian_name, guardian_relation,
         parent_contact, parent_email, emergency_contact
       ) VALUES (
         $1, $2, $3, $4, $5,
         $6, $7, $8, $9, $10, $11,
         $12, $13, $14, $15, $16,
         $17, $18, $19, $20, $21,
         $22, $23, $24, $25, $26,
         $27, $28, $29
       ) ON CONFLICT (admission_number) DO NOTHING`,
      [
        st.admissionNumber,
        st.studentName,
        st.firstName || "",
        st.middleName || "",
        st.lastName || "",
        st.dateOfBirth,
        st.gender,
        st.bloodGroup || "",
        st.studentPhoto || "",
        st.contactNumber || "",
        st.email || "",
        st.residentialAddress,
        st.academicSession,
        st.className,
        st.section,
        st.rollNumber,
        st.admissionDate,
        st.status || "Active",
        st.fatherName,
        st.fatherPhoto || "",
        st.fatherOccupation || "",
        st.motherName,
        st.motherPhoto || "",
        st.motherOccupation || "",
        st.guardianName || "",
        st.guardianRelation || "",
        st.parentContact,
        st.parentEmail || "",
        st.emergencyContact || "",
      ]
    );

    await query(
      `INSERT INTO student_enrollments (admission_number, academic_session, class_name, section, roll_number, status)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (admission_number, academic_session) DO NOTHING`,
      [st.admissionNumber, st.academicSession, st.className, st.section, st.rollNumber, st.status || "Active"]
    );
  }

  // 8. Marks
  for (const m of sourceDb.marks || []) {
    if (!seenAdmissionNumbers.has(m.admissionNumber)) continue;
    await query(
      `INSERT INTO marks (
         id, admission_number, academic_session, examination_name, class_name, section,
         subject, max_marks, pass_marks, marks_obtained, grace_marks, is_grace, is_absent, grade, remarks
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       ON CONFLICT (admission_number, academic_session, examination_name, subject) DO NOTHING`,
      [
        m.id || `mrk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        m.admissionNumber,
        m.academicSession,
        m.examinationName,
        m.className,
        m.section,
        m.subject,
        Number(m.maxMarks) || 100,
        Number(m.passMarks) || 33,
        Number(m.marksObtained) || 0,
        Number(m.graceMarks) || 0,
        Boolean(m.isGrace),
        Boolean(m.isAbsent),
        m.grade || "",
        m.remarks || "",
      ]
    );
  }

  // 9. Fee Payments
  for (const p of sourceDb.feePayments || []) {
    if (!seenAdmissionNumbers.has(p.admissionNumber)) continue;
    if (Number(p.amountPaid) <= 0) continue;
    await query(
      `INSERT INTO fee_payments (
         receipt_number, admission_number, student_name, academic_session, class_name,
         fee_category, amount_paid, discount_amount, discount_reason, payment_mode,
         payment_date, transaction_ref, received_by, remarks
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       ON CONFLICT (receipt_number) DO NOTHING`,
      [
        p.receiptNumber,
        p.admissionNumber,
        p.studentName,
        p.academicSession,
        p.className,
        p.feeCategory,
        Number(p.amountPaid),
        Number(p.discountAmount) || 0,
        p.discountReason || "",
        p.paymentMode || "Cash",
        p.paymentDate || new Date().toISOString().split("T")[0],
        p.transactionRef || "",
        p.receivedBy || "Staff",
        p.remarks || "",
      ]
    );
  }

  // 10. Users & Settings
  for (const u of sourceDb.users || []) {
    const hashed = isPasswordHashed(u.password) ? u.password : hashPassword(u.password || "password123");
    await query(
      `INSERT INTO users (id, name, username, email, password, role, permissions, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO NOTHING`,
      [
        u.id,
        u.name,
        (u.username || u.email).toLowerCase().trim(),
        (u.email || "").toLowerCase().trim(),
        hashed,
        u.role || "Staff",
        u.permissions || [],
        u.status || "Active",
      ]
    );
  }

  if (sourceDb.settings) {
    await query(
      `INSERT INTO school_settings (id, data) VALUES ('school_config', $1::jsonb)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [JSON.stringify(sourceDb.settings)]
    );
  }

  console.log("Migration to Neon PostgreSQL completed successfully!");
}

runMigration().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
