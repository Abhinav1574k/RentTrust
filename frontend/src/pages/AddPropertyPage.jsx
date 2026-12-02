import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Info } from 'lucide-react';
import { PropertyForm } from '../components/PropertyForm';
import { createProperty } from '../services/api';

export function AddPropertyPage() {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSaveDraft = async (payload) => {
    setError('');
    setSaving(true);
    try {
      const created = await createProperty(payload);
      navigate(`/owner/properties/${created.property_id}/edit`, {
        replace: true,
        state: { justCreated: true },
      });
    } catch (err) {
      setError(err.message || 'Could not create property draft.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to="/owner/properties"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#236B62] hover:text-[#133A2E]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to My Properties
      </Link>

      <div className="mt-4">
        <h1 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421] sm:text-3xl">
          Add New Rental Property
        </h1>
        <p className="mt-1 text-sm text-[#525D59]">
          Save your listing details as a draft first, then upload property photos and link
          property verification evidence on the next screen.
        </p>
      </div>

      <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#DCE2DC] bg-[#FAF9F6] p-4 text-xs leading-relaxed text-[#454E4B]">
        <Info className="h-4 w-4 shrink-0 text-[#236B62] mt-0.5" />
        <span>
          Creating a listing automatically links a property-specific verification record. Public
          publication requires approved owner verification, approved property verification, and at
          least one photo.
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-6">
        <PropertyForm
          onSave={handleSaveDraft}
          saving={saving}
          submitLabel="Save Draft &amp; Continue to Photos"
        />
      </div>
    </div>
  );
}

