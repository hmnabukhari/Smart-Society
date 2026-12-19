import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AdminScope } from './AdminDashboard';
import { useDirectoryMutation } from './ManageUnitsPage';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Star } from 'lucide-react';
import {
  api,
  getApiErrorMessage,
  type ServiceCategoryItem,
  type VendorItem,
} from '../../services/api';
import { DataTable } from '../../components/common/DataTable';
import { ErrorBanner, LoadingState, Modal, StatusBadge } from '../../components/common/CommonUI';
import { formatCurrencyPKR } from '../../utils/formatters';

export function ManageVendorsPage() {
  return <AdminScope page={Vendors} />;
}

function Vendors({ scope }: { scope: string }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VendorItem | null>(null);

  const [businessName, setBusinessName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [basePrice, setBasePrice] = useState('1500');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const { data: vendors = [], isLoading, isError } = useQuery<VendorItem[]>({
    queryKey: ['admin-vendors', scope],
    queryFn: async ({ signal }) => {
      const res = await api.get('/vendors?includeInactive=true', { signal });
      return res.data.data;
    },
  });

  const { data: categories = [] } = useQuery<ServiceCategoryItem[]>({
    queryKey: ['categories', scope],
    queryFn: async ({ signal }) => {
      const res = await api.get('/categories', { signal });
      return res.data.data;
    },
  });

  const saveMutation = useDirectoryMutation(scope, 'admin-vendors', 'save', {
    invalidate: ['admin-analytics'],
    mutationFn: async () => {
      if (editing) {
        const res = await api.put(`/vendors/${editing._id}`, {
          businessName,
          contactPhone,
          categoryId,
          basePrice: Number(basePrice),
          description,
        });
        return res.data.data;
      }
      const res = await api.post('/vendors', {
        businessName,
        contactEmail,
        contactPhone,
        categoryId,
        basePrice: Number(basePrice),
        description,
      });
      return res.data.data;
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      setError('');
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  const toggleMutation = useDirectoryMutation<string>(scope, 'admin-vendors', 'toggle', {
    invalidate: ['admin-analytics'],
    mutationFn: async (id: string) => {
      await api.patch(`/vendors/${id}/status`);
    },
  });

  const toggleNotifMutation = useDirectoryMutation<VendorItem>(scope, 'admin-vendors', 'toggleNotif', {
    mutationFn: async (v: VendorItem) => {
      const nextVal = v.emailNotificationsEnabled === false;
      await api.put(`/vendors/${v._id}`, { emailNotificationsEnabled: nextVal });
    },
  });

  const openCreate = () => {
    saveMutation.newEditor();
    setEditing(null);
    setBusinessName('');
    setContactEmail('');
    setContactPhone('');
    setCategoryId(categories[0]?._id || '');
    setBasePrice('1500');
    setDescription('');
    setError('');
    setModalOpen(true);
  };

  const openEdit = (v: VendorItem) => {
    saveMutation.newEditor();
    setEditing(v);
    setBusinessName(v.businessName);
    setContactEmail(v.contactEmail);
    setContactPhone(v.contactPhone);
    setCategoryId(typeof v.categoryId === 'object' ? v.categoryId._id : String(v.categoryId));
    setBasePrice(String(v.basePrice));
    setDescription(v.description);
    setError('');
    setModalOpen(true);
  };

  const columns = useMemo<ColumnDef<VendorItem, unknown>[]>(
    () => [
      {
        header: 'Vendor',
        accessorKey: 'businessName',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-[#0F1E36]">{row.original.businessName}</p>
            <p className="text-xs text-slate-500">{row.original.contactEmail}</p>
          </div>
        ),
      },
      {
        header: 'Category',
        accessorFn: (r) => (typeof r.categoryId === 'object' ? r.categoryId.name : ''),
      },
      {
        header: 'Base Rate',
        accessorKey: 'basePrice',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold tabular-nums">
            {formatCurrencyPKR(row.original.basePrice)}
          </span>
        ),
      },
      {
        header: 'Performance',
        id: 'perf',
        cell: ({ row }) => (
          <div className="flex items-center gap-2 text-xs tabular-nums">
            <span className="inline-flex items-center gap-1 font-bold text-[#0F1E36]">
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" aria-hidden="true" />
              {row.original.averageRating.toFixed(1)}
            </span>
            <span className="text-slate-500">({row.original.completedJobs} jobs)</span>
          </div>
        ),
      },
      {
        header: 'Account',
        accessorKey: 'isActive',
        cell: ({ row }) => (
          <StatusBadge status={row.original.isActive ? 'Active' : 'Inactive'} />
        ),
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
              disabled={toggleMutation.isPending}
              onClick={() => toggleMutation.mutate(row.original._id)}
              className="rounded-lg border border-[#D5D1C7] px-3 py-1 text-xs font-semibold text-[#0F1E36] hover:bg-[#F7F6F2] transition-colors"
            >
              {row.original.isActive ? 'Deactivate' : 'Activate'}
            </button>
          </div>
        ),
      },
    ],
    [toggleMutation, toggleNotifMutation, saveMutation]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">Vendor Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Onboard verified service providers, assign categories, and monitor performance ratings.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#143326] whitespace-nowrap self-start sm:self-auto transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Vendor</span>
        </button>
      </div>

      {isLoading ? (
        <LoadingState rows={4} />
      ) : isError ? (
        <ErrorBanner message="Failed to load vendors." />
      ) : (
        <DataTable data={vendors} columns={columns} searchPlaceholder="Search vendors or categories..." />
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Vendor' : 'Add Service Vendor'}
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
            <label htmlFor="mv-name" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Business Name
            </label>
            <input
              id="mv-name"
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>
          {!editing && (
            <div>
              <label htmlFor="mv-email" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Contact Email
              </label>
              <input
                id="mv-email"
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
              />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="mv-phone" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Phone
              </label>
              <input
                id="mv-phone"
                type="tel"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
              />
            </div>
            <div>
              <label htmlFor="mv-price" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Base Price (PKR)
              </label>
              <input
                id="mv-price"
                type="number"
                min="0"
                required
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
              />
            </div>
          </div>
          <div>
            <label htmlFor="mv-cat" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Service Category
            </label>
            <select
              id="mv-cat"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
            >
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="mv-desc" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Service Description
            </label>
            <textarea
              id="mv-desc"
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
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
              {saveMutation.isPending ? 'Saving...' : 'Save Vendor'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
