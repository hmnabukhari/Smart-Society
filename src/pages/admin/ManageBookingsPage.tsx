import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { api, type BookingItem } from '../../services/api';
import { DataTable } from '../../components/common/DataTable';
import { ErrorBanner, LoadingState, StatusBadge } from '../../components/common/CommonUI';
import { formatCurrencyPKR } from '../../utils/formatters';

export function ManageBookingsPage() {
  const queryClient = useQueryClient();

  const { data: bookings = [], isLoading, isError } = useQuery<BookingItem[]>({
    queryKey: ['admin-bookings'],
    queryFn: async () => {
      const res = await api.get('/bookings');
      return res.data.data;
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const res = await api.patch(`/bookings/${id}/status`, { status });
      return res.data.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin-bookings'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
    },
  });

  const columns = useMemo<ColumnDef<BookingItem, unknown>[]>(
    () => [
      {
        header: 'Resident',
        accessorFn: (row) => `${row.residentId?.fullName || ''} ${row.residentId?.unitNumber || ''}`,
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-[#0F1E36]">{row.original.residentId?.fullName}</p>
            <p className="text-xs text-slate-500">
              {row.original.residentId?.block} · Unit {row.original.residentId?.unitNumber}
            </p>
          </div>
        ),
      },
      {
        header: 'Vendor & Category',
        accessorFn: (row) => `${row.vendorId?.businessName || ''} ${row.categoryId?.name || ''}`,
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-[#0F1E36]">{row.original.vendorId?.businessName}</p>
            <p className="text-xs text-slate-500">{row.original.categoryId?.name}</p>
          </div>
        ),
      },
      {
        header: 'Schedule',
        accessorKey: 'scheduledDate',
        cell: ({ row }) => (
          <div className="text-xs">
            <p className="font-mono font-medium text-[#0F1E36] tabular-nums">{row.original.scheduledDate}</p>
            <p className="text-slate-500">{row.original.timeSlot}</p>
          </div>
        ),
      },
      {
        header: 'Estimate',
        accessorKey: 'estimatedPrice',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-bold text-[#0F1E36] tabular-nums">
            {formatCurrencyPKR(row.original.estimatedPrice)}
          </span>
        ),
      },
      {
        header: 'Status',
        accessorKey: 'status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        header: 'Override',
        id: 'actions',
        cell: ({ row }) => (
          <select
            aria-label={`Change status for booking ${row.original._id}`}
            value={row.original.status}
            onChange={(e) =>
              statusMutation.mutate({ id: row.original._id, status: e.target.value })
            }
            className="rounded-lg border border-[#D5D1C7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F1E36]"
          >
            {['Pending', 'Accepted', 'In Progress', 'Completed', 'Cancelled', 'Rejected'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        ),
      },
    ],
    [statusMutation]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">
          All Service Bookings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Monitor community service requests, schedules, and vendor completion statuses.
        </p>
      </div>

      {isLoading ? (
        <LoadingState rows={4} />
      ) : isError ? (
        <ErrorBanner message="Failed to load bookings." />
      ) : (
        <DataTable data={bookings} columns={columns} searchPlaceholder="Search resident, vendor, or unit..." />
      )}
    </div>
  );
}
