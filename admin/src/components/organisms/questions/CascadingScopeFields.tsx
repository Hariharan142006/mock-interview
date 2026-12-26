'use client';

import React, { useMemo } from 'react';
import { BatchDTO, DepartmentDTO, OrganizationDTO } from '@mock/types';
import { FormField, Select } from '@mock/ui';

export interface ScopeValue {
  orgId: string;
  departmentId: string;
  batchId: string;
}

export const CascadingScopeFields: React.FC<{
  idPrefix: string;
  orgs: OrganizationDTO[];
  departments: DepartmentDTO[];
  batches: BatchDTO[];
  value: ScopeValue;
  onChange: (next: ScopeValue) => void;
}> = ({ idPrefix, orgs, departments, batches, value, onChange }) => {
  const filteredDepartments = useMemo(
    () => (value.orgId ? departments.filter((d) => d.orgId === value.orgId) : departments),
    [departments, value.orgId]
  );

  const filteredBatches = useMemo(() => {
    if (value.departmentId) {
      return batches.filter((b) => b.departmentId === value.departmentId);
    }
    if (value.orgId) {
      return batches.filter((b) => b.orgId === value.orgId);
    }
    return batches;
  }, [batches, value.orgId, value.departmentId]);

  return (
    <div className="grid gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60 sm:grid-cols-3">
      <FormField label="College (Optional)" htmlFor={`${idPrefix}-org`}>
        <Select
          id={`${idPrefix}-org`}
          value={value.orgId}
          onChange={(e) => onChange({ orgId: e.target.value, departmentId: '', batchId: '' })}
        >
          <option value="">Global (All Colleges)</option>
          {orgs.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name} ({o.code})
            </option>
          ))}
        </Select>
      </FormField>

      <FormField label="Department (Optional)" htmlFor={`${idPrefix}-dept`}>
        <Select
          id={`${idPrefix}-dept`}
          value={value.departmentId}
          onChange={(e) => {
            const deptId = e.target.value;
            const dept = departments.find((d) => d.id === deptId);
            onChange({
              orgId: dept ? dept.orgId : value.orgId,
              departmentId: deptId,
              batchId: '',
            });
          }}
        >
          <option value="">All Departments</option>
          {filteredDepartments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.code})
            </option>
          ))}
        </Select>
      </FormField>

      <FormField label="Batch (Optional)" htmlFor={`${idPrefix}-batch`}>
        <Select
          id={`${idPrefix}-batch`}
          value={value.batchId}
          onChange={(e) => {
            const bId = e.target.value;
            const b = batches.find((item) => item.id === bId);
            onChange({
              orgId: b ? b.orgId : value.orgId,
              departmentId: b ? b.departmentId : value.departmentId,
              batchId: bId,
            });
          }}
        >
          <option value="">All Batches</option>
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
