'use client';

import React, { useEffect, useState } from 'react';
import { AuditLogDTO } from '@mock/types';
import { Badge, Button, Card, DataTable, Input, Modal, useToast } from '@mock/ui';
import { AdminSidebarLayout } from '@/components/templates/AdminSidebarLayout';
import { auditService } from '@/services/audit.service';

export default function AuditLogsPage() {
  const { pushToast } = useToast();
  const [logs, setLogs] = useState<AuditLogDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [resourceFilter, setResourceFilter] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditLogDTO | null>(null);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const res = await auditService.list({
        resourceType: resourceFilter || undefined,
      });
      setLogs(res.data);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load audit logs', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  return (
    <AdminSidebarLayout title="Audit Logs" subtitle="Immutable log of administrative mutations and access">
      <div className="space-y-4">
        <Card className="flex flex-wrap items-center gap-3">
          <Input
            placeholder="Filter by resource (e.g. Question, Batch, User)"
            value={resourceFilter}
            onChange={(e) => setResourceFilter(e.target.value)}
            className="w-72"
          />
          <Button variant="outline" onClick={loadLogs}>
            Filter
          </Button>
        </Card>

        <DataTable
          data={logs}
          loading={loading}
          rowKey={(l) => l._id}
          columns={[
            {
              key: 'time',
              header: 'Timestamp',
              render: (l) => (
                <span className="text-xs text-slate-500">
                  {new Date(l.createdAt).toLocaleString()}
                </span>
              ),
            },
            {
              key: 'actor',
              header: 'Actor',
              render: (l) => l.actorId?.email ?? l.actorRole ?? 'System',
            },
            {
              key: 'action',
              header: 'Action',
              render: (l) => <Badge tone="info">{l.action}</Badge>,
            },
            {
              key: 'resource',
              header: 'Resource',
              render: (l) => `${l.resourceType}${l.resourceId ? ` (${l.resourceId.slice(-6)})` : ''}`,
            },
            {
              key: 'diff',
              header: 'Details',
              render: (l) => (
                <Button size="sm" variant="ghost" onClick={() => setSelectedLog(l)}>
                  Inspect Diff
                </Button>
              ),
            },
          ]}
        />
      </div>

      <Modal
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={`Audit Entry — ${selectedLog?.action ?? ''}`}
        className="max-w-2xl"
      >
        {selectedLog && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Before</p>
              <pre className="max-h-72 overflow-auto rounded-lg bg-slate-100 p-3 text-xs dark:bg-slate-950">
                {JSON.stringify(selectedLog.before ?? {}, null, 2)}
              </pre>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-slate-500">After</p>
              <pre className="max-h-72 overflow-auto rounded-lg bg-slate-100 p-3 text-xs dark:bg-slate-950">
                {JSON.stringify(selectedLog.after ?? {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </AdminSidebarLayout>
  );
}
