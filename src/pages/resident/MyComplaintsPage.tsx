import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BrainCircuit, Plus, ShieldAlert, Upload } from 'lucide-react';
import { api, getApiErrorMessage, type ComplaintItem } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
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
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [locationBlock, setLocationBlock] = useState(resident?.block || 'Block A');
  const [unitNumber, setUnitNumber] = useState(resident?.unitNumber || '');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [triagePreview, setTriagePreview] = useState<TriagePreview | null>(null);
  const [formError, setFormError] = useState('');

  const { data: complaints = [], isLoading, isError } = useQuery<ComplaintItem[]>({
    queryKey: ['complaints'],
    queryFn: async () => {
      const res = await api.get('/complaints');
      return res.data.data;
    },
  });

  const triageMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/ai/triage-complaint', {
        title: title.trim(),
        description: description.trim(),
      });
      return res.data.data as TriagePreview;
    },
    onSuccess: (data) => {
      setTriagePreview(data);
      setFormError('');
    },
    onError: (err) => setFormError(getApiErrorMessage(err)),
  });

  const createMutation = useMutation({
    mutationFn: async () => {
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
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['complaints'] });
      await queryClient.invalidateQueries({ queryKey: ['resident-analytics'] });
      setModalOpen(false);
      setTitle('');
      setDescription('');
      setEvidenceUrl('');
      setTriagePreview(null);
      setFormError('');
    },
    onError: (err) => setFormError(getApiErrorMessage(err)),
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_800_000) {
      setFormError('Image size must be under 1.8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEvidenceUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Society Complaints</h1>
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
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 self-start sm:self-auto"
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
              className={`rounded-xl border p-5 bg-white ${
                c.isEmergencyFlagged ? 'border-red-300 bg-red-50/20' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {c.isEmergencyFlagged && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700">
                        <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                        EMERGENCY FLAGGED
                      </span>
                    )}
                    <h2 className="text-base font-semibold text-slate-900">{c.title}</h2>
                  </div>
                  <p className="text-sm text-slate-700">{c.description}</p>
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
                    <p className="text-xs text-teal-800 font-medium">
                      Management update: {c.adminNotes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <StatusBadge status={c.priority} />
                  <StatusBadge status={c.status} />
                </div>
              </div>

              {c.evidenceUrl && (
                <div className="mt-3">
                  <img
                    src={c.evidenceUrl}
                    alt={`Evidence for ${c.title}`}
                    referrerPolicy="no-referrer"
                    className="h-28 w-44 rounded-lg border border-slate-200 object-cover"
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
            <label htmlFor="comp-title" className="block text-xs font-medium text-slate-700 mb-1">
              Complaint Title
            </label>
            <input
              id="comp-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Sparks coming from basement electricity box"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="comp-desc" className="block text-xs font-medium text-slate-700 mb-1">
              Detailed Description
            </label>
            <textarea
              id="comp-desc"
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain exact location, severity, and when the issue started..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="comp-block" className="block text-xs font-medium text-slate-700 mb-1">
                Location Block
              </label>
              <input
                id="comp-block"
                type="text"
                required
                value={locationBlock}
                onChange={(e) => setLocationBlock(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="comp-unit" className="block text-xs font-medium text-slate-700 mb-1">
                Unit / Area
              </label>
              <input
                id="comp-unit"
                type="text"
                required
                value={unitNumber}
                onChange={(e) => setUnitNumber(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="comp-evidence" className="block text-xs font-medium text-slate-700 mb-1">
              Photo Evidence (Optional)
            </label>
            <label
              htmlFor="comp-evidence"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-100"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
            >
              <BrainCircuit className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{triageMutation.isPending ? 'Analyzing...' : 'Preview AI Triage'}</span>
            </button>
          </div>

          {triagePreview && (
            <div
              className={`rounded-lg border p-3.5 text-xs space-y-1.5 ${
                triagePreview.isEmergencyFlagged
                  ? 'border-red-300 bg-red-50 text-red-900'
                  : 'border-slate-200 bg-slate-50 text-slate-800'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 font-semibold">
                <span>AI Category: {triagePreview.category}</span>
                <span>·</span>
                <span>Priority: {triagePreview.priority}</span>
                <span>·</span>
                <span>Dept: {triagePreview.department}</span>
              </div>
              <p>{triagePreview.reason}</p>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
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
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {createMutation.isPending ? 'Submitting...' : 'Submit Complaint'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
