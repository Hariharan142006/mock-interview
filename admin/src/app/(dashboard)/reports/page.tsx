'use client';

import React from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { Button, Card, useToast } from '@mock/ui';
import { AdminSidebarLayout } from '@/components/templates/AdminSidebarLayout';
import { adminAnalyticsService } from '@/services/analytics.service';

export default function AdminReportsPage() {
  const { pushToast } = useToast();

  const handleDownload = async (format: 'pdf' | 'excel' | 'csv') => {
    try {
      await adminAnalyticsService.downloadReport(format);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  };

  return (
    <AdminSidebarLayout
      title="Report Center"
      subtitle="Export platform-wide placement readiness analytics in PDF, Excel, or CSV"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="space-y-3">
          <div className="flex items-center gap-2 text-base font-semibold">
            <FileText className="h-5 w-5 text-emerald-600" />
            <span>PDF Executive Report</span>
          </div>
          <p className="text-xs text-slate-500">
            Printable summary of platform users, round averages, and department benchmarks.
          </p>
          <Button variant="secondary" size="sm" onClick={() => handleDownload('pdf')}>
            <Download className="h-4 w-4" />
            Download PDF
          </Button>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2 text-base font-semibold">
            <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
            <span>Excel Workbook (.xlsx)</span>
          </div>
          <p className="text-xs text-slate-500">
            Multi-sheet workbook containing round-wise and department-wise statistics.
          </p>
          <Button variant="secondary" size="sm" onClick={() => handleDownload('excel')}>
            <Download className="h-4 w-4" />
            Download Excel
          </Button>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2 text-base font-semibold">
            <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
            <span>CSV Data Export</span>
          </div>
          <p className="text-xs text-slate-500">
            Lightweight tabular CSV export for BI tools and external spreadsheets.
          </p>
          <Button variant="outline" size="sm" onClick={() => handleDownload('csv')}>
            <Download className="h-4 w-4" />
            Download CSV
          </Button>
        </Card>
      </div>
    </AdminSidebarLayout>
  );
}
