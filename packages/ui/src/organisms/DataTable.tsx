'use client';

import React from 'react';
import { Inbox } from 'lucide-react';
import { cn } from '@mock/utils';
import { Skeleton } from '../atoms/Skeleton';

export interface DataColumn<T> {
  key: string;
  header: string;
  render: (row: T, index: number) => React.ReactNode;
  className?: string;
}

export interface DataTableProps<T> {
  columns: DataColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  emptyMessage?: string;
  loading?: boolean;
  skeletonRows?: number;
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  emptyMessage = 'No records found.',
  loading = false,
  skeletonRows = 5,
}: DataTableProps<T>) {
  return (
    <div className="w-full min-w-0 max-w-full overflow-x-auto rounded-2xl border border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-zinc-800/80 dark:bg-zinc-900/75">
      <table className="min-w-full divide-y divide-zinc-200/80 text-left text-sm dark:divide-zinc-800/80">
        <thead className="bg-zinc-50/90 dark:bg-zinc-950/60">
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={cn(
                  'px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400',
                  col.className
                )}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
          {loading ? (
            Array.from({ length: skeletonRows }).map((_, rowIdx) => (
              <tr key={`skeleton-${rowIdx}`} aria-hidden="true">
                {columns.map((col, colIdx) => (
                  <td key={col.key} className={cn('px-4 py-3.5', col.className)}>
                    <Skeleton
                      variant="text"
                      className={cn(
                        'h-4',
                        colIdx === columns.length - 1
                          ? 'w-20'
                          : colIdx === 0
                            ? 'w-36'
                            : (rowIdx + colIdx) % 2 === 0
                              ? 'w-28'
                              : 'w-24'
                      )}
                    />
                  </td>
                ))}
              </tr>
            ))
          ) : data.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="px-4 py-12 text-center text-sm text-zinc-600 dark:text-zinc-400"
              >
                <div className="flex flex-col items-center justify-center gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                    <Inbox className="h-5 w-5" />
                  </div>
                  <span>{emptyMessage}</span>
                </div>
              </td>
            </tr>
          ) : (
            data.map((row, rowIdx) => (
              <tr
                key={rowKey(row)}
                className="transition-colors hover:bg-zinc-50/90 dark:hover:bg-zinc-800/40"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn('px-4 py-3.5 text-zinc-700 dark:text-zinc-300', col.className)}
                  >
                    {col.render(row, rowIdx)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
