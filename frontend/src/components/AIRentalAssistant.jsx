import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  MapPin,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { aiAssistantChat } from '../services/api';
import { TrustBadge } from './TrustBadge';
import { Button } from './ui/Button';

const STARTER_QUESTIONS = [
  'How does RentTrust verification work?',
  'How do rental applications and visit scheduling work?',
  'When can I message a property owner directly?',
  'Show me available 2BHK apartments',
];

function buildExploreUrlFromFilters(filters) {
  if (!filters) return '/properties';
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.city) params.set('city', filters.city);
  if (filters.locality) params.set('locality', filters.locality);
  if (filters.property_type) params.set('property_type', filters.property_type);
  if (filters.min_rent !== null && filters.min_rent !== undefined) {
    params.set('min_rent', String(filters.min_rent));
  }
  if (filters.max_rent !== null && filters.max_rent !== undefined) {
    params.set('max_rent', String(filters.max_rent));
  }
  if (filters.bedrooms !== null && filters.bedrooms !== undefined) {
    params.set('bedrooms', String(filters.bedrooms));
  }
  if (filters.furnishing_status) params.set('furnishing_status', filters.furnishing_status);
  if (filters.available_immediately) params.set('available_immediately', 'true');
  if (Array.isArray(filters.amenities)) {
    filters.amenities.forEach((a) => params.append('amenities', a));
  }
  const qs = params.toString();
  return `/properties${qs ? `?${qs}` : ''}`;
}

