import React, { useLayoutEffect, useRef, useState } from 'react';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../context/AuthContext';
import { CheckCircle2, Wrench } from 'lucide-react';
import { api, getApiErrorMessage, type VendorItem } from '../../services/api';
import { ErrorBanner, LoadingState } from '../../components/common/CommonUI';
import { ChangePasswordCard } from '../../components/common/ChangePasswordCard';
import { NotificationPreferenceCard } from '../../components/common/NotificationPreferenceCard';

export interface VendorEditorProps {
  scope: string;
  vendor: VendorItem;
}

// Both routes edit the same resource. Remount all local state on identity changes.
export function VendorProfileData({ editor: Editor }: { editor: React.ComponentType<VendorEditorProps> }) {
  const { user, loading } = useAuth();
  const scope = !loading && user?.role === 'vendor' &&
    [user._id, user.vendorId, user.societyId].every(id => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id))
    ? `vendor:${user._id}:${user.vendorId}:${user.societyId}` : null;

  const { data: vendor, isLoading } = useQuery<VendorItem>({
    queryKey: ['vendor-me', scope],
    enabled: Boolean(scope),
    queryFn: async ({ signal }) => {
      const res = await api.get('/vendors/me/profile', { signal });
      return res.data.data;
    },
  });

  if (loading || isLoading) return <LoadingState rows={3} />;
  if (!scope) return <ErrorBanner message="Your vendor account could not be verified. Sign in again to continue." />;
  if (!vendor || vendor._id !== user?.vendorId) {
    return <ErrorBanner message="Unable to load your vendor profile. Please refresh the page." />;
  }
  return <Editor key={scope} scope={scope} vendor={vendor} />;
}

export function useVendorEditor<T extends object>(
  scope: string,
  section: 'profile' | 'availability',
  initial: T,
  save: (values: T) => Promise<unknown>,
) {
  const client = useQueryClient();
  const profileKey = ['vendor-me', scope];
  const mutationKey = ['save-vendor', scope, section];
  const currentQuery = () => client.getQueryCache().find({ queryKey: profileKey });
  const active = useRef(false);
  useLayoutEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  // Follow server data until editing starts. Refetches must not replace drafts.
  const [draft, setDraft] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const values = draft ?? initial;
  const pending = useIsMutating({ mutationKey }) > 0;

  const mutation = useMutation({
    mutationKey,
    retry: false,
    networkMode: 'always',
    onMutate: currentQuery,
    mutationFn: async (submitted: T) => {
      if (!active.current) throw new Error('This form is no longer active.');
      await save(submitted);
    },
    onSuccess: async (_, submitted, originalQuery) => {
      // Logout removes the object even when the next login recreates its key.
      if (!originalQuery || currentQuery() !== originalQuery) return;
      await Promise.all([
        client.invalidateQueries({ queryKey: profileKey }),
        client.invalidateQueries({ queryKey: ['vendor-analytics', scope] }),
      ]);
      if (!active.current || currentQuery() !== originalQuery) return;
      setDraft(current => current === submitted ? null : current);
      setSaved(true);
      setError('');
    },
    onError: (err, _, originalQuery) => {
      if (active.current && originalQuery && currentQuery() === originalQuery) {
        setError(getApiErrorMessage(err));
      }
    },
  });

  function edit(change: Partial<T>) {
    setDraft(current => ({ ...(current ?? initial), ...change }));
    setSaved(false);
  }

  function submit() {
    if (!active.current || client.isMutating({ mutationKey })) return;
    setSaved(false);
    mutation.mutate(values);
  }

  return { values, edit, submit, pending, saved: saved && !draft, error, setError };
}

export function VendorProfilePage() {
  return <VendorProfileData editor={BusinessProfile} />;
}

function BusinessProfile({ scope, vendor }: VendorEditorProps) {
  const { values, edit, submit, pending, saved, error } = useVendorEditor(scope, 'profile', {
    businessName: vendor.businessName || '',
    contactPhone: vendor.contactPhone || '',
    basePrice: String(vendor.basePrice ?? ''),
    priceUnit: vendor.priceUnit || 'PKR / visit',
    description: vendor.description || '',
  }, fields => api.put('/vendors/me/profile', {
    businessName: fields.businessName.trim(),
    contactPhone: fields.contactPhone.trim(),
    basePrice: Number(fields.basePrice),
    priceUnit: fields.priceUnit.trim(),
    description: fields.description.trim(),
  }));
  const { businessName, contactPhone, basePrice, priceUnit, description } = values;
  const catName = typeof vendor.categoryId === 'object' ? vendor.categoryId?.name || 'Service' : 'Service';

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
          submit();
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
            onChange={(e) => edit({ businessName: e.target.value })}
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
              onChange={(e) => edit({ contactPhone: e.target.value })}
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
              onChange={(e) => edit({ basePrice: e.target.value })}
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
              onChange={(e) => edit({ priceUnit: e.target.value })}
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
            onChange={(e) => edit({ description: e.target.value })}
            className="w-full rounded-xl border border-[#D5D1C7] bg-white px-3.5 py-2.5 text-sm text-[#0F1E36]"
          />
        </div>

        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#143326] disabled:opacity-60 transition-colors"
        >
          {pending ? 'Saving...' : 'Save Profile'}
        </button>
      </form>

      <NotificationPreferenceCard role="vendor" />

      <ChangePasswordCard />
    </div>
  );
}
