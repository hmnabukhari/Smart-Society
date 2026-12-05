import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Clock, MapPin, Phone, Search, Stethoscope } from 'lucide-react';
import { api } from '../../services/api';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/common/CommonUI';

interface DoctorItem {
  _id: string;
  name: string;
  specialization: string;
  phone: string;
  email: string;
  availableTimings: string;
  clinicLocation: string;
}

export function DoctorsPage() {
  const [search, setSearch] = useState('');
  const [specialization, setSpecialization] = useState('');

  const { data: doctors = [], isLoading, isError } = useQuery<DoctorItem[]>({
    queryKey: ['doctors', search, specialization],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (specialization) params.set('specialization', specialization);
      const res = await api.get(`/doctors?${params.toString()}`);
      return res.data.data;
    },
  });

  const specializations = Array.from(new Set(doctors.map((d) => d.specialization)));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Medical Services & Doctors</h1>
        <p className="mt-1 text-sm text-slate-600">
          Community clinic physicians, specialists, and consultation hours.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search doctors or clinics..."
            aria-label="Search doctors"
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          aria-label="Filter by specialization"
          value={specialization}
          onChange={(e) => setSpecialization(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Specializations</option>
          {specializations.map((spec) => (
            <option key={spec} value={spec}>
              {spec}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <LoadingState rows={3} />
      ) : isError ? (
        <ErrorBanner message="Unable to load medical directory." />
      ) : doctors.length === 0 ? (
        <EmptyState title="No doctors found" description="Try clearing the specialization filter." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {doctors.map((doc) => (
            <article key={doc._id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-teal-700">{doc.specialization}</p>
                  <h2 className="mt-0.5 text-base font-bold text-slate-900">{doc.name}</h2>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Stethoscope className="w-4 h-4" aria-hidden="true" />
                </div>
              </div>
              <div className="space-y-1.5 text-xs text-slate-600">
                <p className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  <span>{doc.availableTimings}</span>
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  <span>{doc.clinicLocation}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  <span>
                    {doc.phone} · {doc.email}
                  </span>
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
