import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getApiErrorMessage, type VendorItem } from '../../services/api';
import { ErrorBanner, LoadingState } from '../../components/common/CommonUI';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function VendorAvailabilityPage() {
  const queryClient = useQueryClient();
  const [isAvailable, setIsAvailable] = useState(true);
  const [days, setDays] = useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  const [startHour, setStartHour] = useState('09:00');
  const [endHour, setEndHour] = useState('18:00');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const { data: vendor, isLoading } = useQuery<VendorItem>({
    queryKey: ['vendor-me'],
    queryFn: async () => {
      const res = await api.get('/vendors/me/profile');
      return res.data.data;
    },
  });

  useEffect(() => {
    if (vendor?.availability) {
      setIsAvailable(vendor.availability.isAvailable);
      setDays(vendor.availability.days || []);
      setStartHour(vendor.availability.startHour || '09:00');
      setEndHour(vendor.availability.endHour || '18:00');
    }
  }, [vendor]);

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await api.patch('/vendors/me/availability', {
        isAvailable,
        days,
        startHour,
        endHour,
      });
      return res.data.data;
    },
    onSuccess: async () => {
      setError('');
      setSaved(true);
      await queryClient.invalidateQueries({ queryKey: ['vendor-me'] });
      await queryClient.invalidateQueries({ queryKey: ['vendor-analytics'] });
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  const toggleDay = (day: string) => {
    setSaved(false);
    setDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (days.length === 0) {
      setError('Select at least one working day.');
      return;
    }
    mutation.mutate();
  };

  if (isLoading) return <LoadingState rows={3} />;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Availability & Schedule</h1>
        <p className="mt-1 text-sm text-slate-600">
          Control whether residents can book new appointments and set your weekly working hours.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
        {error && <ErrorBanner message={error} />}
        {saved && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
            Availability schedule updated.
          </div>
        )}

        <div className="flex items-center justify-between border-b border-slate-100 pb-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Accepting New Bookings</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Turn this off temporarily when at full capacity or on leave.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isAvailable}
              onChange={(e) => {
                setSaved(false);
                setIsAvailable(e.target.checked);
              }}
              className="h-5 w-5 rounded border-slate-300 text-slate-900"
            />
            <span className="text-sm font-medium text-slate-800">
              {isAvailable ? 'Available' : 'Paused'}
            </span>
          </label>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-700 mb-2">Working Days</span>
          <div className="flex flex-wrap gap-2">
            {DAYS.map((day) => {
              const active = days.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(day)}
                  className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="start-hr" className="block text-xs font-medium text-slate-700 mb-1">
              Shift Start
            </label>
            <input
              id="start-hr"
              type="time"
              value={startHour}
              onChange={(e) => {
                setSaved(false);
                setStartHour(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="end-hr" className="block text-xs font-medium text-slate-700 mb-1">
              Shift End
            </label>
            <input
              id="end-hr"
              type="time"
              value={endHour}
              onChange={(e) => {
                setSaved(false);
                setEndHour(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={mutation.isPending}
          className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {mutation.isPending ? 'Saving...' : 'Save Schedule'}
        </button>
      </form>
    </div>
  );
}
