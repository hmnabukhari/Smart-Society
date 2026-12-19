import { useMemo, useRef, useState } from 'react';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AdminScope } from './AdminDashboard';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Trash2 } from 'lucide-react';
import { api, getApiErrorMessage, type UnitItem } from '../../services/api';
import { DataTable } from '../../components/common/DataTable';
import { ErrorBanner, LoadingState, Modal, StatusBadge } from '../../components/common/CommonUI';

// Shared by the three directory pages. The query object survives navigation,
// but AuthContext removes it when the session changes, even on a return to A.
export function useDirectoryMutation<T = void>(
  scope: string,
  resource: string,
  action: string,
  options: {
    mutationFn: (value: T) => Promise<unknown>;
    invalidate?: string[];
    onSuccess?: () => void;
    onError?: (error: unknown) => void;
  }
) {
  const client = useQueryClient();
  const mutationKey = [resource, scope, action];
  const editor = useRef(0);
  const isPending = useIsMutating({ mutationKey }) > 0;
  const mutation = useMutation({
    mutationKey,
    retry: false,
    networkMode: 'always',
    mutationFn: options.mutationFn,
    onMutate: () => {
      const queryKey = [resource, scope];
      const owner = client.getQueryCache().find({ queryKey });
      const version = editor.current;
      return {
        current: () => !!owner && client.getQueryCache().find({ queryKey }) === owner,
        version,
      };
    },
    onSuccess: async (_, __, save) => {
      if (!save?.current()) return;
      await Promise.all([resource, ...(options.invalidate ?? [])].map(key =>
        client.invalidateQueries({ queryKey: [key, scope] })
      ));
      if (save.current() && editor.current === save.version) options.onSuccess?.();
    },
    onError: (error, _, save) => {
      if (save?.current() && editor.current === save.version) options.onError?.(error);
    },
  });

  return {
    isPending,
    newEditor: () => { editor.current++; },
    mutate: (value: T) => {
      // Check synchronously too, before React renders the disabled control.
      if (!client.isMutating({ mutationKey })) mutation.mutate(value);
    },
  };
}

export function ManageUnitsPage() {
  return <AdminScope page={Units} />;
}

function Units({ scope }: { scope: string }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [block, setBlock] = useState('Block A');
  const [unitNumber, setUnitNumber] = useState('');
  const [floor, setFloor] = useState('1');
  const [unitType, setUnitType] = useState('Apartment');
  const [error, setError] = useState('');

  const { data: units = [], isLoading, isError } = useQuery<UnitItem[]>({
    queryKey: ['units', scope],
    queryFn: async ({ signal }) => {
      const res = await api.get('/units', { signal });
      return res.data.data;
    },
  });

  const createMutation = useDirectoryMutation(scope, 'units', 'create', {
    mutationFn: async () => {
      const res = await api.post('/units', {
        block,
        unitNumber,
        floor: Number(floor),
        unitType,
      });
      return res.data.data;
    },
    onSuccess: () => {
      setModalOpen(false);
      setUnitNumber('');
      setError('');
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  const deleteMutation = useDirectoryMutation<string>(scope, 'units', 'delete', {
    mutationFn: async (id: string) => {
      await api.delete(`/units/${id}`);
    },
  });

  const columns = useMemo<ColumnDef<UnitItem, unknown>[]>(
    () => [
      { header: 'Block', accessorKey: 'block' },
      {
        header: 'Unit Number',
        accessorKey: 'unitNumber',
        cell: ({ row }) => <span className="font-mono font-bold text-[#0F1E36]">{row.original.unitNumber}</span>,
      },
      { header: 'Type', accessorKey: 'unitType' },
      {
        header: 'Floor',
        accessorKey: 'floor',
        cell: ({ row }) => <span className="font-mono tabular-nums">{row.original.floor}</span>,
      },
      {
        header: 'Occupancy',
        accessorKey: 'occupancyStatus',
        cell: ({ row }) => (
          <StatusBadge
            status={row.original.occupancyStatus === 'occupied' ? 'Occupied' : 'Vacant'}
          />
        ),
      },
      {
        header: 'Remove',
        id: 'actions',
        cell: ({ row }) => (
          <button
            type="button"
            disabled={deleteMutation.isPending}
            onClick={() => deleteMutation.mutate(row.original._id)}
            aria-label={`Delete unit ${row.original.unitNumber}`}
            className="rounded-lg border border-red-200 p-1.5 text-red-700 hover:bg-red-50 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        ),
      },
    ],
    [deleteMutation]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">Residential Units</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage blocks, apartments, townhouses, and occupancy availability.
          </p>
        </div>
        <button
          type="button"
          onClick={() => { createMutation.newEditor(); setModalOpen(true); }}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#143326] whitespace-nowrap self-start sm:self-auto transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Unit</span>
        </button>
      </div>

      {isLoading ? (
        <LoadingState rows={4} />
      ) : isError ? (
        <ErrorBanner message="Failed to load residential units." />
      ) : (
        <DataTable data={units} columns={columns} searchPlaceholder="Search units or blocks..." />
      )}

      <Modal open={modalOpen} title="Add Residential Unit" onClose={() => setModalOpen(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          {error && <ErrorBanner message={error} />}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="u-block" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Block
              </label>
              <input
                id="u-block"
                type="text"
                required
                value={block}
                onChange={(e) => setBlock(e.target.value)}
                className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
              />
            </div>
            <div>
              <label htmlFor="u-num" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Unit Number
              </label>
              <input
                id="u-num"
                type="text"
                required
                value={unitNumber}
                onChange={(e) => setUnitNumber(e.target.value)}
                placeholder="e.g. A-402"
                className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="u-floor" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Floor
              </label>
              <input
                id="u-floor"
                type="number"
                min="0"
                required
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
                className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
              />
            </div>
            <div>
              <label htmlFor="u-type" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Unit Type
              </label>
              <select
                id="u-type"
                value={unitType}
                onChange={(e) => setUnitType(e.target.value)}
                className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
              >
                <option value="Apartment">Apartment</option>
                <option value="Townhouse">Townhouse</option>
                <option value="Penthouse">Penthouse</option>
                <option value="Studio">Studio</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-[#D5D1C7] px-4 py-2 text-sm font-medium text-[#0F1E36] hover:bg-[#F7F6F2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="rounded-xl bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143326]"
            >
              {createMutation.isPending ? 'Creating...' : 'Create Unit'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
