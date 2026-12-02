import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  CheckCheck,
  ChevronUp,
  FileText,
  Flag,
  Send,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { resolveBackendAssetUrl } from '../services/api';
import { ApplicationStatusBadge, formatISTDateTime } from './ApplicationStatusBadge';
import { ReportIssueModal } from './ReportIssueModal';
import { TrustBadge } from './TrustBadge';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';

export function ConversationChatPane({
  conversation,
  currentUserId,
  currentUserRole,
  messages,
  loadingMessages,
  loadingOlder,
  hasMoreOlder,
  wsStatus,
  counterpartTyping,
  error,
  onLoadOlder,
  onSendMessage,
  onTypingChange,
  onBackMobile,
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [localError, setLocalError] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const messagesEndRef = useRef(null);
  const typingStopTimerRef = useRef(null);
  const isTypingRef = useRef(false);
  const prevLenRef = useRef(0);

  useEffect(() => {
    setDraft('');
    setLocalError('');
    prevLenRef.current = 0;
  }, [conversation?.conversation_id]);

  useEffect(() => {
    if (messages.length > prevLenRef.current && prevLenRef.current !== 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else if (prevLenRef.current === 0 && messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
    }
    prevLenRef.current = messages.length;
  }, [messages.length]);

  useEffect(() => {
    return () => {
      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
      }
    };
  }, []);

  if (!conversation) {
    return (
      <div className="flex h-full min-h-[460px] flex-col items-center justify-center rounded-2xl border border-[#E4E7E3] bg-[#FAF9F6] p-8 text-center">
        <Building2 className="h-10 w-10 text-[#93A39C]" />
        <h2 className="mt-3 font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
          Select a Conversation
        </h2>
        <p className="mt-1 max-w-sm text-sm text-[#525D59]">
          Choose a thread from the left to view persistent messages and chat directly in real time.
        </p>
      </div>
    );
  }

  const counterpart = conversation.counterpart;
  const prop = conversation.property_context;
  const isOwner = currentUserRole === 'owner';
  const coverUrl = prop.primary_image_url
    ? resolveBackendAssetUrl(prop.primary_image_url)
    : '/properties/prop-1.svg';

  const emitStopTyping = () => {
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange?.(false);
    }
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
  };

  const handleDraftChange = (e) => {
    const val = e.target.value;
    setDraft(val);
    if (val.trim()) {
      if (!isTypingRef.current) {
        isTypingRef.current = true;
        onTypingChange?.(true);
      }
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = setTimeout(() => {
        emitStopTyping();
      }, 2000);
    } else {
      emitStopTyping();
    }
  };

  const submitMessage = async () => {
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    if (trimmed.length > 2000) {
      setLocalError('Message cannot exceed 2000 characters.');
      return;
    }
    setLocalError('');
    setSending(true);
    emitStopTyping();
    try {
      await onSendMessage(trimmed);
      setDraft('');
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
    } catch (err) {
      setLocalError(err.message || 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitMessage();
    }
  };

  return (
    <div className="flex h-[640px] flex-col overflow-hidden rounded-2xl border border-[#DCE2DC] bg-white shadow-sm">
      {/* Header */}
      <div className="border-b border-[#ECEFED] bg-[#FAF9F6] px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackMobile}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D4DDD8] bg-white text-[#1C2421] md:hidden cursor-pointer"
              aria-label="Back to conversations"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <img
              src={coverUrl}
              alt={prop.title}
              className="h-10 w-10 shrink-0 rounded-lg object-cover border border-[#DCE2DC]"
              onError={(e) => {
                e.currentTarget.src = '/properties/prop-1.svg';
              }}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-['Plus_Jakarta_Sans'] text-base font-bold text-[#1C2421] truncate">
                  {counterpart.full_name}
                </h2>
                <TrustBadge status={counterpart.verification_status} />
                {conversation.counterpart_online && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E5C54]">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    Online
                  </span>
                )}
              </div>
              <p className="text-xs text-[#525D59] truncate">
                {prop.title} • {prop.locality}, {prop.city}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {conversation.application_status && (
              <ApplicationStatusBadge status={conversation.application_status} />
            )}
            <Badge
              tone={wsStatus === 'connected' ? 'emerald' : wsStatus === 'reconnecting' ? 'gold' : 'neutral'}
            >
              {wsStatus === 'connected' ? (
                <>
                  <Wifi className="h-3 w-3" />
                  Live
                </>
              ) : (
                <>
                  <WifiOff className="h-3 w-3" />
                  {wsStatus === 'reconnecting' ? 'Reconnecting...' : 'Offline Sync'}
                </>
              )}
            </Badge>
          </div>
        </div>

        {/* Context Action Strip */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#525D59]">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-[#236B62]" />
            Private contact details and verification files stay hidden inside RentTrust.
          </span>
          <div className="flex items-center gap-3">
            {conversation.application_id && (
              <Link
                to={
                  isOwner
                    ? `/owner/applications/${conversation.application_id}`
                    : `/tenant/applications/${conversation.application_id}`
                }
                className="inline-flex items-center gap-1 font-semibold text-[#133A2E] hover:underline"
              >
                <FileText className="h-3 w-3" />
                View Application
              </Link>
            )}
            <Link
              to={
                isOwner
                  ? `/owner/properties/${prop.property_id}/edit`
                  : `/properties/${prop.property_id}`
              }
              className="inline-flex items-center gap-1 font-semibold text-[#236B62] hover:underline"
            >
              <Building2 className="h-3 w-3" />
              Property
            </Link>
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="inline-flex items-center gap-1 font-medium text-[#6B7773] hover:text-rose-700 cursor-pointer"
            >
              <Flag className="h-3 w-3" />
              Report
            </button>
          </div>
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-[#FFFFFF]">
        {hasMoreOlder && (
          <div className="flex justify-center pb-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={loadingOlder}
              onClick={onLoadOlder}
            >
              <ChevronUp className="h-3.5 w-3.5" />
              {loadingOlder ? 'Loading older...' : 'Load Older Messages'}
            </Button>
          </div>
        )}

        {loadingMessages ? (
          <p className="py-12 text-center text-sm text-[#525D59]">Loading message history...</p>
        ) : messages.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-[#1C2421]">No messages yet</p>
            <p className="mt-1 text-xs text-[#525D59]">
              Start the conversation about {prop.title}. Messages are saved safely for both parties.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.sender_id === currentUserId;
            return (
              <div
                key={msg.message_id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                    isMine
                      ? 'bg-[#133A2E] text-white rounded-br-sm'
                      : 'border border-[#E4E7E3] bg-[#FAF9F6] text-[#1C2421] rounded-bl-sm'
                  }`}
                >
                  {msg.content}
                </div>
                <div className="mt-1 flex items-center gap-1 text-[10px] text-[#7A8682] px-1">
                  <span>{formatISTDateTime(msg.created_at)} IST</span>
                  {isMine && (
                    <span className="inline-flex items-center" title={msg.delivery_status}>
                      {msg.delivery_status === 'read' ? (
                        <CheckCheck className="h-3.5 w-3.5 text-[#236B62]" />
                      ) : msg.delivery_status === 'delivered' ? (
                        <CheckCheck className="h-3.5 w-3.5 text-[#93A39C]" />
                      ) : (
                        <Check className="h-3 w-3 text-[#93A39C]" />
                      )}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}

        {counterpartTyping && (
          <div className="flex items-start">
            <span className="rounded-xl border border-[#E4E7E3] bg-[#FAF9F6] px-3 py-1.5 text-xs italic text-[#525D59]">
              {counterpart.full_name} is typing...
            </span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Error Strip */}
      {(error || localError) && (
        <div
          role="alert"
          className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-800 flex items-center gap-1.5"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{localError || error}</span>
        </div>
      )}

      {/* Composer */}
      <div className="border-t border-[#ECEFED] bg-[#FAF9F6] p-3.5">
        <div className="flex items-end gap-2.5">
          <textarea
            rows={2}
            maxLength={2000}
            value={draft}
            onChange={handleDraftChange}
            onKeyDown={handleKeyDown}
            placeholder="Write a message... (Enter to send, Shift+Enter for new line)"
            className="flex-1 resize-none rounded-xl border border-[#D4DDD8] bg-white px-3.5 py-2.5 text-sm text-[#1C2421] focus:border-[#133A2E] focus:outline-none"
          />
          <Button
            type="button"
            variant="primary"
            disabled={!draft.trim() || sending}
            onClick={submitMessage}
            className="h-11 px-4"
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">{sending ? 'Sending...' : 'Send'}</span>
          </Button>
        </div>
      </div>

      <ReportIssueModal
        open={reportOpen}
        targetType="conversation"
        targetId={conversation.conversation_id}
        targetLabel={`Conversation with ${counterpart.full_name} (${prop.title})`}
        defaultCategory="messaging_abuse"
        onClose={() => setReportOpen(false)}
      />
    </div>
  );
}

