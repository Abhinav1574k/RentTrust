import React from 'react';
import { Link } from 'react-router-dom';
import { Bath, BedDouble, Calendar, Heart, MapPin, Maximize2, Sofa } from 'lucide-react';
import { resolveBackendAssetUrl } from '../services/api';
import { TrustBadge } from './TrustBadge';
import { Badge } from './ui/Badge';
import { Card } from './ui/Card';

export function PropertyCard({
  property,
  isFavorited = false,
  onToggleFavorite,
  showFavoriteButton = true,
  favoriteBusy = false,
}) {
  const rentValue = property.rent_amount ?? property.rent ?? 0;
  const formattedRent = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(rentValue);

  const imageSrc = property.primary_image_url
    ? resolveBackendAssetUrl(property.primary_image_url)
    : property.image || '/properties/prop-1.svg';

  const typeLabel = (property.property_type || property.type || 'Property').replace(/_/g, ' ');
  const locationLabel = property.locality
    ? `${property.locality}, ${property.city}`
    : property.location || '';

  const areaValue = property.area ?? property.areaSqFt ?? 0;
  const areaUnitLabel = property.area_unit === 'sq_m' ? 'sq.m' : 'sq.ft';
  const availabilityLabel = property.is_available_immediately
    ? 'Immediate Move-in'
    : property.availability_date
      ? `From ${property.availability_date}`
      : property.availability || 'Flexible';

  const detailPath = `/properties/${property.property_id || property.id}`;

  return (
    <Card className="group flex flex-col overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-10px_rgba(19,58,46,0.14)]">
      {/* Image */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#EAEFE9]">
        <Link to={detailPath} className="block h-full w-full">
          <img
            src={imageSrc}
            alt={property.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            loading="lazy"
            onError={(e) => {
              e.currentTarget.src = '/properties/prop-1.svg';
            }}
          />
        </Link>

        <div className="absolute left-3 top-3 flex flex-wrap gap-2">
          <Badge tone="emerald" className="bg-white/95 backdrop-blur-sm capitalize">
            {typeLabel}
          </Badge>
        </div>

        {showFavoriteButton && onToggleFavorite && (
          <button
            type="button"
            disabled={favoriteBusy}
            onClick={() => onToggleFavorite(property.property_id)}
            aria-label={isFavorited ? 'Remove from saved properties' : 'Save property'}
            className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-sm transition-colors cursor-pointer disabled:opacity-60 ${
              isFavorited
                ? 'border-rose-200 bg-rose-50 text-rose-600'
                : 'border-white/60 bg-white/90 text-[#3D4743] hover:text-rose-600'
            }`}
          >
            <Heart className={`h-4 w-4 ${isFavorited ? 'fill-current' : ''}`} />
          </button>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-['Plus_Jakarta_Sans'] text-xl font-bold text-[#133A2E]">
            {formattedRent}
            <span className="text-xs font-medium text-[#5D6965]"> /month</span>
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#236B62]">
            <Calendar className="h-3.5 w-3.5" />
            {availabilityLabel}
          </span>
        </div>

        <Link to={detailPath} className="mt-2 block">
          <h3 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421] line-clamp-1 group-hover:text-[#133A2E]">
            {property.title}
          </h3>
        </Link>

        <p className="mt-1 flex items-center gap-1.5 text-sm text-[#525D59]">
          <MapPin className="h-4 w-4 shrink-0 text-[#236B62]" />
          <span className="truncate">{locationLabel}</span>
        </p>

        {/* Specs */}
        <div className="mt-4 grid grid-cols-3 gap-2 border-y border-[#ECEFED] py-3 text-xs font-medium text-[#3D4743]">
          <div className="flex items-center gap-1.5">
            <BedDouble className="h-4 w-4 text-[#133A2E]" />
            <span>{property.bedrooms} Bed</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Bath className="h-4 w-4 text-[#133A2E]" />
            <span>{property.bathrooms} Bath</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Maximize2 className="h-4 w-4 text-[#133A2E]" />
            <span>
              {areaValue} {areaUnitLabel}
            </span>
          </div>
        </div>

        {/* Genuine Separated Verification Badges */}
        <div className="mt-3.5 space-y-1.5">
          {property.property_verification_status && (
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[#5D6965] font-medium">Property:</span>
              <TrustBadge status={property.property_verification_status} />
            </div>
          )}
          {property.owner_verification_status && (
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[#5D6965] font-medium">Owner:</span>
              <TrustBadge status={property.owner_verification_status} />
            </div>
          )}
        </div>

        {/* Furnishing & Amenities */}
        <div className="mt-3.5 flex flex-wrap items-center gap-1.5 pt-1">
          {property.furnishing_status && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[#E7F0EC] px-2.5 py-1 text-[11px] font-medium capitalize text-[#133A2E]">
              <Sofa className="h-3 w-3" />
              {property.furnishing_status.replace(/_/g, ' ')}
            </span>
          )}
          {(property.amenities || property.highlights || []).slice(0, 2).map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-[#F4F5F3] px-2.5 py-1 text-[11px] font-medium text-[#454E4B]"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
    </Card>
  );
}
