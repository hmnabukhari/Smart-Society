import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Search,
  Sparkles,
  Star,
  Wrench,
} from 'lucide-react';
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
import { FavoriteButton, useVendorFavorites } from '../../components/common/VendorFavorites';

interface ClassificationResponse {
  category: string;
  categoryId?: string;
  suggestedService: string;
  confidence: number;
  reason: string;
  aiSource: string;
}

const QUICK_SYMPTOMS = [
  'My kitchen sink keeps leaking',
  'Bedroom AC is not cooling well',
  'Circuit breaker keeps tripping',
];

function normalizeSearch(text: string) {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

type VendorSort = 'default' | 'price-asc' | 'price-desc' | 'rating' | 'name';
const nameOrder = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

function listedPrice(vendor: VendorItem) {
  return Number.isFinite(vendor.basePrice) && vendor.basePrice >= 0 ? vendor.basePrice : null;
}

function reviewedRating({ averageRating, totalReviews }: VendorItem) {
  return Number.isInteger(totalReviews) && totalReviews > 0 &&
    Number.isFinite(averageRating) && averageRating > 0 && averageRating <= 5
    ? averageRating : null;
}

function sortVendors(vendors: VendorItem[], order: VendorSort) {
  if (order === 'default') return vendors;
  // Stable sort retains the server's order for ties, including recommendation order.
  const value = order === 'rating' ? reviewedRating : listedPrice;
  return [...vendors].sort((a, b) => {
    if (order === 'name') return nameOrder.compare(a.businessName.trim(), b.businessName.trim());
    const left = value(a);
    const right = value(b);
    if (left === null) return right === null ? 0 : 1;
    if (right === null) return -1;
    return order === 'price-asc' ? left - right : right - left;
  });
}

const comparisonRows: [string, (vendor: VendorItem) => string][] = [
  ['Base price', vendor => {
    const price = listedPrice(vendor);
    return price === null ? 'Price unavailable' : formatCurrencyPKR(price);
  }],
  ['Pricing unit', vendor => vendor.priceUnit?.trim() || 'Unit unspecified'],
  ['Rating', vendor => {
    const rating = reviewedRating(vendor);
    return rating === null ? 'Not rated' : `${rating.toFixed(1)} / 5`;
  }],
  ['Reviews', ({ totalReviews }) =>
    Number.isInteger(totalReviews) && totalReviews >= 0 ? String(totalReviews) : 'Unknown'],
  ['Working days', ({ availability }) => {
    const days = Array.isArray(availability?.days) ? availability.days : [];
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].filter(day => days.includes(day)).join(', ') || 'Not listed';
  }],
  ['Availability', ({ availability }) => typeof availability?.isAvailable !== 'boolean'
    ? 'Unknown' : availability.isAvailable ? 'Available' : 'Unavailable'],
];

