import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Trash2 } from 'lucide-react';
import { api, getApiErrorMessage, type UnitItem } from '../../services/api';
import { DataTable } from '../../components/common/DataTable';
import { ErrorBanner, LoadingState, Modal, StatusBadge } from '../../components/common/CommonUI';

export function ManageUnitsPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [block, setBlock] = useState('Block A');
  const [unitNumber, setUnitNumber] = useState('');
  const [floor, setFloor] = useState('1');
  const [unitType, setUnitType] = useState('Apartment');
  const [error, setError] = useState('');

  const { data: units = [], isLoading, isError } = useQuery<UnitItem[]>({
    queryKey: ['units'],
    queryFn: async () => {
      const res = await api.get('/units');
      return res.data.data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/units', {
        block,
        unitNumber,
        floor: Number(floor),
        unitType,
      });
      return res.data.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['units'] });
      setModalOpen(false);
      setUnitNumber('');
      setError('');
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/units/${id}`);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['units'] });
    },
  });

  const columns = useMemo<ColumnDef<UnitItem, unknown>[]>(
    () => [
      { header: 'Block', accessorKey: 'block' },
      {
        header: 'Unit Number',
        accessorKey: 'unitNumber',
        cell: ({ row }) => <span className="font-mono font-semibold">{row.original.unitNumber}</span>,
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
            onClick={() => deleteMutation.mutate(row.original._id)}
            aria-label={`Delete unit ${row.original.unitNumber}`}
            className="rounded-md border border-red-200 p-1.5 text-red-700 hover:bg-red-50"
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Residential Units</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage blocks, apartments, townhouses, and occupancy availability.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap self-start sm:self-auto"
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
              <label htmlFor="u-block" className="block text-xs font-medium text-slate-700 mb-1">
                Block
              </label>
              <input
                id="u-block"
                type="text"
                required
                value={block}
                onChange={(e) => setBlock(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="u-num" className="block text-xs font-medium text-slate-700 mb-1">
                Unit Number
              </label>
              <input
                id="u-num"
                type="text"
                required
                value={unitNumber}
                onChange={(e) => setUnitNumber(e.target.value)}
                placeholder="e.g. A-402"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="u-floor" className="block text-xs font-medium text-slate-700 mb-1">
                Floor
              </label>
              <input
                id="u-floor"
                type="number"
                min="0"
                required
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="u-type" className="block text-xs font-medium text-slate-700 mb-1">
                Unit Type
              </label>
              <select
                id="u-type"
                value={unitType}
                onChange={(e) => setUnitType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              {createMutation.isPending ? 'Creating...' : 'Create Unit'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
