import { useState, useEffect, useMemo, type FormEvent } from 'react';
import {
  Search,
  Clock,
  MapPin,
  Phone,
  ShieldAlert,
  X,
  CheckCircle2,
  LocateFixed,
  Navigation,
  SlidersHorizontal,
  ArrowUpDown,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { FoodImage } from './FoodImage';
import { apiRequest, formatDateTime, formatRemainingTime } from '../lib/api';
import {
  REFERENCE_HUBS,
  formatDistanceLabel,
  inferCoordinatesFromAddress,
} from '../lib/locations';
import { FoodCategory, UserRole, type FoodDonation, type UserProfile } from '../types';
import type { PageView } from './Navbar';

interface AvailableFoodPageProps {
  user: UserProfile | null;
  selectedDonation: FoodDonation | null;
  onSelectDonation: (d: FoodDonation | null) => void;
  onNavigate: (page: PageView) => void;
  onRefreshGlobal: () => void;
}

const FOOD_TYPE_OPTIONS: Array<{ value: FoodCategory; label: string }> = [
  { value: FoodCategory.FreshProduce, label: 'Produce' },
  { value: FoodCategory.CookedMeals, label: 'Prepared Meals' },
  { value: FoodCategory.BakeryBread, label: 'Bakery & Bread' },
  { value: FoodCategory.PackagedGroceries, label: 'Packaged Groceries' },
  { value: FoodCategory.DairyBeverages, label: 'Dairy & Beverages' },
];

const DISTANCE_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Any distance' },
  { value: 2, label: 'Within 2 km' },
  { value: 5, label: 'Within 5 km' },
  { value: 10, label: 'Within 10 km' },
  { value: 25, label: 'Within 25 km' },
];

type SortOption = 'expiring' | 'nearest' | 'servings';

