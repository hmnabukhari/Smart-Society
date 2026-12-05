import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Vendor Business Profile</h1>
        <p className="mt-1 text-sm text-slate-600">
          Category: <strong className="text-slate-900">{catName}</strong> · Keep your pricing and service description current.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSaved(false);
          mutation.mutate();
        }}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
      >
        {error && <ErrorBanner message={error} />}
        {saved && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
            Vendor profile updated.
          </div>
        )}

        <div>
          <label htmlFor="v-name" className="block text-xs font-medium text-slate-700 mb-1">
            Business / Service Name
          </label>
          <input
            id="v-name"
            type="text"
            required
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="v-phone" className="block text-xs font-medium text-slate-700 mb-1">
              Contact Phone
            </label>
            <input
              id="v-phone"
              type="tel"
              required
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="v-price" className="block text-xs font-medium text-slate-700 mb-1">
              Base Rate (PKR)
            </label>
            <input
              id="v-price"
              type="number"
              min="0"
              required
              value={basePrice}
              onChange={(e) => setBasePrice(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="v-unit" className="block text-xs font-medium text-slate-700 mb-1">
              Rate Unit
            </label>
            <input
              id="v-unit"
              type="text"
              required
              value={priceUnit}
              onChange={(e) => setPriceUnit(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>
        </div>

        <div>
          <label htmlFor="v-desc" className="block text-xs font-medium text-slate-700 mb-1">
            Service Description
          </label>
          <textarea
            id="v-desc"
            rows={4}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <button
          type="submit"
          disabled={mutation.isPending}
          className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {mutation.isPending ? 'Saving...' : 'Save Profile'}
        </button>
      </form>

      <NotificationPreferenceCard role="vendor" />

      <ChangePasswordCard />
    </div>
  );
}
