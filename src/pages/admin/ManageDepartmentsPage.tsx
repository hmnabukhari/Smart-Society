import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AdminScope } from './AdminDashboard';
import { useDirectoryMutation } from './ManageUnitsPage';
import { FolderKanban, Plus, Trash2 } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api';
import { ErrorBanner, LoadingState, Modal } from '../../components/common/CommonUI';

interface DeptRecord {
  _id: string;
  name: string;
  code: string;
  description: string;
  headName: string;
  contactEmail: string;
  assignedComplaints: number;
}

export function ManageDepartmentsPage() {
  return <AdminScope page={Departments} />;
}

function Departments({ scope }: { scope: string }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [headName, setHeadName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const { data: departments = [], isLoading, isError } = useQuery<DeptRecord[]>({
    queryKey: ['departments', scope],
    queryFn: async ({ signal }) => {
      const res = await api.get('/departments', { signal });
      return res.data.data;
    },
  });

  const createMutation = useDirectoryMutation(scope, 'departments', 'create', {
    mutationFn: async () => {
      const res = await api.post('/departments', {
        name,
        code,
        headName,
        contactEmail,
        description,
      });
      return res.data.data;
    },
    onSuccess: () => {
      setModalOpen(false);
      setName('');
      setCode('');
      setHeadName('');
      setContactEmail('');
      setDescription('');
      setError('');
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  const deleteMutation = useDirectoryMutation<string>(scope, 'departments', 'delete', {
    mutationFn: async (id: string) => {
      await api.delete(`/departments/${id}`);
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">Society Departments</h1>
          <p className="mt-1 text-sm text-slate-600">
            Create and manage maintenance departments that handle resident complaints.
          </p>
        </div>
        <button
          type="button"
          onClick={() => { createMutation.newEditor(); setModalOpen(true); }}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#143326] whitespace-nowrap self-start sm:self-auto transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Department</span>
        </button>
      </div>

      {isLoading ? (
        <LoadingState rows={3} />
      ) : isError ? (
        <ErrorBanner message="Failed to load departments." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {departments.map((d) => (
            <article key={d._id} className="surface-card surface-card-hover rounded-2xl p-5 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F1E36]/8 text-[#0F1E36]">
                      <FolderKanban className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-mono font-bold text-[#1B4332]">{d.code}</p>
                      <h2 className="text-base font-bold text-[#0F1E36]">{d.name}</h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(d._id)}
                    aria-label={`Delete department ${d.name}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                  {d.description || 'Society operations unit.'}
                </p>
              </div>
              <div className="pt-3 border-t border-[#EFECE4] text-xs text-slate-500 flex items-center justify-between">
                <span>Head: {d.headName}</span>
                <span className="font-mono font-bold text-[#0F1E36] tabular-nums">
                  {d.assignedComplaints} assigned
                </span>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={modalOpen} title="Add Department" onClose={() => setModalOpen(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          {error && <ErrorBanner message={error} />}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label htmlFor="dep-name" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Department Name
              </label>
              <input
                id="dep-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
              />
            </div>
            <div>
              <label htmlFor="dep-code" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Code
              </label>
              <input
                id="dep-code"
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. HVAC"
                className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm uppercase text-[#0F1E36]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="dep-head" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Department Head
              </label>
              <input
                id="dep-head"
                type="text"
                required
                value={headName}
                onChange={(e) => setHeadName(e.target.value)}
                className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
              />
            </div>
            <div>
              <label htmlFor="dep-email" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Contact Email
              </label>
              <input
                id="dep-email"
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="dep-desc" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Description
            </label>
            <textarea
              id="dep-desc"
              rows={2}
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
              disabled={createMutation.isPending}
              className="rounded-xl bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143326]"
            >
              {createMutation.isPending ? 'Creating...' : 'Create Department'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