export function AvailableFoodPage({
  user,
  selectedDonation,
  onSelectDonation,
  onNavigate,
  onRefreshGlobal,
}: AvailableFoodPageProps) {
  const [donations, setDonations] = useState<FoodDonation[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<FoodCategory[]>([]);
  const [maxDistanceKm, setMaxDistanceKm] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('expiring');

  // Reference location for distance calculation & filtering
  const [selectedHubId, setSelectedHubId] = useState<string>(
    user?.address ? 'profile-address' : REFERENCE_HUBS[0].id
  );
  const [gpsLocation, setGpsLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  // Request modal state
  const [deliveryLocation, setDeliveryLocation] = useState(user?.address || '');
  const [requestNotes, setRequestNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setDeliveryLocation(user?.address || '');
    if (user?.address && selectedHubId === REFERENCE_HUBS[0].id && !gpsLocation) {
      setSelectedHubId('profile-address');
    }
  }, [user]);

  const activeReferenceLocation = useMemo(() => {
    if (selectedHubId === 'gps' && gpsLocation) {
      return {
        label: 'Your GPS Location',
        latitude: gpsLocation.latitude,
        longitude: gpsLocation.longitude,
      };
    }
    if (selectedHubId === 'profile-address' && user?.address) {
      const coords = inferCoordinatesFromAddress(user.address);
      return {
        label: `My Address (${user.address})`,
        latitude: coords.latitude,
        longitude: coords.longitude,
      };
    }
    const hub = REFERENCE_HUBS.find((h) => h.id === selectedHubId) || REFERENCE_HUBS[0];
    return {
      label: hub.label,
      latitude: hub.latitude,
      longitude: hub.longitude,
    };
  }, [selectedHubId, gpsLocation, user?.address]);

  const fetchDonations = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (selectedCategories.length > 0) {
        params.set('categories', selectedCategories.join(','));
      }
      params.set('lat', String(activeReferenceLocation.latitude));
      params.set('lng', String(activeReferenceLocation.longitude));
      if (maxDistanceKm !== null) {
        params.set('maxDistanceKm', String(maxDistanceKm));
      }
      params.set('sort', sortBy);

      const data = await apiRequest<{ donations: FoodDonation[] }>(
        `/api/donations?${params.toString()}`
      );
      setDonations(data.donations);
    } catch {
      setDonations([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchDonations();
    }, 150);
    return () => clearTimeout(timer);
  }, [
    search,
    selectedCategories,
    maxDistanceKm,
    sortBy,
    activeReferenceLocation.latitude,
    activeReferenceLocation.longitude,
  ]);

  const toggleCategory = (cat: FoodCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat]
    );
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setLocationNotice('Geolocation is not supported in this browser. Choose a neighborhood hub instead.');
      return;
    }
    setLocating(true);
    setLocationNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLocation({
          latitude: Number(pos.coords.latitude.toFixed(5)),
          longitude: Number(pos.coords.longitude.toFixed(5)),
        });
        setSelectedHubId('gps');
        setSortBy('nearest');
        setLocating(false);
        setLocationNotice('Distances updated using your current location.');
      },
      () => {
        setLocating(false);
        setLocationNotice('Location access was denied. You can still filter by any neighborhood hub below.');
      },
      { enableHighAccuracy: false, timeout: 7000 }
    );
  };

  const hasActiveFilters =
    search.trim().length > 0 ||
    selectedCategories.length > 0 ||
    maxDistanceKm !== null ||
    sortBy !== 'expiring';

  const resetAllFilters = () => {
    setSearch('');
    setSelectedCategories([]);
    setMaxDistanceKm(null);
    setSortBy('expiring');
  };

  const handleRequestSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedDonation) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/requests', {
        method: 'POST',
        body: JSON.stringify({
          donation_id: selectedDonation.id,
          delivery_location: deliveryLocation,
          notes: requestNotes,
        }),
      });
      setFeedback({
        type: 'success',
        text: 'Food request submitted! Track approval and volunteer pickup in your NGO Dashboard.',
      });
      setRequestNotes('');
      onRefreshGlobal();
      fetchDonations();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const categoryLabelMap = useMemo(() => {
    const map = new Map<FoodCategory, string>();
    for (const opt of FOOD_TYPE_OPTIONS) {
      map.set(opt.value, opt.label);
    }
    return map;
  }, []);

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#0F2419] tracking-tight mb-2">
            Available Surplus Food
          </h1>
          <p className="text-sm sm:text-base text-[#3B5246]">
            Filter live, safety-verified food listings by food type and distance from your pickup point.
          </p>
        </div>
        {user?.role === UserRole.Donor && (
          <button
            type="button"
            onClick={() => onNavigate('donate')}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg cursor-pointer whitespace-nowrap"
          >
            Donate Surplus Food
          </button>
        )}
      </div>

      {/* Multi-Facet Filter Panel: Search, Food Type & Distance */}
      <div className="bg-white border border-emerald-950/10 rounded-xl p-5 mb-6 space-y-5">
        {/* Row 1: Search & Sort */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-8 relative">
            <Search className="w-4 h-4 text-[#3B5246] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by food name, ingredients, donor, or neighborhood..."
              aria-label="Search food donations"
              className="w-full pl-10 pr-9 py-2.5 text-sm bg-[#F8FAF9] border border-emerald-950/15 rounded-lg focus:outline-none focus:border-emerald-700"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#3B5246] hover:text-[#0F2419] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="lg:col-span-4 flex items-center gap-2">
            <label
              htmlFor="sort-donations"
              className="text-xs font-semibold text-[#3B5246] whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-emerald-700" />
              <span>Sort:</span>
            </label>
            <select
              id="sort-donations"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="w-full px-3 py-2.5 text-sm bg-[#F8FAF9] border border-emerald-950/15 rounded-lg focus:outline-none focus:border-emerald-700 text-[#0F2419]"
            >
              <option value="expiring">Expiring Soonest</option>
              <option value="nearest">Nearest First</option>
              <option value="servings">Most Servings</option>
            </select>
          </div>
        </div>

        {/* Row 2: Food Type Multi-Select */}
        <div className="pt-4 border-t border-emerald-950/10">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#3B5246] inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700" />
              <span>Food Type</span>
            </span>
            {selectedCategories.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedCategories([])}
                className="text-xs font-medium text-emerald-800 hover:underline cursor-pointer"
              >
                Show all types
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategories([])}
              aria-pressed={selectedCategories.length === 0}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategories.length === 0
                  ? 'bg-emerald-700 text-white'
                  : 'bg-[#F8FAF9] text-[#3B5246] hover:bg-emerald-50 hover:text-emerald-900 border border-emerald-950/10'
              }`}
            >
              All Food Types
            </button>

            {FOOD_TYPE_OPTIONS.map((option) => {
              const isSelected = selectedCategories.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => toggleCategory(option.value)}
                  aria-pressed={isSelected}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-emerald-700 text-white'
                      : 'bg-[#F8FAF9] text-[#3B5246] hover:bg-emerald-50 hover:text-emerald-900 border border-emerald-950/10'
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5" />}
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 3: Distance & Reference Location */}
        <div className="pt-4 border-t border-emerald-950/10">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#3B5246] inline-flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5 text-emerald-700" />
              <span>Distance Radius</span>
            </span>
            {locationNotice && (
              <span className="text-xs text-[#3B5246]">{locationNotice}</span>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
            <div className="lg:col-span-6 flex flex-wrap sm:flex-nowrap items-center gap-2">
              <select
                aria-label="Reference location for distance"
                value={selectedHubId}
                onChange={(e) => {
                  setSelectedHubId(e.target.value);
                  setLocationNotice(null);
                }}
                className="w-full px-3 py-2 text-sm bg-[#F8FAF9] border border-emerald-950/15 rounded-lg focus:outline-none focus:border-emerald-700 text-[#0F2419]"
              >
                {gpsLocation && (
                  <option value="gps">Your GPS Location ({gpsLocation.latitude.toFixed(3)}, {gpsLocation.longitude.toFixed(3)})</option>
                )}
                {user?.address && (
                  <option value="profile-address">My Saved Address ({user.address})</option>
                )}
                {REFERENCE_HUBS.map((hub) => (
                  <option key={hub.id} value={hub.id}>
                    Near: {hub.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={locating}
                className="px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-700/20 rounded-lg whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>{locating ? 'Locating...' : 'Use My Location'}</span>
              </button>
            </div>

            <div className="lg:col-span-6 flex flex-wrap items-center gap-2 lg:justify-end">
              {DISTANCE_OPTIONS.map((opt) => {
                const isActive = maxDistanceKm === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      setMaxDistanceKm(opt.value);
                      if (opt.value !== null && sortBy === 'expiring') {
                        setSortBy('nearest');
                      }
                    }}
                    aria-pressed={isActive}
                    className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#EA580C] text-white'
                        : 'bg-[#F8FAF9] text-[#3B5246] hover:bg-orange-50 hover:text-[#EA580C] border border-emerald-950/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Results Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5 text-sm">
        <p className="text-[#3B5246] flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            <strong className="text-[#0F2419] font-mono-num">{donations.length}</strong>{' '}
            {donations.length === 1 ? 'listing' : 'listings'} available
            {selectedCategories.length > 0 && (
              <span>
                {' '}
                in{' '}
                <strong className="text-[#0F2419]">
                  {selectedCategories.map((c) => categoryLabelMap.get(c) || c).join(', ')}
                </strong>
              </span>
            )}
            {maxDistanceKm !== null && (
              <span>
                {' '}
                within <strong className="text-[#0F2419] font-mono-num">{maxDistanceKm} km</strong> of{' '}
                <strong className="text-[#0F2419]">{activeReferenceLocation.label}</strong>
              </span>
            )}
          </span>
          {(() => {
            const expiringSoonCount = donations.filter(
              (d) => formatRemainingTime(d.expires_at).expiringWithin24h
            ).length;
            if (expiringSoonCount === 0) return null;
            return (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C]">
                <span aria-hidden="true" className="text-[#3B5246] font-normal">·</span>
                <AlertTriangle className="w-3.5 h-3.5" />
                <span className="font-mono-num">{expiringSoonCount}</span> expiring within 24h
              </span>
            );
          })()}
        </p>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetAllFilters}
            className="text-xs font-semibold text-emerald-800 hover:text-emerald-950 underline cursor-pointer"
          >
            Reset all filters
          </button>
        )}
      </div>

      {/* Listings Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white border border-emerald-950/10 rounded-xl h-96 animate-pulse" />
          ))}
        </div>
      ) : donations.length === 0 ? (
        <div className="bg-white border border-emerald-950/10 rounded-xl p-12 text-center">
          <p className="font-display text-lg font-semibold text-[#0F2419] mb-2">
            No matching food listings available
          </p>
          <p className="text-sm text-[#3B5246] mb-5 max-w-md mx-auto">
            {maxDistanceKm !== null
              ? `No active donations were found within ${maxDistanceKm} km of ${activeReferenceLocation.label} for your selected food types.`
              : 'Try clearing your search or food type filters, or check back shortly as new donors post surplus meals.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="px-4 py-2 text-sm font-semibold text-emerald-800 border border-emerald-800/20 rounded-lg hover:bg-emerald-50 cursor-pointer"
            >
              Reset All Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {donations.map((item) => {
            const timing = formatRemainingTime(item.expires_at);
            const distanceText = formatDistanceLabel(item.distance_km);
            const isPriority24h = timing.expiringWithin24h;
            return (
              <article
                key={item.id}
                className={`bg-white rounded-xl overflow-hidden flex flex-col transition-colors ${
                  isPriority24h
                    ? 'border border-orange-500/45 border-l-4 border-l-[#EA580C] hover:border-orange-600/70'
                    : 'border border-emerald-950/10 hover:border-emerald-700/40'
                }`}
              >
                <div className="relative aspect-[4/3] bg-emerald-50 overflow-hidden">
                  <FoodImage
                    src={item.image_url}
                    alt={item.food_name}
                    className="w-full h-full object-cover"
                  />
                  {isPriority24h && (
                    <div
                      className={`absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold text-white shadow-sm ${
                        timing.isUrgent ? 'bg-[#C2410C]' : 'bg-[#EA580C]'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {timing.isUrgent ? 'Urgent Rescue (< 3h)' : 'Expiring within 24h'}
                      </span>
                    </div>
                  )}
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#3B5246] mb-2">
                    <span className="font-semibold text-emerald-800">
                      {categoryLabelMap.get(item.category) || item.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{item.servings} servings</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono-num ${
                        isPriority24h ? 'text-[#C2410C] font-semibold' : ''
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      {timing.isUrgent
                        ? `Urgent: ${timing.label}`
                        : isPriority24h
                          ? `Priority: ${timing.label}`
                          : timing.label}
                    </span>
                  </div>

                  <h2 className="font-display text-lg font-semibold text-[#0F2419] mb-1.5">
                    {item.food_name}
                  </h2>
                  <p className="text-xs text-[#3B5246] mb-3">
                    By {item.donor_org || item.donor_name} · Qty: {item.quantity}
                  </p>
                  <p className="text-sm text-[#3B5246] line-clamp-2 mb-4 flex-1">
                    {item.description}
                  </p>

                  <div className="pt-4 border-t border-emerald-950/10 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <span className="text-xs text-[#3B5246] flex items-center gap-1.5 truncate">
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
                        <span className="truncate">{item.pickup_location}</span>
                      </span>
                      {distanceText && (
                        <span className="block pl-5 mt-0.5 text-[11px] font-mono-num font-semibold text-emerald-800">
                          {distanceText}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFeedback(null);
                        onSelectDonation(item);
                      }}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {user?.role === UserRole.NGO ? 'Inspect & Request' : 'View Details'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Food Details & NGO Request Modal */}
      {selectedDonation && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-food-title"
        >
          <div className="bg-white rounded-xl border border-emerald-950/15 max-w-2xl w-full overflow-hidden my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-emerald-950/10">
              <h2 id="modal-food-title" className="font-display text-xl font-bold text-[#0F2419] truncate pr-4">
                {selectedDonation.food_name}
              </h2>
              <button
                type="button"
                onClick={() => onSelectDonation(null)}
                aria-label="Close food details"
                className="p-1.5 rounded-lg text-[#3B5246] hover:bg-emerald-50 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 max-h-[80vh] overflow-y-auto space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-5">
                <div className="sm:col-span-5 aspect-[4/3] rounded-lg overflow-hidden bg-emerald-50 border border-emerald-950/10">
                  <FoodImage
                    src={selectedDonation.image_url}
                    alt={selectedDonation.food_name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="sm:col-span-7 space-y-2.5 text-sm">
                  <div className="text-xs text-[#3B5246] flex flex-wrap gap-2">
                    <span className="font-semibold text-emerald-800">
                      {categoryLabelMap.get(selectedDonation.category) || selectedDonation.category}
                    </span>
                    <span>·</span>
                    <span className="font-mono-num">{selectedDonation.servings} servings</span>
                    <span>·</span>
                    <span>{selectedDonation.quantity}</span>
                  </div>
                  <p className="text-[#3B5246] leading-relaxed">{selectedDonation.description}</p>
                  <div className="pt-2 space-y-1.5 text-xs text-[#3B5246]">
                    <p>
                      <strong className="text-[#0F2419]">Donor:</strong>{' '}
                      {selectedDonation.donor_org || selectedDonation.donor_name}
                    </p>
                    <p className="flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-[#0F2419]">Pickup:</strong> {selectedDonation.pickup_location}
                        {formatDistanceLabel(selectedDonation.distance_km) && (
                          <span className="ml-1.5 font-mono-num font-semibold text-emerald-800">
                            ({formatDistanceLabel(selectedDonation.distance_km)})
                          </span>
                        )}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span className="font-mono-num">
                        <strong className="text-[#0F2419]">Contact:</strong> {selectedDonation.donor_contact}
                      </span>
                    </p>
                    <p>
                      <strong className="text-[#0F2419]">Prepared:</strong>{' '}
                      <span className="font-mono-num">{formatDateTime(selectedDonation.prepared_at)}</span>
                    </p>
                    <p>
                      <strong className="text-[#0F2419]">Safe Until:</strong>{' '}
                      <span className="font-mono-num text-[#EA580C] font-semibold">
                        {formatDateTime(selectedDonation.expires_at)} ({formatRemainingTime(selectedDonation.expires_at).label})
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              {formatRemainingTime(selectedDonation.expires_at).expiringWithin24h && (
                <div className="p-3.5 rounded-lg bg-orange-50 border border-orange-500/30 border-l-4 border-l-[#EA580C] flex items-center gap-2.5 text-sm text-[#9A3412]">
                  <AlertTriangle className="w-4 h-4 text-[#EA580C] shrink-0" />
                  <span>
                    <strong>Time-Sensitive Rescue:</strong> This donation expires within 24 hours (
                    <span className="font-mono-num font-semibold">
                      {formatRemainingTime(selectedDonation.expires_at).label}
                    </span>
                    ).
                  </span>
                </div>
              )}

              {selectedDonation.safety_notes && (
                <div className="p-4 rounded-lg bg-[#F8FAF9] border border-emerald-950/10 flex items-start gap-3 text-sm">
                  <ShieldAlert className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#0F2419] mb-0.5">Food Safety & Handling Notes</p>
                    <p className="text-[#3B5246]">{selectedDonation.safety_notes}</p>
                  </div>
                </div>
              )}

              {/* NGO Request Section */}
              <div className="pt-4 border-t border-emerald-950/10">
                {feedback && (
                  <div
                    className={`mb-4 p-3.5 rounded-lg text-sm flex items-start gap-2.5 ${
                      feedback.type === 'success'
                        ? 'bg-emerald-50 text-emerald-900 border border-emerald-700/20'
                        : 'bg-red-50 text-red-900 border border-red-700/20'
                    }`}
                  >
                    {feedback.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />}
                    <span>{feedback.text}</span>
                  </div>
                )}

                {user?.role === UserRole.NGO ? (
                  <form onSubmit={handleRequestSubmit} className="space-y-4">
                    <h3 className="font-display text-base font-semibold text-[#0F2419]">
                      Request This Surplus Food
                    </h3>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
                        NGO Delivery Address
                      </label>
                      <input
                        type="text"
                        required
                        value={deliveryLocation}
                        onChange={(e) => setDeliveryLocation(e.target.value)}
                        placeholder="Shelter or distribution center street address"
                        className="w-full px-3.5 py-2 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
                        Pickup & Distribution Notes (Optional)
                      </label>
                      <textarea
                        rows={2}
                        value={requestNotes}
                        onChange={(e) => setRequestNotes(e.target.value)}
                        placeholder="E.g., We have insulated carriers ready for immediate dispatch."
                        className="w-full px-3.5 py-2 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => onSelectDonation(null)}
                        className="px-4 py-2 text-sm font-medium text-[#3B5246] hover:text-[#0F2419] cursor-pointer"
                      >
                        Close
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-5 py-2 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 rounded-lg cursor-pointer"
                      >
                        {submitting ? 'Submitting...' : 'Submit Food Request'}
                      </button>
                    </div>
                  </form>
                ) : user ? (
                  <p className="text-sm text-[#3B5246]">
                    Signed in as <strong className="text-[#0F2419]">{user.role.toUpperCase()}</strong>. Only verified NGO accounts can submit food collection requests.
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <p className="text-sm text-[#3B5246]">
                      Represent an NGO or community shelter? Sign in or register to request this food.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectDonation(null);
                        onNavigate('auth');
                      }}
                      className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                    >
                      Sign In as NGO
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
