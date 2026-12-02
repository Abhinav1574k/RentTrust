import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Map as MapIcon,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { AINaturalSearchBar } from '../components/AINaturalSearchBar';
import { PropertyCard } from '../components/PropertyCard';
import { PropertyMap } from '../components/PropertyMap';
import {
  PropertySearchBar,
  SEARCH_PROPERTY_TYPES,
  SEARCH_RENT_RANGES,
} from '../components/PropertySearchBar';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from '../context/AuthContext';
import {
  addFavoriteProperty,
  discoverPublicProperties,
  fetchMyFavoriteIds,
  removeFavoriteProperty,
} from '../services/api';

const FILTER_AMENITIES = [
  'Covered Parking',
  '24/7 Water Supply',
  'Power Backup',
  'Lift / Elevator',
  'Security / CCTV',
  'Air Conditioning',
  'Wi-Fi Ready',
];

export function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();

  // Synced filter state
  const [q, setQ] = useState(searchParams.get('q') || searchParams.get('location') || '');
  const [city, setCity] = useState(searchParams.get('city') || '');
  const [locality, setLocality] = useState(searchParams.get('locality') || '');
  const [propertyType, setPropertyType] = useState(
    searchParams.get('property_type') || searchParams.get('type') || '',
  );
  const [budgetPreset, setBudgetPreset] = useState(searchParams.get('budget') || 'all');
  const [minRent, setMinRent] = useState(searchParams.get('min_rent') || '');
  const [maxRent, setMaxRent] = useState(searchParams.get('max_rent') || '');
  const [bedrooms, setBedrooms] = useState(searchParams.get('bedrooms') || '');
  const [furnishing, setFurnishing] = useState(searchParams.get('furnishing_status') || '');
  const [selectedAmenities, setSelectedAmenities] = useState(
    searchParams.getAll('amenities') || [],
  );
  const [availableImmediately, setAvailableImmediately] = useState(
    searchParams.get('available_immediately') === 'true',
  );
  const [sortBy, setSortBy] = useState(searchParams.get('sort_by') || 'newest');
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [viewMode, setViewMode] = useState('split'); // 'grid' | 'map' | 'split'

  const [results, setResults] = useState({
    items: [],
    total: 0,
    page: 1,
    page_size: 9,
    total_pages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [favoriteIds, setFavoriteIds] = useState(new Set());
  const [favoriteBusyId, setFavoriteBusyId] = useState(null);

  const isTenant = isAuthenticated && user?.role === 'tenant';

  useEffect(() => {
    if (!isTenant) {
      setFavoriteIds(new Set());
      return;
    }
    const controller = new AbortController();
    fetchMyFavoriteIds(controller.signal)
      .then((res) => setFavoriteIds(new Set(res?.property_ids || [])))
      .catch(() => {});
    return () => controller.abort();
  }, [isTenant]);

  const resolveEffectiveRentBounds = useCallback(() => {
    let effMin = minRent;
    let effMax = maxRent;
    if (budgetPreset !== 'all' && effMin === '' && effMax === '') {
      const range = SEARCH_RENT_RANGES.find((r) => r.value === budgetPreset);
      if (range) {
        effMin = range.min;
        effMax = range.max;
      }
    }
    return { effMin, effMax };
  }, [budgetPreset, minRent, maxRent]);

  const fetchResults = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      const { effMin, effMax } = resolveEffectiveRentBounds();
      try {
        const data = await discoverPublicProperties(
          {
            q: q.trim(),
            city: city.trim(),
            locality: locality.trim(),
            property_type: propertyType,
            min_rent: effMin,
            max_rent: effMax,
            bedrooms,
            furnishing_status: furnishing,
            amenities: selectedAmenities,
            available_immediately: availableImmediately,
            sort_by: sortBy,
            page,
            page_size: 9,
          },
          signal,
        );
        setResults(data);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Unable to load rental properties.');
        }
      } finally {
        setLoading(false);
      }
    },
    [
      q,
      city,
      locality,
      propertyType,
      resolveEffectiveRentBounds,
      bedrooms,
      furnishing,
      selectedAmenities,
      availableImmediately,
      sortBy,
      page,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchResults(controller.signal);
    return () => controller.abort();
  }, [fetchResults]);

  const syncUrl = (nextPage = 1) => {
    const next = new URLSearchParams();
    if (q.trim()) next.set('q', q.trim());
    if (city.trim()) next.set('city', city.trim());
    if (locality.trim()) next.set('locality', locality.trim());
    if (propertyType) next.set('property_type', propertyType);
    if (budgetPreset !== 'all') next.set('budget', budgetPreset);
    if (minRent !== '') next.set('min_rent', minRent);
    if (maxRent !== '') next.set('max_rent', maxRent);
    if (bedrooms !== '') next.set('bedrooms', bedrooms);
    if (furnishing) next.set('furnishing_status', furnishing);
    if (availableImmediately) next.set('available_immediately', 'true');
    selectedAmenities.forEach((a) => next.append('amenities', a));
    if (sortBy !== 'newest') next.set('sort_by', sortBy);
    if (nextPage > 1) next.set('page', String(nextPage));
    setSearchParams(next);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    syncUrl(1);
  };

  const handleBudgetPresetChange = (val) => {
    setBudgetPreset(val);
    const range = SEARCH_RENT_RANGES.find((r) => r.value === val);
    if (range) {
      setMinRent(range.min === '' ? '' : String(range.min));
      setMaxRent(range.max === '' ? '' : String(range.max));
    }
    setPage(1);
  };

  const toggleAmenity = (amenity) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((a) => a !== amenity) : [...prev, amenity],
    );
    setPage(1);
  };

  const handleResetAll = () => {
    setQ('');
    setCity('');
    setLocality('');
    setPropertyType('');
    setBudgetPreset('all');
    setMinRent('');
    setMaxRent('');
    setBedrooms('');
    setFurnishing('');
    setSelectedAmenities([]);
    setAvailableImmediately(false);
    setSortBy('newest');
    setPage(1);
    setSearchParams({});
  };

  const handleAISearchApplied = (aiData) => {
    const f = aiData.extracted_filters || {};
    setQ(f.q || '');
    setCity(f.city || '');
    setLocality(f.locality || '');
    setPropertyType(f.property_type || '');
    setBudgetPreset('all');
    setMinRent(f.min_rent !== null && f.min_rent !== undefined ? String(f.min_rent) : '');
    setMaxRent(f.max_rent !== null && f.max_rent !== undefined ? String(f.max_rent) : '');
    setBedrooms(f.bedrooms !== null && f.bedrooms !== undefined ? String(f.bedrooms) : '');
    setFurnishing(f.furnishing_status || '');
    setSelectedAmenities(Array.isArray(f.amenities) ? f.amenities : []);
    setAvailableImmediately(Boolean(f.available_immediately));
    setPage(1);
    if (aiData.results) {
      setResults(aiData.results);
    }
  };

  const handleToggleFavorite = async (propertyId) => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    if (user?.role !== 'tenant') return;

    setFavoriteBusyId(propertyId);
    try {
      if (favoriteIds.has(propertyId)) {
        await removeFavoriteProperty(propertyId);
        setFavoriteIds((prev) => {
          const next = new Set(prev);
          next.delete(propertyId);
          return next;
        });
      } else {
        await addFavoriteProperty(propertyId);
        setFavoriteIds((prev) => new Set(prev).add(propertyId));
      }
    } catch {
      // ignore transient error
    } finally {
      setFavoriteBusyId(null);
    }
  };

  const activeFilterChips = [];
  if (q.trim()) activeFilterChips.push({ key: 'q', label: `Search: ${q}`, clear: () => setQ('') });
  if (city.trim()) activeFilterChips.push({ key: 'city', label: `City: ${city}`, clear: () => setCity('') });
  if (locality.trim()) {
    activeFilterChips.push({ key: 'locality', label: `Locality: ${locality}`, clear: () => setLocality('') });
  }
  if (propertyType) {
    activeFilterChips.push({
      key: 'type',
      label: propertyType.replace(/_/g, ' '),
      clear: () => setPropertyType(''),
    });
  }
  if (minRent !== '' || maxRent !== '') {
    activeFilterChips.push({
      key: 'rent',
      label: `Rent: ₹${minRent || '0'} – ₹${maxRent || 'Any'}`,
      clear: () => {
        setMinRent('');
        setMaxRent('');
        setBudgetPreset('all');
      },
    });
  }
  if (bedrooms !== '') {
    activeFilterChips.push({
      key: 'beds',
      label: `${bedrooms} BHK`,
      clear: () => setBedrooms(''),
    });
  }
  if (furnishing) {
    activeFilterChips.push({
      key: 'furn',
      label: furnishing.replace(/_/g, ' '),
      clear: () => setFurnishing(''),
    });
  }
  if (availableImmediately) {
    activeFilterChips.push({
      key: 'imm',
      label: 'Immediate Move-in',
      clear: () => setAvailableImmediately(false),
    });
  }
  selectedAmenities.forEach((am) =>
    activeFilterChips.push({
      key: `am-${am}`,
      label: am,
      clear: () => toggleAmenity(am),
    }),
  );

  const filterSidebar = (
    <Card className="p-5 space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#1C2421] flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[#133A2E]" />
          Filters
        </h2>
        {activeFilterChips.length > 0 && (
          <button
            type="button"
            onClick={handleResetAll}
            className="text-xs font-semibold text-[#236B62] hover:underline cursor-pointer"
          >
            Clear All
          </button>
        )}
      </div>

      <div className="space-y-3">
        <div>
          <label className="block text-xs font-semibold text-[#525D59]">City</label>
          <input
            type="text"
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setPage(1);
            }}
            placeholder="e.g. Bengaluru"
            className="mt-1 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3 py-2 text-xs"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#525D59]">Locality</label>
          <input
            type="text"
            value={locality}
            onChange={(e) => {
              setLocality(e.target.value);
              setPage(1);
            }}
            placeholder="e.g. Indiranagar"
            className="mt-1 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3 py-2 text-xs"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-[#525D59]">Rent Range (INR)</label>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          <input
            type="number"
            min={0}
            placeholder="Min"
            value={minRent}
            onChange={(e) => {
              setMinRent(e.target.value);
              setBudgetPreset('all');
              setPage(1);
            }}
            className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-2.5 py-2 text-xs"
          />
          <input
            type="number"
            min={0}
            placeholder="Max"
            value={maxRent}
            onChange={(e) => {
              setMaxRent(e.target.value);
              setBudgetPreset('all');
              setPage(1);
            }}
            className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-2.5 py-2 text-xs"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-[#525D59]">Property Type</label>
        <select
          value={propertyType}
          onChange={(e) => {
            setPropertyType(e.target.value);
            setPage(1);
          }}
          className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3 py-2 text-xs"
        >
          {SEARCH_PROPERTY_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-semibold text-[#525D59]">Bedrooms</label>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {[
            { value: '', label: 'Any' },
            { value: '1', label: '1' },
            { value: '2', label: '2' },
            { value: '3', label: '3' },
            { value: '4', label: '4' },
          ].map((b) => (
            <button
              key={b.label}
              type="button"
              onClick={() => {
                setBedrooms(b.value);
                setPage(1);
              }}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                bedrooms === b.value
                  ? 'border-[#133A2E] bg-[#133A2E] text-white'
                  : 'border-[#D4DDD8] bg-[#FAF9F6] text-[#3D4743]'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-[#525D59]">Furnishing</label>
        <select
          value={furnishing}
          onChange={(e) => {
            setFurnishing(e.target.value);
            setPage(1);
          }}
          className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3 py-2 text-xs"
        >
          <option value="">Any Furnishing</option>
          <option value="unfurnished">Unfurnished</option>
          <option value="semi_furnished">Semi-Furnished</option>
          <option value="fully_furnished">Fully Furnished</option>
        </select>
      </div>

      <label className="flex items-center gap-2 text-xs font-medium text-[#1C2421] cursor-pointer">
        <input
          type="checkbox"
          checked={availableImmediately}
          onChange={(e) => {
            setAvailableImmediately(e.target.checked);
            setPage(1);
          }}
          className="h-4 w-4 rounded border-[#133A2E]"
        />
        Immediate Move-in Only
      </label>

      <div>
        <span className="block text-xs font-semibold text-[#525D59] mb-2">Amenities</span>
        <div className="space-y-1.5">
          {FILTER_AMENITIES.map((amenity) => (
            <label key={amenity} className="flex items-center gap-2 text-xs text-[#3D4743] cursor-pointer">
              <input
                type="checkbox"
                checked={selectedAmenities.includes(amenity)}
                onChange={() => toggleAmenity(amenity)}
                className="h-3.5 w-3.5 rounded border-[#133A2E]"
              />
              {amenity}
            </label>
          ))}
        </div>
      </div>
    </Card>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge tone="emerald">Live Published Rental Marketplace</Badge>
          <h1 className="mt-2.5 font-['Plus_Jakarta_Sans'] text-3xl font-bold tracking-tight text-[#1C2421]">
            Explore Rental Properties
          </h1>
          <p className="mt-1 text-sm text-[#525D59]">
            Browse published homes with transparent owner and property verification statuses.
          </p>
        </div>
      </div>

      {/* AI Natural Language Search */}
      <div className="mt-6">
        <AINaturalSearchBar
          sortBy={sortBy}
          onAISearchApplied={handleAISearchApplied}
          onClearAI={handleResetAll}
        />
      </div>

      {/* Top Search Bar */}
      <div className="mt-4">
        <PropertySearchBar
          locationQuery={q}
          onLocationChange={(val) => {
            setQ(val);
            setPage(1);
          }}
          propertyType={propertyType}
          onPropertyTypeChange={(val) => {
            setPropertyType(val);
            setPage(1);
          }}
          rentRange={budgetPreset}
          onRentRangeChange={handleBudgetPresetChange}
          onSubmit={handleSearchSubmit}
          submitLabel="Search"
        />
      </div>

      {/* Controls Bar */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="lg:hidden"
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
          >
            <SlidersHorizontal className="h-4 w-4" />
            {mobileFiltersOpen ? 'Hide Filters' : 'Filters'}
          </Button>
          <p className="text-sm font-medium text-[#133A2E]">
            {loading
              ? 'Searching properties...'
              : `${results.total} published propert${results.total === 1 ? 'y' : 'ies'} found`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#D4DDD8] bg-white p-0.5">
            {[
              { id: 'grid', label: 'List', icon: LayoutGrid },
              { id: 'split', label: 'Split', icon: MapIcon },
              { id: 'map', label: 'Map', icon: MapIcon },
            ].map((mode) => {
              const Icon = mode.icon;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setViewMode(mode.id)}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    viewMode === mode.id
                      ? 'bg-[#133A2E] text-white'
                      : 'text-[#454E4B] hover:bg-[#F4F5F3]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {mode.label}
                </button>
              );
            })}
          </div>

          <select
            aria-label="Sort properties"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-1.5 text-xs font-medium text-[#1C2421]"
          >
            <option value="newest">Sort: Newest</option>
            <option value="rent_asc">Rent: Low to High</option>
            <option value="rent_desc">Rent: High to Low</option>
          </select>
        </div>
      </div>

      {/* Applied Filter Chips */}
      {activeFilterChips.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {activeFilterChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.clear}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#C8DBD2] bg-[#E7F0EC] px-3 py-1 text-xs font-medium text-[#133A2E] cursor-pointer hover:bg-[#D7E6DF]"
            >
              <span className="capitalize">{chip.label}</span>
              <X className="h-3 w-3" />
            </button>
          ))}
          <button
            type="button"
            onClick={handleResetAll}
            className="text-xs font-semibold text-[#525D59] hover:text-[#1C2421] cursor-pointer"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Main Layout */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Desktop Sidebar & Mobile Expandable Drawer */}
        <aside className={`lg:col-span-3 ${mobileFiltersOpen ? 'block' : 'hidden lg:block'}`}>
          {filterSidebar}
        </aside>

        {/* Results & Map */}
        <div className="lg:col-span-9 space-y-6">
          {error && (
            <Card className="border-rose-200 bg-rose-50 p-4 flex items-center justify-between gap-3 text-sm text-rose-800">
              <span className="inline-flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </span>
              <Button type="button" variant="secondary" size="sm" onClick={() => fetchResults()}>
                Retry
              </Button>
            </Card>
          )}

          {(viewMode === 'map' || viewMode === 'split') && !loading && (
            <PropertyMap
              properties={results.items}
              heightClass={viewMode === 'map' ? 'h-[520px]' : 'h-[320px]'}
            />
          )}

          {viewMode !== 'map' && (
            <>
              {loading ? (
                <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                  {[1, 2, 3].map((n) => (
                    <Card key={n} className="h-80 animate-pulse bg-white/70 p-5" />
                  ))}
                </div>
              ) : results.items.length > 0 ? (
                <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                  {results.items.map((property) => (
                    <PropertyCard
                      key={property.property_id}
                      property={property}
                      isFavorited={favoriteIds.has(property.property_id)}
                      onToggleFavorite={handleToggleFavorite}
                      showFavoriteButton={!isAuthenticated || user?.role === 'tenant'}
                      favoriteBusy={favoriteBusyId === property.property_id}
                    />
                  ))}
                </div>
              ) : (
                <Card className="p-10 text-center bg-[#FAF9F6]">
                  <p className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
                    No published properties match your filters
                  </p>
                  <p className="mt-1.5 text-sm text-[#525D59]">
                    Try adjusting your rent range, location, or clearing active filters.
                  </p>
                  <Button variant="secondary" onClick={handleResetAll} className="mt-5">
                    Reset All Filters
                  </Button>
                </Card>
              )}
            </>
          )}

          {/* Pagination */}
          {!loading && results.total_pages > 1 && (
            <div className="flex items-center justify-between border-t border-[#E3E7E3] pt-5">
              <p className="text-xs text-[#525D59]">
                Page {results.page} of {results.total_pages} ({results.total} total)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={results.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={results.page >= results.total_pages}
                  onClick={() => setPage((p) => Math.min(results.total_pages, p + 1))}
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
