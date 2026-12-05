import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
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
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [headName, setHeadName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const { data: departments = [], isLoading, isError } = useQuery<DeptRecord[]>({
    queryKey: ['departments'],
    queryFn: async () => {
      const res = await api.get('/departments');
      return res.data.data;
    },
  });

  const createMutation = useMutation({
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
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['departments'] });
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

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/departments/${id}`);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['departments'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Society Departments</h1>
          <p className="mt-1 text-sm text-slate-600">
            Create and manage maintenance departments that handle resident complaints.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap self-start sm:self-auto"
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
            <article key={d._id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-mono font-semibold text-sky-700">{d.code}</p>
                  <h2 className="text-base font-bold text-slate-900">{d.name}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => deleteMutation.mutate(d._id)}
                  aria-label={`Delete department ${d.name}`}
                  className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-600">{d.description || 'Society operations unit.'}</p>
              <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
                <span>Head: {d.headName}</span>
                <span className="font-mono font-semibold text-slate-800 tabular-nums">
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
              <label htmlFor="dep-name" className="block text-xs font-medium text-slate-700 mb-1">
                Department Name
              </label>
              <input
                id="dep-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="dep-code" className="block text-xs font-medium text-slate-700 mb-1">
                Code
              </label>
              <input
                id="dep-code"
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. HVAC"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="dep-head" className="block text-xs font-medium text-slate-700 mb-1">
                Department Head
              </label>
              <input
                id="dep-head"
                type="text"
                required
                value={headName}
                onChange={(e) => setHeadName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="dep-email" className="block text-xs font-medium text-slate-700 mb-1">
                Contact Email
              </label>
              <input
                id="dep-email"
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="dep-desc" className="block text-xs font-medium text-slate-700 mb-1">
              Description
            </label>
            <textarea
              id="dep-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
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
              {createMutation.isPending ? 'Creating...' : 'Create Department'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
