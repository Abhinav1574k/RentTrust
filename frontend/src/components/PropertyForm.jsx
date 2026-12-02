import React, { useState } from 'react';
import { Save, Send } from 'lucide-react';
import { Button } from './ui/Button';
import { Card } from './ui/Card';

const PROPERTY_TYPE_OPTIONS = [
  { value: 'apartment', label: 'Apartment' },
  { value: 'studio', label: 'Studio' },
  { value: 'townhouse', label: 'Townhouse' },
  { value: 'villa', label: 'Villa' },
  { value: 'penthouse', label: 'Penthouse' },
  { value: 'independent_house', label: 'Independent House' },
];

const FURNISHING_OPTIONS = [
  { value: 'unfurnished', label: 'Unfurnished' },
  { value: 'semi_furnished', label: 'Semi-Furnished' },
  { value: 'fully_furnished', label: 'Fully Furnished' },
];

const COMMON_AMENITIES = [
  'Covered Parking',
  '24/7 Water Supply',
  'Power Backup',
  'Lift / Elevator',
  'Security / CCTV',
  'Modular Kitchen',
  'Balcony',
  'Air Conditioning',
  'Wi-Fi Ready',
  'Gym / Fitness',
];

const TENANT_PREFERENCE_OPTIONS = [
  { value: 'any', label: 'Any Prospective Tenant' },
  { value: 'family', label: 'Families' },
  { value: 'working_professionals', label: 'Working Professionals' },
  { value: 'students', label: 'Students' },
  { value: 'bachelors', label: 'Bachelors' },
];

export function buildInitialFormState(initialData) {
  return {
    title: initialData?.title || '',
    property_type: initialData?.property_type || 'apartment',
    description: initialData?.description || '',
    rent_amount: initialData?.rent_amount ?? '',
    security_deposit: initialData?.security_deposit ?? '',
    maintenance_charges: initialData?.maintenance_charges ?? '',
    bedrooms: initialData?.bedrooms ?? 2,
    bathrooms: initialData?.bathrooms ?? 2,
    balconies: initialData?.balconies ?? 1,
    area: initialData?.area ?? '',
    area_unit: initialData?.area_unit || 'sq_ft',
    furnishing_status: initialData?.furnishing_status || 'semi_furnished',
    amenities: initialData?.amenities || [],
    address: initialData?.address || '',
    locality: initialData?.locality || '',
    city: initialData?.city || '',
    state: initialData?.state || '',
    postal_code: initialData?.postal_code || '',
    lat: initialData?.location_coordinates?.lat ?? '',
    lng: initialData?.location_coordinates?.lng ?? '',
    availability_date: initialData?.availability_date || '',
    is_available_immediately: Boolean(initialData?.is_available_immediately),
    preferred_tenant: initialData?.preferred_tenant || ['any'],
    pets_allowed:
      initialData?.pets_allowed === true
        ? 'yes'
        : initialData?.pets_allowed === false
          ? 'no'
          : 'unspecified',
  };
}

