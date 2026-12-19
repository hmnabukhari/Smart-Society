import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ShieldAlert } from 'lucide-react';
import { api, getApiErrorMessage, type ComplaintItem } from '../../services/api';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  Modal,
  StatusBadge,
} from '../../components/common/CommonUI';
import { formatShortDate } from '../../utils/formatters';
import { AdminScope } from './AdminDashboard';

interface DepartmentItem {
  _id: string;
  name: string;
  code: string;
}

const COMPLAINT_STATUSES = ['Submitted', 'Under Review', 'Assigned', 'In Progress', 'Resolved', 'Closed'];
const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

export function ManageComplaintsPage() {
  return <AdminScope page={Complaints} />;
}

function Complaints({ scope }: { scope: string }) {
  const queryClient = useQueryClient();
  const editor = useRef(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [editing, setEditing] = useState<ComplaintItem | null>(null);
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState('Assigned');
  const [priority, setPriority] = useState('Medium');
  const [adminNotes, setAdminNotes] = useState('');
  const [error, setError] = useState('');

  const { data: complaints = [], isLoading, isError } = useQuery<ComplaintItem[]>({
    queryKey: ['admin-complaints', scope, statusFilter, priorityFilter],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (priorityFilter) params.set('priority', priorityFilter);
      const res = await api.get(`/complaints?${params.toString()}`, { signal });
      return res.data.data;
    },
  });

  const { data: departments = [] } = useQuery<DepartmentItem[]>({
    queryKey: ['departments', scope],
    queryFn: async ({ signal }) => {
      const res = await api.get('/departments', { signal });
      return res.data.data;
    },
  });

  // Capture the original filter entry so changing filters doesn't lose invalidation.
  const updateMutation = useMutation({
    retry: false,
    networkMode: 'always',
    onMutate: () => {
      const queryKey = ['admin-complaints', scope, statusFilter, priorityFilter];
      const owner = queryClient.getQueryCache().find({ queryKey });
      const version = editor.current;
      return {
        current: () => !!owner && queryClient.getQueryCache().find({ queryKey }) === owner,
        version,
      };
    },
    mutationFn: async () => {
      const res = await api.patch(`/complaints/${editing!._id}`, {
        departmentId: departmentId || null,
        status,
        priority,
        adminNotes,
      });
      return res.data.data;
    },
    onSuccess: async (_, __, save) => {
      if (!save?.current()) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-complaints', scope] }),
        queryClient.invalidateQueries({ queryKey: ['admin-analytics', scope] }),
      ]);
      if (!save.current() || editor.current !== save.version) return;
      setEditing(null);
      setError('');
    },
    onError: (err, _, save) => {
      if (save?.current() && editor.current === save.version) setError(getApiErrorMessage(err));
    },
  });

  const openManage = (c: ComplaintItem) => {
    editor.current++;
    setEditing(c);
    setDepartmentId(c.departmentId?._id || '');
    setStatus(c.status);
    setPriority(c.priority);
    setAdminNotes(c.adminNotes || '');
    setError('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">
          Complaint Management Queue
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Review AI-triaged complaints, assign departments, and track resolution progress.
        </p>
      </div>

      <div className="surface-card rounded-2xl p-4 flex flex-wrap gap-3">
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-[#DFDDD4] bg-[#F7F6F2] px-3.5 py-2 text-sm text-[#0F1E36] focus:bg-white"
        >
          <option value="">All Statuses</option>
          {COMPLAINT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-xl border border-[#DFDDD4] bg-[#F7F6F2] px-3.5 py-2 text-sm text-[#0F1E36] focus:bg-white"
        >
          <option value="">All Priorities</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <LoadingState rows={4} />
      ) : isError ? (
        <ErrorBanner message="Failed to load complaints queue." />
      ) : complaints.length === 0 ? (
        <EmptyState title="No complaints match these filters" description="All filtered complaints are resolved or none exist." />
      ) : (
        <div className="space-y-4">
          {complaints.map((c) => (
            <article
              key={c._id}
              className={`rounded-2xl border p-5 shadow-[0_1px_2px_rgba(15,30,54,0.03),0_6px_18px_-6px_rgba(15,30,54,0.05)] ${
                c.isEmergencyFlagged
                  ? 'border-red-300 bg-gradient-to-br from-white to-red-50/40'
                  : 'border-[#E6E4DD] bg-white'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl mt-0.5 ${
                      c.isEmergencyFlagged ? 'bg-red-100 text-red-700' : 'bg-[#EBF2ED] text-[#1B4332]'
                    }`}
                  >
                    {c.isEmergencyFlagged ? (
                      <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="w-4 h-4" aria-hidden="true" />
                    )}
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {c.isEmergencyFlagged && (
                        <span className="text-xs font-bold uppercase tracking-wide text-red-700">
                          Critical Safety Alert ·
                        </span>
                      )}
                      <h2 className="text-base font-bold text-[#0F1E36]">{c.title}</h2>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">{c.description}</p>
                    <p className="text-xs text-slate-500">
                      {c.residentId?.fullName} ({c.locationBlock}, Unit {c.unitNumber}) · {c.category} ·{' '}
                      {formatShortDate(c.createdAt)} ·{' '}
                      {c.departmentId ? `Dept: ${c.departmentId.name}` : 'Unassigned'}
                    </p>
                    {c.aiTriage?.reason && (
                      <p className="text-xs text-slate-600">
                        AI Triage: {c.aiTriage.suggestedDepartment} · {c.aiTriage.reason}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0 pl-13 lg:pl-0">
                  <StatusBadge status={c.priority} />
                  <StatusBadge status={c.status} />
                  <button
                    type="button"
                    onClick={() => openManage(c)}
                    className="rounded-xl bg-[#0F1E36] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#162947] whitespace-nowrap transition-colors"
                  >
                    Assign & Update
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        title="Assign Department & Update Status"
        onClose={() => setEditing(null)}
      >
        <div className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <div>
            <label htmlFor="adm-dept" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Assigned Department
            </label>
            <select
              id="adm-dept"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
            >
              <option value="">Unassigned</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="adm-status" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Status
              </label>
              <select
                id="adm-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
              >
                {COMPLAINT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="adm-prio" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Priority
              </label>
              <select
                id="adm-prio"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="adm-notes" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Management Notes
            </label>
            <textarea
              id="adm-notes"
              rows={3}
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              placeholder="Dispatch update or resolution remarks..."
              className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-xl border border-[#D5D1C7] px-4 py-2 text-sm font-medium text-[#0F1E36] hover:bg-[#F7F6F2]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={updateMutation.isPending}
              onClick={() => updateMutation.mutate()}
              className="rounded-xl bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143326] disabled:opacity-60"
            >
              {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
