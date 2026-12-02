import React from 'react';
import {
  Bath,
  BedDouble,
  Calendar,
  Check,
  MapPin,
  Maximize2,
  Sofa,
  Wind,
} from 'lucide-react';
import { resolveBackendAssetUrl } from '../services/api';
import { PropertyStatusBadge } from './PropertyStatusBadge';
import { TrustBadge } from './TrustBadge';
import { Card } from './ui/Card';

export function PropertyDetailsPreview({ property }) {
  if (!property) return null;

  const formatINR = (amount) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);

  return (
    <div className="space-y-6">
      {/* Gallery */}
      {property.images?.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2 overflow-hidden rounded-2xl border border-[#E4E7E3] bg-[#EAEFE9] aspect-[16/10]">
            <img
              src={resolveBackendAssetUrl(property.images[0].url)}
              alt={property.title}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-1 gap-3">
            {property.images.slice(1, 3).map((img) => (
              <div
                key={img.image_id}
                className="overflow-hidden rounded-2xl border border-[#E4E7E3] bg-[#EAEFE9] aspect-[16/10]"
              >
                <img
                  src={resolveBackendAssetUrl(img.url)}
                  alt={img.original_filename}
                  className="h-full w-full object-cover"
                />
              </div>
            ))}
            {property.images.length === 1 && (
              <div className="flex items-center justify-center rounded-2xl border border-dashed border-[#D4DDD8] bg-[#FAF9F6] text-xs text-[#6B7773] p-4 text-center">
                Additional photos will appear here
              </div>
            )}
          </div>
        </div>
      ) : (
        <Card className="p-10 text-center text-sm text-[#5D6965] bg-[#FAF9F6]">
          No photos uploaded for this property yet.
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Specs & Description */}
        <Card className="p-6 lg:col-span-2 space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <PropertyStatusBadge status={property.listing_status} />
              <span className="rounded-full bg-[#F4F5F3] px-3 py-1 text-xs font-medium capitalize text-[#454E4B]">
                {property.property_type.replace(/_/g, ' ')}
              </span>
            </div>

            <h2 className="mt-3 font-['Plus_Jakarta_Sans'] text-2xl font-bold text-[#1C2421]">
              {property.title}
            </h2>
            <p className="mt-1.5 flex items-center gap-1.5 text-sm text-[#525D59]">
              <MapPin className="h-4 w-4 text-[#236B62]" />
              {property.address}, {property.locality}, {property.city}, {property.state}{' '}
              {property.postal_code}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 border-y border-[#ECEFED] py-4 sm:grid-cols-5 text-xs font-medium text-[#3D4743]">
            <div className="flex items-center gap-1.5">
              <BedDouble className="h-4 w-4 text-[#133A2E]" />
              <span>{property.bedrooms} Bedrooms</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Bath className="h-4 w-4 text-[#133A2E]" />
              <span>{property.bathrooms} Bathrooms</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Wind className="h-4 w-4 text-[#133A2E]" />
              <span>{property.balconies ?? 0} Balconies</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Maximize2 className="h-4 w-4 text-[#133A2E]" />
              <span>
                {property.area} {property.area_unit === 'sq_m' ? 'sq.m' : 'sq.ft'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 capitalize">
              <Sofa className="h-4 w-4 text-[#133A2E]" />
              <span>{property.furnishing_status.replace(/_/g, ' ')}</span>
            </div>
          </div>

          <div>
            <h3 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
              About This Property
            </h3>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#525D59]">
              {property.description || 'No description added yet.'}
            </p>
          </div>

          {property.amenities?.length > 0 && (
            <div>
              <h3 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
                Amenities
              </h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {property.amenities.map((amenity) => (
                  <span
                    key={amenity}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E7E3] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#2E3834]"
                  >
                    <Check className="h-3.5 w-3.5 text-[#236B62]" />
                    {amenity}
                  </span>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* Pricing, Availability & Separated Verification */}
        <div className="space-y-6">
          <Card className="p-6 space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5D6965]">
                Monthly Rent
              </p>
              <p className="mt-1 font-['Plus_Jakarta_Sans'] text-3xl font-bold text-[#133A2E]">
                {formatINR(property.rent_amount)}
                <span className="text-sm font-medium text-[#5D6965]"> /month</span>
              </p>
            </div>

            <div className="space-y-2 border-t border-[#ECEFED] pt-3 text-xs text-[#525D59]">
              <div className="flex justify-between">
                <span>Security Deposit</span>
                <span className="font-semibold text-[#1C2421]">
                  {formatINR(property.security_deposit)}
                </span>
              </div>
              {property.maintenance_charges != null && (
                <div className="flex justify-between">
                  <span>Monthly Maintenance</span>
                  <span className="font-semibold text-[#1C2421]">
                    {formatINR(property.maintenance_charges)}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center pt-1">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-[#236B62]" />
                  Availability
                </span>
                <span className="font-semibold text-[#1C2421]">
                  {property.is_available_immediately
                    ? 'Immediate'
                    : property.availability_date || 'Flexible'}
                </span>
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-4 bg-[#FAF9F6]">
            <h3 className="font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#1C2421]">
              Trust &amp; Verification Status
            </h3>
            <div className="space-y-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5D6965] mb-1">
                  Owner Verification
                </p>
                <TrustBadge status={property.owner_verification_status} showScopeNote />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5D6965] mb-1">
                  Property Verification
                </p>
                <TrustBadge status={property.property_verification_status} showScopeNote />
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

