import React, { useLayoutEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, BrainCircuit, Plus, ShieldAlert, Upload } from 'lucide-react';
import { api, getApiErrorMessage, type ComplaintItem } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useVendorFavorites } from '../../components/common/VendorFavorites';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  Modal,
  StatusBadge,
} from '../../components/common/CommonUI';
import { formatShortDate } from '../../utils/formatters';

interface TriagePreview {
  category: string;
  priority: string;
  department: string;
  reason: string;
  isEmergencyFlagged: boolean;
}

export function MyComplaintsPage() {
  const { resident } = useAuth();
  const { scope } = useVendorFavorites();
  const queryClient = useQueryClient();
  const complaintKey = ['complaints', scope] as const;
  const createKey = ['create-complaint', scope] as const;
  // The resident provider remounts this page on scope changes.
  const active = useRef(false);
  useLayoutEffect(() => {
    active.current = Boolean(scope);
    return () => { active.current = false; };
  }, [scope]);

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [locationBlock, setLocationBlock] = useState(resident?.block || 'Block A');
  const [unitNumber, setUnitNumber] = useState(resident?.unitNumber || '');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [triagePreview, setTriagePreview] = useState<TriagePreview | null>(null);
  const [formError, setFormError] = useState('');

  const { data: complaints = [], isLoading, isError } = useQuery<ComplaintItem[]>({
    queryKey: complaintKey,
    enabled: Boolean(scope),
    queryFn: async ({ signal }) => {
      const res = await api.get('/complaints', { signal });
      return res.data.data;
    },
  });

  const triageMutation = useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: async () => {
      if (!active.current) return;
      const res = await api.post('/ai/triage-complaint', {
        title: title.trim(),
        description: description.trim(),
      });
      return res.data.data as TriagePreview;
    },
    onSuccess: (data) => {
      if (!active.current || !data) return;
      setTriagePreview(data);
      setFormError('');
    },
    onError: (err) => {
      if (active.current) setFormError(getApiErrorMessage(err));
    },
  });

  const createMutation = useMutation({
    mutationKey: createKey,
    networkMode: 'always',
    retry: false,
    onMutate: () => queryClient.getQueryCache().find({ queryKey: complaintKey }),
    mutationFn: async () => {
      if (!active.current) throw new Error('The complaint form is no longer active.');
      const res = await api.post('/complaints', {
        title: title.trim(),
        description: description.trim(),
        locationBlock: locationBlock.trim(),
        unitNumber: unitNumber.trim() || resident?.unitNumber || 'Common Area',
        evidenceUrl,
        category: triagePreview?.category,
        priority: triagePreview?.priority,
      });
      return res.data.data;
    },
    onSuccess: async (_, __, originalQuery) => {
      // Allow same-session dashboard navigation, but ignore completions after
      // AuthContext has removed the original query (even after signing back in).
      if (!originalQuery || queryClient.getQueryCache().find({ queryKey: complaintKey }) !== originalQuery) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['complaints'] }),
        queryClient.invalidateQueries({ queryKey: ['resident-analytics'] }),
      ]);
      if (!active.current) return;
      setModalOpen(false);
      setTitle('');
      setDescription('');
      setEvidenceUrl('');
      setTriagePreview(null);
      setFormError('');
    },
    onError: (err) => {
      if (active.current) setFormError(getApiErrorMessage(err));
    },
  });

  if (!scope) {
    return <ErrorBanner message="Your resident account could not be verified. Sign in again to view complaints." />;
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_800_000) {
      setFormError('Image size must be under 1.8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (active.current && typeof reader.result === 'string') {
        setEvidenceUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!active.current || queryClient.isMutating({ mutationKey: createKey })) return;
    setFormError('');
    if (title.trim().length < 4) {
      setFormError('Complaint title must be at least 4 characters.');
      return;
    }
    if (description.trim().length < 10) {
      setFormError('Please provide at least 10 characters describing the complaint.');
      return;
    }
    createMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">
            Society Complaints
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Submit residential or common-area issues with AI-assisted priority triage and department routing.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setLocationBlock(resident?.block || 'Block A');
            setUnitNumber(resident?.unitNumber || '');
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#143326] whitespace-nowrap shrink-0 self-start sm:self-auto transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>File New Complaint</span>
        </button>
      </div>

      {isLoading ? (
        <LoadingState rows={4} />
      ) : isError ? (
        <ErrorBanner message="Unable to load complaints." />
      ) : complaints.length === 0 ? (
        <EmptyState
          title="No complaints submitted"
          description="Submit a society complaint to track departmental resolution in real time."
        />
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
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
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
                        <span className="text-xs font-bold tracking-wide text-red-700 uppercase">
                          Emergency Flagged ·
                        </span>
                      )}
                      <h2 className="text-base font-bold text-[#0F1E36]">{c.title}</h2>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">{c.description}</p>
                    <p className="text-xs text-slate-500">
                      {c.category} · {c.locationBlock}, Unit {c.unitNumber} · Filed{' '}
                      {formatShortDate(c.createdAt)}
                      {c.departmentId ? ` · Assigned to ${c.departmentId.name}` : ''}
                    </p>
                    {c.aiTriage?.reason && (
                      <p className="text-xs text-slate-600">
                        AI Triage note: {c.aiTriage.reason}
                      </p>
                    )}
                    {c.adminNotes && (
                      <p className="text-xs text-[#1B4332] font-semibold">
                        Management update: {c.adminNotes}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 pl-13 md:pl-0">
                  <StatusBadge status={c.priority} />
                  <StatusBadge status={c.status} />
                </div>
              </div>

              {c.evidenceUrl && (
                <div className="mt-3 pl-13">
                  <img
                    src={c.evidenceUrl}
                    alt={`Evidence for ${c.title}`}
                    referrerPolicy="no-referrer"
                    className="h-28 w-44 rounded-xl border border-[#E6E4DD] object-cover"
                  />
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* New Complaint Modal */}
      <Modal
        open={modalOpen}
        title="File a Society Complaint"
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}

          <div>
            <label htmlFor="comp-title" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Complaint Title
            </label>
            <input
              id="comp-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Sparks coming from basement electricity box"
              className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>

          <div>
            <label htmlFor="comp-desc" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Detailed Description
            </label>
            <textarea
              id="comp-desc"
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain exact location, severity, and when the issue started..."
              className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="comp-block" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Location Block
              </label>
              <input
                id="comp-block"
                type="text"
                required
                value={locationBlock}
                onChange={(e) => setLocationBlock(e.target.value)}
                className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
              />
            </div>
            <div>
              <label htmlFor="comp-unit" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Unit / Area
              </label>
              <input
                id="comp-unit"
                type="text"
                required
                value={unitNumber}
                onChange={(e) => setUnitNumber(e.target.value)}
                className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="comp-evidence" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Photo Evidence (Optional)
            </label>
            <label
              htmlFor="comp-evidence"
              className="inline-flex items-center gap-2 rounded-xl border border-[#D5D1C7] bg-[#F7F6F2] px-3.5 py-2 text-xs font-semibold text-[#0F1E36] cursor-pointer hover:bg-[#EBF2ED]"
            >
              <Upload className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
              <span>{evidenceUrl ? 'Photo Attached (Change)' : 'Upload Image'}</span>
              <input
                id="comp-evidence"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              disabled={triageMutation.isPending || title.trim().length < 3 || description.trim().length < 5}
              onClick={() => triageMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#B9D3C2] bg-[#EBF2ED] px-3.5 py-2 text-xs font-semibold text-[#1B4332] hover:bg-[#DCE8E0] disabled:opacity-50"
            >
              <BrainCircuit className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{triageMutation.isPending ? 'Analyzing...' : 'Preview AI Triage'}</span>
            </button>
          </div>

          {triagePreview && (
            <div
              className={`rounded-xl border p-4 text-xs space-y-1.5 ${
                triagePreview.isEmergencyFlagged
                  ? 'border-red-300 bg-red-50 text-red-900'
                  : 'border-[#B9D3C2] bg-[#EBF2ED] text-[#0F1E36]'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 font-bold">
                <span>AI Category: {triagePreview.category}</span>
                <span>·</span>
                <span>Priority: {triagePreview.priority}</span>
                <span>·</span>
                <span>Dept: {triagePreview.department}</span>
              </div>
              <p>{triagePreview.reason}</p>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-3 border-t border-[#EFECE4]">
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
              className="rounded-xl bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143326] disabled:opacity-60"
            >
              {createMutation.isPending ? 'Submitting...' : 'Submit Complaint'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
