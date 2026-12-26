import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import {
  AssessmentMonitorDTO,
  FacultyBatchAnalyticsDTO,
  ROUND_LABELS,
  RoundAttemptDTO,
} from '@mock/types';

function resolveUnicodeFontSpec(): { path: string; family?: string } | null {
  const candidates: Array<{ path: string; family?: string }> = [
    { path: path.resolve(process.cwd(), 'assets/fonts/Nirmala.ttc'), family: 'NirmalaUI' },
    { path: path.resolve(__dirname, '../../assets/fonts/Nirmala.ttc'), family: 'NirmalaUI' },
    { path: 'C:/Windows/Fonts/Nirmala.ttc', family: 'NirmalaUI' },
    { path: '/usr/share/fonts/truetype/noto/NotoSansTamil-Regular.ttf' },
    { path: '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf' },
    { path: '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf' },
  ];
  for (const c of candidates) {
    if (fs.existsSync(c.path)) return c;
  }
  return null;
}

const UNICODE_FONT_SPEC = resolveUnicodeFontSpec();

function renderPdfToBuffer(buildFn: (doc: PDFKit.PDFDocument) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    if (UNICODE_FONT_SPEC) {
      try {
        doc.registerFont('UnicodeSans', UNICODE_FONT_SPEC.path, UNICODE_FONT_SPEC.family);
        doc.font('UnicodeSans');
      } catch {
        // Fall back to default built-in font if external font registration fails
      }
    }
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    buildFn(doc);
    doc.end();
  });
}

