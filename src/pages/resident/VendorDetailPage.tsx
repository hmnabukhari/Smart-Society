import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Calendar, CheckCircle2, Clock, Mail, Phone, Star, Wrench } from 'lucide-react';
import { api, getApiErrorMessage, type VendorItem } from '../../services/api';
import { ErrorBanner, LoadingState, StatusBadge } from '../../components/common/CommonUI';
import { formatCurrencyPKR, formatShortDate } from '../../utils/formatters';

interface VendorDetail extends VendorItem {
  reviews: Array<{
    _id: string;
    rating: number;
    comment: string;
    createdAt: string;
    residentId?: { fullName: string; block: string; unitNumber: string };
  }>;
}

const TIME_SLOTS = [
  '09:00 - 11:00',
  '11:00 - 13:00',
  '14:00 - 16:00',
  '16:00 - 18:00',
  '18:00 - 20:00',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function localCalendarDate(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function nextWorkingDate(today: string, days: string[]) {
  if (!days.length) return '';
  // Start tomorrow, using local noon to avoid UTC shifts and midnight transitions.
  const date = new Date(`${today}T12:00:00`);
  for (let offset = 1; offset <= 7; offset++) {
    date.setDate(date.getDate() + 1);
    if (days.includes(WEEKDAYS[date.getDay()])) return localCalendarDate(date);
  }
  return '';
}

function bookingDateError(value: string, today: string, days: string[]) {
  if (!days.length) return 'No working days are listed for this provider. Booking is unavailable.';
  const date = new Date(`${value}T12:00:00`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || localCalendarDate(date) !== value || value < today) {
    return 'Please choose today or a future date for your booking.';
  }
  if (!days.includes(WEEKDAYS[date.getDay()])) {
    return 'This provider does not work on the selected day. Please choose an available day.';
  }
  return '';
}

export function VendorDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const navState = (location.state || {}) as {
    problemDescription?: string;
    aiDetectedCategory?: string;
  };

  const [today, setToday] = useState(() => localCalendarDate());
  const [problemDescription, setProblemDescription] = useState(navState.problemDescription || '');
  const [selection, setSelection] = useState<{ vendorId: string; date: string }>();
  const [timeSlot, setTimeSlot] = useState(TIME_SLOTS[0]);
  const [formError, setFormError] = useState('');

  const { data: vendor, isLoading, isError } = useQuery<VendorDetail>({
    queryKey: ['vendor-detail', id],
    queryFn: async () => {
      const res = await api.get(`/vendors/${id}`);
      return res.data.data;
    },
    enabled: Boolean(id),
  });

  const availability = vendor?.availability;
  const workingDays = Array.isArray(availability?.days)
    ? availability.days.filter(day => WEEKDAYS.includes(day))
    : [];
  const daysLabel = workingDays.join(', ') || 'Not provided';
  const scheduledDate = selection && selection.vendorId === vendor?._id
    ? selection.date
    : nextWorkingDate(today, workingDays);
  const dateError = bookingDateError(scheduledDate, today, workingDays);

  const bookingMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/bookings', {
        vendorId: id,
        problemDescription: problemDescription.trim(),
        aiDetectedCategory: navState.aiDetectedCategory || '',
        scheduledDate,
        timeSlot,
      });
      return res.data.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['bookings'] });
      await queryClient.invalidateQueries({ queryKey: ['resident-analytics'] });
      navigate('/resident/bookings');
    },
    onError: (err) => {
      setFormError(getApiErrorMessage(err, 'Unable to submit booking.'));
    },
  });

  const handleBook = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (problemDescription.trim().length < 5) {
      setFormError('Please describe the maintenance problem (at least 5 characters).');
      return;
    }
    // The form may have been left open overnight.
    const currentDate = localCalendarDate();
    setToday(currentDate);
    if (!availability?.isAvailable || bookingDateError(scheduledDate, currentDate, workingDays)) {
      return;
    }
    bookingMutation.mutate();
  };

  if (isLoading) return <LoadingState rows={4} />;
  if (isError || !vendor) return <ErrorBanner message="Vendor profile could not be loaded." />;

  const catName = typeof vendor.categoryId === 'object' ? vendor.categoryId.name : 'Service';

  return (
    <div className="space-y-6">
      <Link
        to="/resident/services"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1B4332] hover:text-[#143326]"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to Marketplace</span>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          <section className="surface-card rounded-2xl p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EBF2ED] text-[#1B4332]">
                  <Wrench className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#1B4332]">{catName}</p>
                  <h1 className="mt-0.5 text-2xl font-bold text-[#0F1E36]">{vendor.businessName}</h1>
                </div>
              </div>
              <StatusBadge status={vendor.availability?.isAvailable ? 'Available' : 'Unavailable'} />
            </div>

            <p className="mt-4 text-sm text-slate-600 leading-relaxed">{vendor.description}</p>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-[#EFECE4]">
              <div>
                <p className="text-xs font-medium text-slate-500">Base Rate</p>
                <p className="mt-1 text-base font-bold font-mono text-[#0F1E36] tabular-nums">
                  {formatCurrencyPKR(vendor.basePrice)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Average Rating</p>
                <p className="mt-1 text-base font-bold text-[#0F1E36] tabular-nums inline-flex items-center gap-1">
                  <Star className="w-4 h-4 text-amber-500 fill-amber-500" aria-hidden="true" />
                  {vendor.averageRating.toFixed(1)} ({vendor.totalReviews})
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Completed Jobs</p>
                <p className="mt-1 text-base font-bold font-mono text-[#0F1E36] tabular-nums">
                  {vendor.completedJobs}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Working Hours</p>
                <p className="mt-1 text-xs font-semibold text-[#0F1E36]">
                  {availability?.startHour && availability.endHour
                    ? `${availability.startHour} – ${availability.endHour}`
                    : 'Not provided'}
                </p>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-[#EFECE4] flex flex-wrap gap-5 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
                {vendor.contactPhone}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
                {vendor.contactEmail}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
                Days: {daysLabel}
              </span>
            </div>
          </section>

          <section className="surface-card rounded-2xl p-6">
            <h2 className="text-base font-bold text-[#0F1E36] mb-4">
              Resident Reviews ({vendor.reviews.length})
            </h2>
            {vendor.reviews.length === 0 ? (
              <p className="text-sm text-slate-500">No verified reviews yet for this provider.</p>
            ) : (
              <div className="divide-y divide-[#EFECE4]">
                {vendor.reviews.map((r) => (
                  <div key={r._id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#0F1E36]">
                        {r.residentId?.fullName || 'Resident'}{' '}
                        {r.residentId?.block ? `· ${r.residentId.block}` : ''}
                      </span>
                      <span className="text-slate-500">{formatShortDate(r.createdAt)}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1 text-xs font-bold text-amber-600">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
                      <span className="tabular-nums">{r.rating.toFixed(1)} / 5</span>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">{r.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Booking Form */}
        <section className="lg:col-span-5 surface-card rounded-2xl p-6 sticky top-20">
          <h2 className="text-lg font-bold text-[#0F1E36]">Request Service Booking</h2>
          <p className="mt-1 text-xs text-slate-600">
            Estimated base charge:{' '}
            <strong className="font-mono text-[#0F1E36]">{formatCurrencyPKR(vendor.basePrice)}</strong> (
            {vendor.priceUnit})
          </p>

          <form onSubmit={handleBook} className="mt-5 space-y-4">
            {formError && <ErrorBanner message={formError} />}

            <div>
              <label htmlFor="booking-desc" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Problem Description
              </label>
              <textarea
                id="booking-desc"
                rows={3}
                required
                value={problemDescription}
                onChange={(e) => setProblemDescription(e.target.value)}
                placeholder="Describe the repair or service needed..."
                className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
              />
            </div>

            <div>
              <label htmlFor="booking-date" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Preferred Date
              </label>
              <input
                id="booking-date"
                type="date"
                required
                min={today}
                disabled={!workingDays.length}
                onFocus={() => setToday(localCalendarDate())}
                aria-invalid={Boolean(dateError)}
                aria-describedby={dateError ? 'booking-date-error booking-days' : 'booking-days'}
                value={scheduledDate}
                onChange={(e) => setSelection({ vendorId: vendor._id, date: e.target.value })}
                className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
              />
              {dateError && (
                <p id="booking-date-error" role="alert" className="mt-1.5 text-xs text-red-700">
                  {dateError}
                </p>
              )}
              <p id="booking-days" className="mt-1.5 text-[11px] text-slate-500">
                Available days: {daysLabel}
              </p>
            </div>

            <div>
              <label htmlFor="booking-slot" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
                Time Slot
              </label>
              <div className="relative">
                <Clock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <select
                  id="booking-slot"
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  className="w-full rounded-xl border border-[#D5D1C7] bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#0F1E36]"
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={!availability?.isAvailable || Boolean(dateError) || bookingMutation.isPending}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#143326] disabled:opacity-50 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>
                {!availability?.isAvailable || !workingDays.length
                  ? 'Provider Currently Unavailable'
                  : bookingMutation.isPending
                  ? 'Submitting Booking...'
                  : 'Confirm Service Booking'}
              </span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
