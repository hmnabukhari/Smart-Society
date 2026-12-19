import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Heart } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
}

function readFavorites(key: string) {
  const ids = new Set<string>();
  if (!key) return { ids, temporary: false };
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(saved)) saved.filter(isId).forEach(id => ids.add(id));
    return { ids, temporary: false };
  } catch (error) {
    // Invalid JSON starts empty. A blocked storage API needs an in-memory fallback.
    return { ids, temporary: !(error instanceof SyntaxError) };
  }
}

interface Favorites {
  scope: string;
  ids: ReadonlySet<string>;
  temporary: boolean;
  toggle: (id: string) => void;
}

const FavoritesContext = createContext<Favorites | null>(null);

export function useVendorFavorites() {
  const favorites = useContext(FavoritesContext);
  if (!favorites) throw new Error('Missing resident favorites provider');
  return favorites;
}

export function VendorFavoritesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const scope = user?.role === 'resident' && isId(user._id) && isId(user.residentId) && isId(user.societyId)
    ? `smart-society:favorites:v1:${user.societyId}:${user._id}:${user.residentId}`
    : '';
  // Remount before rendering a different resident, including when storage is blocked.
  return <ResidentFavorites key={scope} scope={scope}>{children}</ResidentFavorites>;
}

function ResidentFavorites({ scope, children }: { scope: string; children: ReactNode }) {
  const [{ ids, temporary }, setFavorites] = useState(() => readFavorites(scope));

  useEffect(() => {
    if (!scope || temporary) return;
    const refresh = (event: StorageEvent) => {
      if (event.key === scope || event.key === null) setFavorites(readFavorites(scope));
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [scope, temporary]);

  function toggle(id: string) {
    if (!scope || !isId(id)) return;
    const next = new Set(ids);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    try {
      if (!temporary) localStorage.setItem(scope, JSON.stringify([...next]));
      setFavorites({ ids: next, temporary });
    } catch {
      setFavorites({ ids: next, temporary: true });
    }
  }

  return (
    <FavoritesContext.Provider value={{ scope, ids, temporary, toggle }}>
      {children}
    </FavoritesContext.Provider>
  );
}

export function FavoriteButton({ vendor }: { vendor: { _id: string; businessName: string; isActive: boolean } }) {
  const { scope, ids, toggle, temporary } = useVendorFavorites();
  if (!scope || !isId(vendor._id) || !vendor.isActive) return null;
  const saved = ids.has(vendor._id);
  const hint = temporary ? 'Temporary favorite for this session' : 'Favorite on this browser';
  return (
    <button
      type="button"
      aria-label={`${hint}: ${vendor.businessName}`}
      aria-pressed={saved}
      title={hint}
      onClick={() => toggle(vendor._id)}
      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#D5D1C7] bg-white text-[#1B4332] hover:bg-[#EBF2ED] focus-visible:outline-2 focus-visible:outline-offset-2 aria-pressed:bg-[#EBF2ED]"
    >
      <Heart aria-hidden="true" className="h-5 w-5" fill={saved ? 'currentColor' : 'none'} />
    </button>
  );
}
