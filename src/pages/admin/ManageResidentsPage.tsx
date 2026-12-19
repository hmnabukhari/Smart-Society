import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AdminScope } from './AdminDashboard';
import { useDirectoryMutation } from './ManageUnitsPage';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Trash2 } from 'lucide-react';
import { api, getApiErrorMessage, type UnitItem } from '../../services/api';
import { DataTable } from '../../components/common/DataTable';
import {
  ConfirmDialog,
  ErrorBanner,
  LoadingState,
  Modal,
} from '../../components/common/CommonUI';

interface ResidentRecord {
  _id: string;
  fullName: string;
  email: string;
  phone: string;
  block: string;
  unitNumber: string;
  address: string;
  emailNotificationsEnabled?: boolean;
  unitId?: { _id: string };
}

export function ManageResidentsPage() {
  return <AdminScope page={Residents} />;
}

function Residents({ scope }: { scope: string }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ResidentRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ResidentRecord | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [unitId, setUnitId] = useState('');
  const [error, setError] = useState('');

  const { data: residents = [], isLoading, isError } = useQuery<ResidentRecord[]>({
    queryKey: ['admin-residents', scope],
    queryFn: async ({ signal }) => {
      const res = await api.get('/residents', { signal });
      return res.data.data;
    },
  });

  const { data: units = [] } = useQuery<UnitItem[]>({
    queryKey: ['units', scope],
    queryFn: async ({ signal }) => {
      const res = await api.get('/units', { signal });
      return res.data.data;
    },
  });

  const saveMutation = useDirectoryMutation(scope, 'admin-residents', 'save', {
    invalidate: ['units', 'admin-analytics'],
    mutationFn: async () => {
      if (editing) {
        const res = await api.put(`/residents/${editing._id}`, { fullName, phone, unitId });
        return res.data.data;
      }
      const res = await api.post('/residents', { fullName, email, phone, unitId });
      return res.data.data;
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      setError('');
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  const deleteMutation = useDirectoryMutation<string>(scope, 'admin-residents', 'delete', {
    invalidate: ['units', 'admin-analytics'],
    mutationFn: async (id: string) => {
      await api.delete(`/residents/${id}`);
    },
    onSuccess: () => {
      setDeleteTarget(null);
    },
  });

  const toggleNotifMutation = useDirectoryMutation<ResidentRecord>(scope, 'admin-residents', 'toggleNotif', {
    mutationFn: async (r: ResidentRecord) => {
      const nextVal = r.emailNotificationsEnabled === false;
      await api.put(`/residents/${r._id}`, { emailNotificationsEnabled: nextVal });
    },
  });

  const openCreate = () => {
    saveMutation.newEditor();
    setEditing(null);
    setFullName('');
    setEmail('');
    setPhone('');
    setUnitId(units[0]?._id || '');
    setError('');
    setModalOpen(true);
  };

  const openEdit = (r: ResidentRecord) => {
    saveMutation.newEditor();
    setEditing(r);
    setFullName(r.fullName);
    setEmail(r.email);
    setPhone(r.phone);
    setUnitId(r.unitId?._id || '');
    setError('');
    setModalOpen(true);
  };

  const columns = useMemo<ColumnDef<ResidentRecord, unknown>[]>(
    () => [
      {
        header: 'Resident',
        accessorKey: 'fullName',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-[#0F1E36]">{row.original.fullName}</p>
            <p className="text-xs text-slate-500">{row.original.email}</p>
          </div>
        ),
      },
      {
        header: 'Unit',
        accessorFn: (row) => `${row.block} ${row.unitNumber}`,
        cell: ({ row }) => (
          <span className="text-sm font-semibold text-[#0F1E36]">
            {row.original.block} · Unit {row.original.unitNumber}
          </span>
        ),
      },
      {
        header: 'Phone',
        accessorKey: 'phone',
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.phone}</span>,
      },
      {
        header: 'Email Alerts',
        accessorKey: 'emailNotificationsEnabled',
        cell: ({ row }) => {
          const enabled = row.original.emailNotificationsEnabled !== false;
          return (
            <button
              type="button"
              disabled={toggleNotifMutation.isPending}
              onClick={() => toggleNotifMutation.mutate(row.original)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                enabled
                  ? 'border-[#B9D3C2] bg-[#EBF2ED] text-[#1B4332] hover:bg-[#DCE8E0]'
                  : 'border-[#E6E4DD] bg-[#F7F6F2] text-slate-600 hover:bg-[#EFECE4]'
              }`}
            >
              {enabled ? 'ON' : 'OFF'}
            </button>
          );
        },
      },
      {
        header: 'Actions',
        id: 'actions',
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openEdit(row.original)}
              className="rounded-lg border border-[#D5D1C7] px-3 py-1 text-xs font-semibold text-[#0F1E36] hover:bg-[#F7F6F2] transition-colors"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => { deleteMutation.newEditor(); setDeleteTarget(row.original); }}
              aria-label={`Remove ${row.original.fullName}`}
              className="rounded-lg border border-red-200 p-1.5 text-red-700 hover:bg-red-50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ),
      },
    ],
    [toggleNotifMutation, saveMutation, deleteMutation]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">Resident Directory</h1>
          <p className="mt-1 text-sm text-slate-600">
            Add, edit, and assign residential unit records across Oakridge Residences.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#143326] whitespace-nowrap self-start sm:self-auto transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Resident</span>
        </button>
      </div>

      {isLoading ? (
        <LoadingState rows={4} />
      ) : isError ? (
        <ErrorBanner message="Failed to load residents." />
      ) : (
        <DataTable data={residents} columns={columns} searchPlaceholder="Search residents by name, email, or unit..." />
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Resident' : 'Add New Resident'}
        onClose={() => setModalOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          {error && <ErrorBanner message={error} />}
          <div>
            <label htmlFor="res-name" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Full Name
            </label>
            <input
              id="res-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>
          {!editing && (
            <div>
              <label htmlFor="res-email" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Email Address
              </label>
              <input
                id="res-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
              />
            </div>
          )}
          <div>
            <label htmlFor="res-phone" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Phone Number
            </label>
            <input
              id="res-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>
          <div>
            <label htmlFor="res-unit" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Assigned Unit
            </label>
            <select
              id="res-unit"
              required
              value={unitId}
              onChange={(e) => setUnitId(e.target.value)}
              className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
            >
              <option value="">Select unit...</option>
              {units.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.block} · Unit {u.unitNumber} ({u.occupancyStatus})
                </option>
              ))}
            </select>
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
              disabled={saveMutation.isPending}
              className="rounded-xl bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143326]"
            >
              {saveMutation.isPending ? 'Saving...' : 'Save Resident'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Resident"
        message={`Remove ${deleteTarget?.fullName} from the active resident directory?`}
        confirmLabel="Remove"
        danger
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget._id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
