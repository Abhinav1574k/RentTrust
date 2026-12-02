import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Flag, Plus } from 'lucide-react';
import { formatISTDateTime } from '../components/ApplicationStatusBadge';
import { ReportIssueModal } from '../components/ReportIssueModal';
import { AdminStatusBadge } from '../components/admin/AdminStatusBadge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { fetchMyReports } from '../services/api';

export function MyReportsPage() {
  const [bundle, setBundle] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const loadReports = useCallback(async (signal) => {
    setError('');
    const data = await fetchMyReports(signal);
    setBundle(data || { items: [], total: 0 });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    loadReports(controller.signal)
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Unable to load your submitted reports.');
        }
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [loadReports]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421] sm:text-3xl">
            My Safety Reports &amp; Complaints
          </h1>
          <p className="mt-1 text-sm text-[#525D59]">
            Submit concerns about listings or interactions and track administrative review progress.
          </p>
        </div>

        <Button type="button" variant="primary" onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          New Report
        </Button>
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-6 space-y-4">
        {loading ? (
          <Card className="p-10 text-center text-sm text-[#525D59]">Loading your reports...</Card>
        ) : bundle.items.length === 0 ? (
          <Card className="p-10 text-center bg-[#FAF9F6]">
            <Flag className="mx-auto h-8 w-8 text-[#93A39C]" />
            <h2 className="mt-3 font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
              No submitted reports
            </h2>
            <p className="mt-1 text-sm text-[#525D59]">
              You can report suspicious property listings, messaging abuse, or platform issues at
              any time.
            </p>
          </Card>
        ) : (
          bundle.items.map((rep) => (
            <Card key={rep.report_id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AdminStatusBadge value={rep.status} />
                  <span className="text-xs font-semibold capitalize text-[#1C2421]">
                    {rep.category.replace(/_/g, ' ')} ({rep.target_type})
                  </span>
                </div>
                <span className="text-xs text-[#6B7773]">
                  Submitted {formatISTDateTime(rep.created_at)} IST
                </span>
              </div>

              <p className="text-sm text-[#2E3834]">{rep.description}</p>

              {rep.resolution_summary && (
                <div className="rounded-xl border border-[#C8DBD2] bg-[#E7F0EC] p-3 text-xs text-[#133A2E]">
                  <strong>Resolution Summary:</strong> {rep.resolution_summary}
                </div>
              )}
            </Card>
          ))
        )}
      </div>

      <ReportIssueModal
        open={modalOpen}
        targetType="platform"
        targetLabel="RentTrust Platform"
        onClose={() => setModalOpen(false)}
        onSubmitted={() => loadReports()}
      />
    </div>
  );
}

