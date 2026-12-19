import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AdminScope } from './AdminDashboard';
import { useDirectoryMutation } from './ManageUnitsPage';
import { Plus, Trash2, Wrench } from 'lucide-react';
import { api, getApiErrorMessage, type ServiceCategoryItem } from '../../services/api';
import { ErrorBanner, LoadingState, Modal } from '../../components/common/CommonUI';

export function ManageCategoriesPage() {
  return <AdminScope page={Categories} />;
}

function Categories({ scope }: { scope: string }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const { data: categories = [], isLoading, isError } = useQuery<ServiceCategoryItem[]>({
    queryKey: ['categories', scope],
    queryFn: async ({ signal }) => {
      const res = await api.get('/categories', { signal });
      return res.data.data;
    },
  });

  const createMutation = useDirectoryMutation(scope, 'categories', 'create', {
    mutationFn: async () => {
      const res = await api.post('/categories', { name: name.trim(), description: description.trim() });
      return res.data.data;
    },
    onSuccess: () => {
      setModalOpen(false);
      setName('');
      setDescription('');
      setError('');
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  const deleteMutation = useDirectoryMutation<string>(scope, 'categories', 'delete', {
    mutationFn: async (id: string) => {
      await api.delete(`/categories/${id}`);
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">Service Categories</h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure service marketplace categories used by vendors and AI service classification.
          </p>
        </div>
        <button
          type="button"
          onClick={() => { createMutation.newEditor(); setModalOpen(true); }}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#143326] whitespace-nowrap self-start sm:self-auto transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Category</span>
        </button>
      </div>

      {isLoading ? (
        <LoadingState rows={3} />
      ) : isError ? (
        <ErrorBanner message="Unable to load categories." />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((cat) => (
            <div key={cat._id} className="surface-card surface-card-hover rounded-2xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EBF2ED] text-[#1B4332]">
                      <Wrench className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <h2 className="text-base font-bold text-[#0F1E36]">{cat.name}</h2>
                  </div>
                  <button
                    type="button"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(cat._id)}
                    aria-label={`Delete category ${cat.name}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">{cat.description}</p>
              </div>
              <p className="mt-4 pt-3 border-t border-[#EFECE4] text-xs font-mono text-slate-400">/{cat.slug}</p>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} title="Add Service Category" onClose={() => setModalOpen(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          {error && <ErrorBanner message={error} />}
          <div>
            <label htmlFor="cat-name" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Category Name
            </label>
            <input
              id="cat-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Pest Control"
              className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>
          <div>
            <label htmlFor="cat-desc" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Description
            </label>
            <textarea
              id="cat-desc"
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
              disabled={createMutation.isPending}
              className="rounded-xl bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143326]"
            >
              {createMutation.isPending ? 'Saving...' : 'Create Category'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
