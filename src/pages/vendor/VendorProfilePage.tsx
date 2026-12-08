import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Wrench } from 'lucide-react';
import { api, getApiErrorMessage, type VendorItem } from '../../services/api';
import { ErrorBanner, LoadingState } from '../../components/common/CommonUI';
import { ChangePasswordCard } from '../../components/common/ChangePasswordCard';
import { NotificationPreferenceCard } from '../../components/common/NotificationPreferenceCard';

export function VendorProfilePage() {
  const queryClient = useQueryClient();
  const [businessName, setBusinessName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [basePrice, setBasePrice] = useState('');
  const [priceUnit, setPriceUnit] = useState('PKR / visit');
  const [description, setDescription] = useState('');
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
    if (vendor) {
      setBusinessName(vendor.businessName || '');
      setContactPhone(vendor.contactPhone || '');
      setBasePrice(String(vendor.basePrice ?? ''));
      setPriceUnit(vendor.priceUnit || 'PKR / visit');
      setDescription(vendor.description || '');
    }
  }, [vendor]);

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await api.put('/vendors/me/profile', {
        businessName: businessName.trim(),
        contactPhone: contactPhone.trim(),
        basePrice: Number(basePrice),
        priceUnit: priceUnit.trim(),
        description: description.trim(),
      });
      return res.data.data;
    },
    onSuccess: async () => {
      setSaved(true);
      setError('');
      await queryClient.invalidateQueries({ queryKey: ['vendor-me'] });
      await queryClient.invalidateQueries({ queryKey: ['vendor-analytics'] });
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  if (isLoading) return <LoadingState rows={3} />;

  const catName =
    vendor && typeof vendor.categoryId === 'object' ? vendor.categoryId.name : 'Service';

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">
          Vendor Business Profile
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Category: <strong className="text-[#0F1E36]">{catName}</strong> · Keep your pricing and service description current.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSaved(false);
          mutation.mutate();
        }}
        className="surface-card rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center gap-3 mb-2">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2ED] text-[#1B4332]">
            <Wrench className="w-4 h-4" aria-hidden="true" />
          </div>
          <h2 className="text-base font-bold text-[#0F1E36]">Business & Pricing Details</h2>
        </div>

        {error && <ErrorBanner message={error} />}
        {saved && (
          <div className="flex items-center gap-2 rounded-xl border border-[#B9D3C2] bg-[#EBF2ED] px-4 py-2.5 text-sm font-medium text-[#1B4332]">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#1B4332]" aria-hidden="true" />
            <span>Vendor profile updated.</span>
          </div>
        )}

        <div>
          <label htmlFor="v-name" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
            Business / Service Name
          </label>
          <input
            id="v-name"
            type="text"
            required
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="v-phone" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Contact Phone
            </label>
            <input
              id="v-phone"
              type="tel"
              required
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>
          <div>
            <label htmlFor="v-price" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Base Rate (PKR)
            </label>
            <input
              id="v-price"
              type="number"
              min="0"
              required
              value={basePrice}
              onChange={(e) => setBasePrice(e.target.value)}
              className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>
          <div>
            <label htmlFor="v-unit" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
              Rate Unit
            </label>
            <input
              id="v-unit"
              type="text"
              required
              value={priceUnit}
              onChange={(e) => setPriceUnit(e.target.value)}
              className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="v-desc" className="block text-xs font-semibold text-[#0F1E36] mb-1.5">
            Service Description
          </label>
          <textarea
            id="v-desc"
            rows={4}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
          />
        </div>

        <button
          type="submit"
          disabled={mutation.isPending}
          className="rounded-xl bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#143326] disabled:opacity-60 transition-colors"
        >
          {mutation.isPending ? 'Saving...' : 'Save Profile'}
        </button>
      </form>

      <NotificationPreferenceCard role="vendor" />

      <ChangePasswordCard />
    </div>
  );
}
