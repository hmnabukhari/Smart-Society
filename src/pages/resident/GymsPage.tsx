import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Clock, Dumbbell, Phone, Search, User } from 'lucide-react';
import { api } from '../../services/api';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/common/CommonUI';

interface GymItem {
  _id: string;
  gymName: string;
  facilities: string[];
  membershipDetails: string;
  timings: string;
  className: string;
  trainerName: string;
  trainerContact: string;
}

export function GymsPage() {
  const [search, setSearch] = useState('');

  const { data: gyms = [], isLoading, isError } = useQuery<GymItem[]>({
    queryKey: ['gyms', search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      const res = await api.get(`/gyms?${params.toString()}`);
      return res.data.data;
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Gyms & Fitness Classes</h1>
        <p className="mt-1 text-sm text-slate-600">
          On-site fitness clubs, class schedules, facilities, and certified trainers.
        </p>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search gym, class, or trainer..."
          aria-label="Search gyms and fitness classes"
          className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm"
        />
      </div>

      {isLoading ? (
        <LoadingState rows={3} />
      ) : isError ? (
        <ErrorBanner message="Unable to load fitness directory." />
      ) : gyms.length === 0 ? (
        <EmptyState title="No fitness listings found" description="Try clearing your search filter." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {gyms.map((gym) => (
            <article key={gym._id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-teal-700">{gym.gymName}</p>
                  <h2 className="mt-0.5 text-base font-bold text-slate-900">{gym.className}</h2>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Dumbbell className="w-4 h-4" aria-hidden="true" />
                </div>
              </div>
              <p className="text-xs text-slate-600">Facilities: {gym.facilities.join(' · ')}</p>
              <div className="space-y-1.5 text-xs text-slate-600 pt-2 border-t border-slate-100">
                <p className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  <span>{gym.timings}</span>
                </p>
                <p className="flex items-center gap-2">
                  <User className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  <span>Trainer: {gym.trainerName}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  <span>{gym.trainerContact}</span>
                </p>
                <p className="font-medium text-slate-900 pt-1">{gym.membershipDetails}</p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