export function PropertyForm({
  initialData = null,
  onSave,
  onPublish,
  saving = false,
  publishing = false,
  submitLabel = 'Save Draft',
  showPublishButton = false,
  extraChildren = null,
}) {
  const [form, setForm] = useState(() => buildInitialFormState(initialData));
  const [customAmenity, setCustomAmenity] = useState('');
  const [validationError, setValidationError] = useState('');

  const toggleAmenity = (amenity) => {
    setForm((prev) => {
      const exists = prev.amenities.includes(amenity);
      return {
        ...prev,
        amenities: exists
          ? prev.amenities.filter((a) => a !== amenity)
          : [...prev.amenities, amenity],
      };
    });
  };

  const addCustomAmenity = () => {
    const cleaned = customAmenity.trim();
    if (!cleaned) return;
    if (!form.amenities.includes(cleaned)) {
      setForm((prev) => ({ ...prev, amenities: [...prev.amenities, cleaned] }));
    }
    setCustomAmenity('');
  };

  const togglePreference = (val) => {
    setForm((prev) => {
      if (val === 'any') {
        return { ...prev, preferred_tenant: ['any'] };
      }
      const withoutAny = prev.preferred_tenant.filter((p) => p !== 'any');
      const next = withoutAny.includes(val)
        ? withoutAny.filter((p) => p !== val)
        : [...withoutAny, val];
      return { ...prev, preferred_tenant: next.length ? next : ['any'] };
    });
  };

  const buildPayload = () => {
    const latNum = form.lat !== '' ? Number(form.lat) : null;
    const lngNum = form.lng !== '' ? Number(form.lng) : null;
    const hasCoords =
      latNum !== null && lngNum !== null && !Number.isNaN(latNum) && !Number.isNaN(lngNum);

    return {
      title: form.title.trim(),
      property_type: form.property_type,
      description: form.description.trim(),
      rent_amount: Number(form.rent_amount),
      security_deposit: Number(form.security_deposit || 0),
      maintenance_charges:
        form.maintenance_charges !== '' ? Number(form.maintenance_charges) : null,
      bedrooms: Number(form.bedrooms),
      bathrooms: Number(form.bathrooms),
      balconies: form.balconies !== '' ? Number(form.balconies) : 0,
      area: Number(form.area),
      area_unit: form.area_unit,
      furnishing_status: form.furnishing_status,
      amenities: form.amenities,
      address: form.address.trim(),
      locality: form.locality.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      postal_code: form.postal_code.trim(),
      location_coordinates: hasCoords ? { lat: latNum, lng: lngNum } : null,
      availability_date: form.is_available_immediately ? null : form.availability_date || null,
      is_available_immediately: Boolean(form.is_available_immediately),
      preferred_tenant: form.preferred_tenant,
      pets_allowed:
        form.pets_allowed === 'yes' ? true : form.pets_allowed === 'no' ? false : null,
    };
  };

  const validate = () => {
    if (form.title.trim().length < 5) return 'Listing title must be at least 5 characters.';
    if (!form.rent_amount || Number(form.rent_amount) <= 0) return 'Monthly rent must be greater than 0.';
    if (!form.area || Number(form.area) <= 50) return 'Property area must be greater than 50.';
    if (form.address.trim().length < 5) return 'Please provide the street address.';
    if (!form.locality.trim() || !form.city.trim() || !form.state.trim() || !form.postal_code.trim()) {
      return 'Locality, city, state, and postal code are required.';
    }
    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const err = validate();
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError('');
    await onSave(buildPayload());
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {validationError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
        >
          {validationError}
        </div>
      )}

      {/* 1. Basic Information */}
      <Card className="p-6 space-y-4">
        <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
          1. Basic Information
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-[#2E3834]">Listing Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Spacious Sunlit 2BHK near Indiranagar Metro"
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#2E3834]">Property Type *</label>
            <select
              value={form.property_type}
              onChange={(e) => setForm({ ...form, property_type: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
            >
              {PROPERTY_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#2E3834]">
              Monthly Rent (INR) *
            </label>
            <input
              type="number"
              min={1}
              required
              value={form.rent_amount}
              onChange={(e) => setForm({ ...form, rent_amount: e.target.value })}
              placeholder="e.g. 38000"
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#2E3834]">
              Security Deposit (INR) *
            </label>
            <input
              type="number"
              min={0}
              required
              value={form.security_deposit}
              onChange={(e) => setForm({ ...form, security_deposit: e.target.value })}
              placeholder="e.g. 150000"
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#2E3834]">
              Monthly Maintenance (optional)
            </label>
            <input
              type="number"
              min={0}
              value={form.maintenance_charges}
              onChange={(e) => setForm({ ...form, maintenance_charges: e.target.value })}
              placeholder="e.g. 2500"
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-[#2E3834]">Description</label>
            <textarea
              rows={4}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe natural light, floor level, neighborhood access, water/power setup, and house guidelines..."
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </Card>

      {/* 2. Property Details & Amenities */}
      <Card className="p-6 space-y-5">
        <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
          2. Property Details &amp; Amenities
        </h2>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-sm font-medium text-[#2E3834]">Bedrooms *</label>
            <input
              type="number"
              min={0}
              max={20}
              value={form.bedrooms}
              onChange={(e) => setForm({ ...form, bedrooms: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#2E3834]">Bathrooms *</label>
            <input
              type="number"
              min={1}
              max={20}
              value={form.bathrooms}
              onChange={(e) => setForm({ ...form, bathrooms: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#2E3834]">Balconies</label>
            <input
              type="number"
              min={0}
              max={10}
              value={form.balconies}
              onChange={(e) => setForm({ ...form, balconies: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#2E3834]">Area *</label>
            <input
              type="number"
              min={51}
              required
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
              placeholder="e.g. 1200"
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#2E3834]">Area Unit</label>
            <select
              value={form.area_unit}
              onChange={(e) => setForm({ ...form, area_unit: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm"
            >
              <option value="sq_ft">sq. ft.</option>
              <option value="sq_m">sq. m.</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#2E3834]">Furnishing *</label>
            <select
              value={form.furnishing_status}
              onChange={(e) => setForm({ ...form, furnishing_status: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm"
            >
              {FURNISHING_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-[#2E3834] mb-2">Amenities</label>
          <div className="flex flex-wrap gap-2">
            {COMMON_AMENITIES.map((amenity) => {
              const active = form.amenities.includes(amenity);
              return (
                <button
                  key={amenity}
                  type="button"
                  onClick={() => toggleAmenity(amenity)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-[#133A2E] bg-[#133A2E] text-white'
                      : 'border-[#D4DDD8] bg-[#FAF9F6] text-[#3D4743] hover:bg-[#EEF2EF]'
                  }`}
                >
                  {amenity}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex gap-2 max-w-sm">
            <input
              type="text"
              value={customAmenity}
              onChange={(e) => setCustomAmenity(e.target.value)}
              placeholder="Add custom amenity"
              className="flex-1 rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3 py-1.5 text-xs"
            />
            <Button type="button" variant="secondary" size="sm" onClick={addCustomAmenity}>
              Add
            </Button>
          </div>
        </div>
      </Card>

      {/* 3. Location */}
      <Card className="p-6 space-y-4">
        <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
          3. Location
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-[#2E3834]">Full Address *</label>
            <input
              type="text"
              required
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="House / Flat No., Building, Street"
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#2E3834]">Locality *</label>
            <input
              type="text"
              required
              value={form.locality}
              onChange={(e) => setForm({ ...form, locality: e.target.value })}
              placeholder="e.g. Indiranagar"
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#2E3834]">City *</label>
            <input
              type="text"
              required
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              placeholder="e.g. Bengaluru"
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#2E3834]">State *</label>
            <input
              type="text"
              required
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              placeholder="e.g. Karnataka"
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#2E3834]">Postal Code *</label>
            <input
              type="text"
              required
              value={form.postal_code}
              onChange={(e) => setForm({ ...form, postal_code: e.target.value })}
              placeholder="e.g. 560038"
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#525D59]">
              Latitude (optional)
            </label>
            <input
              type="number"
              step="any"
              value={form.lat}
              onChange={(e) => setForm({ ...form, lat: e.target.value })}
              placeholder="e.g. 12.9784"
              className="mt-1 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#525D59]">
              Longitude (optional)
            </label>
            <input
              type="number"
              step="any"
              value={form.lng}
              onChange={(e) => setForm({ ...form, lng: e.target.value })}
              placeholder="e.g. 77.6408"
              className="mt-1 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3 py-2 text-sm"
            />
          </div>
        </div>
      </Card>

      {/* 4. Availability & Preferences */}
      <Card className="p-6 space-y-5">
        <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
          4. Availability &amp; Occupancy Preferences
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-center gap-3 pt-2">
            <input
              id="avail-immediate"
              type="checkbox"
              checked={form.is_available_immediately}
              onChange={(e) =>
                setForm({ ...form, is_available_immediately: e.target.checked })
              }
              className="h-4 w-4 rounded border-[#133A2E]"
            />
            <label htmlFor="avail-immediate" className="text-sm font-medium text-[#1C2421]">
              Available Immediately
            </label>
          </div>

          {!form.is_available_immediately && (
            <div>
              <label className="block text-sm font-medium text-[#2E3834]">Availability Date</label>
              <input
                type="date"
                value={form.availability_date}
                onChange={(e) => setForm({ ...form, availability_date: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm"
              />
            </div>
          )}
        </div>

        <div>
          <span className="block text-sm font-medium text-[#2E3834] mb-2">
            Occupancy Suitability (Non-Discriminatory Categories)
          </span>
          <div className="flex flex-wrap gap-2">
            {TENANT_PREFERENCE_OPTIONS.map((opt) => {
              const active = form.preferred_tenant.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => togglePreference(opt.value)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-[#133A2E] bg-[#133A2E] text-white'
                      : 'border-[#D4DDD8] bg-[#FAF9F6] text-[#3D4743] hover:bg-[#EEF2EF]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="max-w-xs">
          <label className="block text-sm font-medium text-[#2E3834]">Pet Policy</label>
          <select
            value={form.pets_allowed}
            onChange={(e) => setForm({ ...form, pets_allowed: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2 text-sm"
          >
            <option value="unspecified">Discuss with Owner</option>
            <option value="yes">Pets Allowed</option>
            <option value="no">No Pets</option>
          </select>
        </div>
      </Card>

      {/* Optional extra sections injected by Edit page (Images + Verification) */}
      {extraChildren}

      {/* Form Actions */}
      <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
        <Button type="submit" variant="secondary" size="lg" disabled={saving || publishing}>
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : submitLabel}
        </Button>

        {showPublishButton && onPublish && (
          <Button
            type="button"
            variant="primary"
            size="lg"
            disabled={saving || publishing}
            onClick={onPublish}
          >
            <Send className="h-4 w-4" />
            {publishing ? 'Checking Eligibility...' : 'Publish Listing'}
          </Button>
        )}
      </div>
    </form>
  );
}

