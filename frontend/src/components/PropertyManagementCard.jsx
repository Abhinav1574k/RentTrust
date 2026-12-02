import React from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  Bath,
  BedDouble,
  ClipboardList,
  Edit3,
  Eye,
  MapPin,
  Maximize2,
  Power,
  Send,
} from 'lucide-react';
import { resolveBackendAssetUrl } from '../services/api';
import { PropertyStatusBadge } from './PropertyStatusBadge';
import { TrustBadge } from './TrustBadge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';

export function PropertyManagementCard({
  property,
  busyId,
  onPublish,
  onDeactivate,
  onReactivate,
  onArchive,
}) {
  const isBusy = busyId === property.property_id;
  const coverImage = property.images?.[0];
  const formattedRent = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(property.rent_amount);

  return (
    <Card className="overflow-hidden flex flex-col">
      <div className="grid sm:grid-cols-[220px_1fr]">
        {/* Photo */}
        <div className="relative aspect-[16/10] sm:aspect-auto sm:h-full bg-[#EAEFE9]">
          {coverImage ? (
            <img
              src={resolveBackendAssetUrl(coverImage.url)}
              alt={property.title}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full min-h-[160px] items-center justify-center px-4 text-center text-xs text-[#6B7773]">
              No property photo uploaded yet
            </div>
          )}
          <div className="absolute left-3 top-3">
            <PropertyStatusBadge status={property.listing_status} />
          </div>
        </div>

        {/* Details */}
        <div className="flex flex-col justify-between p-5">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
                  {property.title}
                </h3>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-[#525D59]">
                  <MapPin className="h-3.5 w-3.5 text-[#236B62]" />
                  {property.locality}, {property.city}, {property.state}
                </p>
              </div>
              <p className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#133A2E]">
                {formattedRent}
                <span className="text-xs font-medium text-[#5D6965]"> /mo</span>
              </p>
            </div>

            <div className="mt-3 flex flex-wrap gap-4 text-xs font-medium text-[#3D4743]">
              <span className="inline-flex items-center gap-1">
                <BedDouble className="h-4 w-4 text-[#133A2E]" />
                {property.bedrooms} Bed
              </span>
              <span className="inline-flex items-center gap-1">
                <Bath className="h-4 w-4 text-[#133A2E]" />
                {property.bathrooms} Bath
              </span>
              <span className="inline-flex items-center gap-1">
                <Maximize2 className="h-4 w-4 text-[#133A2E]" />
                {property.area} {property.area_unit === 'sq_m' ? 'sq.m' : 'sq.ft'}
              </span>
              <span className="capitalize">{property.property_type.replace(/_/g, ' ')}</span>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-[#5D6965]">Property Verification:</span>
              <TrustBadge status={property.property_verification_status} />
            </div>

            {!property.publication_eligibility?.eligible && property.listing_status !== 'published' && (
              <p className="mt-2.5 text-xs text-[#8A611E]">
                {property.publication_eligibility?.missing_requirements?.[0]}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#ECEFED] pt-3.5">
            <Link to={`/owner/properties/${property.property_id}/preview`}>
              <Button variant="ghost" size="sm">
                <Eye className="h-3.5 w-3.5" />
                Preview
              </Button>
            </Link>
            <Link to={`/owner/properties/${property.property_id}/edit`}>
              <Button variant="secondary" size="sm">
                <Edit3 className="h-3.5 w-3.5" />
                Edit &amp; Evidence
              </Button>
            </Link>
            <Link to={`/owner/applications?property_id=${property.property_id}`}>
              <Button variant="ghost" size="sm">
                <ClipboardList className="h-3.5 w-3.5 text-[#236B62]" />
                Applications
              </Button>
            </Link>

            {property.listing_status === 'draft' && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isBusy}
                onClick={() => onPublish?.(property.property_id)}
              >
                <Send className="h-3.5 w-3.5" />
                {isBusy ? 'Checking...' : 'Publish'}
              </Button>
            )}

            {property.listing_status === 'published' && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBusy}
                onClick={() => onDeactivate?.(property.property_id)}
              >
                <Power className="h-3.5 w-3.5" />
                Deactivate
              </Button>
            )}

            {(property.listing_status === 'inactive' || property.listing_status === 'rented') && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isBusy}
                onClick={() => onReactivate?.(property.property_id)}
              >
                <Power className="h-3.5 w-3.5" />
                Reactivate
              </Button>
            )}

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isBusy}
              onClick={() => onArchive?.(property.property_id)}
              className="text-rose-700 hover:bg-rose-50 ml-auto"
            >
              <Archive className="h-3.5 w-3.5" />
              Archive
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

