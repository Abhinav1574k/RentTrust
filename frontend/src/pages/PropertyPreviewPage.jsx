import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Edit3 } from 'lucide-react';
import { PropertyDetailsPreview } from '../components/PropertyDetailsPreview';
import { Button } from '../components/ui/Button';
import { fetchPropertyDetail } from '../services/api';

export function PropertyPreviewPage() {
  const { propertyId } = useParams();
  const [property, setProperty] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetchPropertyDetail(propertyId, controller.signal)
      .then((data) => setProperty(data))
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Unable to load property preview.');
        }
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [propertyId]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <Link
          to="/owner/properties"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#236B62] hover:text-[#133A2E]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Properties
        </Link>

        {property && (
          <Link to={`/owner/properties/${property.property_id}/edit`}>
            <Button variant="secondary" size="sm">
              <Edit3 className="h-4 w-4" />
              Edit Listing &amp; Evidence
            </Button>
          </Link>
        )}
      </div>

      {loading ? (
        <p className="py-12 text-center text-sm text-[#525D59]">Loading property preview...</p>
      ) : error ? (
        <p className="py-12 text-center text-sm text-rose-700">{error}</p>
      ) : (
        <PropertyDetailsPreview property={property} />
      )}
    </div>
  );
}

