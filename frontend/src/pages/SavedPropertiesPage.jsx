import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Compass, Heart } from 'lucide-react';
import { PropertyCard } from '../components/PropertyCard';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { fetchMyFavorites, removeFavoriteProperty } from '../services/api';

export function SavedPropertiesPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const loadFavorites = useCallback(async (signal) => {
    setError('');
    try {
      const res = await fetchMyFavorites(signal);
      setItems(res?.items || []);
    } catch (err) {
      if (err.name !== 'AbortError') {
        setError(err.message || 'Could not load saved properties.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadFavorites(controller.signal);
    return () => controller.abort();
  }, [loadFavorites]);

  const handleRemove = async (propertyId) => {
    setBusyId(propertyId);
    try {
      await removeFavoriteProperty(propertyId);
      setItems((prev) => prev.filter((item) => item.property_id !== propertyId));
    } catch (err) {
      setError(err.message || 'Could not remove property from saved list.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge tone="emerald">Tenant Saved Homes</Badge>
          <h1 className="mt-2.5 font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421] sm:text-3xl">
            Saved Properties
          </h1>
          <p className="mt-1 text-sm text-[#525D59]">
            Published listings you bookmarked while browsing the RentTrust marketplace.
          </p>
        </div>

        <Link to="/properties">
          <Button variant="secondary">
            <Compass className="h-4 w-4" />
            Explore More Homes
          </Button>
        </Link>
      </div>

      {error && (
        <Card className="mt-6 border-rose-200 bg-rose-50 p-4 flex items-center gap-2 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Card>
      )}

      {loading ? (
        <Card className="mt-8 p-10 text-center text-sm text-[#525D59]">
          Loading your saved properties...
        </Card>
      ) : items.length === 0 ? (
        <Card className="mt-8 p-10 text-center bg-[#FAF9F6]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7F0EC] text-[#133A2E]">
            <Heart className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
            No saved properties yet
          </h2>
          <p className="mt-1.5 text-sm text-[#525D59] max-w-md mx-auto">
            Tap the heart icon on any published rental listing to save it here for easy comparison.
          </p>
          <Link to="/properties" className="mt-5 inline-block">
            <Button variant="primary">Explore Properties</Button>
          </Link>
        </Card>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((property) => (
            <PropertyCard
              key={property.property_id}
              property={property}
              isFavorited
              onToggleFavorite={handleRemove}
              favoriteBusy={busyId === property.property_id}
            />
          ))}
        </div>
      )}
    </div>
  );
}

