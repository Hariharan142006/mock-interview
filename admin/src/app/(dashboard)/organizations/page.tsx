'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { BatchDTO, DepartmentDTO, OrganizationDTO, UserProfile, UserRole } from '@mock/types';
import {
  Badge,
  Button,
  Card,
  DataTable,
  FormField,
  Input,
  Modal,
  MultiSelect,
  Select,
  useToast,
} from '@mock/ui';
import { AdminSidebarLayout } from '@/components/templates/AdminSidebarLayout';
import { orgsService } from '@/services/orgs.service';
import { adminUsersService } from '@/services/users.service';

type EntityTab = 'batches' | 'departments' | 'organizations';

export default function OrganizationsPage() {
  const { pushToast } = useToast();
  const [orgs, setOrgs] = useState<OrganizationDTO[]>([]);
  const [depts, setDepts] = useState<DepartmentDTO[]>([]);
  const [batches, setBatches] = useState<BatchDTO[]>([]);
  const [facultyList, setFacultyList] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<EntityTab>('batches');

  // Create forms
  const [orgName, setOrgName] = useState('');
  const [orgCode, setOrgCode] = useState('');
  const [orgDomain, setOrgDomain] = useState('');

  const [deptOrgId, setDeptOrgId] = useState('');
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');

  const [batchOrgId, setBatchOrgId] = useState('');
  const [batchDeptId, setBatchDeptId] = useState('');
  const [batchName, setBatchName] = useState('');
  const [academicYear, setAcademicYear] = useState('2025-2026');
  const [batchFacultyIds, setBatchFacultyIds] = useState<string[]>([]);

  // Edit modals
  const [editOrg, setEditOrg] = useState<OrganizationDTO | null>(null);
  const [editDept, setEditDept] = useState<DepartmentDTO | null>(null);
  const [editBatch, setEditBatch] = useState<BatchDTO | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'org' | 'dept' | 'batch';
    id: string;
    label: string;
  } | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [o, d, b, f] = await Promise.all([
        orgsService.listOrganizations(),
        orgsService.listDepartments(),
        orgsService.listBatches(),
        adminUsersService.list({ role: UserRole.FACULTY, limit: 100 }),
      ]);
      setOrgs(o);
      setDepts(d);
      setBatches(b);
      setFacultyList(f.data);
      if (o[0] && !deptOrgId) setDeptOrgId(o[0].id);
      if (o[0] && !batchOrgId) setBatchOrgId(o[0].id);
      if (d[0] && !batchDeptId) setBatchDeptId(d[0].id);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load organizations', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await orgsService.createOrganization({
        name: orgName,
        code: orgCode,
        domain: orgDomain || undefined,
      });
      setOrgName('');
      setOrgCode('');
      setOrgDomain('');
      pushToast('Organization created', 'success');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to create organization', 'error');
    }
  };

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await orgsService.createDepartment({ orgId: deptOrgId, name: deptName, code: deptCode });
      setDeptName('');
      setDeptCode('');
      pushToast('Department created', 'success');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to create department', 'error');
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await orgsService.createBatch({
        orgId: batchOrgId,
        departmentId: batchDeptId,
        name: batchName,
        academicYear,
        facultyIds: batchFacultyIds,
      });
      setBatchName('');
      setBatchFacultyIds([]);
      pushToast('Batch created and faculty assigned', 'success');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to create batch', 'error');
    }
  };

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editOrg) return;
    try {
      await orgsService.updateOrganization(editOrg.id, {
        name: editOrg.name,
        code: editOrg.code,
        domain: editOrg.domain,
        isActive: editOrg.isActive,
      });
      pushToast('Organization updated', 'success');
      setEditOrg(null);
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update organization', 'error');
    }
  };

  const handleSaveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDept) return;
    try {
      await orgsService.updateDepartment(editDept.id, {
        name: editDept.name,
        code: editDept.code,
      });
      pushToast('Department updated', 'success');
      setEditDept(null);
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update department', 'error');
    }
  };

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editBatch) return;
    try {
      await orgsService.updateBatch(editBatch.id, {
        name: editBatch.name,
        academicYear: editBatch.academicYear,
        doubleEvaluation: editBatch.doubleEvaluation,
        facultyIds: editBatch.facultyIds,
      });
      pushToast('Batch & faculty assignments updated', 'success');
      setEditBatch(null);
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update batch', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === 'org') await orgsService.deleteOrganization(deleteTarget.id);
      if (deleteTarget.kind === 'dept') await orgsService.deleteDepartment(deleteTarget.id);
      if (deleteTarget.kind === 'batch') await orgsService.deleteBatch(deleteTarget.id);
      pushToast(`Deleted ${deleteTarget.label}`, 'success');
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const orgNameMap = new Map(orgs.map((o) => [o.id, o.name]));
  const deptNameMap = new Map(depts.map((d) => [d.id, d.name]));
  const facultyNameMap = new Map(facultyList.map((f) => [f.id, f.name]));
  const facultyOptions = useMemo(
    () =>
      facultyList.map((f) => ({
        value: f.id,
        label: f.name,
        sublabel: f.email,
      })),
    [facultyList]
  );

  return (
    <AdminSidebarLayout
      title="Organizations, Departments & Batches"
      subtitle="Manage college hierarchy and student cohorts"
    >
      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <h2 className="mb-4 text-base font-semibold">Add College / Organization</h2>
            <form onSubmit={handleCreateOrg} className="space-y-3">
              <FormField label="College Name" htmlFor="org-name" required>
                <Input
                  id="org-name"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Code" htmlFor="org-code" required>
                <Input
                  id="org-code"
                  value={orgCode}
                  onChange={(e) => setOrgCode(e.target.value)}
                  placeholder="AIT"
                  required
                />
              </FormField>
              <FormField label="Email Domain" htmlFor="org-domain">
                <Input
                  id="org-domain"
                  value={orgDomain}
                  onChange={(e) => setOrgDomain(e.target.value)}
                  placeholder="ait.edu"
                />
              </FormField>
              <Button type="submit" variant="secondary" className="w-full">
                Create Organization
              </Button>
            </form>
          </Card>

          <Card>
            <h2 className="mb-4 text-base font-semibold">Add Department</h2>
            <form onSubmit={handleCreateDept} className="space-y-3">
              <FormField label="Organization" htmlFor="dept-org" required>
                <Select
                  id="dept-org"
                  value={deptOrgId}
                  onChange={(e) => setDeptOrgId(e.target.value)}
                  required
                >
                  <option value="">Select organization</option>
                  {orgs.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({o.code})
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Department Name" htmlFor="dept-name" required>
                <Input
                  id="dept-name"
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  placeholder="Computer Science"
                  required
                />
              </FormField>
              <FormField label="Department Code" htmlFor="dept-code" required>
                <Input
                  id="dept-code"
                  value={deptCode}
                  onChange={(e) => setDeptCode(e.target.value)}
                  placeholder="CSE"
                  required
                />
              </FormField>
              <Button type="submit" variant="secondary" className="w-full">
                Create Department
              </Button>
            </form>
          </Card>

          <Card>
            <h2 className="mb-4 text-base font-semibold">Add Batch</h2>
            <form onSubmit={handleCreateBatch} className="space-y-3">
              <FormField label="Organization" htmlFor="batch-org" required>
                <Select
                  id="batch-org"
                  value={batchOrgId}
                  onChange={(e) => {
                    const nextOrg = e.target.value;
                    setBatchOrgId(nextOrg);
                    const firstDept = depts.find((d) => d.orgId === nextOrg);
                    setBatchDeptId(firstDept?.id ?? '');
                  }}
                  required
                >
                  <option value="">Select organization</option>
                  {orgs.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Department" htmlFor="batch-dept" required>
                <Select
                  id="batch-dept"
                  value={batchDeptId}
                  onChange={(e) => setBatchDeptId(e.target.value)}
                  required
                >
                  <option value="">Select department</option>
                  {depts
                    .filter((d) => !batchOrgId || d.orgId === batchOrgId)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                </Select>
              </FormField>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <FormField label="Batch Name" htmlFor="batch-name" required>
                  <Input
                    id="batch-name"
                    value={batchName}
                    onChange={(e) => setBatchName(e.target.value)}
                    placeholder="CSE-2026-A"
                    required
                  />
                </FormField>
                <FormField label="Year" htmlFor="batch-year" required>
                  <Input
                    id="batch-year"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    required
                  />
                </FormField>
              </div>
              <FormField label="Assign Faculty" htmlFor="batch-faculty">
                <MultiSelect
                  id="batch-faculty"
                  options={facultyOptions}
                  value={batchFacultyIds}
                  onChange={setBatchFacultyIds}
                  placeholder="Select faculty"
                  searchPlaceholder="Search faculty by name or email..."
                  emptyMessage="No faculty accounts created yet."
                />
              </FormField>

              <Button type="submit" variant="secondary" className="w-full">
                Create Batch
              </Button>
            </form>
          </Card>
        </div>

        {/* Entity switcher tabs */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'batches', label: `Batches (${batches.length})` },
              { id: 'departments', label: `Departments (${depts.length})` },
              { id: 'organizations', label: `Colleges / Organizations (${orgs.length})` },
            ] as const
          ).map((t) => (
            <Button
              key={t.id}
              size="sm"
              variant={activeTab === t.id ? 'secondary' : 'outline'}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </Button>
          ))}
        </div>

        {activeTab === 'batches' && (
          <DataTable
            data={batches}
            loading={loading}
            rowKey={(b) => b.id}
            emptyMessage="No batches created yet."
            columns={[
              { key: 'name', header: 'Batch', render: (b) => <span className="font-medium">{b.name}</span> },
              { key: 'org', header: 'Organization', render: (b) => orgNameMap.get(b.orgId) ?? b.orgId },
              { key: 'dept', header: 'Department', render: (b) => deptNameMap.get(b.departmentId) ?? b.departmentId },
              { key: 'year', header: 'Academic Year', render: (b) => b.academicYear },
              { key: 'students', header: 'Students', render: (b) => <Badge tone="info">{b.studentCount ?? 0}</Badge> },
              {
                key: 'faculty',
                header: 'Assigned Faculty',
                render: (b) => {
                  const ids = Array.from(new Set([...(b.facultyIds ?? []), ...(b.evaluatorIds ?? [])]));
                  if (ids.length === 0) {
                    return <Badge tone="warning">Unassigned</Badge>;
                  }
                  return (
                    <div className="flex flex-wrap gap-1">
                      {ids.map((id) => (
                        <Badge key={id} tone="info">
                          {facultyNameMap.get(id) ?? 'Faculty'}
                        </Badge>
                      ))}
                    </div>
                  );
                },
              },
              {
                key: 'doubleEval',
                header: 'Double Eval',
                render: (b) => (
                  <Badge tone={b.doubleEvaluation ? 'success' : 'neutral'}>
                    {b.doubleEvaluation ? 'Enabled' : 'Single'}
                  </Badge>
                ),
              },
              {
                key: 'actions',
                header: 'Actions',
                render: (b) => (
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => setEditBatch(b)}>
                      <Pencil className="h-3.5 w-3.5" />
                      Edit / Assign Faculty
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => setDeleteTarget({ kind: 'batch', id: b.id, label: b.name })}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        )}

        {activeTab === 'departments' && (
          <DataTable
            data={depts}
            loading={loading}
            rowKey={(d) => d.id}
            emptyMessage="No departments created yet."
            columns={[
              { key: 'name', header: 'Department', render: (d) => <span className="font-medium">{d.name}</span> },
              { key: 'code', header: 'Code', render: (d) => <Badge tone="info">{d.code}</Badge> },
              { key: 'org', header: 'Organization', render: (d) => orgNameMap.get(d.orgId) ?? d.orgId },
              {
                key: 'actions',
                header: 'Actions',
                render: (d) => (
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => setEditDept(d)}>
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => setDeleteTarget({ kind: 'dept', id: d.id, label: d.name })}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        )}

        {activeTab === 'organizations' && (
          <DataTable
            data={orgs}
            loading={loading}
            rowKey={(o) => o.id}
            emptyMessage="No organizations created yet."
            columns={[
              { key: 'name', header: 'College / Organization', render: (o) => <span className="font-medium">{o.name}</span> },
              { key: 'code', header: 'Code', render: (o) => <Badge tone="info">{o.code}</Badge> },
              { key: 'domain', header: 'Domain', render: (o) => o.domain ?? '—' },
              {
                key: 'status',
                header: 'Status',
                render: (o) => (
                  <Badge tone={o.isActive ? 'success' : 'danger'}>
                    {o.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                ),
              },
              {
                key: 'actions',
                header: 'Actions',
                render: (o) => (
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => setEditOrg(o)}>
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => setDeleteTarget({ kind: 'org', id: o.id, label: o.name })}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </div>

      {/* Edit Organization Modal */}
      <Modal open={Boolean(editOrg)} onClose={() => setEditOrg(null)} title="Edit College / Organization">
        {editOrg && (
          <form onSubmit={handleSaveOrg} className="space-y-3">
            <FormField label="College Name" htmlFor="e-org-name" required>
              <Input
                id="e-org-name"
                value={editOrg.name}
                onChange={(e) => setEditOrg({ ...editOrg, name: e.target.value })}
                required
              />
            </FormField>
            <FormField label="Code" htmlFor="e-org-code" required>
              <Input
                id="e-org-code"
                value={editOrg.code}
                onChange={(e) => setEditOrg({ ...editOrg, code: e.target.value })}
                required
              />
            </FormField>
            <FormField label="Email Domain" htmlFor="e-org-dom">
              <Input
                id="e-org-dom"
                value={editOrg.domain ?? ''}
                onChange={(e) => setEditOrg({ ...editOrg, domain: e.target.value })}
              />
            </FormField>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={editOrg.isActive}
                onChange={(e) => setEditOrg({ ...editOrg, isActive: e.target.checked })}
              />
              Active
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditOrg(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="secondary">
                Save
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Department Modal */}
      <Modal open={Boolean(editDept)} onClose={() => setEditDept(null)} title="Edit Department">
        {editDept && (
          <form onSubmit={handleSaveDept} className="space-y-3">
            <FormField label="Department Name" htmlFor="e-dept-name" required>
              <Input
                id="e-dept-name"
                value={editDept.name}
                onChange={(e) => setEditDept({ ...editDept, name: e.target.value })}
                required
              />
            </FormField>
            <FormField label="Department Code" htmlFor="e-dept-code" required>
              <Input
                id="e-dept-code"
                value={editDept.code}
                onChange={(e) => setEditDept({ ...editDept, code: e.target.value })}
                required
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditDept(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="secondary">
                Save
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Batch Modal */}
      <Modal open={Boolean(editBatch)} onClose={() => setEditBatch(null)} title="Edit Batch">
        {editBatch && (
          <form onSubmit={handleSaveBatch} className="space-y-3">
            <FormField label="Batch Name" htmlFor="e-batch-name" required>
              <Input
                id="e-batch-name"
                value={editBatch.name}
                onChange={(e) => setEditBatch({ ...editBatch, name: e.target.value })}
                required
              />
            </FormField>
            <FormField label="Academic Year" htmlFor="e-batch-year" required>
              <Input
                id="e-batch-year"
                value={editBatch.academicYear}
                onChange={(e) => setEditBatch({ ...editBatch, academicYear: e.target.value })}
                required
              />
            </FormField>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={editBatch.doubleEvaluation}
                onChange={(e) =>
                  setEditBatch({ ...editBatch, doubleEvaluation: e.target.checked })
                }
              />
              Enable Double Evaluation
            </label>

            <FormField label="Assigned Faculty Monitors" htmlFor="e-batch-faculty">
              <MultiSelect
                id="e-batch-faculty"
                options={facultyOptions}
                value={editBatch.facultyIds}
                onChange={(nextIds) => setEditBatch({ ...editBatch, facultyIds: nextIds })}
                placeholder="Select faculty monitors"
                searchPlaceholder="Search faculty by name or email..."
                emptyMessage="No faculty accounts found."
              />
            </FormField>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditBatch(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="secondary">
                Save
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Confirm Delete"
        description="This action cannot be undone."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Are you sure you want to delete <span className="font-semibold">{deleteTarget?.label}</span>?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleConfirmDelete}>
              Delete
            </Button>
          </div>
        </div>
      </Modal>
    </AdminSidebarLayout>
  );
}