export function AIRentalAssistant() {
  const { user, isAuthenticated } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastFailedText, setLastFailedText] = useState('');
  const scrollEndRef = useRef(null);

  const canUseAssistant = isAuthenticated && (user?.role === 'tenant' || user?.role === 'owner');

  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages.length, loading]);

  const sendQuestion = async (textToSend) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading || !canUseAssistant) return;

    setError('');
    setLastFailedText('');

    const historyPayload = messages.slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await aiAssistantChat({
        message: trimmed,
        history: historyPayload,
      });
      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        aiAvailable: res.ai_available,
        fallbackReason: res.fallback_reason,
        properties: res.properties || [],
        suggestedFilters: res.suggested_filters || null,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(err.message || 'Unable to reach the RentTrust AI Assistant right now.');
      setLastFailedText(trimmed);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendQuestion(input);
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {isOpen && (
        <div
          role="dialog"
          aria-label="RentTrust AI Rental Assistant"
          className="mb-3 flex h-[540px] max-h-[82vh] w-[calc(100vw-2rem)] sm:w-[410px] flex-col overflow-hidden rounded-2xl border border-[#C8DBD2] bg-white shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#E3E7E3] bg-[#133A2E] px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-[#E6D5B4]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-['Plus_Jakarta_Sans'] text-sm font-bold leading-tight">
                  RentTrust AI Assistant
                </h2>
                <p className="text-[11px] text-[#C9D6D0]">
                  Guided platform &amp; property search help
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setError('');
                  }}
                  title="Reset conversation"
                  className="rounded-lg p-1.5 text-[#C9D6D0] hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close AI Assistant"
                className="rounded-lg p-1.5 text-[#C9D6D0] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Advisory Boundary Banner */}
          <div className="border-b border-[#ECEFED] bg-[#FAF9F6] px-4 py-2 text-[11px] text-[#525D59] flex items-start gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#236B62] mt-0.5" />
            <span>
              AI guidance is advisory. Listing availability and verification badges always come
              from verified RentTrust database records.
            </span>
          </div>

          {!canUseAssistant ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center bg-[#FAF9F6]">
              <Sparkles className="h-8 w-8 text-[#133A2E]" />
              <h3 className="mt-3 font-['Plus_Jakarta_Sans'] text-base font-bold text-[#1C2421]">
                Sign In to Chat with RentTrust AI
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#525D59]">
                {!isAuthenticated
                  ? 'Sign in with a Tenant or Property Owner account to ask follow-up questions about applications, verification, visits, or live listings.'
                  : `You are signed in as ${user?.role}. The AI Rental Assistant is scoped for Tenant and Owner workflows.`}
              </p>
              {!isAuthenticated && (
                <div className="mt-4 flex gap-2.5">
                  <Link to="/login" onClick={() => setIsOpen(false)}>
                    <Button variant="primary" size="sm">
                      Sign In
                    </Button>
                  </Link>
                  <Link to="/properties" onClick={() => setIsOpen(false)}>
                    <Button variant="secondary" size="sm">
                      Explore Listings
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Messages Body */}
              <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5 bg-white">
                {messages.length === 0 && (
                  <div className="space-y-3">
                    <div className="rounded-2xl rounded-bl-sm border border-[#E4E7E3] bg-[#FAF9F6] p-3.5 text-xs leading-relaxed text-[#2E3834]">
                      Hi {user?.full_name}! I can explain how RentTrust verification, applications,
                      visit scheduling, and messaging work—or summarize real published properties
                      matching what you need.
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold text-[#5D6965]">
                        Suggested questions:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {STARTER_QUESTIONS.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => sendQuestion(q)}
                            className="rounded-xl border border-[#D4DDD8] bg-[#FAF9F6] px-2.5 py-1.5 text-left text-[11px] text-[#1C2421] hover:border-[#133A2E] hover:bg-[#E7F0EC] transition-colors cursor-pointer"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words ${
                        msg.role === 'user'
                          ? 'bg-[#133A2E] text-white rounded-br-sm'
                          : 'border border-[#E4E7E3] bg-[#FAF9F6] text-[#1C2421] rounded-bl-sm'
                      }`}
                    >
                      {msg.content}
                    </div>

                    {msg.role === 'assistant' && msg.fallbackReason && (
                      <p className="mt-1 text-[10px] text-[#8A611E] px-1">
                        {msg.fallbackReason}
                      </p>
                    )}

                    {/* Grounded Published Property References */}
                    {msg.role === 'assistant' && msg.properties?.length > 0 && (
                      <div className="mt-2 w-full max-w-[92%] space-y-2">
                        {msg.properties.map((prop) => (
                          <Link
                            key={prop.property_id}
                            to={prop.detail_path}
                            onClick={() => setIsOpen(false)}
                            className="block rounded-xl border border-[#DCE2DC] bg-white p-2.5 hover:border-[#133A2E] transition-colors"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-[#133A2E] line-clamp-1">
                                {prop.title}
                              </p>
                              <span className="shrink-0 text-xs font-bold text-[#1C2421]">
                                ₹{Number(prop.rent_amount).toLocaleString('en-IN')}/mo
                              </span>
                            </div>
                            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#525D59]">
                              <MapPin className="h-3 w-3 text-[#236B62]" />
                              {prop.locality}, {prop.city} • {prop.bedrooms} BHK
                            </p>
                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              <TrustBadge status={prop.property_verification_status} />
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#236B62]">
                                View <ArrowRight className="h-3 w-3" />
                              </span>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}

                    {/* Search Shortcut if filters extracted */}
                    {msg.role === 'assistant' && msg.suggestedFilters && (
                      <Link
                        to={buildExploreUrlFromFilters(msg.suggestedFilters)}
                        onClick={() => setIsOpen(false)}
                        className="mt-1.5 inline-flex items-center gap-1 rounded-lg border border-[#C8DBD2] bg-[#E7F0EC] px-2.5 py-1 text-[11px] font-semibold text-[#133A2E] hover:bg-[#D7E6DF]"
                      >
                        <Building2 className="h-3 w-3" />
                        Open Matching Search in Explore
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                ))}

                {loading && (
                  <div className="flex items-start">
                    <span className="rounded-xl border border-[#E4E7E3] bg-[#FAF9F6] px-3 py-2 text-xs text-[#525D59]">
                      Thinking...
                    </span>
                  </div>
                )}

                <div ref={scrollEndRef} />
              </div>

              {/* Error & Retry Strip */}
              {error && (
                <div
                  role="alert"
                  className="border-t border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800 flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {error}
                  </span>
                  {lastFailedText && (
                    <button
                      type="button"
                      onClick={() => sendQuestion(lastFailedText)}
                      className="font-semibold underline shrink-0 cursor-pointer"
                    >
                      Retry
                    </button>
                  )}
                </div>
              )}

              {/* Input Bar */}
              <form
                onSubmit={handleSubmit}
                className="border-t border-[#ECEFED] bg-[#FAF9F6] p-3 flex items-center gap-2"
              >
                <input
                  type="text"
                  maxLength={1000}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask about RentTrust or search listings..."
                  className="flex-1 rounded-xl border border-[#D4DDD8] bg-white px-3 py-2 text-xs text-[#1C2421] focus:border-[#133A2E] focus:outline-none"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!input.trim() || loading}
                  aria-label="Send question"
                >
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </form>
            </>
          )}
        </div>
      )}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="inline-flex items-center gap-2 rounded-full bg-[#133A2E] px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-[#0C2920] transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#133A2E] cursor-pointer"
        aria-expanded={isOpen}
      >
        <Sparkles className="h-4 w-4 text-[#E6D5B4]" />
        <span>{isOpen ? 'Close Assistant' : 'RentTrust AI'}</span>
      </button>
    </div>
  );
}

