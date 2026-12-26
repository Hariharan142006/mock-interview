'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import {
  BatchDTO,
  DepartmentDTO,
  OrganizationDTO,
  UserProfile,
  UserRole,
} from '@mock/types';
import {
  Badge,
  Button,
  Card,
  DataTable,
  FormField,
  Input,
  Modal,
  Select,
  useToast,
} from '@mock/ui';
import { AdminSidebarLayout } from '@/components/templates/AdminSidebarLayout';
import { orgsService } from '@/services/orgs.service';
import { adminUsersService } from '@/services/users.service';

interface HierarchyValue {
  orgId: string;
  departmentId: string;
  batchId: string;
}

const CascadingOrgFields: React.FC<{
  orgs: OrganizationDTO[];
  departments: DepartmentDTO[];
  batches: BatchDTO[];
  value: HierarchyValue;
  onChange: (next: HierarchyValue) => void;
  idPrefix: string;
}> = ({ orgs, departments, batches, value, onChange, idPrefix }) => {
  const filteredDepts = useMemo(
    () => (value.orgId ? departments.filter((d) => d.orgId === value.orgId) : []),
    [departments, value.orgId]
  );

  const filteredBatches = useMemo(
    () =>
      value.departmentId
        ? batches.filter((b) => b.departmentId === value.departmentId)
        : [],
    [batches, value.departmentId]
  );

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <FormField label="College / Organization" htmlFor={`${idPrefix}-org`}>
        <Select
          id={`${idPrefix}-org`}
          value={value.orgId}
          onChange={(e) =>
            onChange({
              orgId: e.target.value,
              departmentId: '',
              batchId: '',
            })
          }
        >
          <option value="">Select college</option>
          {orgs.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name} ({o.code})
            </option>
          ))}
        </Select>
      </FormField>

      <FormField label="Department" htmlFor={`${idPrefix}-dept`}>
        <Select
          id={`${idPrefix}-dept`}
          value={value.departmentId}
          disabled={!value.orgId}
          onChange={(e) =>
            onChange({
              ...value,
              departmentId: e.target.value,
              batchId: '',
            })
          }
        >
          <option value="">
            {value.orgId ? 'Select department' : 'Select college first'}
          </option>
          {filteredDepts.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.code})
            </option>
          ))}
        </Select>
      </FormField>

      <FormField label="Batch" htmlFor={`${idPrefix}-batch`}>
        <Select
          id={`${idPrefix}-batch`}
          value={value.batchId}
          disabled={!value.departmentId}
          onChange={(e) => onChange({ ...value, batchId: e.target.value })}
        >
          <option value="">
            {value.departmentId ? 'Select batch' : 'Select department first'}
          </option>
          {filteredBatches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.academicYear})
            </option>
          ))}
        </Select>
      </FormField>
    </div>
  );
};

