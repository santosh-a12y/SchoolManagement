import fs from "fs/promises";
import path from "path";
import appConfig from "../config/appConfig.js";
import { generateReceiptNumber, parseBoolean } from "../lib/utils.js";
import { calculateGrade } from "../lib/formatters.js";
import { DEFAULT_USERS } from "../lib/permissions.js";
import { hashPassword, verifyPassword, isPasswordHashed } from "../lib/security.js";
import { isDatabaseConfigured, query, withTransaction, getDatabaseStatus } from "../lib/db.js";
import { getSupabaseStorageStatus } from "../lib/supabaseStorage.js";

const DATA_FILE_PATH = path.join(process.cwd(), "data", "school_database.json");
let neonSeedPromise = null;

/**
 * Initial Seed Data for School Management System
 */
function getInitialDatabase() {
  const defaultSession = appConfig.defaultSession || "2026-27";

  return {
    settings: {
      ...appConfig.school,
      activeSession: defaultSession,
      updatedAt: new Date().toISOString(),
    },
    academicSessions: [
      { id: "2026-27", name: "2026-27", startDate: "2026-04-01", endDate: "2027-03-31", isActive: true },
      { id: "2025-26", name: "2025-26", startDate: "2025-04-01", endDate: "2026-03-31", isActive: false },
      { id: "2024-25", name: "2024-25", startDate: "2024-04-01", endDate: "2025-03-31", isActive: false },
    ],
    classes: [
      { id: "cls-1", name: "Class 1", level: "Primary", sections: ["A", "B"] },
      { id: "cls-2", name: "Class 2", level: "Primary", sections: ["A", "B"] },
      { id: "cls-3", name: "Class 3", level: "Primary", sections: ["A", "B"] },
      { id: "cls-4", name: "Class 4", level: "Primary", sections: ["A", "B"] },
      { id: "cls-5", name: "Class 5", level: "Primary", sections: ["A", "B", "C"] },
      { id: "cls-6", name: "Class 6", level: "Middle", sections: ["A", "B"] },
      { id: "cls-7", name: "Class 7", level: "Middle", sections: ["A", "B"] },
      { id: "cls-8", name: "Class 8", level: "Middle", sections: ["A", "B"] },
      { id: "cls-9", name: "Class 9", level: "Secondary", sections: ["A", "B"] },
      { id: "cls-10", name: "Class 10", level: "Secondary", sections: ["A", "B"] },
    ],
    subjects: [
      { className: "Class 5", subjects: ["English", "Mathematics", "General Science", "Social Studies", "Hindi", "Computer"] },
      { className: "Class 10", subjects: ["English Language", "Mathematics", "Science", "Social Science", "Hindi Course-A", "Information Tech"] },
    ],
    examinations: [
      { id: "test_01", name: "Test-01", term: "Term 1", weightage: 20 },
      { id: "test_02", name: "Test-02", term: "Term 1", weightage: 20 },
      { id: "annual_exam", name: "Annual Exam", term: "Final", weightage: 60 },
    ],
    examinationSchedule: [
      {
        id: "sch-1",
        examinationName: "Annual Exam",
        academicSession: defaultSession,
        className: "Class 5",
        subject: "English",
        examDate: "2027-03-01",
        startTime: "09:00 AM",
        endTime: "12:00 PM",
        roomNumber: "Hall-A",
        maxMarks: 100,
        passMarks: 33,
      },
      {
        id: "sch-2",
        examinationName: "Annual Exam",
        academicSession: defaultSession,
        className: "Class 5",
        subject: "Mathematics",
        examDate: "2027-03-03",
        startTime: "09:00 AM",
        endTime: "12:00 PM",
        roomNumber: "Hall-A",
        maxMarks: 100,
        passMarks: 33,
      },
      {
        id: "sch-3",
        examinationName: "Annual Exam",
        academicSession: defaultSession,
        className: "Class 5",
        subject: "General Science",
        examDate: "2027-03-05",
        startTime: "09:00 AM",
        endTime: "12:00 PM",
        roomNumber: "Hall-A",
        maxMarks: 100,
        passMarks: 33,
      },
      {
        id: "sch-4",
        examinationName: "Annual Exam",
        academicSession: defaultSession,
        className: "Class 5",
        subject: "Social Studies",
        examDate: "2027-03-08",
        startTime: "09:00 AM",
        endTime: "12:00 PM",
        roomNumber: "Hall-A",
        maxMarks: 100,
        passMarks: 33,
      },
      {
        id: "sch-5",
        examinationName: "Annual Exam",
        academicSession: defaultSession,
        className: "Class 5",
        subject: "Hindi",
        examDate: "2027-03-10",
        startTime: "09:00 AM",
        endTime: "12:00 PM",
        roomNumber: "Hall-A",
        maxMarks: 100,
        passMarks: 33,
      },
    ],
    feeStructure: [
      { id: "fs-1", academicSession: defaultSession, className: "Class 5", category: "Admission Fee", amount: 10000, frequency: "One-time" },
      { id: "fs-2", academicSession: defaultSession, className: "Class 5", category: "Tuition Fee", amount: 24000, frequency: "Annual" },
      { id: "fs-3", academicSession: defaultSession, className: "Class 5", category: "Examination Fee", amount: 3000, frequency: "Annual" },
      { id: "fs-4", academicSession: defaultSession, className: "Class 5", category: "Transport Fee", amount: 12000, frequency: "Annual" },
      { id: "fs-5", academicSession: defaultSession, className: "Class 10", category: "Admission Fee", amount: 12000, frequency: "One-time" },
      { id: "fs-6", academicSession: defaultSession, className: "Class 10", category: "Tuition Fee", amount: 32000, frequency: "Annual" },
      { id: "fs-7", academicSession: defaultSession, className: "Class 10", category: "Examination Fee", amount: 4500, frequency: "Annual" },
      { id: "fs-8", academicSession: defaultSession, className: "Class 10", category: "Transport Fee", amount: 15000, frequency: "Annual" },
    ],
    students: [],
    marks: [],
    feePayments: [],
    auditLog: [],
    users: DEFAULT_USERS,
  };
}

/**
 * Local JSON fallback helpers (used only when DATABASE_URL is not configured)
 */
async function readLocalDatabase() {
  try {
    const data = await fs.readFile(DATA_FILE_PATH, "utf8");
    const parsed = JSON.parse(data);
    if (!parsed.academicSessions || parsed.academicSessions.length === 0) {
      return getInitialDatabase();
    }
    return parsed;
  } catch (error) {
    if (error.code === "ENOENT") {
      const initialDb = getInitialDatabase();
      await writeLocalDatabase(initialDb);
      return initialDb;
    }
    throw error;
  }
}

async function writeLocalDatabase(data) {
  const dir = path.dirname(DATA_FILE_PATH);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(DATA_FILE_PATH, JSON.stringify(data, null, 2), "utf8");
}

/**
 * Seed baseline Neon PostgreSQL tables idempotently if empty on first boot
 */
