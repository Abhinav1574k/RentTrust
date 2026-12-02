import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Ban,
  Building2,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CalendarX2,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  MessageSquare,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  cancelVisit,
  completeVisit,
  confirmVisitSlot,
  createOrGetConversation,
  declineApplication,
  markApplicationUnderReview,
  proposeVisitSlots,
  resolveBackendAssetUrl,
  withdrawApplication,
} from '../services/api';
import { ApplicationStatusBadge, formatISTDateTime } from './ApplicationStatusBadge';
import { TrustBadge } from './TrustBadge';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';

function getDefaultSlotDate() {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const ist = new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const yyyy = ist.getFullYear();
  const mm = String(ist.getMonth() + 1).padStart(2, '0');
  const dd = String(ist.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function ApplicationDetailView({ application, role, onUpdated }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Owner forms state
  const [reviewNotes, setReviewNotes] = useState(application?.review_notes || '');
  const [declineReason, setDeclineReason] = useState('');
  const [showDeclineBox, setShowDeclineBox] = useState(false);
  const [completionNotes, setCompletionNotes] = useState('');
  const [showCompleteBox, setShowCompleteBox] = useState(false);

  // Visit slot proposal state (IST inputs converted to explicit +05:30 ISO strings)
  const [showProposeForm, setShowProposeForm] = useState(false);
  const [slotDrafts, setSlotDrafts] = useState([
    { date: getDefaultSlotDate(), startTime: '11:00', endTime: '11:45', notes: '' },
  ]);

  // Tenant / Participant cancel & withdraw state
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [showWithdrawBox, setShowWithdrawBox] = useState(false);

  if (!application) return null;

  const isOwner = role === 'owner';
  const isTenant = role === 'tenant';
  const prop = application.property_summary;
  const applicant = application.applicant_summary;
  const visitDetails = application.visit_details || {};
  const visitSlots = application.visit_slots || [];
  const proposedSlots = visitSlots.filter((s) => s.status === 'proposed');

  const formatINR = (amount) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount || 0);

  const runAction = async (fn, successMsg) => {
    setError('');
    setFeedback('');
    setBusy(true);
    try {
      const updated = await fn();
      onUpdated?.(updated);
      setFeedback(successMsg);
      setShowDeclineBox(false);
      setShowCancelBox(false);
      setShowWithdrawBox(false);
      setShowCompleteBox(false);
      setShowProposeForm(false);
    } catch (err) {
      setError(err.message || 'Could not complete this action.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddSlotRow = () => {
    if (slotDrafts.length >= 5) return;
    setSlotDrafts((prev) => [
      ...prev,
      { date: getDefaultSlotDate(), startTime: '16:00', endTime: '16:45', notes: '' },
    ]);
  };

  const handleRemoveSlotRow = (idx) => {
    setSlotDrafts((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSlotDraftChange = (idx, field, value) => {
    setSlotDrafts((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)),
    );
  };

  const handleProposeSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const formattedSlots = [];
    for (const draft of slotDrafts) {
      if (!draft.date || !draft.startTime || !draft.endTime) {
        setError('Please complete date, start time, and end time for every visit slot.');
        return;
      }
      const startIso = `${draft.date}T${draft.startTime}:00+05:30`;
      const endIso = `${draft.date}T${draft.endTime}:00+05:30`;
      if (new Date(endIso) <= new Date(startIso)) {
        setError('Each slot end time must be after its start time.');
        return;
      }
      formattedSlots.push({
        start_datetime: startIso,
        end_datetime: endIso,
        notes: draft.notes.trim() || null,
      });
    }

    await runAction(
      () => proposeVisitSlots(application.application_id, { slots: formattedSlots }),
      'Visit slots proposed to tenant.',
    );
  };

  const handleOpenConversation = async () => {
    setError('');
    setBusy(true);
    try {
      const conv = await createOrGetConversation({
        application_id: application.application_id,
      });
      const basePath = isOwner ? '/owner/messages' : '/tenant/messages';
      navigate(`${basePath}?conversation=${conv.conversation_id}`);
    } catch (err) {
      setError(err.message || 'Unable to open direct conversation.');
    } finally {
      setBusy(false);
    }
  };

  const coverUrl = prop.primary_image_url
    ? resolveBackendAssetUrl(prop.primary_image_url)
    : '/properties/prop-1.svg';

  return (
    <div className="space-y-6">
      {/* Header Summary Card */}
      <Card className="p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <ApplicationStatusBadge status={application.status} />
              <span className="text-xs text-[#6B7773]">
                Applied {formatISTDateTime(application.created_at)} IST
              </span>
            </div>
            <h1 className="mt-3 font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421]">
              {prop.title}
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-[#525D59]">
              <MapPin className="h-4 w-4 text-[#236B62]" />
              {prop.locality}, {prop.city}, {prop.state}
            </p>
          </div>

          <div className="text-left sm:text-right">
            <p className="font-['Plus_Jakarta_Sans'] text-xl font-bold text-[#133A2E]">
              {formatINR(prop.rent_amount)}
              <span className="text-xs font-medium text-[#5D6965]"> /mo</span>
            </p>
            <p className="text-xs text-[#525D59]">
              Deposit: {formatINR(prop.security_deposit)}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2 sm:justify-end">
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={handleOpenConversation}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                {isOwner ? 'Message Tenant' : 'Message Owner'}
              </Button>
              <Link
                to={
                  isOwner
                    ? `/owner/properties/${prop.property_id}/edit`
                    : `/properties/${prop.property_id}`
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#236B62] hover:underline"
              >
                <Building2 className="h-3.5 w-3.5" />
                {isOwner ? 'Manage Property' : 'View Property Listing'}
              </Link>
            </div>
          </div>
        </div>
      </Card>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-[#C8DBD2] bg-[#E7F0EC] p-3.5 text-sm text-[#133A2E]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Left Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Application Details */}
          <Card className="p-6 space-y-4">
            <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
              Application Details
            </h2>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5D6965]">
                Applicant Message
              </p>
              <p className="mt-1.5 whitespace-pre-line rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-4 text-sm leading-relaxed text-[#2E3834]">
                {application.application_message}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5D6965]">
                  Proposed Move-In Date
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[#1C2421]">
                  <Calendar className="h-4 w-4 text-[#236B62]" />
                  {application.proposed_move_in_date || 'Flexible / Not specified'}
                </p>
              </div>

              <div className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5D6965]">
                  Preferred Visit Availability
                </p>
                {application.preferred_visit_slots?.length > 0 ? (
                  <ul className="mt-1 space-y-0.5 text-xs text-[#2E3834]">
                    {application.preferred_visit_slots.map((pref, i) => (
                      <li key={i}>• {pref}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-xs text-[#525D59]">No specific windows noted</p>
                )}
              </div>
            </div>

            {application.review_notes && (
              <div className="rounded-xl border border-[#E6D5B4] bg-[#F6EFE1]/60 p-3.5 text-xs text-[#6B4B16]">
                <strong>Owner Review Note:</strong> {application.review_notes}
              </div>
            )}

            {application.decline_reason && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
                <strong>Decline Reason:</strong> {application.decline_reason}
              </div>
            )}

            {application.withdrawal_reason && (
              <div className="rounded-xl border border-[#DFDFD8] bg-[#F5F5F2] p-3.5 text-xs text-[#454E4B]">
                <strong>Withdrawal Note:</strong> {application.withdrawal_reason}
              </div>
            )}
          </Card>

          {/* Visit Scheduling Panel */}
          <Card className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-5 w-5 text-[#133A2E]" />
                <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
                  Property Visit Scheduling
                </h2>
              </div>
              <Badge tone="neutral">All times shown in IST (Asia/Kolkata)</Badge>
            </div>

            {/* Confirmed Visit Banner */}
            {application.status === 'visit_confirmed' && visitDetails.ist_label && (
              <div className="rounded-2xl border border-[#B7D4C7] bg-[#E7F0EC] p-5 space-y-3">
                <div className="flex items-center gap-2 text-[#133A2E]">
                  <CalendarCheck2 className="h-5 w-5" />
                  <p className="font-['Plus_Jakarta_Sans'] text-base font-bold">
                    Confirmed Visit Scheduled
                  </p>
                </div>
                <p className="text-sm font-semibold text-[#1C2421]">{visitDetails.ist_label}</p>
                {visitDetails.notes && (
                  <p className="text-xs text-[#3D4743]">
                    <strong>Visit Instructions:</strong> {visitDetails.notes}
                  </p>
                )}

                <div className="flex flex-wrap gap-2.5 pt-2">
                  {isOwner && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={busy}
                      onClick={() => setShowCompleteBox((v) => !v)}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Mark Visit Completed
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => setShowCancelBox((v) => !v)}
                  >
                    <CalendarX2 className="h-4 w-4" />
                    Cancel Confirmed Visit
                  </Button>
                </div>
              </div>
            )}

            {/* Completed Visit Banner */}
            {application.status === 'completed' && (
              <div className="rounded-2xl border border-[#B7D4C7] bg-[#E7F0EC] p-4 text-sm text-[#133A2E] space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" />
                  Property Visit Completed
                </p>
                {visitDetails.ist_label && (
                  <p className="text-xs">Scheduled slot: {visitDetails.ist_label}</p>
                )}
                {visitDetails.completion_notes && (
                  <p className="text-xs">Owner notes: {visitDetails.completion_notes}</p>
                )}
                <p className="text-[11px] text-[#3D4743] pt-1">
                  Completing a visit records the inspection milestone only and does not create a
                  lease agreement or payment obligation.
                </p>
              </div>
            )}

            {/* Cancelled Visit Banner */}
            {application.status === 'visit_cancelled' && (
              <div className="rounded-2xl border border-[#E6D5B4] bg-[#F6EFE1]/70 p-4 text-xs text-[#6B4B16] space-y-1">
                <p className="font-semibold flex items-center gap-1.5 text-sm">
                  <CalendarX2 className="h-4 w-4" />
                  Visit Cancelled ({visitDetails.cancelled_by_role || 'participant'})
                </p>
                {visitDetails.cancellation_reason && (
                  <p>Reason: {visitDetails.cancellation_reason}</p>
                )}
                <p className="pt-1">
                  {isOwner
                    ? 'Your application record remains active. You may propose new visit slots or decline.'
                    : 'Your application remains active while the owner decides whether to propose new visit slots.'}
                </p>
              </div>
            )}

            {/* Proposed Slots Selection (Tenant) or Preview (Owner) */}
            {application.status === 'visit_proposed' && proposedSlots.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-medium text-[#525D59]">
                  {isTenant
                    ? 'Select one of the owner’s proposed visit slots below to confirm your visit:'
                    : 'Awaiting tenant confirmation on the proposed visit slots below:'}
                </p>
                <div className="space-y-2.5">
                  {proposedSlots.map((slot) => (
                    <div
                      key={slot.slot_id}
                      className="flex flex-col gap-3 rounded-xl border border-[#DCE2DC] bg-[#FAF9F6] p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#1C2421]">{slot.ist_label}</p>
                        <p className="mt-0.5 text-xs text-[#525D59]">
                          Duration: {slot.duration_minutes} mins
                          {slot.notes ? ` • ${slot.notes}` : ''}
                        </p>
                      </div>

                      {isTenant && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            runAction(
                              () =>
                                confirmVisitSlot(application.application_id, {
                                  slot_id: slot.slot_id,
                                }),
                              'Property visit confirmed!',
                            )
                          }
                        >
                          <CalendarCheck2 className="h-4 w-4" />
                          Confirm This Slot
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
                {isOwner && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => setShowCancelBox((v) => !v)}
                  >
                    Revoke Proposed Slots
                  </Button>
                )}
              </div>
            )}

            {/* Complete Visit Confirmation Box (Owner) */}
            {isOwner && showCompleteBox && application.status === 'visit_confirmed' && (
              <div className="rounded-xl border border-[#C8DBD2] bg-[#FAF9F6] p-4 space-y-3">
                <label className="block text-xs font-semibold text-[#1C2421]">
                  Completion Notes (optional)
                </label>
                <textarea
                  rows={2}
                  value={completionNotes}
                  onChange={(e) => setCompletionNotes(e.target.value)}
                  placeholder="Optional feedback after the property walkthrough..."
                  className="w-full rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-sm focus:border-[#133A2E] focus:outline-none"
                />
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        () =>
                          completeVisit(application.application_id, {
                            completion_notes: completionNotes || null,
                          }),
                        'Visit marked as completed.',
                      )
                    }
                  >
                    Confirm Completion
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowCompleteBox(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}

            {/* Cancel Visit Confirmation Box (Tenant or Owner) */}
            {showCancelBox &&
              (application.status === 'visit_confirmed' ||
                (isOwner && application.status === 'visit_proposed')) && (
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 space-y-3">
                  <label className="block text-xs font-semibold text-rose-900">
                    Reason for Cancelling Visit (optional)
                  </label>
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="e.g. Schedule conflict, need a later weekend slot"
                    className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm focus:border-rose-400 focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          () =>
                            cancelVisit(application.application_id, {
                              reason: cancelReason || null,
                            }),
                          'Visit cancelled. Application record preserved.',
                        )
                      }
                    >
                      Confirm Cancellation
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowCancelBox(false)}
                    >
                      Keep Visit
                    </Button>
                  </div>
                </div>
              )}

            {/* Owner Propose Slots Toggle & Form */}
            {isOwner &&
              ['submitted', 'under_review', 'visit_proposed', 'visit_cancelled'].includes(
                application.status,
              ) && (
                <div className="border-t border-[#ECEFED] pt-4 space-y-3">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => setShowProposeForm((v) => !v)}
                  >
                    <CalendarClock className="h-4 w-4" />
                    {application.status === 'visit_proposed'
                      ? 'Replace Proposed Visit Slots'
                      : 'Propose Visit Slots'}
                  </Button>

                  {showProposeForm && (
                    <form
                      onSubmit={handleProposeSubmit}
                      className="rounded-xl border border-[#DCE2DC] bg-[#FAF9F6] p-4 space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-[#1C2421]">
                          Add 1 to 5 Future Visit Slots (Asia/Kolkata IST)
                        </p>
                        {slotDrafts.length < 5 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={handleAddSlotRow}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add Slot
                          </Button>
                        )}
                      </div>

                      <div className="space-y-3">
                        {slotDrafts.map((draft, idx) => (
                          <div
                            key={idx}
                            className="grid gap-2.5 rounded-lg border border-[#E4E7E3] bg-white p-3 sm:grid-cols-12 items-end"
                          >
                            <div className="sm:col-span-3">
                              <label className="block text-[11px] font-medium text-[#525D59] mb-1">
                                Date
                              </label>
                              <input
                                type="date"
                                min={getDefaultSlotDate()}
                                value={draft.date}
                                onChange={(e) =>
                                  handleSlotDraftChange(idx, 'date', e.target.value)
                                }
                                className="w-full rounded-lg border border-[#D4DDD8] px-2.5 py-1.5 text-xs"
                                required
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-medium text-[#525D59] mb-1">
                                Start (IST)
                              </label>
                              <input
                                type="time"
                                value={draft.startTime}
                                onChange={(e) =>
                                  handleSlotDraftChange(idx, 'startTime', e.target.value)
                                }
                                className="w-full rounded-lg border border-[#D4DDD8] px-2 py-1.5 text-xs"
                                required
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-medium text-[#525D59] mb-1">
                                End (IST)
                              </label>
                              <input
                                type="time"
                                value={draft.endTime}
                                onChange={(e) =>
                                  handleSlotDraftChange(idx, 'endTime', e.target.value)
                                }
                                className="w-full rounded-lg border border-[#D4DDD8] px-2 py-1.5 text-xs"
                                required
                              />
                            </div>
                            <div className="sm:col-span-4">
                              <label className="block text-[11px] font-medium text-[#525D59] mb-1">
                                Note (optional)
                              </label>
                              <input
                                type="text"
                                maxLength={150}
                                value={draft.notes}
                                onChange={(e) =>
                                  handleSlotDraftChange(idx, 'notes', e.target.value)
                                }
                                placeholder="e.g. Ring flat 402"
                                className="w-full rounded-lg border border-[#D4DDD8] px-2.5 py-1.5 text-xs"
                              />
                            </div>
                            <div className="sm:col-span-1 flex justify-end">
                              {slotDrafts.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSlotRow(idx)}
                                  className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                                  aria-label="Remove slot"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex gap-2">
                        <Button type="submit" variant="primary" size="sm" disabled={busy}>
                          Send Visit Slots
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setShowProposeForm(false)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              )}

            {application.status === 'submitted' && isTenant && (
              <p className="text-xs text-[#525D59]">
                Your application has been sent to the owner. Once reviewed, the owner can propose
                visit slots here.
              </p>
            )}
          </Card>

          {/* Application Lifecycle Timeline */}
          <Card className="p-6">
            <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
              Application Lifecycle History
            </h2>
            <ol className="mt-4 space-y-3 border-l-2 border-[#DCE2DC] pl-4">
              {(application.history || []).map((entry) => (
                <li key={entry.event_id} className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#133A2E]" />
                  <p className="text-sm font-medium text-[#1C2421]">{entry.summary}</p>
                  <p className="mt-0.5 text-xs text-[#6B7773] capitalize">
                    Actor: {entry.actor_role} • {formatISTDateTime(entry.timestamp)} IST
                  </p>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        {/* Right Column: Participant Info & Actions */}
        <div className="space-y-6">
          {/* Property Preview Thumbnail */}
          <Card className="overflow-hidden">
            <img
              src={coverUrl}
              alt={prop.title}
              className="h-44 w-full object-cover"
              onError={(e) => {
                e.currentTarget.src = '/properties/prop-1.svg';
              }}
            />
            <div className="p-5 space-y-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5D6965]">
                  Property &amp; Owner Trust
                </p>
                <p className="mt-1 text-sm font-semibold text-[#1C2421]">
                  Owner: {prop.owner_display_name}
                </p>
              </div>
              <div className="space-y-2">
                <div>
                  <p className="text-[11px] text-[#525D59] mb-1">Owner Identity:</p>
                  <TrustBadge status={prop.owner_verification_status} />
                </div>
                <div>
                  <p className="text-[11px] text-[#525D59] mb-1">Property Verification:</p>
                  <TrustBadge status={prop.property_verification_status} />
                </div>
              </div>
            </div>
          </Card>

          {/* Applicant Safe Trust Card (Privacy Protected) */}
          <Card className="p-5 bg-[#FAF9F6] space-y-3">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[#133A2E]" />
              <h3 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
                Applicant Profile
              </h3>
            </div>
            <p className="text-sm font-semibold text-[#1C2421]">{applicant.full_name}</p>
            <div>
              <p className="text-[11px] text-[#525D59] mb-1">Tenant Onboarding Status</p>
              <TrustBadge status={applicant.verification_status} showScopeNote />
            </div>
            <p className="text-[11px] text-[#6B7773] flex items-start gap-1.5 pt-1">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#236B62] mt-0.5" />
              Private identity documents, Aadhaar numbers, phone numbers, and verification notes are
              kept strictly isolated.
            </p>
          </Card>

          {/* Owner Review & Decision Controls */}
          {isOwner && application.is_active && (
            <Card className="p-5 space-y-4">
              <h3 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
                Owner Application Actions
              </h3>

              {application.status === 'submitted' && (
                <div className="space-y-2.5">
                  <textarea
                    rows={2}
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    placeholder="Optional note when moving to review..."
                    className="w-full rounded-lg border border-[#D4DDD8] px-3 py-2 text-xs focus:border-[#133A2E] focus:outline-none"
                  />
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    className="w-full"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        () =>
                          markApplicationUnderReview(application.application_id, {
                            review_notes: reviewNotes || null,
                          }),
                        'Application moved to Under Review.',
                      )
                    }
                  >
                    <Clock className="h-4 w-4" />
                    Mark Under Review
                  </Button>
                </div>
              )}

              {['submitted', 'under_review', 'visit_proposed', 'visit_cancelled'].includes(
                application.status,
              ) && (
                <div className="border-t border-[#ECEFED] pt-3 space-y-2.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="w-full text-rose-700 hover:bg-rose-50"
                    disabled={busy}
                    onClick={() => setShowDeclineBox((v) => !v)}
                  >
                    <XCircle className="h-4 w-4" />
                    Decline Application
                  </Button>

                  {showDeclineBox && (
                    <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3">
                      <textarea
                        rows={2}
                        value={declineReason}
                        onChange={(e) => setDeclineReason(e.target.value)}
                        placeholder="Optional reason for the applicant..."
                        className="w-full rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        className="w-full"
                        disabled={busy}
                        onClick={() =>
                          runAction(
                            () =>
                              declineApplication(application.application_id, {
                                reason: declineReason || null,
                              }),
                            'Application declined.',
                          )
                        }
                      >
                        Confirm Decline
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {application.status === 'visit_confirmed' && (
                <p className="text-xs text-[#525D59] flex items-start gap-1.5">
                  <Info className="h-3.5 w-3.5 shrink-0 text-[#236B62] mt-0.5" />
                  To decline an application with a confirmed visit, cancel the scheduled visit first.
                </p>
              )}
            </Card>
          )}

          {/* Tenant Withdraw Controls */}
          {isTenant && application.is_active && (
            <Card className="p-5 space-y-3">
              <h3 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
                Manage Application
              </h3>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full text-rose-700 hover:bg-rose-50"
                disabled={busy}
                onClick={() => setShowWithdrawBox((v) => !v)}
              >
                <Ban className="h-4 w-4" />
                Withdraw Application
              </Button>

              {showWithdrawBox && (
                <div className="space-y-2 rounded-xl border border-[#DFDFD8] bg-[#FAF9F6] p-3">
                  <input
                    type="text"
                    value={withdrawReason}
                    onChange={(e) => setWithdrawReason(e.target.value)}
                    placeholder="Optional reason (e.g. found another home)"
                    className="w-full rounded-lg border border-[#D4DDD8] bg-white px-2.5 py-1.5 text-xs"
                  />
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    className="w-full"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        () =>
                          withdrawApplication(application.application_id, {
                            reason: withdrawReason || null,
                          }),
                        'Application withdrawn.',
                      )
                    }
                  >
                    Confirm Withdrawal
                  </Button>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

