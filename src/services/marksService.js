import { calculateGrade } from "../lib/formatters.js";

/**
 * Marks & Examination Evaluation Service
 * Handles client-side and business logic for marks calculation, grade points,
 * grace marks evaluation, and API synchronization.
 */
export const marksService = {
  /**
   * Fetch marks filtered by student, examination, session, or class
   */
  async getMarks(filters = {}) {
    const params = new URLSearchParams();
    if (filters.admissionNumber) params.append("admissionNumber", filters.admissionNumber);
    if (filters.session) params.append("session", filters.session);
    if (filters.examName) params.append("examName", filters.examName);
    if (filters.className) params.append("className", filters.className);

    const res = await fetch(`/api/marks?${params.toString()}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error || "Failed to fetch marks");
    return data.data;
  },

  /**
   * Save a batch of evaluated marks for a student in an examination
   */
  async saveMarksBatch(payload) {
    const res = await fetch("/api/marks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || "Failed to save marks");
    return data.data;
  },

  /**
   * Evaluate subject grade, points, and pass status
   */
  evaluateSubjectMark(obtained, max, pass = 33, grace = 0) {
    const effective = Number(obtained || 0) + Number(grace || 0);
    const percentage = max > 0 ? (effective / max) * 100 : 0;
    const gradeInfo = calculateGrade(percentage);

    return {
      effectiveMarks: effective,
      percentage: Number(percentage.toFixed(2)),
      grade: gradeInfo.grade,
      gradePoint: gradeInfo.gradePoint,
      isPassed: effective >= pass,
    };
  },

  /**
   * Compute comprehensive marksheet totals and final performance metrics
   */
  computeMarksheetSummary(subjects = []) {
    let totalMax = 0;
    let totalPass = 0;
    let totalObtained = 0;
    let totalGrace = 0;
    let failedSubjectsCount = 0;

    const evaluatedSubjects = subjects.map((sub) => {
      const max = Number(sub.maxMarks || 100);
      const pass = Number(sub.passMarks || 33);
      const obt = Number(sub.marksObtained || 0);
      const grace = Number(sub.graceMarks || 0);
      const isAbsent = Boolean(sub.isAbsent);

      const effective = isAbsent ? 0 : obt + grace;
      const isPassed = !isAbsent && effective >= pass;
      if (!isPassed) failedSubjectsCount++;

      totalMax += max;
      totalPass += pass;
      totalObtained += obt;
      totalGrace += grace;

      const percentage = max > 0 ? (effective / max) * 100 : 0;
      const gradeInfo = calculateGrade(percentage);

      return {
        ...sub,
        effectiveMarks: effective,
        grade: isAbsent ? "AB" : gradeInfo.grade,
        gradePoint: isAbsent ? 0 : gradeInfo.gradePoint,
        isPassed,
      };
    });

    const finalEffective = totalObtained + totalGrace;
    const overallPercentage = totalMax > 0 ? Number(((finalEffective / totalMax) * 100).toFixed(2)) : 0;
    const overallGrade = calculateGrade(overallPercentage);
    const resultStatus = failedSubjectsCount === 0 ? "PASSED" : "FAILED / COMPARTMENT";

    return {
      evaluatedSubjects,
      totalMaxMarks: totalMax,
      totalPassMarks: totalPass,
      totalMarksObtained: totalObtained,
      totalGraceMarks: totalGrace,
      finalTotalMarks: finalEffective,
      overallPercentage,
      overallGrade: overallGrade.grade,
      resultStatus,
      isPassed: failedSubjectsCount === 0,
      failedSubjectsCount,
    };
  },
};

export default marksService;