async function ensureNeonSeeded() {
  if (!isDatabaseConfigured()) return;
  if (neonSeedPromise) return neonSeedPromise;

  neonSeedPromise = (async () => {
    const seed = getInitialDatabase();

    const sessCheck = await query("SELECT COUNT(*)::int AS cnt FROM academic_sessions");
    if ((sessCheck[0]?.cnt || 0) === 0) {
      for (const s of seed.academicSessions) {
        await query(
          `INSERT INTO academic_sessions (id, name, start_date, end_date, is_active)
           VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING`,
          [s.id, s.name, s.startDate, s.endDate, Boolean(s.isActive)]
        );
      }
    }

    const clsCheck = await query("SELECT COUNT(*)::int AS cnt FROM classes");
    if ((clsCheck[0]?.cnt || 0) === 0) {
      for (const c of seed.classes) {
        await query(
          `INSERT INTO classes (id, name, level, sections)
           VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING`,
          [c.id, c.name, c.level, c.sections]
        );
      }
    }

    const subCheck = await query("SELECT COUNT(*)::int AS cnt FROM subjects");
    if ((subCheck[0]?.cnt || 0) === 0) {
      for (const group of seed.subjects) {
        for (const subName of group.subjects) {
          await query(
            `INSERT INTO subjects (class_name, subject_name)
             VALUES ($1, $2) ON CONFLICT (class_name, subject_name) DO NOTHING`,
            [group.className, subName]
          );
        }
      }
    }

    const examCheck = await query("SELECT COUNT(*)::int AS cnt FROM examinations");
    if ((examCheck[0]?.cnt || 0) === 0) {
      for (const e of seed.examinations) {
        await query(
          `INSERT INTO examinations (id, name, term, weightage)
           VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING`,
          [e.id, e.name, e.term, Number(e.weightage) || 100]
        );
      }
    }

    const schedCheck = await query("SELECT COUNT(*)::int AS cnt FROM examination_schedule");
    if ((schedCheck[0]?.cnt || 0) === 0) {
      for (const item of seed.examinationSchedule) {
        await query(
          `INSERT INTO examination_schedule
             (id, examination_name, academic_session, class_name, subject, exam_date, start_time, end_time, room_number, max_marks, pass_marks)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
           ON CONFLICT (id) DO NOTHING`,
          [
            item.id,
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
    }

    const feeCheck = await query("SELECT COUNT(*)::int AS cnt FROM fee_structures");
    if ((feeCheck[0]?.cnt || 0) === 0) {
      for (const fsItem of seed.feeStructure) {
        await query(
          `INSERT INTO fee_structures (id, academic_session, class_name, category, amount, frequency)
           VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING`,
          [
            fsItem.id,
            fsItem.academicSession,
            fsItem.className,
            fsItem.category,
            Number(fsItem.amount) || 0,
            fsItem.frequency || "Annual",
          ]
        );
      }
    }

    const usersCheck = await query("SELECT COUNT(*)::int AS cnt FROM users");
    if ((usersCheck[0]?.cnt || 0) === 0) {
      for (const u of seed.users) {
        const hashed = isPasswordHashed(u.password) ? u.password : hashPassword(u.password || "password123");
        await query(
          `INSERT INTO users (id, name, username, email, password, role, permissions, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (id) DO NOTHING`,
          [
            u.id,
            u.name,
            u.username.toLowerCase().trim(),
            u.email.toLowerCase().trim(),
            hashed,
            u.role,
            u.permissions || [],
            u.status || "Active",
          ]
        );
      }
    }

    const settingsCheck = await query("SELECT id FROM school_settings WHERE id = 'school_config'");
    if (settingsCheck.length === 0) {
      await query(
        `INSERT INTO school_settings (id, data) VALUES ('school_config', $1::jsonb) ON CONFLICT (id) DO NOTHING`,
        [JSON.stringify(seed.settings)]
      );
    }
  })().catch((err) => {
    neonSeedPromise = null;
    throw err;
  });

  return neonSeedPromise;
}

/**
 * Row mappers (PostgreSQL snake_case -> Application camelCase)
 */
function mapStudentRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    admissionNumber: r.admission_number,
    studentName: r.student_name,
    firstName: r.first_name || "",
    middleName: r.middle_name || "",
    lastName: r.last_name || "",
    dateOfBirth: r.date_of_birth,
    gender: r.gender,
    bloodGroup: r.blood_group || "",
    studentPhoto: r.student_photo || "",
    contactNumber: r.contact_number || "",
    email: r.email || "",
    residentialAddress: r.residential_address,
    city: r.city || "",
    state: r.state || "",
    postalCode: r.postal_code || "",
    academicSession: r.academic_session,
    className: r.class_name,
    section: r.section,
    rollNumber: r.roll_number,
    admissionDate: r.admission_date,
    status: r.status || "Active",
    fatherName: r.father_name,
    fatherPhoto: r.father_photo || "",
    fatherOccupation: r.father_occupation || "",
    fatherPhone: r.father_phone || "",
    motherName: r.mother_name,
    motherPhoto: r.mother_photo || "",
    motherOccupation: r.mother_occupation || "",
    motherPhone: r.mother_phone || "",
    guardianName: r.guardian_name || "",
    guardianPhone: r.guardian_phone || "",
    guardianRelation: r.guardian_relation || "",
    parentContact: r.parent_contact,
    parentEmail: r.parent_email || "",
    emergencyContact: r.emergency_contact || "",
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapSessionRow(r) {
  return {
    id: r.id,
    name: r.name,
    startDate: r.start_date,
    endDate: r.end_date,
    isActive: Boolean(r.is_active),
    createdAt: r.created_at,
  };
}

function mapClassRow(r) {
  return {
    id: r.id,
    name: r.name,
    level: r.level,
    sections: Array.isArray(r.sections) ? r.sections : [],
    createdAt: r.created_at,
  };
}

function mapExamRow(r) {
  return {
    id: r.id,
    name: r.name,
    term: r.term,
    weightage: Number(r.weightage) || 100,
    status: r.status || "Scheduled",
    createdAt: r.created_at,
  };
}

function mapScheduleRow(r) {
  return {
    id: r.id,
    examinationName: r.examination_name,
    academicSession: r.academic_session,
    className: r.class_name,
    subject: r.subject,
    examDate: r.exam_date,
    startTime: r.start_time,
    endTime: r.end_time,
    roomNumber: r.room_number || "",
    maxMarks: Number(r.max_marks) || 100,
    passMarks: Number(r.pass_marks) || 33,
  };
}

function mapMarkRow(r) {
  const isAbsent = parseBoolean(r.is_absent);
  const graceMarks = Number(r.grace_marks) || 0;
  const isGrace = parseBoolean(r.is_grace) || graceMarks > 0;
  return {
    id: r.id,
    admissionNumber: r.admission_number,
    academicSession: r.academic_session,
    examinationName: r.examination_name,
    className: r.class_name,
    section: r.section,
    subject: r.subject,
    maxMarks: Number(r.max_marks) || 100,
    passMarks: Number(r.pass_marks) || 33,
    marksObtained: isAbsent ? 0 : Number(r.marks_obtained) || 0,
    graceMarks,
    isGrace,
    isAbsent,
    grade: r.grade || "",
    remarks: r.remarks || "",
    recordedAt: r.recorded_at,
  };
}

function mapFeeStructureRow(r) {
  return {
    id: r.id,
    academicSession: r.academic_session,
    className: r.class_name,
    category: r.category,
    amount: Number(r.amount) || 0,
    frequency: r.frequency,
    dueDate: r.due_date || "",
    description: r.description || "",
    status: r.status || "Active",
  };
}

function mapFeePaymentRow(r) {
  return {
    id: r.id,
    receiptNumber: r.receipt_number,
    admissionNumber: r.admission_number,
    studentName: r.student_name,
    academicSession: r.academic_session,
    className: r.class_name,
    feeCategory: r.fee_category,
    amountPaid: Number(r.amount_paid) || 0,
    discountAmount: Number(r.discount_amount) || 0,
    discountReason: r.discount_reason || "",
    paymentMode: r.payment_mode,
    paymentDate: r.payment_date,
    transactionRef: r.transaction_ref || "",
    receivedBy: r.received_by,
    remarks: r.remarks || "",
    createdAt: r.created_at,
  };
}

function mapUserRow(r) {
  return {
    id: r.id,
    name: r.name,
    username: r.username,
    email: r.email,
    password: r.password,
    role: r.role,
    permissions: Array.isArray(r.permissions) ? r.permissions : [],
    status: r.status || "Active",
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/**
 * Server-Side Unified Storage Service
 * Primary Database: Neon PostgreSQL (@neondatabase/serverless)
 * Media/Document Storage: Supabase Storage (@supabase/supabase-js)
 */
export const storageService = {
  /**
   * Get Storage & Database Connection Status
   */
  async getConnectionStatus() {
    const dbStatus = getDatabaseStatus();
    const storageStatus = getSupabaseStorageStatus();

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const [schoolSettings, stuRes, payRes, sessRes, mrkRes] = await Promise.all([
        this.getSettings(),
        query("SELECT COUNT(*)::int AS cnt FROM students"),
        query("SELECT COUNT(*)::int AS cnt FROM fee_payments"),
        query("SELECT COUNT(*)::int AS cnt FROM academic_sessions"),
        query("SELECT COUNT(*)::int AS cnt FROM marks"),
      ]);

      return {
        ...dbStatus,
        storage: storageStatus,
        activeSession: schoolSettings.activeSession || appConfig.defaultSession,
        school: schoolSettings,
        stats: {
          studentsCount: stuRes[0]?.cnt || 0,
          paymentsCount: payRes[0]?.cnt || 0,
          sessionsCount: sessRes[0]?.cnt || 0,
          marksCount: mrkRes[0]?.cnt || 0,
        },
      };
    }

    const db = await readLocalDatabase();
    const schoolSettings = await this.getSettings();

    return {
      ...dbStatus,
      storage: storageStatus,
      activeSession: schoolSettings.activeSession || db.settings?.activeSession || appConfig.defaultSession,
      school: schoolSettings,
      stats: {
        studentsCount: db.students.length,
        paymentsCount: db.feePayments.length,
        sessionsCount: db.academicSessions.length,
        marksCount: db.marks.length,
      },
    };
  },

  /**
   * Students Module
   */
  async getStudents(filters = {}) {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const conditions = [];
      const params = [];

      const session = filters.session || filters.academicSession;
      if (session) {
        params.push(session);
        conditions.push(`academic_session = $${params.length}`);
      }
      if (filters.className) {
        params.push(filters.className);
        conditions.push(`class_name = $${params.length}`);
      }
      if (filters.section) {
        params.push(filters.section);
        conditions.push(`UPPER(section) = UPPER($${params.length})`);
      }
      if (filters.status) {
        params.push(filters.status);
        conditions.push(`status = $${params.length}`);
      }
      if (filters.search) {
        params.push(`%${filters.search.trim()}%`);
        const idx = params.length;
        conditions.push(
          `(admission_number ILIKE $${idx} OR student_name ILIKE $${idx} OR parent_contact ILIKE $${idx} OR roll_number ILIKE $${idx})`
        );
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      let sqlText = `SELECT * FROM students ${whereClause} ORDER BY created_at ASC`;

      if (filters.limit && Number(filters.limit) > 0) {
        params.push(Number(filters.limit));
        sqlText += ` LIMIT $${params.length}`;
      }
      if (filters.offset !== undefined && Number(filters.offset) >= 0) {
        params.push(Number(filters.offset));
        sqlText += ` OFFSET $${params.length}`;
      }

      const rows = await query(sqlText, params);
      return rows.map(mapStudentRow);
    }

    const db = await readLocalDatabase();
    return this._filterStudents(db.students, filters);
  },

  _filterStudents(students, filters) {
    let result = [...students];
    const session = filters.session || filters.academicSession;
    if (session) {
      result = result.filter((s) => s.academicSession === session);
    }
    if (filters.className) {
      result = result.filter((s) => s.className === filters.className);
    }
    if (filters.section) {
      result = result.filter((s) => s.section?.toUpperCase() === filters.section?.toUpperCase());
    }
    if (filters.status) {
      result = result.filter((s) => s.status === filters.status);
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      result = result.filter(
        (s) =>
          s.admissionNumber?.toLowerCase().includes(q) ||
          s.studentName?.toLowerCase().includes(q) ||
          s.parentContact?.toLowerCase().includes(q) ||
          s.rollNumber?.toLowerCase().includes(q)
      );
    }
    if (filters.offset && Number(filters.offset) > 0) {
      result = result.slice(Number(filters.offset));
    }
    if (filters.limit && Number(filters.limit) > 0) {
      result = result.slice(0, Number(filters.limit));
    }
    return result;
  },

  async getStudentByAdmissionNumber(admissionNumber) {
    if (!admissionNumber) return null;
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const rows = await query(
        "SELECT * FROM students WHERE TRIM(admission_number) = TRIM($1) LIMIT 1",
        [admissionNumber]
      );
      return rows[0] ? mapStudentRow(rows[0]) : null;
    }

    const students = await this.getStudents();
    return students.find((s) => s.admissionNumber?.trim() === admissionNumber.trim()) || null;
  },

  async createStudent(studentData) {
    const existing = await this.getStudentByAdmissionNumber(studentData.admissionNumber);
    if (existing) {
      throw new Error(`Student with Admission Number ${studentData.admissionNumber} already exists.`);
    }

    const nowIso = new Date().toISOString();
    const record = {
      ...studentData,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const inserted = await withTransaction(async (client) => {
        const res = await client.query(
          `INSERT INTO students (
             admission_number, student_name, first_name, middle_name, last_name,
             date_of_birth, gender, blood_group, student_photo, contact_number, email,
             residential_address, city, state, postal_code, academic_session, class_name,
             section, roll_number, admission_date, status, father_name, father_photo,
             father_occupation, father_phone, mother_name, mother_photo, mother_occupation,
             mother_phone, guardian_name, guardian_phone, guardian_relation, parent_contact,
             parent_email, emergency_contact
           ) VALUES (
             $1, $2, $3, $4, $5,
             $6, $7, $8, $9, $10, $11,
             $12, $13, $14, $15, $16, $17,
             $18, $19, $20, $21, $22, $23,
             $24, $25, $26, $27, $28,
             $29, $30, $31, $32, $33,
             $34, $35
           ) RETURNING *`,
          [
            record.admissionNumber.trim(),
            record.studentName,
            record.firstName || "",
            record.middleName || "",
            record.lastName || "",
            record.dateOfBirth,
            record.gender,
            record.bloodGroup || "",
            record.studentPhoto || "",
            record.contactNumber || "",
            record.email || "",
            record.residentialAddress,
            record.city || "",
            record.state || "",
            record.postalCode || "",
            record.academicSession,
            record.className,
            record.section,
            record.rollNumber,
            record.admissionDate,
            record.status || "Active",
            record.fatherName,
            record.fatherPhoto || "",
            record.fatherOccupation || "",
            record.fatherPhone || "",
            record.motherName,
            record.motherPhoto || "",
            record.motherOccupation || "",
            record.motherPhone || "",
            record.guardianName || "",
            record.guardianPhone || "",
            record.guardianRelation || "",
            record.parentContact,
            record.parentEmail || "",
            record.emergencyContact || "",
          ]
        );

        await client.query(
          `INSERT INTO student_enrollments (
             admission_number, academic_session, class_name, section, roll_number, status
           ) VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (admission_number, academic_session)
           DO UPDATE SET class_name = EXCLUDED.class_name, section = EXCLUDED.section,
                         roll_number = EXCLUDED.roll_number, status = EXCLUDED.status, updated_at = NOW()`,
          [
            record.admissionNumber.trim(),
            record.academicSession,
            record.className,
            record.section,
            record.rollNumber,
            record.status || "Active",
          ]
        );

        await client.query(
          `INSERT INTO audit_log (id, action, entity, entity_id, details, performed_by)
           VALUES ($1, 'CREATE_STUDENT', 'Student', $2, $3, 'Staff')`,
          [
            `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            record.admissionNumber,
            `Admitted student ${record.studentName} in ${record.className}-${record.section}`,
          ]
        );

        return res.rows[0];
      });

      return mapStudentRow(inserted);
    }

    const db = await readLocalDatabase();
    db.students.push(record);
    db.auditLog.push({
      id: `aud-${Date.now()}`,
      action: "CREATE_STUDENT",
      entity: "Student",
      entityId: record.admissionNumber,
      details: `Admitted student ${record.studentName} in ${record.className}-${record.section}`,
      performedBy: "Staff",
      timestamp: nowIso,
    });
    await writeLocalDatabase(db);

    return record;
  },

  async updateStudent(admissionNumber, updatedFields) {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const existing = await this.getStudentByAdmissionNumber(admissionNumber);
      if (!existing) {
        throw new Error(`Student ${admissionNumber} not found.`);
      }

      const merged = { ...existing, ...updatedFields };
      const updatedRow = await withTransaction(async (client) => {
        const res = await client.query(
          `UPDATE students SET
             student_name = $2, first_name = $3, middle_name = $4, last_name = $5,
             date_of_birth = $6, gender = $7, blood_group = $8, student_photo = $9,
             contact_number = $10, email = $11, residential_address = $12, city = $13,
             state = $14, postal_code = $15, academic_session = $16, class_name = $17,
             section = $18, roll_number = $19, admission_date = $20, status = $21,
             father_name = $22, father_photo = $23, father_occupation = $24, father_phone = $25,
             mother_name = $26, mother_photo = $27, mother_occupation = $28, mother_phone = $29,
             guardian_name = $30, guardian_phone = $31, guardian_relation = $32,
             parent_contact = $33, parent_email = $34, emergency_contact = $35,
             updated_at = NOW()
           WHERE admission_number = $1
           RETURNING *`,
          [
            admissionNumber,
            merged.studentName,
            merged.firstName || "",
            merged.middleName || "",
            merged.lastName || "",
            merged.dateOfBirth,
            merged.gender,
            merged.bloodGroup || "",
            merged.studentPhoto || "",
            merged.contactNumber || "",
            merged.email || "",
            merged.residentialAddress,
            merged.city || "",
            merged.state || "",
            merged.postalCode || "",
            merged.academicSession,
            merged.className,
            merged.section,
            merged.rollNumber,
            merged.admissionDate,
            merged.status || "Active",
            merged.fatherName,
            merged.fatherPhoto || "",
            merged.fatherOccupation || "",
            merged.fatherPhone || "",
            merged.motherName,
            merged.motherPhoto || "",
            merged.motherOccupation || "",
            merged.motherPhone || "",
            merged.guardianName || "",
            merged.guardianPhone || "",
            merged.guardianRelation || "",
            merged.parentContact,
            merged.parentEmail || "",
            merged.emergencyContact || "",
          ]
        );

        // Preserve historical session enrollment snapshot
        await client.query(
          `INSERT INTO student_enrollments (
             admission_number, academic_session, class_name, section, roll_number, status
           ) VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (admission_number, academic_session)
           DO UPDATE SET class_name = EXCLUDED.class_name, section = EXCLUDED.section,
                         roll_number = EXCLUDED.roll_number, status = EXCLUDED.status, updated_at = NOW()`,
          [
            admissionNumber,
            merged.academicSession,
            merged.className,
            merged.section,
            merged.rollNumber,
            merged.status || "Active",
          ]
        );

        await client.query(
          `INSERT INTO audit_log (id, action, entity, entity_id, details, performed_by)
           VALUES ($1, 'UPDATE_STUDENT', 'Student', $2, $3, 'Staff')`,
          [
            `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            admissionNumber,
            `Updated details for ${admissionNumber}`,
          ]
        );

        return res.rows[0];
      });

      return mapStudentRow(updatedRow);
    }

    const db = await readLocalDatabase();
    const idx = db.students.findIndex((s) => s.admissionNumber === admissionNumber);
    if (idx === -1) {
      throw new Error(`Student ${admissionNumber} not found.`);
    }

    db.students[idx] = {
      ...db.students[idx],
      ...updatedFields,
      updatedAt: new Date().toISOString(),
    };

    db.auditLog.push({
      id: `aud-${Date.now()}`,
      action: "UPDATE_STUDENT",
      entity: "Student",
      entityId: admissionNumber,
      details: `Updated details for ${admissionNumber}`,
      performedBy: "Staff",
      timestamp: new Date().toISOString(),
    });
    await writeLocalDatabase(db);

    return db.students[idx];
  },

  async deleteStudent(admissionNumber) {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const rows = await query(
        `UPDATE students SET status = 'Inactive', updated_at = NOW()
         WHERE admission_number = $1 RETURNING *`,
        [admissionNumber]
      );
      if (rows.length === 0) {
        throw new Error(`Student ${admissionNumber} not found.`);
      }
      await query(
        `INSERT INTO audit_log (id, action, entity, entity_id, details, performed_by)
         VALUES ($1, 'ARCHIVE_STUDENT', 'Student', $2, $3, 'Staff')`,
        [`aud-${Date.now()}`, admissionNumber, `Archived student ${admissionNumber}`]
      );
      return mapStudentRow(rows[0]);
    }

    const db = await readLocalDatabase();
    const idx = db.students.findIndex((s) => s.admissionNumber === admissionNumber);
    if (idx === -1) {
      throw new Error(`Student ${admissionNumber} not found.`);
    }

    db.students[idx].status = "Inactive";
    db.students[idx].updatedAt = new Date().toISOString();

    db.auditLog.push({
      id: `aud-${Date.now()}`,
      action: "ARCHIVE_STUDENT",
      entity: "Student",
      entityId: admissionNumber,
      details: `Archived student ${admissionNumber}`,
      performedBy: "Staff",
      timestamp: new Date().toISOString(),
    });
    await writeLocalDatabase(db);

    return db.students[idx];
  },

  /**
   * Academic Sessions Module
   */
  async getAcademicSessions() {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const rows = await query("SELECT * FROM academic_sessions ORDER BY name DESC");
      return rows.map(mapSessionRow);
    }

    const db = await readLocalDatabase();
    return db.academicSessions || [];
  },

  async createAcademicSession(sessionData) {
    const sessionId = sessionData.id || sessionData.name;
    const sessionName = sessionData.name || sessionData.id;

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const dup = await query(
        "SELECT id FROM academic_sessions WHERE id = $1 OR name = $2",
        [sessionId, sessionName]
      );
      if (dup.length > 0) {
        throw new Error(`Session ${sessionName} already exists`);
      }

      const created = await withTransaction(async (client) => {
        if (sessionData.isActive) {
          await client.query("UPDATE academic_sessions SET is_active = FALSE");
          await client.query(
            `UPDATE school_settings SET data = jsonb_set(data, '{activeSession}', to_jsonb($1::text)), updated_at = NOW() WHERE id = 'school_config'`,
            [sessionName]
          );
        }
        const res = await client.query(
          `INSERT INTO academic_sessions (id, name, start_date, end_date, is_active)
           VALUES ($1, $2, $3, $4, $5) RETURNING *`,
          [sessionId, sessionName, sessionData.startDate, sessionData.endDate, Boolean(sessionData.isActive)]
        );
        return res.rows[0];
      });
      return mapSessionRow(created);
    }

    const db = await readLocalDatabase();
    const existing = db.academicSessions.find((s) => s.id === sessionId || s.name === sessionName);
    if (existing) {
      throw new Error(`Session ${sessionName} already exists`);
    }

    const newSession = {
      id: sessionId,
      name: sessionName,
      startDate: sessionData.startDate,
      endDate: sessionData.endDate,
      isActive: Boolean(sessionData.isActive),
    };

    if (newSession.isActive) {
      db.academicSessions.forEach((s) => {
        s.isActive = false;
      });
      db.settings.activeSession = newSession.name;
    }

    db.academicSessions.push(newSession);
    await writeLocalDatabase(db);
    return newSession;
  },

  async setActiveSession(sessionId) {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const targetRows = await query(
        "SELECT * FROM academic_sessions WHERE id = $1 OR name = $1 LIMIT 1",
        [sessionId]
      );
      if (targetRows.length === 0) {
        throw new Error(`Session ${sessionId} not found`);
      }
      const target = targetRows[0];

      const updated = await withTransaction(async (client) => {
        await client.query("UPDATE academic_sessions SET is_active = FALSE");
        const res = await client.query(
          "UPDATE academic_sessions SET is_active = TRUE WHERE id = $1 RETURNING *",
          [target.id]
        );
        await client.query(
          `UPDATE school_settings SET data = jsonb_set(data, '{activeSession}', to_jsonb($1::text)), updated_at = NOW() WHERE id = 'school_config'`,
          [target.name]
        );
        return res.rows[0];
      });

      return mapSessionRow(updated);
    }

    const db = await readLocalDatabase();
    const session = db.academicSessions.find((s) => s.id === sessionId || s.name === sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    db.academicSessions.forEach((s) => {
      s.isActive = s.id === session.id || s.name === session.name;
    });

    db.settings.activeSession = session.name;
    await writeLocalDatabase(db);
    return session;
  },

  /**
   * Classes & Sections Module
   */
  async getClasses() {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const rows = await query("SELECT * FROM classes ORDER BY created_at ASC");
      return rows.map(mapClassRow);
    }

    const db = await readLocalDatabase();
    return db.classes || [];
  },

  async createClass(classData) {
    const cleanName = classData.name.trim();
    const sections =
      Array.isArray(classData.sections) && classData.sections.length > 0
        ? classData.sections.map((s) => String(s).trim().toUpperCase()).filter(Boolean)
        : ["A"];

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const existing = await query(
        "SELECT id FROM classes WHERE LOWER(name) = LOWER($1)",
        [cleanName]
      );
      if (existing.length > 0) {
        throw new Error(`Class ${cleanName} already exists`);
      }

      const id = `cls-${Date.now()}`;
      const rows = await query(
        `INSERT INTO classes (id, name, level, sections) VALUES ($1, $2, $3, $4) RETURNING *`,
        [id, cleanName, classData.level || "Primary", sections]
      );
      return mapClassRow(rows[0]);
    }

    const db = await readLocalDatabase();
    const existing = db.classes.find((c) => c.name?.toLowerCase() === cleanName.toLowerCase());
    if (existing) {
      throw new Error(`Class ${cleanName} already exists`);
    }

    const newClass = {
      id: `cls-${Date.now()}`,
      name: cleanName,
      level: classData.level || "Primary",
      sections,
    };

    db.classes.push(newClass);
    await writeLocalDatabase(db);
    return newClass;
  },

  async checkClassDependencies(nameOrId) {
    const classes = await this.getClasses();
    const targetClass = classes.find(
      (c) => c.id === nameOrId || c.name?.toLowerCase() === String(nameOrId).toLowerCase()
    );
    if (!targetClass) {
      throw new Error(`Class "${nameOrId}" not found`);
    }

    const className = targetClass.name;

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const [stuRes, schedRes, mrkRes, feeRes] = await Promise.all([
        query("SELECT COUNT(*)::int AS cnt FROM students WHERE LOWER(class_name) = LOWER($1)", [className]),
        query("SELECT COUNT(*)::int AS cnt FROM examination_schedule WHERE LOWER(class_name) = LOWER($1)", [className]),
        query("SELECT COUNT(*)::int AS cnt FROM marks WHERE LOWER(class_name) = LOWER($1)", [className]),
        query("SELECT COUNT(*)::int AS cnt FROM fee_structures WHERE LOWER(class_name) = LOWER($1)", [className]),
      ]);

      const studentsCount = stuRes[0]?.cnt || 0;
      const schedulesCount = schedRes[0]?.cnt || 0;
      const marksCount = mrkRes[0]?.cnt || 0;
      const feeCount = feeRes[0]?.cnt || 0;

      return {
        exists: true,
        classItem: targetClass,
        className,
        studentsCount,
        schedulesCount,
        marksCount,
        feeCount,
        hasDependencies: studentsCount > 0 || schedulesCount > 0 || marksCount > 0 || feeCount > 0,
      };
    }

    const db = await readLocalDatabase();
    const studentsCount = db.students.filter((s) => s.className?.toLowerCase() === className.toLowerCase()).length;
    const schedulesCount = db.examinationSchedule.filter((s) => s.className?.toLowerCase() === className.toLowerCase()).length;
    const marksCount = db.marks.filter((m) => m.className?.toLowerCase() === className.toLowerCase()).length;
    const feeCount = db.feeStructure.filter((f) => f.className?.toLowerCase() === className.toLowerCase()).length;

    return {
      exists: true,
      classItem: targetClass,
      className,
      studentsCount,
      schedulesCount,
      marksCount,
      feeCount,
      hasDependencies: studentsCount > 0 || schedulesCount > 0 || marksCount > 0 || feeCount > 0,
    };
  },

  async deleteClass(target, force = false) {
    const deps = await this.checkClassDependencies(target);
    const targetClass = deps.classItem;

    if (deps.hasDependencies && !force) {
      const details = [];
      if (deps.studentsCount > 0) details.push(`${deps.studentsCount} enrolled student(s)`);
      if (deps.schedulesCount > 0) details.push(`${deps.schedulesCount} timetable schedule(s)`);
      if (deps.marksCount > 0) details.push(`${deps.marksCount} mark record(s)`);
      if (deps.feeCount > 0) details.push(`${deps.feeCount} fee structure(s)`);
      const err = new Error(
        `Class "${targetClass.name}" has related data (${details.join(", ")}). Confirmation required to delete.`
      );
      err.requiresConfirmation = true;
      err.dependencies = deps;
      throw err;
    }

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      await withTransaction(async (client) => {
        if (force && deps.hasDependencies) {
          await client.query("DELETE FROM marks WHERE LOWER(class_name) = LOWER($1)", [targetClass.name]);
          await client.query("DELETE FROM fee_payments WHERE LOWER(class_name) = LOWER($1)", [targetClass.name]);
          await client.query("DELETE FROM student_enrollments WHERE LOWER(class_name) = LOWER($1)", [targetClass.name]);
          await client.query("DELETE FROM students WHERE LOWER(class_name) = LOWER($1)", [targetClass.name]);
          await client.query("DELETE FROM examination_schedule WHERE LOWER(class_name) = LOWER($1)", [targetClass.name]);
          await client.query("DELETE FROM fee_structures WHERE LOWER(class_name) = LOWER($1)", [targetClass.name]);
        }
        await client.query("DELETE FROM classes WHERE id = $1", [targetClass.id]);
      });

      return {
        success: true,
        deletedClass: targetClass.name,
        dependencies: deps,
      };
    }

    const db = await readLocalDatabase();
    if (force && deps.hasDependencies) {
      db.students = db.students.filter((s) => s.className !== targetClass.name);
      db.marks = db.marks.filter((m) => m.className !== targetClass.name);
      db.examinationSchedule = db.examinationSchedule.filter((s) => s.className !== targetClass.name);
      db.feeStructure = db.feeStructure.filter((f) => f.className !== targetClass.name);
    }

    db.classes = db.classes.filter((c) => c.id !== targetClass.id);
    await writeLocalDatabase(db);
    return {
      success: true,
      deletedClass: targetClass.name,
      dependencies: deps,
    };
  },

  async updateClassSections(target, newSections) {
    const validSections = Array.from(
      new Set(
        (Array.isArray(newSections) ? newSections : String(newSections).split(","))
          .map((s) => String(s).trim().toUpperCase())
          .filter(Boolean)
      )
    );
    if (validSections.length === 0) {
      throw new Error("A class must have at least one section.");
    }

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const rows = await query(
        `UPDATE classes SET sections = $2
         WHERE id = $1 OR LOWER(name) = LOWER($1)
         RETURNING *`,
        [target, validSections]
      );
      if (rows.length === 0) {
        throw new Error(`Class ${target} not found`);
      }
      return mapClassRow(rows[0]);
    }

    const db = await readLocalDatabase();
    const cls = db.classes.find((c) => c.id === target || c.name?.toLowerCase() === target?.toLowerCase());
    if (!cls) {
      throw new Error(`Class ${target} not found`);
    }

    cls.sections = validSections;
    await writeLocalDatabase(db);
    return cls;
  },

  async checkSectionDependencies(className, sectionName) {
    const cleanSection = String(sectionName).trim().toUpperCase();

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const [stuRes, mrkRes] = await Promise.all([
        query(
          "SELECT COUNT(*)::int AS cnt FROM students WHERE LOWER(class_name) = LOWER($1) AND UPPER(TRIM(section)) = $2",
          [className, cleanSection]
        ),
        query(
          "SELECT COUNT(*)::int AS cnt FROM marks WHERE LOWER(class_name) = LOWER($1) AND UPPER(TRIM(section)) = $2",
          [className, cleanSection]
        ),
      ]);
      const studentsCount = stuRes[0]?.cnt || 0;
      const marksCount = mrkRes[0]?.cnt || 0;
      return {
        className,
        section: cleanSection,
        studentsCount,
        marksCount,
        hasDependencies: studentsCount > 0 || marksCount > 0,
      };
    }

    const db = await readLocalDatabase();
    const studentsCount = db.students.filter(
      (s) => s.className === className && String(s.section).trim().toUpperCase() === cleanSection
    ).length;
    const marksCount = db.marks.filter(
      (m) => m.className === className && String(m.section).trim().toUpperCase() === cleanSection
    ).length;

    return {
      className,
      section: cleanSection,
      studentsCount,
      marksCount,
      hasDependencies: studentsCount > 0 || marksCount > 0,
    };
  },

  async getSubjects(className) {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const rows = await query(
        "SELECT subject_name FROM subjects WHERE LOWER(class_name) = LOWER($1) ORDER BY created_at ASC",
        [className]
      );
      if (rows.length > 0) return rows.map((r) => r.subject_name);
      return ["English", "Mathematics", "Science", "Social Studies", "Hindi"];
    }

    const db = await readLocalDatabase();
    const found = db.subjects?.find((s) => s.className === className);
    return found ? found.subjects : ["English", "Mathematics", "Science", "Social Studies", "Hindi"];
  },

  /**
   * Examinations Module
   */
  async getExaminations() {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const rows = await query("SELECT * FROM examinations ORDER BY created_at ASC");
      return rows.map(mapExamRow);
    }

    const db = await readLocalDatabase();
    return db.examinations || [];
  },

  async createExamination(examData) {
    const cleanName = examData.name.trim();
    const term = examData.term || "Term 1";
    const weightage = Number(examData.weightage) || 100;

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const dup = await query("SELECT id FROM examinations WHERE LOWER(name) = LOWER($1)", [cleanName]);
      if (dup.length > 0) {
        throw new Error(`Examination ${cleanName} already exists`);
      }

      const id = `exam-${Date.now()}`;
      const rows = await query(
        "INSERT INTO examinations (id, name, term, weightage) VALUES ($1, $2, $3, $4) RETURNING *",
        [id, cleanName, term, weightage]
      );
      return mapExamRow(rows[0]);
    }

    const db = await readLocalDatabase();
    const existing = db.examinations.find((e) => e.name?.toLowerCase() === cleanName.toLowerCase());
    if (existing) {
      throw new Error(`Examination ${cleanName} already exists`);
    }

    const newExam = {
      id: `exam-${Date.now()}`,
      name: cleanName,
      term,
      weightage,
    };

    db.examinations.push(newExam);
    await writeLocalDatabase(db);
    return newExam;
  },

  async checkExaminationDependencies(nameOrId) {
    const examinations = await this.getExaminations();
    const targetExam = examinations.find(
      (e) => e.id === nameOrId || e.name?.toLowerCase() === String(nameOrId).toLowerCase()
    );
    if (!targetExam) {
      throw new Error(`Examination "${nameOrId}" not found`);
    }

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const [schedRes, mrkRes] = await Promise.all([
        query("SELECT COUNT(*)::int AS cnt FROM examination_schedule WHERE LOWER(examination_name) = LOWER($1)", [
          targetExam.name,
        ]),
        query("SELECT COUNT(*)::int AS cnt FROM marks WHERE LOWER(examination_name) = LOWER($1)", [
          targetExam.name,
        ]),
      ]);
      const schedulesCount = schedRes[0]?.cnt || 0;
      const marksCount = mrkRes[0]?.cnt || 0;
      return {
        exists: true,
        exam: targetExam,
        examName: targetExam.name,
        schedulesCount,
        marksCount,
        hasDependencies: schedulesCount > 0 || marksCount > 0,
      };
    }

    const db = await readLocalDatabase();
    const schedulesCount = db.examinationSchedule.filter(
      (s) => s.examinationName?.toLowerCase() === targetExam.name.toLowerCase()
    ).length;
    const marksCount = db.marks.filter(
      (m) => m.examinationName?.toLowerCase() === targetExam.name.toLowerCase()
    ).length;

    return {
      exists: true,
      exam: targetExam,
      examName: targetExam.name,
      schedulesCount,
      marksCount,
      hasDependencies: schedulesCount > 0 || marksCount > 0,
    };
  },

  async deleteExamination(target, cascade = false) {
    const deps = await this.checkExaminationDependencies(target);
    const targetExam = deps.exam;

    if (deps.hasDependencies && !cascade) {
      const details = [];
      if (deps.schedulesCount > 0) details.push(`${deps.schedulesCount} timetable schedule item(s)`);
      if (deps.marksCount > 0) details.push(`${deps.marksCount} student mark record(s)`);
      const err = new Error(
        `Examination "${targetExam.name}" has related data (${details.join(", ")}). Confirmation required to delete.`
      );
      err.requiresConfirmation = true;
      err.dependencies = deps;
      throw err;
    }

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      await withTransaction(async (client) => {
        if (cascade) {
          await client.query("DELETE FROM examination_schedule WHERE LOWER(examination_name) = LOWER($1)", [
            targetExam.name,
          ]);
          await client.query("DELETE FROM marks WHERE LOWER(examination_name) = LOWER($1)", [
            targetExam.name,
          ]);
        }
        await client.query("DELETE FROM examinations WHERE id = $1", [targetExam.id]);
      });

      return {
        success: true,
        deletedExam: targetExam.name,
        cascade,
        dependencies: deps,
      };
    }

    const db = await readLocalDatabase();
    if (cascade) {
      db.examinationSchedule = db.examinationSchedule.filter(
        (s) => s.examinationName?.toLowerCase() !== targetExam.name.toLowerCase()
      );
      db.marks = db.marks.filter((m) => m.examinationName?.toLowerCase() !== targetExam.name.toLowerCase());
    }

    db.examinations = db.examinations.filter((e) => e.id !== targetExam.id);
    await writeLocalDatabase(db);
    return {
      success: true,
      deletedExam: targetExam.name,
      cascade,
      dependencies: deps,
    };
  },

  async getExaminationSchedule(examName, session, className) {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const conditions = [];
      const params = [];
      if (examName) {
        params.push(examName);
        conditions.push(`examination_name = $${params.length}`);
      }
      if (session) {
        params.push(session);
        conditions.push(`academic_session = $${params.length}`);
      }
      if (className) {
        params.push(className);
        conditions.push(`class_name = $${params.length}`);
      }
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      const rows = await query(
        `SELECT * FROM examination_schedule ${whereClause} ORDER BY exam_date ASC, start_time ASC`,
        params
      );
      return rows.map(mapScheduleRow);
    }

    const db = await readLocalDatabase();
    let sched = db.examinationSchedule || [];
    if (examName) sched = sched.filter((s) => s.examinationName === examName);
    if (session) sched = sched.filter((s) => s.academicSession === session);
    if (className) sched = sched.filter((s) => s.className === className);
    return sched;
  },

  async saveExaminationScheduleItem(item) {
    const id = item.id || `sch-${Date.now()}`;
    const maxMarks = Number(item.maxMarks) || 100;
    const passMarks = Number(item.passMarks) || 33;

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const existing = await query(
        `SELECT id FROM examination_schedule
         WHERE id = $1 OR (examination_name = $2 AND academic_session = $3 AND class_name = $4 AND subject = $5)
         LIMIT 1`,
        [id, item.examinationName, item.academicSession, item.className, item.subject]
      );

      if (existing.length > 0) {
        const rows = await query(
          `UPDATE examination_schedule SET
             examination_name = $2, academic_session = $3, class_name = $4, subject = $5,
             exam_date = $6, start_time = $7, end_time = $8, room_number = $9,
             max_marks = $10, pass_marks = $11
           WHERE id = $1 RETURNING *`,
          [
            existing[0].id,
            item.examinationName,
            item.academicSession,
            item.className,
            item.subject,
            item.examDate,
            item.startTime || "09:00 AM",
            item.endTime || "12:00 PM",
            item.roomNumber || "",
            maxMarks,
            passMarks,
          ]
        );
        return mapScheduleRow(rows[0]);
      }

      const rows = await query(
        `INSERT INTO examination_schedule
           (id, examination_name, academic_session, class_name, subject, exam_date, start_time, end_time, room_number, max_marks, pass_marks)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING *`,
        [
          id,
          item.examinationName,
          item.academicSession,
          item.className,
          item.subject,
          item.examDate,
          item.startTime || "09:00 AM",
          item.endTime || "12:00 PM",
          item.roomNumber || "",
          maxMarks,
          passMarks,
        ]
      );
      return mapScheduleRow(rows[0]);
    }

    const db = await readLocalDatabase();
    const existingIdx = db.examinationSchedule.findIndex(
      (s) =>
        s.id === item.id ||
        (s.examinationName === item.examinationName &&
          s.academicSession === item.academicSession &&
          s.className === item.className &&
          s.subject === item.subject)
    );

    const record = { ...item, id, maxMarks, passMarks };
    if (existingIdx >= 0) {
      db.examinationSchedule[existingIdx] = record;
    } else {
      db.examinationSchedule.push(record);
    }

    await writeLocalDatabase(db);
    return record;
  },

  async deleteExaminationScheduleItem(id) {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const rows = await query("DELETE FROM examination_schedule WHERE id = $1 RETURNING *", [id]);
      if (rows.length === 0) {
        throw new Error(`Schedule item ${id} not found`);
      }
      return mapScheduleRow(rows[0]);
    }

    const db = await readLocalDatabase();
    const idx = db.examinationSchedule.findIndex((s) => s.id === id);
    if (idx === -1) {
      throw new Error(`Schedule item ${id} not found`);
    }
    const deleted = db.examinationSchedule.splice(idx, 1)[0];
    await writeLocalDatabase(db);
    return deleted;
  },

  /**
   * Marks Module
   */
  _filterMarks(rows, filters = {}) {
    let result = (rows || []).map((r) => {
      const isAbsent = parseBoolean(r.isAbsent);
      const graceMarks = Number(r.graceMarks ?? 0);
      const isGrace = parseBoolean(r.isGrace) || graceMarks > 0;
      const marksObtained = isAbsent ? 0 : Number(r.marksObtained ?? 0);
      return {
        ...r,
        marksObtained,
        maxMarks: Number(r.maxMarks ?? 100),
        passMarks: Number(r.passMarks ?? 33),
        graceMarks,
        isAbsent,
        isGrace,
      };
    });

    const session = filters.academicSession || filters.session;
    const examName = filters.examinationName || filters.examName;

    if (filters.admissionNumber) {
      result = result.filter((m) => m.admissionNumber === filters.admissionNumber);
    }
    if (session) {
      result = result.filter((m) => m.academicSession === session);
    }
    if (examName) {
      result = result.filter((m) => m.examinationName === examName);
    }
    if (filters.className) {
      result = result.filter((m) => m.className === filters.className);
    }
    return result;
  },

  async getMarks(filters = {}) {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const conditions = [];
      const params = [];

      const session = filters.academicSession || filters.session;
      const examName = filters.examinationName || filters.examName;

      if (filters.admissionNumber) {
        params.push(filters.admissionNumber);
        conditions.push(`admission_number = $${params.length}`);
      }
      if (session) {
        params.push(session);
        conditions.push(`academic_session = $${params.length}`);
      }
      if (examName) {
        params.push(examName);
        conditions.push(`examination_name = $${params.length}`);
      }
      if (filters.className) {
        params.push(filters.className);
        conditions.push(`class_name = $${params.length}`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      const rows = await query(`SELECT * FROM marks ${whereClause} ORDER BY recorded_at ASC`, params);
      return rows.map(mapMarkRow);
    }

    const db = await readLocalDatabase();
    return this._filterMarks(db.marks || [], filters);
  },

  async saveMarksBatch(data) {
    const { admissionNumber, academicSession, examinationName, className, section, subjects, teacherRemarks } = data;

    const prepared = subjects.map((sub) => {
      const maxMarks = Number(sub.maxMarks) || 100;
      const passMarks = Number(sub.passMarks) || 33;
      const isAbsent = parseBoolean(sub.isAbsent);
      const marksObtained = isAbsent ? 0 : Number(sub.marksObtained) || 0;
      const graceMarks = Number(sub.graceMarks) || 0;
      const isGrace = parseBoolean(sub.isGrace) || graceMarks > 0;
      const effectiveMarks = marksObtained + graceMarks;
      const percentage = maxMarks > 0 ? (effectiveMarks / maxMarks) * 100 : 0;
      const gradeResult = calculateGrade(percentage);

      return {
        id: `mrk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        admissionNumber,
        academicSession,
        examinationName,
        className,
        section,
        subject: sub.subject,
        maxMarks,
        passMarks,
        marksObtained,
        graceMarks,
        isGrace,
        isAbsent,
        grade: isAbsent ? "AB" : gradeResult.grade,
        remarks: sub.remarks || (graceMarks > 0 ? `Passed with ${graceMarks} Grace Marks` : teacherRemarks || ""),
        recordedAt: new Date().toISOString(),
      };
    });

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const savedRows = await withTransaction(async (client) => {
        const out = [];
        for (const m of prepared) {
          const res = await client.query(
            `INSERT INTO marks (
               id, admission_number, academic_session, examination_name, class_name, section,
               subject, max_marks, pass_marks, marks_obtained, grace_marks, is_grace, is_absent, grade, remarks
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
             ON CONFLICT (admission_number, academic_session, examination_name, subject)
             DO UPDATE SET
               class_name = EXCLUDED.class_name,
               section = EXCLUDED.section,
               max_marks = EXCLUDED.max_marks,
               pass_marks = EXCLUDED.pass_marks,
               marks_obtained = EXCLUDED.marks_obtained,
               grace_marks = EXCLUDED.grace_marks,
               is_grace = EXCLUDED.is_grace,
               is_absent = EXCLUDED.is_absent,
               grade = EXCLUDED.grade,
               remarks = EXCLUDED.remarks,
               recorded_at = NOW()
             RETURNING *`,
            [
              m.id,
              m.admissionNumber,
              m.academicSession,
              m.examinationName,
              m.className,
              m.section,
              m.subject,
              m.maxMarks,
              m.passMarks,
              m.marksObtained,
              m.graceMarks,
              m.isGrace,
              m.isAbsent,
              m.grade,
              m.remarks,
            ]
          );
          out.push(res.rows[0]);
        }
        return out;
      });
      return savedRows.map(mapMarkRow);
    }

    const db = await readLocalDatabase();
    const savedRecords = [];
    for (const m of prepared) {
      const existingIdx = db.marks.findIndex(
        (existing) =>
          existing.admissionNumber === admissionNumber &&
          existing.academicSession === academicSession &&
          existing.examinationName === examinationName &&
          existing.subject === m.subject
      );
      if (existingIdx >= 0) {
        m.id = db.marks[existingIdx].id;
        db.marks[existingIdx] = m;
      } else {
        db.marks.push(m);
      }
      savedRecords.push(m);
    }

    await writeLocalDatabase(db);
    return savedRecords;
  },

  /**
   * Fees Module
   */
  async getFeeStructures(session, className) {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const conditions = [];
      const params = [];
      if (session) {
        params.push(session);
        conditions.push(`academic_session = $${params.length}`);
      }
      if (className) {
        params.push(className);
        conditions.push(`class_name = $${params.length}`);
      }
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      const rows = await query(`SELECT * FROM fee_structures ${whereClause} ORDER BY created_at ASC`, params);
      return rows.map(mapFeeStructureRow);
    }

    const db = await readLocalDatabase();
    let structures = db.feeStructure || [];
    if (session) structures = structures.filter((s) => s.academicSession === session);
    if (className) structures = structures.filter((s) => s.className === className);
    return structures;
  },

  async saveFeeStructure(item) {
    const id = item.id || `fs-${Date.now()}`;
    const amount = Number(item.amount) || 0;

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const rows = await query(
        `INSERT INTO fee_structures (id, academic_session, class_name, category, amount, frequency, due_date, description)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (academic_session, class_name, category)
         DO UPDATE SET
           amount = EXCLUDED.amount,
           frequency = EXCLUDED.frequency,
           due_date = EXCLUDED.due_date,
           description = EXCLUDED.description
         RETURNING *`,
        [
          id,
          item.academicSession,
          item.className,
          item.category,
          amount,
          item.frequency || "Annual",
          item.dueDate || "",
          item.description || "",
        ]
      );
      return mapFeeStructureRow(rows[0]);
    }

    const db = await readLocalDatabase();
    const existingIdx = db.feeStructure.findIndex(
      (s) =>
        s.id === item.id ||
        (s.academicSession === item.academicSession &&
          s.className === item.className &&
          s.category === item.category)
    );

    const record = { ...item, id, amount };
    if (existingIdx >= 0) {
      db.feeStructure[existingIdx] = record;
    } else {
      db.feeStructure.push(record);
    }

    await writeLocalDatabase(db);
    return record;
  },

  async getFeePayments(filters = {}) {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const conditions = [];
      const params = [];

      const session = filters.academicSession || filters.session;
      if (filters.admissionNumber) {
        params.push(filters.admissionNumber);
        conditions.push(`admission_number = $${params.length}`);
      }
      if (session) {
        params.push(session);
        conditions.push(`academic_session = $${params.length}`);
      }
      if (filters.className) {
        params.push(filters.className);
        conditions.push(`class_name = $${params.length}`);
      }
      if (filters.receiptNumber) {
        params.push(filters.receiptNumber);
        conditions.push(`receipt_number = $${params.length}`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      const rows = await query(
        `SELECT * FROM fee_payments ${whereClause} ORDER BY payment_date DESC, created_at DESC`,
        params
      );
      return rows.map(mapFeePaymentRow);
    }

    const db = await readLocalDatabase();
    return this._filterPayments(db.feePayments || [], filters);
  },

  _filterPayments(payments, filters = {}) {
    let result = [...payments];
    const session = filters.academicSession || filters.session;
    if (filters.admissionNumber) {
      result = result.filter((p) => p.admissionNumber === filters.admissionNumber);
    }
    if (session) {
      result = result.filter((p) => p.academicSession === session);
    }
    if (filters.className) {
      result = result.filter((p) => p.className === filters.className);
    }
    if (filters.receiptNumber) {
      result = result.filter((p) => p.receiptNumber === filters.receiptNumber);
    }
    result.sort((a, b) => new Date(b.paymentDate) - new Date(a.paymentDate));
    return result;
  },

  async recordFeePayment(paymentData) {
    const currentYear = new Date().getFullYear();
    const amountPaid = Number(paymentData.amountPaid) || 0;
    const discountAmount = Number(paymentData.discountAmount || 0);
    const discountReason = paymentData.discountReason || "";
    const paymentDate = paymentData.paymentDate || new Date().toISOString().split("T")[0];

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const inserted = await withTransaction(async (client) => {
        const countRes = await client.query("SELECT COUNT(*)::int AS cnt FROM fee_payments");
        let seq = (countRes[0]?.cnt ?? countRes.rows?.[0]?.cnt ?? 0) + 1;
        let receiptNumber = generateReceiptNumber(seq, currentYear);

        // Ensure uniqueness even under concurrent inserts
        const existsRes = await client.query("SELECT receipt_number FROM fee_payments WHERE receipt_number = $1", [
          receiptNumber,
        ]);
        if ((existsRes.rows || existsRes).length > 0) {
          receiptNumber = `${generateReceiptNumber(seq, currentYear)}-${Date.now().toString().slice(-4)}`;
        }

        const res = await client.query(
          `INSERT INTO fee_payments (
             receipt_number, admission_number, student_name, academic_session, class_name,
             fee_category, amount_paid, discount_amount, discount_reason, payment_mode,
             payment_date, transaction_ref, received_by, remarks
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
           RETURNING *`,
          [
            receiptNumber,
            paymentData.admissionNumber,
            paymentData.studentName,
            paymentData.academicSession,
            paymentData.className,
            paymentData.feeCategory,
            amountPaid,
            discountAmount,
            discountReason,
            paymentData.paymentMode,
            paymentDate,
            paymentData.transactionRef || "",
            paymentData.receivedBy || "Staff",
            paymentData.remarks || "",
          ]
        );

        await client.query(
          `INSERT INTO audit_log (id, action, entity, entity_id, details, performed_by)
           VALUES ($1, 'RECORD_FEE_PAYMENT', 'FeePayment', $2, $3, $4)`,
          [
            `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            receiptNumber,
            `Collected ₹${amountPaid} from ${paymentData.admissionNumber} (${paymentData.feeCategory})`,
            paymentData.receivedBy || "Staff",
          ]
        );

        return res.rows[0];
      });

      return mapFeePaymentRow(inserted);
    }

    const db = await readLocalDatabase();
    const nextSeq = db.feePayments.length + 1;
    const receiptNumber = generateReceiptNumber(nextSeq, currentYear);

    const record = {
      ...paymentData,
      receiptNumber,
      amountPaid,
      discountAmount,
      discountReason,
      paymentDate,
      transactionRef: paymentData.transactionRef || "",
      receivedBy: paymentData.receivedBy || "Staff",
      remarks: paymentData.remarks || "",
      createdAt: new Date().toISOString(),
    };

    db.feePayments.push(record);
    db.auditLog.push({
      id: `aud-${Date.now()}`,
      action: "RECORD_FEE_PAYMENT",
      entity: "FeePayment",
      entityId: receiptNumber,
      details: `Collected ₹${record.amountPaid} from ${record.admissionNumber} (${record.feeCategory})`,
      performedBy: record.receivedBy,
      timestamp: new Date().toISOString(),
    });

    await writeLocalDatabase(db);
    return record;
  },

  async getStudentFeeSummary(admissionNumber, session) {
    const student = await this.getStudentByAdmissionNumber(admissionNumber);
    if (!student) {
      throw new Error(`Student ${admissionNumber} not found.`);
    }

    const currentSession = session || student.academicSession || appConfig.defaultSession;
    const feeStructures = await this.getFeeStructures(currentSession, student.className);
    const payments = await this.getFeePayments({
      admissionNumber,
      academicSession: currentSession,
    });

    const categoryBreakdown = {};
    let totalApplicable = 0;

    feeStructures.forEach((struct) => {
      const cat = struct.category;
      const amt = Number(struct.amount) || 0;
      categoryBreakdown[cat] = {
        category: cat,
        applicable: amt,
        frequency: struct.frequency,
        paid: 0,
        discount: 0,
        balance: amt,
      };
      totalApplicable += amt;
    });

    let totalPaid = 0;
    let totalDiscount = 0;

    payments.forEach((p) => {
      const cat = p.feeCategory;
      const amt = Number(p.amountPaid) || 0;
      const disc = Number(p.discountAmount || 0);

      totalPaid += amt;
      totalDiscount += disc;

      if (!categoryBreakdown[cat]) {
        categoryBreakdown[cat] = {
          category: cat,
          applicable: amt + disc,
          frequency: "Custom",
          paid: 0,
          discount: 0,
          balance: amt + disc,
        };
        totalApplicable += amt + disc;
      }

      categoryBreakdown[cat].paid += amt;
      categoryBreakdown[cat].discount += disc;
      categoryBreakdown[cat].balance = Math.max(
        0,
        categoryBreakdown[cat].applicable - (categoryBreakdown[cat].paid + categoryBreakdown[cat].discount)
      );
    });

    const totalCredited = totalPaid + totalDiscount;
    const outstandingBalance = Math.max(0, totalApplicable - totalCredited);
    const isPaidInFull = outstandingBalance === 0;

    return {
      student,
      admissionNumber,
      studentName: student.studentName,
      className: student.className,
      session: currentSession,
      academicSession: currentSession,
      totalApplicable,
      totalPaid,
      totalDiscount,
      totalCredited,
      outstandingBalance,
      isPaidInFull,
      isFullyPaid: isPaidInFull,
      structures: feeStructures,
      payments,
      paymentHistory: payments,
      categoryBreakdown: Object.values(categoryBreakdown),
    };
  },

  async getBatchStudentFeeSummaries(session, className) {
    const activeSession = session || appConfig.defaultSession;
    const [students, allStructures, allPayments] = await Promise.all([
      this.getStudents({ session: activeSession, className, status: "Active" }),
      this.getFeeStructures(activeSession),
      this.getFeePayments({ academicSession: activeSession }),
    ]);

    const structuresByClass = {};
    allStructures.forEach((s) => {
      const cls = s.className || "All";
      if (!structuresByClass[cls]) structuresByClass[cls] = [];
      structuresByClass[cls].push(s);
    });

    const paymentsByStudent = {};
    allPayments.forEach((p) => {
      if (!paymentsByStudent[p.admissionNumber]) paymentsByStudent[p.admissionNumber] = [];
      paymentsByStudent[p.admissionNumber].push(p);
    });

    return students.map((student) => {
      const classStructures = structuresByClass[student.className] || structuresByClass["All"] || [];
      const studentPayments = paymentsByStudent[student.admissionNumber] || [];

      const totalApplicable = classStructures.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
      const totalPaid = studentPayments.reduce((sum, p) => sum + (Number(p.amountPaid) || 0), 0);
      const totalDiscount = studentPayments.reduce((sum, p) => sum + (Number(p.discountAmount) || 0), 0);
      const totalCredited = totalPaid + totalDiscount;
      const balance = Math.max(0, totalApplicable - totalCredited);

      return {
        student,
        academicSession: activeSession,
        totalApplicable,
        totalPaid,
        totalDiscount,
        totalCredited,
        outstandingBalance: balance,
        structures: classStructures,
        payments: studentPayments,
        isFullyPaid: balance === 0,
      };
    });
  },

  /**
   * Settings Module
   */
  async getSettings() {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const rows = await query("SELECT data FROM school_settings WHERE id = 'school_config' LIMIT 1");
      if (rows[0]?.data) {
        return { ...appConfig.school, ...rows[0].data };
      }
      return appConfig.school;
    }

    const db = await readLocalDatabase();
    return db.settings || appConfig.school;
  },

  async updateSettings(settingsPatch) {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const current = await this.getSettings();
      const merged = {
        ...current,
        ...settingsPatch,
        updatedAt: new Date().toISOString(),
      };
      await query(
        `INSERT INTO school_settings (id, data, updated_at)
         VALUES ('school_config', $1::jsonb, NOW())
         ON CONFLICT (id)
         DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
        [JSON.stringify(merged)]
      );
      return merged;
    }

    const db = await readLocalDatabase();
    db.settings = {
      ...db.settings,
      ...settingsPatch,
      updatedAt: new Date().toISOString(),
    };
    await writeLocalDatabase(db);
    return db.settings;
  },

  /**
   * User Accounts & Authentication Module (RBAC)
   */
  async getUsers() {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const rows = await query("SELECT * FROM users ORDER BY created_at ASC");
      return rows.map(mapUserRow);
    }

    const db = await readLocalDatabase();
    return db.users || DEFAULT_USERS;
  },

  async getUserById(id) {
    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const rows = await query("SELECT * FROM users WHERE id = $1 LIMIT 1", [id]);
      return rows[0] ? mapUserRow(rows[0]) : null;
    }

    const users = await this.getUsers();
    return users.find((u) => u.id === id) || null;
  },

  async createUser(userData) {
    const cleanEmail = userData.email ? userData.email.toLowerCase().trim() : "";
    const cleanUsername = (userData.username || cleanEmail.split("@")[0] || `user_${Date.now()}`)
      .toLowerCase()
      .trim();

    const users = await this.getUsers();
    const existing = users.find(
      (u) =>
        (cleanUsername && u.username?.toLowerCase() === cleanUsername) ||
        (cleanEmail && u.email?.toLowerCase() === cleanEmail)
    );
    if (existing) {
      throw new Error("User with this username or email already exists.");
    }

    const hashedPassword = hashPassword(userData.password || "password123");
    const newUser = {
      id: `usr-${Date.now()}`,
      name: userData.name,
      username: cleanUsername,
      email: cleanEmail,
      password: hashedPassword,
      role: userData.role || "Staff",
      permissions: Array.isArray(userData.permissions) ? userData.permissions : [],
      status: userData.status || "Active",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const rows = await query(
        `INSERT INTO users (id, name, username, email, password, role, permissions, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [
          newUser.id,
          newUser.name,
          newUser.username,
          newUser.email,
          newUser.password,
          newUser.role,
          newUser.permissions,
          newUser.status,
        ]
      );
      const { password, ...safeUser } = mapUserRow(rows[0]);
      return safeUser;
    }

    const db = await readLocalDatabase();
    db.users.push(newUser);
    await writeLocalDatabase(db);

    const { password, ...safeUser } = newUser;
    return safeUser;
  },

  async authenticateUser(identifier, password) {
    const users = await this.getUsers();
    const cleanId = String(identifier).toLowerCase().trim();

    const user = users.find(
      (u) => u.username?.toLowerCase() === cleanId || u.email?.toLowerCase() === cleanId
    );

    if (!user) {
      throw new Error("Invalid username/email or password.");
    }

    if (user.status !== "Active") {
      throw new Error("This account has been deactivated. Please contact an administrator.");
    }

    let isValid = false;
    if (isPasswordHashed(user.password)) {
      isValid = verifyPassword(password, user.password);
    } else {
      isValid = user.password === password;
      if (isValid) {
        await this.updateUser(user.id, { password: hashPassword(password) });
      }
    }

    if (!isValid) {
      throw new Error("Invalid username/email or password.");
    }

    const { password: _, ...safeUser } = user;
    return safeUser;
  },

  async updateUser(id, updateFields) {
    const current = await this.getUserById(id);
    if (!current) {
      throw new Error(`User with ID ${id} not found.`);
    }

    const patch = { ...updateFields };
    if (patch.password && !isPasswordHashed(patch.password)) {
      patch.password = hashPassword(patch.password);
    }

    const merged = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
    };

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      const rows = await query(
        `UPDATE users SET
           name = $2, username = $3, email = $4, password = $5,
           role = $6, permissions = $7, status = $8, updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [
          id,
          merged.name,
          merged.username,
          merged.email,
          merged.password,
          merged.role,
          merged.permissions || [],
          merged.status || "Active",
        ]
      );
      const { password: _, ...safeUser } = mapUserRow(rows[0]);
      return safeUser;
    }

    const db = await readLocalDatabase();
    const idx = db.users.findIndex((u) => u.id === id);
    db.users[idx] = merged;
    await writeLocalDatabase(db);

    const { password: _, ...safeUser } = merged;
    return safeUser;
  },

  async deleteUser(id) {
    const users = await this.getUsers();
    const targetUser = users.find((u) => u.id === id);
    if (!targetUser) {
      throw new Error(`User with ID ${id} not found.`);
    }

    if (targetUser.role === "Admin") {
      const activeAdmins = users.filter((u) => u.role === "Admin" && u.status === "Active" && u.id !== id);
      if (activeAdmins.length === 0) {
        throw new Error("Cannot delete the only active Administrator account.");
      }
    }

    if (isDatabaseConfigured()) {
      await ensureNeonSeeded();
      await query("DELETE FROM users WHERE id = $1", [id]);
      return true;
    }

    const db = await readLocalDatabase();
    const idx = db.users.findIndex((u) => u.id === id);
    if (idx === -1) return false;
    db.users.splice(idx, 1);
    await writeLocalDatabase(db);
    return true;
  },
};

export default storageService;
