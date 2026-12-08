import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Clock, GraduationCap, Phone, Search } from 'lucide-react';
import { api } from '../../services/api';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/common/CommonUI';
import { formatCurrencyPKR } from '../../utils/formatters';

interface TutorItem {
  _id: string;
  name: string;
  subjects: string[];
  qualification: string;
  experienceYears: number;
  phone: string;
  email: string;
  availableTimings: string;
  feePerMonth: number;
}

export function TutorsPage() {
  const [search, setSearch] = useState('');

  const { data: tutors = [], isLoading, isError } = useQuery<TutorItem[]>({
    queryKey: ['tutors', search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      const res = await api.get(`/tutors?${params.toString()}`);
      return res.data.data;
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">Educational Tutors</h1>
        <p className="mt-1 text-sm text-slate-600">
          Verified community tutors for school, college, and skill-based subjects.
        </p>
      </div>

      <div className="surface-card rounded-2xl p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by tutor name or subject (e.g. Physics)..."
            aria-label="Search tutors"
            className="w-full rounded-xl border border-[#DFDDD4] bg-[#F7F6F2] pl-10 pr-3.5 py-2 text-sm text-[#0F1E36] focus:bg-white"
          />
        </div>
      </div>

      {isLoading ? (
        <LoadingState rows={3} />
      ) : isError ? (
        <ErrorBanner message="Unable to load tutor directory." />
      ) : tutors.length === 0 ? (
        <EmptyState title="No tutors match your search" description="Try searching for Mathematics, Physics, English, or Python." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tutors.map((tutor) => (
            <article key={tutor._id} className="surface-card surface-card-hover rounded-2xl p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#1B4332]">
                    {tutor.subjects.join(' · ')}
                  </p>
                  <h2 className="mt-0.5 text-base font-bold text-[#0F1E36]">{tutor.name}</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {tutor.qualification} · {tutor.experienceYears} years experience
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F1E36]/8 text-[#0F1E36]">
                  <GraduationCap className="w-4 h-4" aria-hidden="true" />
                </div>
              </div>
              <div className="space-y-1.5 text-xs text-slate-600 pt-2.5 border-t border-[#EFECE4]">
                <p className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-[#1B4332] shrink-0" aria-hidden="true" />
                  <span>{tutor.availableTimings}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-[#1B4332] shrink-0" aria-hidden="true" />
                  <span>
                    {tutor.phone} · {tutor.email}
                  </span>
                </p>
                <p className="font-mono font-bold text-sm text-[#0F1E36] tabular-nums pt-1">
                  {formatCurrencyPKR(tutor.feePerMonth)} / month
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