export const pdfService = {
  buildStudentScorecardPdf(params: {
    studentName: string;
    studentEmail: string;
    rollNumber?: string;
    attempt: RoundAttemptDTO;
  }): Promise<Buffer> {
    return renderPdfToBuffer((doc) => {
      doc.fontSize(20).text('PlacePrep — Mock Interview Scorecard', { align: 'center' });
      doc.moveDown(0.5);
      doc
        .fontSize(11)
        .text(`Candidate: ${params.studentName} (${params.studentEmail})`)
        .text(`Roll Number: ${params.rollNumber ?? 'N/A'}`)
        .text(`Round: Round ${params.attempt.roundType} — ${ROUND_LABELS[params.attempt.roundType]}`)
        .text(`Status: ${params.attempt.status}`)
        .text(
          `Submitted: ${
            params.attempt.submittedAt
              ? new Date(params.attempt.submittedAt).toLocaleString()
              : 'N/A'
          }`
        );

      doc.moveDown();
      doc.fontSize(14).text(`Final Score: ${params.attempt.finalScore} / ${params.attempt.maxPossibleScore}`);
      if (params.attempt.metrics) {
        doc
          .fontSize(11)
          .text(`Accuracy: ${params.attempt.metrics.accuracyPct}%`)
          .text(`Average Time / Question: ${params.attempt.metrics.avgTimePerQuestionSec}s`)
          .text(
            `Batch Percentile: ${
              params.attempt.metrics.batchPercentile !== undefined
                ? `${params.attempt.metrics.batchPercentile}th`
                : 'N/A'
            }`
          );
      }

      if (params.attempt.sectionBreakdown.length > 0) {
        doc.moveDown();
        doc.fontSize(13).text('Section Breakdown:');
        doc.moveDown(0.3);
        for (const sec of params.attempt.sectionBreakdown) {
          doc
            .fontSize(10)
            .text(
              `• ${sec.section}: ${sec.score}/${sec.maxScore} (${sec.correctCount} correct, ${sec.wrongCount} wrong, ${sec.accuracyPct}% accuracy)`
            );
        }
      }
    });
  },

  buildFacultyBatchPdf(analytics: FacultyBatchAnalyticsDTO): Promise<Buffer> {
    return renderPdfToBuffer((doc) => {
      doc.fontSize(18).text(`PlacePrep — Batch Report: ${analytics.batchName}`, { align: 'center' });
      doc.moveDown();
      doc
        .fontSize(11)
        .text(`Total Students: ${analytics.totalStudents}`)
        .text(`Active Attempted Students: ${analytics.attemptedStudents}`)
        .text(`Non-Attempters: ${analytics.nonAttempters.length}`);

      doc.moveDown();
      doc.fontSize(13).text('Round-Wise Averages:');
      for (const r of analytics.roundAverages) {
        doc.fontSize(10).text(`• Round ${r.roundType} (${r.round}): ${r.avgPct}% (${r.attempts} attempts)`);
      }

      doc.moveDown();
      doc.fontSize(13).text('Top Performers:');
      for (const tp of analytics.topPerformers.slice(0, 10)) {
        doc.fontSize(10).text(`• ${tp.name}: ${tp.avgScorePct}%`);
      }

      doc.moveDown();
      doc.fontSize(13).text('Weak Topics:');
      for (const wt of analytics.weakTopics.slice(0, 10)) {
        doc.fontSize(10).text(`• ${wt.topic}: ${wt.accuracyPct}% accuracy (${wt.attempts} attempts)`);
      }
    });
  },

  buildAdminReportPdf(summary: {
    totalUsers: number;
    totalAttempts: number;
    roundAverages: Array<{ round: string; roundType: number; avgPct: number; attempts: number }>;
    departmentComparisons: Array<{ department: string; avgPct: number; attempts: number }>;
  }): Promise<Buffer> {
    return renderPdfToBuffer((doc) => {
      doc.fontSize(18).text('PlacePrep — Platform Analytics Report', { align: 'center' });
      doc.moveDown();
      doc
        .fontSize(11)
        .text(`Total Registered Users: ${summary.totalUsers}`)
        .text(`Total Completed Attempts: ${summary.totalAttempts}`);

      doc.moveDown();
      doc.fontSize(13).text('Round-Wise Averages:');
      for (const r of summary.roundAverages) {
        doc.fontSize(10).text(`• R${r.roundType} (${r.round}): ${r.avgPct}% (${r.attempts} attempts)`);
      }

      doc.moveDown();
      doc.fontSize(13).text('Department Comparisons:');
      for (const d of summary.departmentComparisons) {
        doc.fontSize(10).text(`• ${d.department}: ${d.avgPct}% (${d.attempts} attempts)`);
      }
    });
  },

  buildAssessmentReportPdf(monitor: AssessmentMonitorDTO): Promise<Buffer> {
    const { assignment, batch } = monitor;
    return renderPdfToBuffer((doc) => {
      doc.fontSize(18).text(`PlacePrep — Assessment Report: ${assignment.title}`, { align: 'center' });
      doc.moveDown(0.5);
      doc
        .fontSize(10)
        .text(`College: ${batch.orgName ?? 'N/A'}   |   Department: ${batch.deptName ?? 'N/A'}`)
        .text(`Batch: ${batch.name} (${batch.academicYear})   |   Mode: ${assignment.mode}`)
        .text(
          `Window: ${new Date(assignment.startWindow).toLocaleString()} -> ${new Date(assignment.endWindow).toLocaleString()}`
        )
        .text(
          `Batch Students: ${monitor.totalStudents}   |   Started: ${monitor.startedStudents}   |   Completed: ${monitor.completedCount}   |   Avg Score: ${monitor.avgScorePct}%   |   Flags: ${monitor.totalViolations}`
        );

      doc.moveDown();
      doc.fontSize(13).text('Candidate Scores & Round-Wise Breakdown:');
      doc.moveDown(0.4);

      for (const stu of monitor.students) {
        const totalText =
          stu.totalMaxScore !== undefined && stu.totalMaxScore > 0
            ? `${stu.totalScore ?? 0} / ${stu.totalMaxScore} (${stu.scorePct ?? 0}%)`
            : stu.scorePct !== undefined
              ? `${stu.scorePct}%`
              : 'Not Graded';

        const roundsText =
          stu.roundScores.length > 0
            ? stu.roundScores
                .map((rs) => {
                  if (rs.status === 'NOT_STARTED') return `R${rs.roundType}: -`;
                  return `R${rs.roundType}: ${rs.finalScore ?? 0}/${rs.maxPossibleScore ?? 0} (${rs.pct ?? 0}%${rs.overriddenScore !== undefined ? ' Overridden' : ''})`;
                })
                .join('  |  ')
            : 'N/A';

        doc
          .fontSize(10)
          .text(
            `• ${stu.name} (${stu.rollNumber ?? 'No Roll'}) — ${stu.email} | Year: ${stu.year ?? '-'}`
          )
          .fontSize(9)
          .text(
            `   Status: ${stu.status}  |  Total Score: ${totalText}  |  Violations: ${stu.violationsCount}  |  Pending Eval: ${stu.pendingEvalCount}`
          )
          .text(`   Rounds: ${roundsText}`);
        if (stu.skills && stu.skills.length > 0) {
          doc.fontSize(8.5).text(`   Skills: ${stu.skills.join(', ')}`);
        }
        doc.moveDown(0.35);
      }
    });
  },
};
