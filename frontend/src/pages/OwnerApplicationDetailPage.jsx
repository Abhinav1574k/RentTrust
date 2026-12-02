import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { ApplicationDetailView } from '../components/ApplicationDetailView';
import { Card } from '../components/ui/Card';
import { fetchApplicationDetail } from '../services/api';

export function OwnerApplicationDetailPage() {
  const { applicationId } = useParams();
  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetchApplicationDetail(applicationId, controller.signal)
      .then((data) => setApplication(data))
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Unable to load application details.');
        }
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [applicationId]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6">
        <Link
          to="/owner/applications"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#236B62] hover:text-[#133A2E]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Received Applications
        </Link>
      </div>

      {loading ? (
        <Card className="p-10 text-center text-sm text-[#525D59]">
          Loading application details...
        </Card>
      ) : error ? (
        <Card className="p-8 border-rose-200 bg-rose-50 text-rose-800 text-center">
          <AlertCircle className="mx-auto h-6 w-6 mb-2" />
          <p className="text-sm font-medium">{error}</p>
        </Card>
      ) : (
        <ApplicationDetailView
          application={application}
          role="owner"
          onUpdated={setApplication}
        />
      )}
    </div>
  );
}

