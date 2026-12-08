import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock } from 'lucide-react';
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
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">
          Availability & Schedule
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Control whether residents can book new appointments and set your weekly working hours.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="surface-card rounded-2xl p-6 space-y-6">
        {error && <ErrorBanner message={error} />}
        {saved && (
          <div className="flex items-center gap-2 rounded-xl border border-[#B9D3C2] bg-[#EBF2ED] px-4 py-2.5 text-sm font-medium text-[#1B4332]">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#1B4332]" aria-hidden="true" />
            <span>Availability schedule updated.</span>
          </div>
        )}

        <div className="flex items-center justify-between border-b border-[#EFECE4] pb-5">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2ED] text-[#1B4332]">
              <Clock className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0F1E36]">Accepting New Bookings</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Turn this off temporarily when at full capacity or on leave.
              </p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isAvailable}
              onChange={(e) => {
                setSaved(false);
                setIsAvailable(e.target.checked);
              }}
              className="h-5 w-5 rounded border-[#D5D1C7] text-[#1B4332]"
            />
            <span className={`text-sm font-bold ${isAvailable ? 'text-[#1B4332]' : 'text-slate-600'}`}>
              {isAvailable ? 'Available' : 'Paused'}
            </span>
          </label>
        </div>

        <div>
          <span className="block text-xs font-semibold text-[#0F1E36] mb-2.5">Working Days</span>
          <div className="flex flex-wrap gap-2">
            {DAYS.map((day) => {
              const active = days.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(day)}
                  className={`rounded-xl border px-4 py-2 text-xs font-bold transition-all ${
                    active
                      ? 'border-[#1B4332] bg-[#1B4332] text-white shadow-sm'
                      : 'border-[#E6E4DD] bg-[#F7F6F2] text-[#0F1E36] hover:bg-[#EBF2ED]'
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
            <label htmlFor="start-hr" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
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
              className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>
          <div>
            <label htmlFor="end-hr" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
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
              className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={mutation.isPending}
          className="rounded-xl bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#143326] disabled:opacity-60 transition-colors"
        >
          {mutation.isPending ? 'Saving...' : 'Save Schedule'}
        </button>
      </form>
    </div>
  );
}
