import test from "node:test";
import assert from "node:assert/strict";
import { storageService } from "../src/services/storageService.js";
import { marksService } from "../src/services/marksService.js";
import { calculateGrade, amountToWords, formatCurrency } from "../src/lib/formatters.js";
import { generateAdmissionNumber, generateReceiptNumber } from "../src/lib/utils.js";
import { hasPermission, ROLE_PRESETS } from "../src/lib/permissions.js";

test("Migration Test Suite: 20-Point Comprehensive System Verification", async (t) => {
  const testSession = "2026-27";
  const uniqueId = Date.now();
  const testAdmNo = `MIG-ADM-${uniqueId}`;

  // ----------------------------------------------------------------------------
  // 1. Add a student
  // ----------------------------------------------------------------------------
  await t.test("1. Add a student with full relational metadata", async () => {
    const student = await storageService.createStudent({
      admissionNumber: testAdmNo,
      studentName: "Devansh Patel",
      firstName: "Devansh",
      lastName: "Patel",
      dateOfBirth: "2015-09-20",
      gender: "Male",
      bloodGroup: "O+",
      residentialAddress: "Flat 402, Green Avenue, Surat, Gujarat",
      academicSession: testSession,
      className: "Class 5",
      section: "A",
      rollNumber: "77",
      admissionDate: "2026-04-01",
      status: "Active",
      fatherName: "Kishore Patel",
      fatherPhone: "+91 98251 11223",
      fatherOccupation: "Business",
      motherName: "Neelam Patel",
      motherPhone: "+91 98251 44556",
      motherOccupation: "Doctor",
      parentContact: "+91 98251 11223",
      parentEmail: "kishore.patel@example.com",
      emergencyContact: "+91 98251 99999",
    });

    assert.equal(student.admissionNumber, testAdmNo);
    assert.equal(student.studentName, "Devansh Patel");
    assert.equal(student.status, "Active");
  });

  // ----------------------------------------------------------------------------
  // 2. Update a student
  // ----------------------------------------------------------------------------
  await t.test("2. Update student details", async () => {
    const updated = await storageService.updateStudent(testAdmNo, {
      residentialAddress: "Villa 12, Riverview Enclave, Surat, Gujarat",
      emergencyContact: "+91 98251 88888",
    });

    assert.equal(updated.residentialAddress, "Villa 12, Riverview Enclave, Surat, Gujarat");
    assert.equal(updated.emergencyContact, "+91 98251 88888");
  });

  // ----------------------------------------------------------------------------
  // 3. Search by admission number
  // ----------------------------------------------------------------------------
  await t.test("3. Search and retrieve student by admission number", async () => {
    const found = await storageService.getStudentByAdmissionNumber(testAdmNo);
    assert.ok(found, "Student must be found");
    assert.equal(found.admissionNumber, testAdmNo);
    assert.equal(found.studentName, "Devansh Patel");

    const searchResults = await storageService.getStudents({ search: testAdmNo });
    assert.equal(searchResults.length, 1);
    assert.equal(searchResults[0].admissionNumber, testAdmNo);
  });

  // ----------------------------------------------------------------------------
  // 4. Change academic session
  // ----------------------------------------------------------------------------
  await t.test("4. Create and change active academic session", async () => {
    const newSessionName = `2027-28-test-${uniqueId}`;
    await storageService.createAcademicSession({
      name: newSessionName,
      startDate: "2027-04-01",
      endDate: "2028-03-31",
      isActive: false,
    });

    const activated = await storageService.setActiveSession(newSessionName);
    assert.equal(activated.name, newSessionName);

    const settings = await storageService.getSettings();
    assert.equal(settings.activeSession, newSessionName);

    // Switch back to 2026-27 for remaining tests
    await storageService.setActiveSession(testSession);
  });

  // ----------------------------------------------------------------------------
  // 5. Create an examination
  // ----------------------------------------------------------------------------
  const examName = `Term-1 Assessment-${uniqueId}`;
  await t.test("5. Create an examination", async () => {
    const exam = await storageService.createExamination({
      name: examName,
      term: "Term 1",
      weightage: 30,
    });

    assert.equal(exam.name, examName);
    assert.equal(exam.weightage, 30);
  });

  // ----------------------------------------------------------------------------
  // 6. Add subjects & examination timetable
  // ----------------------------------------------------------------------------
  await t.test("6. Add subjects and examination schedule items", async () => {
    const item1 = await storageService.saveExaminationScheduleItem({
      examinationName: examName,
      academicSession: testSession,
      className: "Class 5",
      subject: "Mathematics",
      examDate: "2026-09-15",
      startTime: "09:00 AM",
      endTime: "12:00 PM",
      roomNumber: "Room 101",
      maxMarks: 100,
      passMarks: 33,
    });

    const item2 = await storageService.saveExaminationScheduleItem({
      examinationName: examName,
      academicSession: testSession,
      className: "Class 5",
      subject: "General Science",
      examDate: "2026-09-17",
      startTime: "09:00 AM",
      endTime: "12:00 PM",
      roomNumber: "Room 102",
      maxMarks: 100,
      passMarks: 33,
    });

    assert.equal(item1.subject, "Mathematics");
    assert.equal(item2.subject, "General Science");

    const schedule = await storageService.getExaminationSchedule(examName, testSession, "Class 5");
    assert.equal(schedule.length, 2);
  });

  // ----------------------------------------------------------------------------
  // 7. Enter marks
  // ----------------------------------------------------------------------------
  await t.test("7. Enter student marks with validation and grading", async () => {
    const savedMarks = await storageService.saveMarksBatch({
      admissionNumber: testAdmNo,
      academicSession: testSession,
      examinationName: examName,
      className: "Class 5",
      section: "A",
      subjects: [
        { subject: "Mathematics", maxMarks: 100, passMarks: 33, marksObtained: 96, isAbsent: false },
        { subject: "General Science", maxMarks: 100, passMarks: 33, marksObtained: 88, isAbsent: false },
      ],
      teacherRemarks: "Outstanding analytical aptitude.",
    });

    assert.equal(savedMarks.length, 2);
    assert.equal(savedMarks[0].marksObtained, 96);
    assert.equal(savedMarks[0].grade, "A1");
    assert.equal(savedMarks[1].marksObtained, 88);
    assert.equal(savedMarks[1].grade, "A2");
  });

  // ----------------------------------------------------------------------------
  // 8. Generate marksheet
  // ----------------------------------------------------------------------------
  await t.test("8. Generate marksheet data and compute performance metrics", async () => {
    const marks = await storageService.getMarks({ admissionNumber: testAdmNo, examName });
    assert.equal(marks.length, 2);

    const summary = marksService.computeMarksheetSummary(marks);
    assert.equal(summary.totalMaxMarks, 200);
    assert.equal(summary.totalMarksObtained, 184);
    assert.equal(summary.overallPercentage, 92.0);
    assert.equal(summary.overallGrade, "A1");
    assert.equal(summary.isPassed, true);
    assert.equal(summary.resultStatus, "PASSED");
  });

  // ----------------------------------------------------------------------------
  // 9. Create fee structures
  // ----------------------------------------------------------------------------
  await t.test("9. Create class-wise fee structures", async () => {
    await storageService.saveFeeStructure({
      academicSession: testSession,
      className: "Class 5",
      category: "Tuition Fee",
      amount: 24000,
      frequency: "Annual",
    });

    await storageService.saveFeeStructure({
      academicSession: testSession,
      className: "Class 5",
      category: "Lab & Library Fee",
      amount: 6000,
      frequency: "Annual",
    });

    const structures = await storageService.getFeeStructures(testSession, "Class 5");
    assert.ok(structures.length >= 2);
  });

  // ----------------------------------------------------------------------------
  // 10. Record a partial payment
  // ----------------------------------------------------------------------------
  let receipt1;
  let initialBalance;
  await t.test("10. Record first partial payment", async () => {
    const summaryBefore = await storageService.getStudentFeeSummary(testAdmNo, testSession);
    initialBalance = summaryBefore.outstandingBalance;
    assert.ok(initialBalance > 0);

    receipt1 = await storageService.recordFeePayment({
      admissionNumber: testAdmNo,
      studentName: "Devansh Patel",
      academicSession: testSession,
      className: "Class 5",
      feeCategory: "Tuition Fee",
      amountPaid: 10000,
      paymentMode: "UPI",
      receivedBy: "Accounts Staff",
      remarks: "First installment via UPI",
    });

    assert.ok(receipt1.receiptNumber.startsWith("RCP-"));
    assert.equal(receipt1.amountPaid, 10000);

    const summaryAfter1 = await storageService.getStudentFeeSummary(testAdmNo, testSession);
    assert.equal(summaryAfter1.totalPaid, 10000);
    assert.equal(summaryAfter1.outstandingBalance, initialBalance - 10000);
  });

  // ----------------------------------------------------------------------------
  // 11. Record a second payment
  // ----------------------------------------------------------------------------
  let receipt2;
  await t.test("11. Record second payment without overwriting previous record", async () => {
    receipt2 = await storageService.recordFeePayment({
      admissionNumber: testAdmNo,
      studentName: "Devansh Patel",
      academicSession: testSession,
      className: "Class 5",
      feeCategory: "Tuition Fee",
      amountPaid: 14000,
      paymentMode: "Bank Transfer",
      receivedBy: "Accounts Staff",
      remarks: "Second installment settling tuition",
    });

    assert.ok(receipt2.receiptNumber.startsWith("RCP-"));
    assert.notEqual(receipt1.receiptNumber, receipt2.receiptNumber);

    const payments = await storageService.getFeePayments({ admissionNumber: testAdmNo });
    assert.equal(payments.length, 2, "Both payment records must exist independently");
  });

  // ----------------------------------------------------------------------------
  // 12. Verify pending fee calculations
  // ----------------------------------------------------------------------------
  await t.test("12. Verify pending fee calculations across multiple payments", async () => {
    const feeSummary = await storageService.getStudentFeeSummary(testAdmNo, testSession);
    assert.equal(feeSummary.totalPaid, 24000);
    assert.equal(feeSummary.outstandingBalance, initialBalance - 24000);
  });

  // ----------------------------------------------------------------------------
  // 13. Generate a fee receipt
  // ----------------------------------------------------------------------------
  await t.test("13. Generate fee receipt data and amount to words formatting", async () => {
    assert.equal(amountToWords(receipt1.amountPaid), "Rupees Ten Thousand Only");
    assert.equal(amountToWords(receipt2.amountPaid), "Rupees Fourteen Thousand Only");
    assert.equal(formatCurrency(receipt1.amountPaid), "₹ 10,000");
  });

  // ----------------------------------------------------------------------------
  // 14. Generate student ID cards
  // ----------------------------------------------------------------------------
  await t.test("14. Validate student ID card data attributes", async () => {
    const student = await storageService.getStudentByAdmissionNumber(testAdmNo);
    assert.ok(student.admissionNumber);
    assert.ok(student.studentName);
    assert.ok(student.className);
    assert.ok(student.bloodGroup);
    assert.ok(student.emergencyContact);
  });

  // ----------------------------------------------------------------------------
  // 15. Generate examination admit cards
  // ----------------------------------------------------------------------------
  await t.test("15. Validate admit card student and timetable data", async () => {
    const student = await storageService.getStudentByAdmissionNumber(testAdmNo);
    const schedule = await storageService.getExaminationSchedule(examName, testSession, student.className);
    assert.ok(schedule.length >= 2);
    assert.equal(schedule[0].examinationName, examName);
    assert.ok(schedule[0].examDate);
    assert.ok(schedule[0].roomNumber);
  });

  // ----------------------------------------------------------------------------
  // 16. Import students from Excel simulation
  // ----------------------------------------------------------------------------
  await t.test("16. Validate Excel student row parsing and duplicate prevention", async () => {
    const duplicateAdmNo = testAdmNo;
    await assert.rejects(
      async () => {
        await storageService.createStudent({
          admissionNumber: duplicateAdmNo,
          studentName: "Duplicate Devansh",
          dateOfBirth: "2015-09-20",
          gender: "Male",
          residentialAddress: "Address",
          academicSession: testSession,
          className: "Class 5",
          section: "A",
          rollNumber: "78",
          admissionDate: "2026-04-01",
          status: "Active",
          fatherName: "Father",
          motherName: "Mother",
          parentContact: "+91 98251 11223",
        });
      },
      { message: /already exists/ }
    );
  });

  // ----------------------------------------------------------------------------
  // 17. Export student data to Excel format
  // ----------------------------------------------------------------------------
  await t.test("17. Verify data formatting for Excel export", async () => {
    const students = await storageService.getStudents();
    assert.ok(students.length > 0);
    const exportRows = students.map((s) => ({
      "Admission No": s.admissionNumber,
      "Student Name": s.studentName,
      Class: s.className,
      Section: s.section,
      "Parent Contact": s.parentContact,
      Status: s.status,
    }));
    assert.equal(exportRows.length, students.length);
    assert.ok(exportRows[0]["Admission No"]);
  });

  // ----------------------------------------------------------------------------
  // 18. Test unauthorized access (RBAC)
  // ----------------------------------------------------------------------------
  await t.test("18. Enforce role-based access control and authorization", async () => {
    const accountant = ROLE_PRESETS.find((r) => r.id === "accountant");
    assert.equal(hasPermission(accountant.permissions, "fees.collect"), true);
    assert.equal(hasPermission(accountant.permissions, "marks.manage"), false);

    const teacher = ROLE_PRESETS.find((r) => r.id === "teacher");
    assert.equal(hasPermission(teacher.permissions, "marks.manage"), true);
    assert.equal(hasPermission(teacher.permissions, "fees.view"), false);
  });

  // ----------------------------------------------------------------------------
  // 19. Verify historical records availability after student soft deletion
  // ----------------------------------------------------------------------------
  await t.test("19. Soft delete student and verify historical marks and payments persist", async () => {
    const archived = await storageService.deleteStudent(testAdmNo);
    assert.equal(archived.status, "Inactive");

    const historicalMarks = await storageService.getMarks({ admissionNumber: testAdmNo });
    assert.equal(historicalMarks.length, 2, "Historical examination marks must remain intact");

    const historicalPayments = await storageService.getFeePayments({ admissionNumber: testAdmNo });
    assert.equal(historicalPayments.length, 2, "Historical payment receipts must remain intact");
  });

  // ----------------------------------------------------------------------------
  // 20. Verify database & storage connection status
  // ----------------------------------------------------------------------------
  await t.test("20. Verify database and storage status reporting", async () => {
    const status = await storageService.getConnectionStatus();
    assert.ok(["neon_postgres", "demo_local"].includes(status.mode));
    assert.ok(status.provider);
    assert.ok(status.storage);
    assert.ok(status.stats.studentsCount > 0);
  });
});