export default function AdminUsersPage() {
  const { pushToast } = useToast();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [orgs, setOrgs] = useState<OrganizationDTO[]>([]);
  const [departments, setDepartments] = useState<DepartmentDTO[]>([]);
  const [batches, setBatches] = useState<BatchDTO[]>([]);

  const [roleFilter, setRoleFilter] = useState('');
  const [filterOrgId, setFilterOrgId] = useState('');
  const [filterDeptId, setFilterDeptId] = useState('');
  const [filterBatchId, setFilterBatchId] = useState('');
  const [search, setSearch] = useState('');

  // Create Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('Welcome@123');
  const [rollNumber, setRollNumber] = useState('');
  const [year, setYear] = useState('4');
  const [role, setRole] = useState<UserRole>(UserRole.STUDENT);
  const [createHierarchy, setCreateHierarchy] = useState<HierarchyValue>({
    orgId: '',
    departmentId: '',
    batchId: '',
  });

  // Edit Modal state
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editRollNumber, setEditRollNumber] = useState('');
  const [editYear, setEditYear] = useState('');
  const [editRole, setEditRole] = useState<UserRole>(UserRole.STUDENT);
  const [editActive, setEditActive] = useState(true);
  const [editHierarchy, setEditHierarchy] = useState<HierarchyValue>({
    orgId: '',
    departmentId: '',
    batchId: '',
  });

  // Delete Confirmation state
  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [deleting, setDeleting] = useState(false);

  // CSV Import Modal state
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('name,email,role,rollNumber,year,skills\n');
  const [importHierarchy, setImportHierarchy] = useState<HierarchyValue>({
    orgId: '',
    departmentId: '',
    batchId: '',
  });
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [uRes, oRes, dRes, bRes] = await Promise.all([
        adminUsersService.list({
          role: roleFilter || undefined,
          orgId: filterOrgId || undefined,
          departmentId: filterDeptId || undefined,
          batchId: filterBatchId || undefined,
          search: search || undefined,
        }),
        orgsService.listOrganizations(),
        orgsService.listDepartments(),
        orgsService.listBatches(),
      ]);
      setUsers(uRes.data);
      setOrgs(oRes);
      setDepartments(dRes);
      setBatches(bRes);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load users', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [roleFilter, filterOrgId, filterDeptId, filterBatchId]);

  const filterDepartments = useMemo(
    () => (filterOrgId ? departments.filter((d) => d.orgId === filterOrgId) : departments),
    [departments, filterOrgId]
  );

  const filterBatches = useMemo(() => {
    if (filterDeptId) return batches.filter((b) => b.departmentId === filterDeptId);
    if (filterOrgId) return batches.filter((b) => b.orgId === filterOrgId);
    return batches;
  }, [batches, filterOrgId, filterDeptId]);

  const hasActiveFilters = Boolean(
    search.trim() || roleFilter || filterOrgId || filterDeptId || filterBatchId
  );

  const resetFilters = () => {
    setSearch('');
    setRoleFilter('');
    setFilterOrgId('');
    setFilterDeptId('');
    setFilterBatchId('');
  };

  const orgMap = useMemo(() => new Map(orgs.map((o) => [o.id, o.code])), [orgs]);
  const deptMap = useMemo(
    () => new Map(departments.map((d) => [d.id, d.code])),
    [departments]
  );
  const batchMap = useMemo(() => new Map(batches.map((b) => [b.id, b.name])), [batches]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminUsersService.create({
        name,
        email,
        password,
        role,
        rollNumber: rollNumber.trim() || undefined,
        year: year ? Number(year) : undefined,
        orgId: createHierarchy.orgId || undefined,
        departmentId: createHierarchy.departmentId || undefined,
        batchId: createHierarchy.batchId || undefined,
      });
      setCreateOpen(false);
      setName('');
      setEmail('');
      setRollNumber('');
      setPassword('Welcome@123');
      setCreateHierarchy({ orgId: '', departmentId: '', batchId: '' });
      pushToast('User created successfully', 'success');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to create user', 'error');
    }
  };

  const openEditModal = (u: UserProfile) => {
    setEditingUser(u);
    setEditName(u.name);
    setEditEmail(u.email);
    setEditPassword('');
    setEditRollNumber(u.rollNumber ?? '');
    setEditYear(u.year ? String(u.year) : '');
    setEditRole(u.role);
    setEditActive(u.isActive);
    setEditHierarchy({
      orgId: u.orgId ?? '',
      departmentId: u.departmentId ?? '',
      batchId: u.batchId ?? '',
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    try {
      await adminUsersService.update(editingUser.id, {
        name: editName,
        email: editEmail,
        ...(editPassword.trim().length > 0 ? { password: editPassword.trim() } : {}),
        role: editRole,
        rollNumber: editRollNumber.trim() || null,
        year: editYear ? Number(editYear) : null,
        isActive: editActive,
        orgId: editHierarchy.orgId || null,
        departmentId: editHierarchy.departmentId || null,
        batchId: editHierarchy.batchId || null,
      });
      pushToast('User updated successfully', 'success');
      setEditingUser(null);
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update user', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminUsersService.remove(deleteTarget.id);
      pushToast(`Deleted ${deleteTarget.name}`, 'success');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to delete user', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const summary = await adminUsersService.bulkImportCsv({
        csvText,
        orgId: importHierarchy.orgId || undefined,
        departmentId: importHierarchy.departmentId || undefined,
        batchId: importHierarchy.batchId || undefined,
      });
      pushToast(
        `Imported: ${summary.createdCount} created, ${summary.updatedCount} updated, ${summary.failedRows.length} failed`,
        summary.failedRows.length > 0 ? 'info' : 'success'
      );
      setImportOpen(false);
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Bulk import failed', 'error');
    }
  };

  const toggleActive = async (user: UserProfile) => {
    try {
      await adminUsersService.update(user.id, { isActive: !user.isActive });
      pushToast(`User ${user.isActive ? 'deactivated' : 'activated'}`, 'success');
      await loadData();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update status', 'error');
    }
  };

  return (
    <AdminSidebarLayout
      title="Users & Bulk Import"
      subtitle="Manage students, faculty, and administrators"
    >
      <div className="space-y-5">
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              placeholder="Search name, email, roll..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') loadData();
              }}
              className="w-56"
            />
            <Select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="w-36"
            >
              <option value="">All Roles</option>
              <option value={UserRole.STUDENT}>Student</option>
              <option value={UserRole.FACULTY}>Faculty</option>
              <option value={UserRole.SUPER_ADMIN}>Super Admin</option>
            </Select>
            <Select
              value={filterOrgId}
              onChange={(e) => {
                setFilterOrgId(e.target.value);
                setFilterDeptId('');
                setFilterBatchId('');
              }}
              className="w-44"
            >
              <option value="">All Colleges</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({o.code})
                </option>
              ))}
            </Select>
            <Select
              value={filterDeptId}
              onChange={(e) => {
                setFilterDeptId(e.target.value);
                setFilterBatchId('');
              }}
              className="w-44"
            >
              <option value="">All Departments</option>
              {filterDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </Select>
            <Select
              value={filterBatchId}
              onChange={(e) => setFilterBatchId(e.target.value)}
              className="w-40"
            >
              <option value="">All Batches</option>
              {filterBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
            <Button variant="outline" onClick={loadData}>
              Search
            </Button>
            {hasActiveFilters && (
              <Button variant="ghost" onClick={resetFilters}>
                Reset
              </Button>
            )}
          </div>

          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              CSV Bulk Import
            </Button>
            <Button variant="secondary" onClick={() => setCreateOpen(true)}>
              Add User
            </Button>
          </div>
        </Card>

        <DataTable
          data={users}
          loading={loading}
          rowKey={(u) => u.id}
          columns={[
            {
              key: 'name',
              header: 'User',
              render: (u) => (
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">{u.name}</p>
                  <p className="text-xs text-slate-500">{u.email}</p>
                </div>
              ),
            },
            { key: 'role', header: 'Role', render: (u) => <Badge tone="info">{u.role}</Badge> },
            {
              key: 'cohort',
              header: 'College / Dept / Batch',
              render: (u) => {
                const parts = [
                  u.orgId ? orgMap.get(u.orgId) : null,
                  u.departmentId ? deptMap.get(u.departmentId) : null,
                  u.batchId ? batchMap.get(u.batchId) : null,
                ].filter(Boolean);
                return (
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    {parts.length > 0 ? parts.join(' • ') : '—'}
                  </span>
                );
              },
            },
            { key: 'roll', header: 'Roll No.', render: (u) => u.rollNumber ?? '—' },
            {
              key: 'status',
              header: 'Status',
              render: (u) => (
                <Badge tone={u.isActive ? 'success' : 'danger'}>
                  {u.isActive ? 'Active' : 'Inactive'}
                </Badge>
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              render: (u) => (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openEditModal(u)}
                    aria-label={`Edit ${u.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => toggleActive(u)}>
                    {u.isActive ? 'Deactivate' : 'Activate'}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setDeleteTarget(u)}
                    aria-label={`Delete ${u.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </div>

      {/* Create User Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create User"
        className="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Full Name" htmlFor="u-name" required>
              <Input
                id="u-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Email" htmlFor="u-email" required>
              <Input
                id="u-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Password" htmlFor="u-pass" hint="Minimum 8 characters" required>
              <Input
                id="u-pass"
                type="password"
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Role" htmlFor="u-role">
              <Select
                id="u-role"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
              >
                <option value={UserRole.STUDENT}>STUDENT</option>
                <option value={UserRole.FACULTY}>FACULTY</option>
                <option value={UserRole.SUPER_ADMIN}>SUPER_ADMIN</option>
              </Select>
            </FormField>
            <FormField label="Roll Number (Optional)" htmlFor="u-roll">
              <Input
                id="u-roll"
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value)}
                placeholder="AIT26-031"
              />
            </FormField>
          </div>

          <CascadingOrgFields
            orgs={orgs}
            departments={departments}
            batches={batches}
            value={createHierarchy}
            onChange={setCreateHierarchy}
            idPrefix="create"
          />

          <FormField label="Academic Year (Optional)" htmlFor="u-year">
            <Select id="u-year" value={year} onChange={(e) => setYear(e.target.value)}>
              <option value="">Not specified</option>
              <option value="1">1st Year</option>
              <option value="2">2nd Year</option>
              <option value="3">3rd Year</option>
              <option value="4">4th Year</option>
            </Select>
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="secondary">
              Create
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title={`Edit User — ${editingUser?.name ?? ''}`}
        className="max-w-2xl"
      >
        <form onSubmit={handleSaveEdit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Full Name" htmlFor="eu-name" required>
              <Input
                id="eu-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Email" htmlFor="eu-email" required>
              <Input
                id="eu-email"
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                required
              />
            </FormField>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <FormField
              label="New Password (Optional)"
              htmlFor="eu-pass"
              hint="Leave blank to keep existing; min 8 chars if changed"
            >
              <Input
                id="eu-pass"
                type="password"
                minLength={editPassword.length > 0 ? 8 : undefined}
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                placeholder="••••••••"
              />
            </FormField>
            <FormField label="Role" htmlFor="eu-role">
              <Select
                id="eu-role"
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as UserRole)}
              >
                <option value={UserRole.STUDENT}>STUDENT</option>
                <option value={UserRole.FACULTY}>FACULTY</option>
                <option value={UserRole.SUPER_ADMIN}>SUPER_ADMIN</option>
              </Select>
            </FormField>
            <FormField label="Roll Number" htmlFor="eu-roll">
              <Input
                id="eu-roll"
                value={editRollNumber}
                onChange={(e) => setEditRollNumber(e.target.value)}
              />
            </FormField>
          </div>

          <CascadingOrgFields
            orgs={orgs}
            departments={departments}
            batches={batches}
            value={editHierarchy}
            onChange={setEditHierarchy}
            idPrefix="edit"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <FormField label="Academic Year" htmlFor="eu-year" className="w-44">
              <Select
                id="eu-year"
                value={editYear}
                onChange={(e) => setEditYear(e.target.value)}
              >
                <option value="">Not specified</option>
                <option value="1">1st Year</option>
                <option value="2">2nd Year</option>
                <option value="3">3rd Year</option>
                <option value="4">4th Year</option>
              </Select>
            </FormField>

            <label className="mt-5 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
              />
              Account Active
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setEditingUser(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="secondary">
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete User"
        description="This action permanently deletes the user account and active sessions."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Are you sure you want to delete{' '}
            <span className="font-semibold text-slate-900 dark:text-white">
              {deleteTarget?.name}
            </span>{' '}
            ({deleteTarget?.email})?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={handleConfirmDelete}>
              Delete Permanently
            </Button>
          </div>
        </div>
      </Modal>

      {/* CSV Bulk Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="CSV Bulk User Import"
        className="max-w-2xl"
      >
        <form onSubmit={handleImport} className="space-y-3">
          <CascadingOrgFields
            orgs={orgs}
            departments={departments}
            batches={batches}
            value={importHierarchy}
            onChange={setImportHierarchy}
            idPrefix="imp"
          />
          <FormField
            label="CSV Content"
            htmlFor="imp-csv"
            hint="Columns: name,email,role,rollNumber,year,skills (pipe-separated)"
          >
            <textarea
              id="imp-csv"
              rows={7}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="secondary">
              Run Import
            </Button>
          </div>
        </form>
      </Modal>
    </AdminSidebarLayout>
  );
}