export function ServiceMarketplace() {
  const [comparisonIds, setComparisonIds] = useState<string[]>([]);
  const [expanded, setExpanded] = useState(false);
  const compareButton = useRef<HTMLButtonElement>(null);
  const comparisonHeading = useRef<HTMLHeadingElement>(null);
  const { scope, ids, temporary } = useVendorFavorites();
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minRating, setMinRating] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortOrder, setSortOrder] = useState<VendorSort>('default');

  // AI Service Classifier state
  const [problemText, setProblemText] = useState('');
  const [aiClassification, setAiClassification] = useState<ClassificationResponse | null>(null);
  const [rankedVendors, setRankedVendors] = useState<VendorItem[] | null>(null);
  const [aiError, setAiError] = useState('');
  const filterVersion = useRef(0);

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
    queryKey: ['vendors', scope, selectedCategory, maxPrice, minRating, availableOnly],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (selectedCategory) params.set('categoryId', selectedCategory);
      if (maxPrice) params.set('maxPrice', maxPrice);
      if (minRating) params.set('minRating', minRating);
      if (availableOnly) params.set('available', 'true');
      const res = await api.get(params.size ? `/vendors?${params}` : '/vendors');
      return res.data.data;
    },
  });

  // A late recommendation response must not undo a manual filter change or reset.
  const clearRanking = () => {
    filterVersion.current++;
    setRankedVendors(null);
  };

  const classifyMutation = useMutation({
    mutationFn: async (description: string) => {
      const version = ++filterVersion.current;
      const res = await api.post('/ai/classify-service', { description });
      return { classification: res.data.data as ClassificationResponse, version };
    },
    onSuccess: async ({ classification, version }) => {
      if (version !== filterVersion.current) return;
      setAiError('');
      setRankedVendors(null);
      setAiClassification(classification);
      if (classification.categoryId) {
        setSelectedCategory(classification.categoryId);
      }
      const recRes = await api.post('/ai/recommend-vendors', {
        categoryId: classification.categoryId,
        categoryName: classification.category,
      });
      if (version === filterVersion.current) setRankedVendors(recRes.data.data);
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
    clearRanking();
    const version = filterVersion.current;
    setSelectedCategory(categoryId);
    const cat = categories.find((c) => c._id === categoryId);
    if (cat && aiClassification) {
      setAiClassification({ ...aiClassification, category: cat.name, categoryId: cat._id });
      const recRes = await api.post('/ai/recommend-vendors', {
        categoryId: cat._id,
        categoryName: cat.name,
      });
      if (version === filterVersion.current) setRankedVendors(recRes.data.data);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setSelectedCategory('');
    setMaxPrice('');
    setMinRating('');
    setAvailableOnly(false);
    setFavoritesOnly(false);
    setSortOrder('default');
    clearRanking();
    setAiClassification(null);
  };

  const categoryName = (vendor: VendorItem & { categoryName?: string }) =>
    typeof vendor.categoryId === 'string'
      ? vendor.categoryName || categories.find(c => c._id === vendor.categoryId)?.name
      : vendor.categoryId?.name;

  // GET /vendors returns all matches without pagination. Its search excludes category names.
  const query = normalizeSearch(search);
  const matches = query
    ? vendors.filter(vendor =>
        [vendor.businessName, categoryName(vendor), vendor.description].some(
          field => field && normalizeSearch(field).includes(query)
        )
      )
    : vendors;
  // Keep recommendation order without letting it bypass the marketplace filters.
  let filteredVendors = matches;
  if (rankedVendors) {
    const matchingIds = new Set(matches.map(vendor => vendor._id));
    filteredVendors = rankedVendors.filter(vendor => matchingIds.has(vendor._id));
  }
  // Intersect with accessible results only. Never prune saved IDs based on a filtered response.
  const displayedVendors = sortVendors(
    favoritesOnly ? filteredVendors.filter(v => v.isActive && ids.has(v._id)) : filteredVendors,
    sortOrder
  );
  const sortingByPrice = sortOrder === 'price-asc' || sortOrder === 'price-desc';
  const selected = comparisonIds.flatMap(id => {
    const vendor = displayedVendors.find(v => v._id === id && v.isActive);
    return vendor ? [vendor] : [];
  });
  const ready = !isLoading && !isError;
  const showComparison = ready && expanded && selected.length >= 2;

  // Keep selection order across sorts. Only reconcile against successful results.
  useEffect(() => {
    if (ready && selected.length !== comparisonIds.length) {
      setComparisonIds(selected.map(v => v._id));
      if (selected.length < 2) setExpanded(false);
    }
  }, [ready, selected, comparisonIds.length]);

  function toggleComparison(id: string) {
    const removing = comparisonIds.includes(id);
    if (removing && comparisonIds.length <= 2) setExpanded(false);
    setComparisonIds(current => current.includes(id)
      ? current.filter(value => value !== id)
      : current.length < 3 ? [...current, id] : current);
  }
  const hasFilters = Boolean(
    favoritesOnly || search || selectedCategory || maxPrice || minRating || availableOnly || rankedVendors || aiClassification
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1E36]">
          Service Marketplace
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Describe your home maintenance issue for AI category detection or filter verified providers directly.
        </p>
      </div>

      {/* AI Smart Service Assistant */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#091426] via-[#0F1E36] to-[#1B4332] p-6 text-white shadow-md border border-[#1E3554]">
        <div className="absolute inset-0 hero-grid-pattern opacity-30" aria-hidden="true" />
        <div className="relative space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1B4332]/85 border border-[#8FB89D]/35 text-[#DCE8E0]">
              <BrainCircuit className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">AI Smart Service Assistant</h2>
              <p className="mt-0.5 text-xs text-slate-200/90 max-w-2xl leading-relaxed">
                Describe what needs fixing in plain English and we will detect the service category and rank the top-rated available providers.
              </p>
            </div>
          </div>

          <form onSubmit={handleAnalyzeProblem} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={problemText}
              onChange={(e) => setProblemText(e.target.value)}
              placeholder="Describe your maintenance issue (e.g. My kitchen sink keeps leaking)..."
              aria-label="Describe your maintenance issue"
              className="flex-1 rounded-xl border border-white/20 bg-white/95 px-4 py-2.5 text-sm text-[#0F1E36] placeholder:text-slate-500"
            />
            <button
              type="submit"
              disabled={classifyMutation.isPending}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#EBF2ED] px-5 py-2.5 text-sm font-bold text-[#0F1E36] hover:bg-white whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[#1B4332]" aria-hidden="true" />
              <span>{classifyMutation.isPending ? 'Analyzing...' : 'Classify & Recommend'}</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#95B89E] font-medium">Try example:</span>
            {QUICK_SYMPTOMS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setProblemText(sample);
                  setAiError('');
                  classifyMutation.mutate(sample);
                }}
                className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-slate-100 hover:bg-white/20 transition-colors"
              >
                {sample}
              </button>
            ))}
          </div>

          {aiError && <ErrorBanner message={aiError} />}

          {aiClassification && (
            <div className="rounded-xl border border-[#B9D3C2] bg-white text-[#0F1E36] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#0F1E36]">
                  <CheckCircle2 className="w-4 h-4 text-[#1B4332] shrink-0" aria-hidden="true" />
                  <span>
                    Detected Category: {aiClassification.category} ({aiClassification.suggestedService})
                  </span>
                  <span className="text-xs font-mono font-semibold text-[#1B4332] tabular-nums">
                    · {Math.round(aiClassification.confidence * 100)}% confidence
                  </span>
                </div>
                <p className="text-xs text-slate-600">{aiClassification.reason}</p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <label htmlFor="override-cat" className="text-xs font-semibold text-[#0F1E36] whitespace-nowrap">
                  Adjust:
                </label>
                <select
                  id="override-cat"
                  value={selectedCategory}
                  onChange={(e) => void handleConfirmOrOverrideCategory(e.target.value)}
                  className="rounded-xl border border-[#D5D1C7] bg-white px-3 py-1.5 text-xs font-medium text-[#0F1E36]"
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
                    clearRanking();
                    setAiClassification(null);
                    setSelectedCategory('');
                  }}
                  className="text-xs font-semibold text-slate-600 hover:text-[#0F1E36] underline whitespace-nowrap"
                >
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Filters Toolbar */}
      <section className="surface-card rounded-2xl p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                clearRanking();
              }}
              placeholder="Search services..."
              aria-label="Search vendors by name, category or description"
              className="w-full rounded-xl border border-[#DFDDD4] bg-[#F7F6F2] pl-10 pr-3 py-2 text-sm text-[#0F1E36] focus:bg-white"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              clearRanking();
            }}
            className="rounded-xl border border-[#DFDDD4] bg-[#F7F6F2] px-3 py-2 text-sm text-[#0F1E36] focus:bg-white"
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
              clearRanking();
            }}
            className="rounded-xl border border-[#DFDDD4] bg-[#F7F6F2] px-3 py-2 text-sm text-[#0F1E36] focus:bg-white"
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
              clearRanking();
            }}
            className="rounded-xl border border-[#DFDDD4] bg-[#F7F6F2] px-3 py-2 text-sm text-[#0F1E36] focus:bg-white"
          >
            <option value="">Any Rating</option>
            <option value="4.5">4.5+ Stars</option>
            <option value="4">4.0+ Stars</option>
            <option value="3">3.0+ Stars</option>
          </select>

          <label className="inline-flex items-center gap-2.5 text-sm font-medium text-[#0F1E36] cursor-pointer select-none px-2 py-1.5 rounded-xl hover:bg-[#F2F7F4]">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => {
                setAvailableOnly(e.target.checked);
                clearRanking();
              }}
              className="h-4 w-4 rounded border-[#D5D1C7] text-[#1B4332]"
            />
            <span>Available now only</span>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <label className="inline-flex items-center gap-2 px-2 py-1.5 text-sm font-medium text-[#0F1E36]">
            <input type="checkbox" checked={favoritesOnly} disabled={!scope}
              onChange={e => setFavoritesOnly(e.target.checked)}
              className="h-4 w-4 rounded text-[#1B4332] focus:ring-[#1B4332]" />
            Favorites only
          </label>
          <span aria-live="polite" className="text-xs text-slate-600">
            {!scope ? 'Favorites are unavailable for this account.' : temporary
              ? 'Browser storage unavailable. Changes last until refresh or sign-out.'
              : 'Favorites are saved in this browser only.'}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span role="status" className="text-slate-600">
            {!isLoading && !isError && (
              <>{displayedVendors.length} {rankedVendors ? 'recommended ' : ''}
                {displayedVendors.length === 1 ? 'vendor' : 'vendors'}</>
            )}
          </span>
          <label className="flex w-full items-center gap-2 text-sm font-medium text-[#0F1E36] sm:ml-auto sm:w-auto">
            Sort by
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as VendorSort)}
              aria-describedby={sortingByPrice ? 'marketplace-price-note' : undefined}
              className="min-w-0 flex-1 rounded-xl border border-[#DFDDD4] bg-[#F7F6F2] px-3 py-2 text-sm focus:bg-white sm:flex-none"
            >
              <option value="default">Default order</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="rating">Highest Rated</option>
              <option value="name">Vendor Name: A–Z</option>
            </select>
          </label>
          <button
            type="button"
            onClick={resetFilters}
            disabled={!hasFilters && sortOrder === 'default'}
            className="rounded-xl px-3 py-2 font-semibold text-[#1B4332] hover:bg-[#F2F7F4] disabled:opacity-50"
          >
            Clear search and filters
          </button>
        </div>
        {sortingByPrice && (
          <p id="marketplace-price-note" className="mt-2 text-xs text-slate-600">
            Sorted by listed base price. Check each vendor’s unit before comparing costs per visit, unit or session.
          </p>
        )}
      </section>

      {/* Vendor Grid */}
      {ready && (
        <section className="surface-card rounded-2xl p-4 text-sm text-[#0F1E36]"
          aria-labelledby="comparison-heading"
          onKeyDown={event => {
            if (showComparison && event.key === 'Escape') {
              setExpanded(false);
              compareButton.current?.focus();
            }
          }}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="comparison-heading" ref={comparisonHeading} tabIndex={-1} className="font-bold">
              Compare vendors <span aria-live="polite">({selected.length} of 3 selected)</span>
            </h2>
            <button type="button" ref={compareButton} disabled={selected.length < 2}
              aria-expanded={showComparison} aria-controls="comparison-table"
              onClick={() => setExpanded(!expanded)}
              className="rounded-xl bg-[#1B4332] px-4 py-2 font-semibold text-white disabled:opacity-50">
              {showComparison ? 'Close comparison' : 'Compare'}
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Select two or three vendors. Vendors hidden by filters are removed from comparison.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {selected.map(v => (
              <button key={v._id} type="button" aria-label={`Remove ${v.businessName} from comparison`}
                className="max-w-full break-words rounded-xl bg-[#EBF2ED] px-3 py-2 font-semibold text-[#1B4332]"
                onClick={() => {
                  toggleComparison(v._id);
                  comparisonHeading.current?.focus();
                }}>
                {v.businessName} <span aria-hidden="true">×</span>
              </button>
            ))}
          </div>
          <div id="comparison-table" hidden={!showComparison}>
            {showComparison && (
              <>
                <p className="my-3 text-slate-600">Base prices are estimates. Different pricing units can lead to different final costs.</p>
                <div role="region" aria-label="Vendor comparison" tabIndex={0} className="overflow-x-auto rounded-xl border border-[#DFDDD4]">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">Selected vendors side by side</caption>
                    <thead className="bg-[#EBF2ED]">
                      <tr>
                        <th scope="col" className="sticky left-0 bg-[#EBF2ED] p-3">Vendor</th>
                        {selected.map(v => (
                          <th key={v._id} scope="col" className="min-w-40 p-3 [overflow-wrap:anywhere]">
                            <Link className="text-[#1B4332] underline" to={`/resident/vendors/${v._id}`}
                              state={{ problemDescription: problemText, aiDetectedCategory: aiClassification?.category }}>
                              {v.businessName}
                            </Link>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[['Category', categoryName] as const, ...comparisonRows].map(([label, value]) => (
                        <tr key={label} className="border-t border-[#EFECE4]">
                          <th scope="row" className="sticky left-0 bg-[#F7F6F2] p-3">{label}</th>
                          {selected.map(v => <td key={v._id} className="p-3">{value(v) || 'Not listed'}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {isLoading ? (
        <LoadingState rows={4} />
      ) : isError ? (
        <ErrorBanner message="Failed to load service providers." />
      ) : displayedVendors.length === 0 ? (
        <EmptyState
          title={favoritesOnly ? 'No matching favorites' : hasFilters ? 'No matching vendors found' : 'No vendors listed yet'}
          description={favoritesOnly
            ? 'Clear filters to browse providers. Select the heart on a vendor to save it here.'
            : hasFilters
            ? 'Try a shorter search, another category or a higher price limit.'
            : 'Service providers will appear here when they are listed.'}
          action={
            hasFilters && <button
              type="button"
              onClick={resetFilters}
              className="rounded-xl bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143326]"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {displayedVendors.map((v, idx) => {
            const catName = categoryName(v) || 'Service';
            const price = listedPrice(v);
            const rating = reviewedRating(v);

            return (
              <article
                key={v._id}
                className="surface-card surface-card-hover rounded-2xl p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EBF2ED] text-[#1B4332]">
                        <Wrench className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="text-xs font-semibold text-[#1B4332]">
                        <span>{catName}</span>
                        {v.recommendationScore !== undefined && (
                          <span className="text-[#0F1E36]">
                            {' '}
                            · {sortOrder === 'default' && `#${idx + 1} `}Match ({v.recommendationScore}/100)
                          </span>
                        )}
                      </div>
                    </div>
                    <StatusBadge status={v.availability?.isAvailable ? 'Available' : 'Unavailable'} />
                  </div>

                  <div className="mt-3.5 flex items-center justify-between gap-2">
                    <h3 className="min-w-0 break-words text-base font-bold text-[#0F1E36]">{v.businessName}</h3>
                    <FavoriteButton vendor={v} />
                  </div>
                  <label className="inline-flex items-center gap-2 py-2 text-sm font-medium text-[#1B4332]">
                    <input type="checkbox" checked={comparisonIds.includes(v._id)}
                      disabled={!v.isActive || (selected.length >= 3 && !comparisonIds.includes(v._id))}
                      onChange={() => toggleComparison(v._id)} className="h-4 w-4 accent-[#1B4332]" />
                    Compare<span className="sr-only"> {v.businessName}</span>
                  </label>
                  <p className="mt-1.5 text-sm text-slate-600 line-clamp-2 leading-relaxed">
                    {v.description}
                  </p>

                  {v.matchReason && (
                    <p className="mt-2.5 text-xs text-[#1B4332] font-semibold">{v.matchReason}</p>
                  )}

                  <div className="mt-4 flex items-center gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 font-bold text-[#0F1E36] tabular-nums">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" aria-hidden="true" />
                      {rating === null ? 'Not rated' : `${rating.toFixed(1)} (${v.totalReviews})`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{v.completedJobs} jobs completed</span>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-[#EFECE4] flex items-center justify-between gap-3">
                  <div>
                    <span className="text-base font-bold font-mono text-[#0F1E36] tabular-nums">
                      {price === null ? 'Price unavailable' : formatCurrencyPKR(price)}
                    </span>
                    <span className="block text-xs text-slate-600">{v.priceUnit || 'Unit unspecified'}</span>
                  </div>

                  <Link
                    to={`/resident/vendors/${v._id}`}
                    state={{ problemDescription: problemText, aiDetectedCategory: aiClassification?.category }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#143326] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>View & Book</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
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
