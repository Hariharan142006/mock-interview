export interface OrganizationDTO {
  id: string;
  name: string;
  code: string;
  domain?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentDTO {
  id: string;
  orgId: string;
  name: string;
  code: string;
  createdAt: string;
  updatedAt: string;
}

export interface BatchDTO {
  id: string;
  orgId: string;
  departmentId: string;
  name: string;
  academicYear: string;
  facultyIds: string[];
  evaluatorIds: string[];
  doubleEvaluation: boolean;
  studentCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface FacultyBatchStudentMonitorDTO {
  id: string;
  name: string;
  email: string;
  rollNumber?: string;
  year?: number;
  skills: string[];
  isActive: boolean;
  totalAttempts: number;
  inProgressAttemptId?: string;
  inProgressRound?: number;
  roundsCompleted: number[];
  avgScorePct: number | null;
  pendingEvalCount: number;
  violationsCount: number;
  lastActiveAt?: string;
  roundScores: Record<
    string,
    { avgPct: number; attempts: number; latestStatus: string; latestAttemptId: string }
  >;
}

export interface FacultyBatchMonitorDTO {
  batch: BatchDTO & { orgName?: string; deptName?: string };
  totalStudents: number;
  activeStudentsCount: number;
  inProgressCount: number;
  batchAvgPct: number;
  totalViolations: number;
  students: FacultyBatchStudentMonitorDTO[];
}
