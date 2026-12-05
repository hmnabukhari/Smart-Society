import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BrainCircuit, CheckCircle2, Search, Sparkles, Star } from 'lucide-react';
import {
  api,
  getApiErrorMessage,
  type ServiceCategoryItem,
  type VendorItem,
} from '../../services/api';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBadge,
} from '../../components/common/CommonUI';
import { formatCurrencyPKR } from '../../utils/formatters';

interface ClassificationResponse {
  category: string;
  categoryId?: string;
  suggestedService: string;
  confidence: number;
  reason: string;
  aiSource: string;
}

export function ServiceMarketplace() {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minRating, setMinRating] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);

  // AI Service Classifier state
  const [problemText, setProblemText] = useState('');
  const [aiClassification, setAiClassification] = useState<ClassificationResponse | null>(null);
  const [rankedVendors, setRankedVendors] = useState<VendorItem[] | null>(null);
  const [aiError, setAiError] = useState('');

  const { data: categories = [] } = useQuery<ServiceCategoryItem[]>({
    queryKey: ['categories'],
    queryFn: async () => {
      const res = await api.get('/categories');
      return res.data.data;
    },
  });

  const {
    data: vendors = [],
    isLoading,
    isError,
  } = useQuery<VendorItem[]>({
    queryKey: ['vendors', search, selectedCategory, maxPrice, minRating, availableOnly],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (selectedCategory) params.set('categoryId', selectedCategory);
      if (maxPrice) params.set('maxPrice', maxPrice);
      if (minRating) params.set('minRating', minRating);
      if (availableOnly) params.set('available', 'true');
      const res = await api.get(`/vendors?${params.toString()}`);
      return res.data.data;
    },
  });

  const classifyMutation = useMutation({
    mutationFn: async (description: string) => {
      const res = await api.post('/ai/classify-service', { description });
      return res.data.data as ClassificationResponse;
    },
    onSuccess: async (classification) => {
      setAiError('');
      setAiClassification(classification);
      if (classification.categoryId) {
        setSelectedCategory(classification.categoryId);
      }
      const recRes = await api.post('/ai/recommend-vendors', {
        categoryId: classification.categoryId,
        categoryName: classification.category,
      });
      setRankedVendors(recRes.data.data);
    },
    onError: (err) => {
      setAiError(getApiErrorMessage(err, 'Could not analyze problem description.'));
    },
  });

  const handleAnalyzeProblem = (e: React.FormEvent) => {
    e.preventDefault();
    setAiError('');
    if (problemText.trim().length < 4) {
      setAiError('Please describe your issue in a few words so AI can classify it.');
      return;
    }
    classifyMutation.mutate(problemText.trim());
  };

  const handleConfirmOrOverrideCategory = async (categoryId: string) => {
    setSelectedCategory(categoryId);
    const cat = categories.find((c) => c._id === categoryId);
    if (cat && aiClassification) {
      setAiClassification({ ...aiClassification, category: cat.name, categoryId: cat._id });
      const recRes = await api.post('/ai/recommend-vendors', {
        categoryId: cat._id,
        categoryName: cat.name,
      });
      setRankedVendors(recRes.data.data);
    }
  };

  const displayedVendors = rankedVendors ?? vendors;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Service Marketplace</h1>
        <p className="mt-1 text-sm text-slate-600">
          Describe your home maintenance issue for AI category detection or filter verified providers directly.
        </p>
      </div>

      {/* AI Feature 1 + 3: Smart Service Classification & Vendor Recommendation */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <BrainCircuit className="w-4 h-4 text-teal-700" aria-hidden="true" />
          <span>AI Smart Service Assistant</span>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Describe what needs fixing (e.g., &ldquo;My kitchen sink keeps leaking&rdquo;) and we will identify the service category and rank the best available providers.
        </p>

        <form onSubmit={handleAnalyzeProblem} className="mt-4 flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={problemText}
            onChange={(e) => setProblemText(e.target.value)}
            placeholder="Describe your maintenance issue..."
            aria-label="Describe your maintenance issue"
            className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
          />
          <button
            type="submit"
            disabled={classifyMutation.isPending}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>{classifyMutation.isPending ? 'Analyzing...' : 'Classify & Recommend'}</span>
          </button>
        </form>

        {aiError && (
          <div className="mt-3">
            <ErrorBanner message={aiError} />
          </div>
        )}

        {aiClassification && (
          <div className="mt-4 rounded-lg border border-teal-200 bg-teal-50/60 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <CheckCircle2 className="w-4 h-4 text-teal-700" aria-hidden="true" />
                <span>
                  Detected Category: {aiClassification.category} ({aiClassification.suggestedService})
                </span>
                <span className="text-xs font-mono text-teal-800 tabular-nums">
                  · {Math.round(aiClassification.confidence * 100)}% confidence
                </span>
              </div>
              <p className="text-xs text-slate-600">{aiClassification.reason}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="override-cat" className="text-xs font-medium text-slate-700 whitespace-nowrap">
                Confirm / Adjust:
              </label>
              <select
                id="override-cat"
                value={selectedCategory}
                onChange={(e) => void handleConfirmOrOverrideCategory(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setRankedVendors(null);
                  setAiClassification(null);
                  setSelectedCategory('');
                }}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 underline whitespace-nowrap"
              >
                Clear
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Filters Toolbar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setRankedVendors(null);
              }}
              placeholder="Search vendors..."
              aria-label="Search vendors"
              className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setRankedVendors(null);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="">All Service Categories</option>
            {categories.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by maximum price"
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setRankedVendors(null);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="">Any Price</option>
            <option value="1200">Up to PKR 1,200</option>
            <option value="1800">Up to PKR 1,800</option>
            <option value="2500">Up to PKR 2,500</option>
            <option value="4000">Up to PKR 4,000</option>
          </select>

          <select
            aria-label="Filter by minimum rating"
            value={minRating}
            onChange={(e) => {
              setMinRating(e.target.value);
              setRankedVendors(null);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="">Any Rating</option>
            <option value="4.5">4.5+ Stars</option>
            <option value="4">4.0+ Stars</option>
            <option value="3">3.0+ Stars</option>
          </select>

          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none px-1">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => {
                setAvailableOnly(e.target.checked);
                setRankedVendors(null);
              }}
              className="h-4 w-4 rounded border-slate-300 text-slate-900"
            />
            <span>Available now only</span>
          </label>
        </div>
      </section>

      {/* Vendor Grid */}
      {isLoading ? (
        <LoadingState rows={4} />
      ) : isError ? (
        <ErrorBanner message="Failed to load service providers." />
      ) : displayedVendors.length === 0 ? (
        <EmptyState
          title="No matching vendors found"
          description="Try clearing a filter or selecting a different service category."
          action={
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSelectedCategory('');
                setMaxPrice('');
                setMinRating('');
                setAvailableOnly(false);
                setRankedVendors(null);
              }}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {displayedVendors.map((v, idx) => {
            const catName =
              typeof v.categoryId === 'object' && v.categoryId
                ? v.categoryId.name
                : (v as unknown as { categoryName?: string }).categoryName || 'Service';

            return (
              <article
                key={v._id}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between hover:border-slate-300 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-medium text-teal-700">
                      <span>{catName}</span>
                      {v.recommendationScore !== undefined && (
                        <span>
                          {' '}
                          · #{idx + 1} Match ({v.recommendationScore}/100)
                        </span>
                      )}
                    </div>
                    <StatusBadge status={v.availability?.isAvailable ? 'Available' : 'Unavailable'} />
                  </div>

                  <h3 className="mt-2 text-base font-bold text-slate-900">{v.businessName}</h3>
                  <p className="mt-1.5 text-sm text-slate-600 line-clamp-2">{v.description}</p>

                  {v.matchReason && (
                    <p className="mt-2 text-xs text-teal-800 font-medium">{v.matchReason}</p>
                  )}

                  <div className="mt-4 flex items-center gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-900 tabular-nums">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" aria-hidden="true" />
                      {v.averageRating.toFixed(1)} ({v.totalReviews})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{v.completedJobs} jobs completed</span>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-sm font-bold font-mono text-slate-900 tabular-nums">
                      {formatCurrencyPKR(v.basePrice)}
                    </span>
                    <span className="block text-[11px] text-slate-500">{v.priceUnit}</span>
                  </div>

                  <Link
                    to={`/resident/vendors/${v._id}`}
                    state={{ problemDescription: problemText, aiDetectedCategory: aiClassification?.category }}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    View & Book
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
