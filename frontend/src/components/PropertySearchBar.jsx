import React from 'react';
import { Home, IndianRupee, MapPin, Search } from 'lucide-react';
import { Button } from './ui/Button';

export const SEARCH_PROPERTY_TYPES = [
  { value: '', label: 'All Types' },
  { value: 'apartment', label: 'Apartment' },
  { value: 'studio', label: 'Studio' },
  { value: 'townhouse', label: 'Townhouse' },
  { value: 'villa', label: 'Villa' },
  { value: 'penthouse', label: 'Penthouse' },
  { value: 'independent_house', label: 'Independent House' },
];

export const SEARCH_RENT_RANGES = [
  { label: 'Any Budget', value: 'all', min: '', max: '' },
  { label: 'Up to ₹25,000/mo', value: '0-25000', min: 0, max: 25000 },
  { label: '₹25,000 – ₹45,000/mo', value: '25000-45000', min: 25000, max: 45000 },
  { label: '₹45,000 – ₹75,000/mo', value: '45000-75000', min: 45000, max: 75000 },
  { label: '₹75,000+/mo', value: '75000+', min: 75000, max: '' },
];

export function PropertySearchBar({
  locationQuery,
  onLocationChange,
  propertyType,
  onPropertyTypeChange,
  rentRange,
  onRentRangeChange,
  onSubmit,
  submitLabel = 'Search Homes',
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="rounded-2xl border border-[#DCE2DC] bg-white p-2.5 shadow-[0_14px_38px_-14px_rgba(19,58,46,0.16)]"
    >
      <div className="grid gap-2 md:grid-cols-[1.4fr_1fr_1fr_auto] md:items-center">
        {/* Location */}
        <div className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 hover:bg-[#F6F7F5] transition-colors">
          <MapPin className="h-5 w-5 shrink-0 text-[#236B62]" />
          <div className="w-full">
            <label
              htmlFor="search-location"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#5D6965]"
            >
              City, Locality or Keyword
            </label>
            <input
              id="search-location"
              type="text"
              value={locationQuery}
              onChange={(e) => onLocationChange(e.target.value)}
              placeholder="e.g. Bengaluru, Indiranagar, 2BHK..."
              className="w-full bg-transparent text-sm font-medium text-[#1C2421] placeholder:text-[#8A9490] focus:outline-none"
            />
          </div>
        </div>

        {/* Property Type */}
        <div className="flex items-center gap-3 rounded-xl border-t border-[#ECEFED] px-3.5 py-2.5 md:border-l md:border-t-0 hover:bg-[#F6F7F5] transition-colors">
          <Home className="h-5 w-5 shrink-0 text-[#236B62]" />
          <div className="w-full">
            <label
              htmlFor="search-type"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#5D6965]"
            >
              Property Type
            </label>
            <select
              id="search-type"
              value={propertyType}
              onChange={(e) => onPropertyTypeChange(e.target.value)}
              className="w-full bg-transparent text-sm font-medium text-[#1C2421] focus:outline-none cursor-pointer"
            >
              {SEARCH_PROPERTY_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Rent Range */}
        <div className="flex items-center gap-3 rounded-xl border-t border-[#ECEFED] px-3.5 py-2.5 md:border-l md:border-t-0 hover:bg-[#F6F7F5] transition-colors">
          <IndianRupee className="h-5 w-5 shrink-0 text-[#236B62]" />
          <div className="w-full">
            <label
              htmlFor="search-budget"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#5D6965]"
            >
              Monthly Rent
            </label>
            <select
              id="search-budget"
              value={rentRange}
              onChange={(e) => onRentRangeChange(e.target.value)}
              className="w-full bg-transparent text-sm font-medium text-[#1C2421] focus:outline-none cursor-pointer"
            >
              {SEARCH_RENT_RANGES.map((range) => (
                <option key={range.value} value={range.value}>
                  {range.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Search Button */}
        <Button type="submit" size="lg" className="w-full md:w-auto md:px-7">
          <Search className="h-4 w-4" />
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
