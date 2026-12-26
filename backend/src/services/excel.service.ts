import ExcelJS from 'exceljs';
import {
  AssessmentMonitorDTO,
  FacultyBatchAnalyticsDTO,
  ROUND_LABELS,
  RoundType,
} from '@mock/types';

/**
 * Parses an RFC-4180 CSV string into an array of header-keyed records.
 */
export function parseCsvRecords(csvText: string): Record<string, string>[] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, '');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    rows.push(currentRow);
  }

  const nonEmptyRows = rows.filter((row) => row.some((cell) => cell.length > 0));
  if (nonEmptyRows.length < 2) {
    return [];
  }

  const headers = nonEmptyRows[0].map((h) => h.trim());
  const records: Record<string, string>[] = [];

  for (let r = 1; r < nonEmptyRows.length; r++) {
    const row = nonEmptyRows[r];
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (key) {
        record[key] = row[c] ?? '';
      }
    }
    records.push(record);
  }

  return records;
}

export async function buildFacultyBatchExcel(
  analytics: FacultyBatchAnalyticsDTO
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();

  const summarySheet = wb.addWorksheet('Batch Summary');
  summarySheet.addRow(['Batch Name', analytics.batchName]);
  summarySheet.addRow(['Total Students', analytics.totalStudents]);
  summarySheet.addRow(['Attempted Students', analytics.attemptedStudents]);
  summarySheet.addRow([]);
  summarySheet.addRow(['Round', 'Average %', 'Attempts']);
  for (const r of analytics.roundAverages) {
    summarySheet.addRow([`R${r.roundType} - ${r.round}`, r.avgPct, r.attempts]);
  }

  const topSheet = wb.addWorksheet('Top Performers');
  topSheet.addRow(['Student Name', 'Average Score %']);
  for (const tp of analytics.topPerformers) {
    topSheet.addRow([tp.name, tp.avgScorePct]);
  }

  const nonSheet = wb.addWorksheet('Non-Attempters');
  nonSheet.addRow(['Name', 'Email', 'Roll Number']);
  for (const na of analytics.nonAttempters) {
    nonSheet.addRow([na.name, na.email, na.rollNumber ?? '']);
  }

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export type StudentProctoringTypeCounts = Record<string, number>;

function escapeCsvCell(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function getConfiguredRoundsFromMonitor(monitor: AssessmentMonitorDTO): RoundType[] {
  const { assignment } = monitor;
  if (assignment.rounds && assignment.rounds.length > 0) return assignment.rounds;
  if (assignment.roundType) return [assignment.roundType];
  const fromStudents = new Set<RoundType>();
  monitor.students.forEach((s) => s.roundScores.forEach((r) => fromStudents.add(r.roundType)));
  return Array.from(fromStudents);
}

function buildAssessmentDetailTable(
  monitor: AssessmentMonitorDTO,
  violByStudentType?: Map<string, StudentProctoringTypeCounts>
): { headers: string[]; rows: Array<Array<string | number>> } {
  const rounds = getConfiguredRoundsFromMonitor(monitor);
  const { batch } = monitor;

  const roundHeaders = rounds.flatMap((rt) => [
    `R${rt} (${ROUND_LABELS[rt]}) Status`,
    `R${rt} Score`,
    `R${rt} Max`,
    `R${rt} %`,
    `R${rt} Override Note`,
  ]);

  const headers = [
    'Roll Number',
    'Student Name',
    'Email',
    'Academic Year',
    'College / Org',
    'Department',
    'Batch',
    'Skills',
    'Overall Status',
    'Attempts Used',
    'Pending R1 Evals',
    'Total Score',
    'Total Max Score',
    'Overall Score %',
    'Readiness Rating',
    'Total Violations',
    'Tab Switches / Blur',
    'Fullscreen Exits',
    'Copy/Paste Flags',
    ...roundHeaders,
    'Started At',
    'Submitted At',
  ];

  const rows = monitor.students.map((stu) => {
    const vCounts = violByStudentType?.get(stu.studentId) ?? {};
    const tabOrBlur = (vCounts['TAB_SWITCH'] ?? 0) + (vCounts['WINDOW_BLUR'] ?? 0);
    const fsExits = vCounts['FULLSCREEN_EXIT'] ?? 0;
    const copyFlags = vCounts['COPY_PASTE'] ?? 0;
    const roundMap = new Map(stu.roundScores.map((r) => [r.roundType, r]));

    const roundCells = rounds.flatMap((rt) => {
      const rs = roundMap.get(rt);
      if (!rs || rs.status === 'NOT_STARTED') {
        return ['NOT_STARTED', '', '', '', ''];
      }
      return [
        rs.status,
        rs.finalScore ?? 0,
        rs.maxPossibleScore ?? 0,
        rs.pct ?? 0,
        rs.overrideReason ?? '',
      ];
    });

    return [
      stu.rollNumber ?? '',
      stu.name,
      stu.email,
      stu.year ?? '',
      batch.orgName ?? '',
      batch.deptName ?? '',
      `${batch.name} (${batch.academicYear})`,
      (stu.skills ?? []).join('; '),
      stu.status,
      stu.attemptsUsed,
      stu.pendingEvalCount,
      stu.totalScore ?? '',
      stu.totalMaxScore ?? '',
      stu.scorePct ?? '',
      stu.readinessRating ?? '',
      stu.violationsCount,
      tabOrBlur,
      fsExits,
      copyFlags,
      ...roundCells,
      stu.startedAt ? new Date(stu.startedAt).toISOString() : '',
      stu.submittedAt ? new Date(stu.submittedAt).toISOString() : '',
    ];
  });

  return { headers, rows };
}

export async function buildAssessmentReportExcel(
  monitor: AssessmentMonitorDTO,
  violByStudentType?: Map<string, StudentProctoringTypeCounts>
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const { assignment, batch } = monitor;

  const summarySheet = wb.addWorksheet('Assessment Summary');
  summarySheet.addRow(['Assessment Title', assignment.title]);
  summarySheet.addRow(['Mode', assignment.mode]);
  summarySheet.addRow(['College / Org', batch.orgName ?? '']);
  summarySheet.addRow(['Department', batch.deptName ?? '']);
  summarySheet.addRow(['Batch', `${batch.name} (${batch.academicYear})`]);
  summarySheet.addRow(['Start Window', new Date(assignment.startWindow).toISOString()]);
  summarySheet.addRow(['End Window', new Date(assignment.endWindow).toISOString()]);
  summarySheet.addRow(['Attempt Limit', assignment.attemptLimit]);
  summarySheet.addRow([
    'Proctoring Policy',
    assignment.proctoring
      ? assignment.proctoring.enabled
        ? `Custom (Max ${assignment.proctoring.maxViolations} · FS: ${assignment.proctoring.fullscreenRequired} · CopyBlock: ${assignment.proctoring.blockCopyPaste})`
        : 'Disabled for Assessment'
      : 'Global Round Default',
  ]);
  summarySheet.addRow([]);
  summarySheet.addRow(['Total Students', monitor.totalStudents]);
  summarySheet.addRow(['Started', monitor.startedStudents]);
  summarySheet.addRow(['In Progress', monitor.inProgressCount]);
  summarySheet.addRow(['Completed', monitor.completedCount]);
  summarySheet.addRow(['Pending Evaluations', monitor.pendingEvalCount]);
  summarySheet.addRow(['Average Score %', monitor.avgScorePct]);
  summarySheet.addRow(['Total Violations', monitor.totalViolations]);

  const detailSheet = wb.addWorksheet('Student Details & Scores');
  const { headers, rows } = buildAssessmentDetailTable(monitor, violByStudentType);
  detailSheet.addRow(headers);
  detailSheet.getRow(1).font = { bold: true };
  rows.forEach((r) => detailSheet.addRow(r));

  const roundSheet = wb.addWorksheet('Round-Wise Scores');
  roundSheet.addRow([
    'Roll Number',
    'Student Name',
    'Email',
    'Round',
    'Status',
    'Original Score',
    'Overridden Score',
    'Final Score',
    'Max Possible Score',
    'Percentage %',
    'Override Reason',
    'Pending Evals',
    'Violations',
    'Started At',
    'Submitted At',
  ]);
  roundSheet.getRow(1).font = { bold: true };

  for (const stu of monitor.students) {
    for (const rs of stu.roundScores) {
      roundSheet.addRow([
        stu.rollNumber ?? '',
        stu.name,
        stu.email,
        `R${rs.roundType} - ${ROUND_LABELS[rs.roundType]}`,
        rs.status,
        rs.originalScore ?? '',
        rs.overriddenScore ?? '',
        rs.finalScore ?? '',
        rs.maxPossibleScore ?? '',
        rs.pct ?? '',
        rs.overrideReason ?? '',
        rs.pendingEvalCount,
        rs.violationsCount,
        rs.startedAt ? new Date(rs.startedAt).toISOString() : '',
        rs.submittedAt ? new Date(rs.submittedAt).toISOString() : '',
      ]);
    }
  }

  if (monitor.evaluationTasks && monitor.evaluationTasks.length > 0) {
    const evalSheet = wb.addWorksheet('R1 Rubric Evaluations');
    evalSheet.addRow([
      'Student Name',
      'Email',
      'SubType',
      'Prompt Title',
      'Word Count',
      'Status',
      'Final Averaged Score',
      'Max Score',
      'Reviewer Comments',
    ]);
    evalSheet.getRow(1).font = { bold: true };
    for (const t of monitor.evaluationTasks) {
      evalSheet.addRow([
        t.studentName ?? '',
        t.studentEmail ?? '',
        t.subType,
        t.promptTitle,
        t.wordCount ?? '',
        t.status,
        t.finalAveragedScore ?? '',
        t.maxScore,
        t.reviews
          .map((r) => `${r.evaluatorName ?? 'Reviewer'}: ${r.totalScore}${r.comment ? ` (${r.comment})` : ''}`)
          .join(' | '),
      ]);
    }
  }

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function buildAssessmentReportCsv(
  monitor: AssessmentMonitorDTO,
  violByStudentType?: Map<string, StudentProctoringTypeCounts>
): string {
  const { headers, rows } = buildAssessmentDetailTable(monitor, violByStudentType);
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(r.map(escapeCsvCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export async function buildAdminExcelReport(data: {
  roundAverages: Array<{ round: string; roundType: number; avgPct: number; attempts: number }>;
  departmentComparisons: Array<{ department: string; avgPct: number; attempts: number }>;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const roundSheet = wb.addWorksheet('Round Averages');
  roundSheet.addRow(['Round', 'Average %', 'Attempts']);
  for (const r of data.roundAverages) {
    roundSheet.addRow([`R${r.roundType} - ${r.round}`, r.avgPct, r.attempts]);
  }

  const deptSheet = wb.addWorksheet('Departments');
  deptSheet.addRow(['Department', 'Average %', 'Attempts']);
  for (const d of data.departmentComparisons) {
    deptSheet.addRow([d.department, d.avgPct, d.attempts]);
  }

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
