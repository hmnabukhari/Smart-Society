import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AdminScope } from './AdminDashboard';
import { useDirectoryMutation } from './ManageUnitsPage';
import { Dumbbell, GraduationCap, Plus, Stethoscope, Trash2 } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api';
import { ErrorBanner, LoadingState, Modal } from '../../components/common/CommonUI';

type TabKey = 'doctors' | 'tutors' | 'gyms';

export function ManageDirectoryPage() {
  return <AdminScope page={Directory} />;
}

function Directory({ scope }: { scope: string }) {
  const [tab, setTab] = useState<TabKey>('doctors');
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState('');

  // Shared form fields dynamically mapped per tab
  const [fieldA, setFieldA] = useState('');
  const [fieldB, setFieldB] = useState('');
  const [fieldC, setFieldC] = useState('');
  const [fieldD, setFieldD] = useState('');
  const [fieldE, setFieldE] = useState('');
  const [fieldF, setFieldF] = useState('');

  const { data: doctors = [], isLoading: docLoading } = useQuery<Array<Record<string, unknown>>>({
    queryKey: ['doctors', scope],
    queryFn: async ({ signal }) => (await api.get('/doctors', { signal })).data.data,
  });

  const { data: tutors = [], isLoading: tutLoading } = useQuery<Array<Record<string, unknown>>>({
    queryKey: ['tutors', scope],
    queryFn: async ({ signal }) => (await api.get('/tutors', { signal })).data.data,
  });

  const { data: gyms = [], isLoading: gymLoading } = useQuery<Array<Record<string, unknown>>>({
    queryKey: ['gyms', scope],
    queryFn: async ({ signal }) => (await api.get('/gyms', { signal })).data.data,
  });

  const createMutation = useDirectoryMutation(scope, tab, 'create', {
    mutationFn: async () => {
      if (tab === 'doctors') {
        await api.post('/doctors', {
          name: fieldA,
          specialization: fieldB,
          phone: fieldC,
          email: fieldD,
          availableTimings: fieldE,
          clinicLocation: fieldF,
        });
      } else if (tab === 'tutors') {
        await api.post('/tutors', {
          name: fieldA,
          subjects: fieldB,
          qualification: fieldC,
          experienceYears: Number(fieldD || 1),
          phone: fieldE,
          email: 'tutor@smartsociety.edu',
          availableTimings: 'Mon–Fri · 4:00 PM – 7:00 PM',
          feePerMonth: Number(fieldF || 10000),
        });
      } else {
        await api.post('/gyms', {
          gymName: fieldA,
          className: fieldB,
          facilities: fieldC,
          trainerName: fieldD,
          trainerContact: fieldE,
          timings: 'Daily · 6:00 AM – 10:00 PM',
          membershipDetails: fieldF,
        });
      }
    },
    onSuccess: () => {
      setModalOpen(false);
      setFieldA('');
      setFieldB('');
      setFieldC('');
      setFieldD('');
      setFieldE('');
      setFieldF('');
      setError('');
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  const deleteMutation = useDirectoryMutation<{ kind: TabKey; id: string }>(scope, tab, 'delete', {
    mutationFn: async ({ kind, id }: { kind: TabKey; id: string }) => {
      await api.delete(`/${kind}/${id}`);
    },
  });

  const openModal = () => {
    createMutation.newEditor();
    setError('');
    setFieldA('');
    setFieldB('');
    setFieldC('');
    setFieldD('');
    setFieldE('');
    setFieldF('');
    setModalOpen(true);
  };

  const isLoading = docLoading || tutLoading || gymLoading;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">Community Directory</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage Medical Doctors, Educational Tutors, and Gym & Fitness listings.
          </p>
        </div>
        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#143326] whitespace-nowrap self-start sm:self-auto transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>
            Add {tab === 'doctors' ? 'Doctor' : tab === 'tutors' ? 'Tutor' : 'Gym Listing'}
          </span>
        </button>
      </div>

      <div className="flex items-center gap-1 p-1.5 bg-[#EAE7DF] rounded-xl w-fit">
        {(
          [
            ['doctors', `Doctors (${doctors.length})`],
            ['tutors', `Tutors (${tutors.length})`],
            ['gyms', `Gyms & Fitness (${gyms.length})`],
          ] as Array<[TabKey, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
              tab === key ? 'bg-white text-[#0F1E36] shadow-sm' : 'text-slate-600 hover:text-[#0F1E36]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <LoadingState rows={3} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tab === 'doctors' &&
            doctors.map((d) => (
              <div key={String(d._id)} className="surface-card surface-card-hover rounded-2xl p-5 flex justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2ED] text-[#1B4332]">
                    <Stethoscope className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[#1B4332]">{String(d.specialization)}</p>
                    <h2 className="text-base font-bold text-[#0F1E36]">{String(d.name)}</h2>
                    <p className="text-xs text-slate-600 mt-1">{String(d.availableTimings)}</p>
                    <p className="text-xs text-slate-500">{String(d.clinicLocation)} · {String(d.phone)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate({ kind: 'doctors', id: String(d._id) })}
                  aria-label={`Delete ${String(d.name)}`}
                  className="self-start rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}

          {tab === 'tutors' &&
            tutors.map((t) => (
              <div key={String(t._id)} className="surface-card surface-card-hover rounded-2xl p-5 flex justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F1E36]/8 text-[#0F1E36]">
                    <GraduationCap className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[#1B4332]">
                      {Array.isArray(t.subjects) ? t.subjects.join(' · ') : ''}
                    </p>
                    <h2 className="text-base font-bold text-[#0F1E36]">{String(t.name)}</h2>
                    <p className="text-xs text-slate-600 mt-1">
                      {String(t.qualification)} · {String(t.experienceYears)} yrs · PKR {String(t.feePerMonth)}/mo
                    </p>
                    <p className="text-xs text-slate-500">{String(t.phone)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate({ kind: 'tutors', id: String(t._id) })}
                  aria-label={`Delete ${String(t.name)}`}
                  className="self-start rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}

          {tab === 'gyms' &&
            gyms.map((g) => (
              <div key={String(g._id)} className="surface-card surface-card-hover rounded-2xl p-5 flex justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2ED] text-[#1B4332]">
                    <Dumbbell className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[#1B4332]">{String(g.gymName)}</p>
                    <h2 className="text-base font-bold text-[#0F1E36]">{String(g.className)}</h2>
                    <p className="text-xs text-slate-600 mt-1">
                      Trainer: {String(g.trainerName)} · {String(g.timings)}
                    </p>
                    <p className="text-xs text-slate-500">{String(g.membershipDetails)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate({ kind: 'gyms', id: String(g._id) })}
                  aria-label={`Delete ${String(g.className)}`}
                  className="self-start rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={`Add ${tab === 'doctors' ? 'Doctor' : tab === 'tutors' ? 'Tutor' : 'Gym / Fitness Class'}`}
        onClose={() => setModalOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-3"
        >
          {error && <ErrorBanner message={error} />}
          <input
            type="text"
            required
            value={fieldA}
            onChange={(e) => setFieldA(e.target.value)}
            placeholder={tab === 'gyms' ? 'Gym Name' : 'Full Name'}
            className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
          />
          <input
            type="text"
            required
            value={fieldB}
            onChange={(e) => setFieldB(e.target.value)}
            placeholder={
              tab === 'doctors'
                ? 'Specialization'
                : tab === 'tutors'
                ? 'Subjects (comma-separated)'
                : 'Class Name'
            }
            className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
          />
          <input
            type="text"
            required
            value={fieldC}
            onChange={(e) => setFieldC(e.target.value)}
            placeholder={
              tab === 'doctors'
                ? 'Phone'
                : tab === 'tutors'
                ? 'Qualification'
                : 'Facilities (comma-separated)'
            }
            className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
          />
          <input
            type="text"
            required
            value={fieldD}
            onChange={(e) => setFieldD(e.target.value)}
            placeholder={
              tab === 'doctors'
                ? 'Email'
                : tab === 'tutors'
                ? 'Years of Experience (number)'
                : 'Trainer Name'
            }
            className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
          />
          <input
            type="text"
            required
            value={fieldE}
            onChange={(e) => setFieldE(e.target.value)}
            placeholder={
              tab === 'doctors'
                ? 'Available Timings'
                : tab === 'tutors'
                ? 'Phone Number'
                : 'Trainer Contact'
            }
            className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
          />
          <input
            type="text"
            required
            value={fieldF}
            onChange={(e) => setFieldF(e.target.value)}
            placeholder={
              tab === 'doctors'
                ? 'Clinic Location'
                : tab === 'tutors'
                ? 'Monthly Fee (PKR)'
                : 'Membership Details'
            }
            className="w-full rounded-xl border border-[#D5D1C7] px-3.5 py-2.5 text-sm text-[#0F1E36]"
          />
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
              {createMutation.isPending ? 'Saving...' : 'Save Listing'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
