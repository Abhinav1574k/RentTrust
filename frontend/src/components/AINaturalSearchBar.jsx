import React, { useState } from 'react';
import { AlertCircle, HelpCircle, Sparkles, X } from 'lucide-react';
import { aiSearchProperties } from '../services/api';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';

const EXAMPLE_QUERIES = [
  'Find a furnished 2BHK in Indore under ₹15,000',
  'Semi-furnished apartment with Covered Parking',
  'Properties between ₹10,000 and ₹30,000 with 2 bedrooms',
];

function formatExtractedFilterBadges(filters) {
  if (!filters) return [];
  const badges = [];
  if (filters.city) badges.push(`City: ${filters.city}`);
  if (filters.locality) badges.push(`Locality: ${filters.locality}`);
  if (filters.property_type) badges.push(`Type: ${filters.property_type.replace(/_/g, ' ')}`);
  if (filters.bedrooms !== null && filters.bedrooms !== undefined) {
    badges.push(`${filters.bedrooms} BHK`);
  }
  if (filters.min_rent !== null && filters.min_rent !== undefined) {
    badges.push(`Min ₹${Number(filters.min_rent).toLocaleString('en-IN')}`);
  }
  if (filters.max_rent !== null && filters.max_rent !== undefined) {
    badges.push(`Max ₹${Number(filters.max_rent).toLocaleString('en-IN')}`);
  }
  if (filters.furnishing_status) {
    badges.push(filters.furnishing_status.replace(/_/g, ' '));
  }
  if (filters.available_immediately) {
    badges.push('Immediate Move-in');
  }
  if (Array.isArray(filters.amenities)) {
    filters.amenities.forEach((a) => badges.push(a));
  }
  if (filters.q) {
    badges.push(`Keyword: ${filters.q}`);
  }
  return badges;
}

export function AINaturalSearchBar({ sortBy = 'newest', onAISearchApplied, onClearAI }) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [aiResponse, setAiResponse] = useState(null);

  const runSearch = async (textToRun) => {
    const trimmed = textToRun.trim();
    if (trimmed.length < 2) {
      setError('Enter at least 2 characters describing the home you are looking for.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const data = await aiSearchProperties({
        query: trimmed,
        sort_by: sortBy,
        page: 1,
        page_size: 9,
      });
      setAiResponse(data);
      if (data.ai_available && !data.needs_clarification && data.results) {
        onAISearchApplied?.(data);
      }
    } catch (err) {
      setError(err.message || 'AI search request failed. Please use manual filters below.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearch(query);
  };

  const handleExampleClick = (example) => {
    setQuery(example);
    runSearch(example);
  };

  const handleReset = () => {
    setQuery('');
    setError('');
    setAiResponse(null);
    onClearAI?.();
  };

  const extractedBadges = formatExtractedFilterBadges(aiResponse?.extracted_filters);

  return (
    <Card className="border-[#C8DBD2] bg-gradient-to-br from-[#FAF9F6] to-[#F1F6F3] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#133A2E] text-[#E6D5B4]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <p className="font-['Plus_Jakarta_Sans'] text-sm font-bold text-[#1C2421]">
              AI Natural Language Search
            </p>
            <p className="text-[11px] text-[#525D59]">
              Describe what you need — Gemini extracts verified RentTrust search filters automatically.
            </p>
          </div>
        </div>
        <Badge tone="teal">Powered by Gemini AI</Badge>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 sm:flex-row">
        <input
          type="text"
          maxLength={300}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder='e.g. "Find a furnished 2BHK in Indore under ₹15,000"'
          aria-label="Natural language property search"
          className="flex-1 rounded-xl border border-[#C8DBD2] bg-white px-4 py-2.5 text-sm text-[#1C2421] placeholder:text-[#7A8682] focus:border-[#133A2E] focus:outline-none"
        />
        <div className="flex gap-2">
          <Button type="submit" variant="primary" disabled={loading || !query.trim()}>
            <Sparkles className="h-4 w-4" />
            {loading ? 'Understanding...' : 'AI Search'}
          </Button>
          {aiResponse && (
            <Button type="button" variant="secondary" onClick={handleReset} title="Reset AI Search">
              <X className="h-4 w-4" />
              Reset
            </Button>
          )}
        </div>
      </form>

      {/* Suggested Example Queries */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-[#5D6965]">Try:</span>
        {EXAMPLE_QUERIES.map((example) => (
          <button
            key={example}
            type="button"
            disabled={loading}
            onClick={() => handleExampleClick(example)}
            className="rounded-full border border-[#D4DDD8] bg-white px-2.5 py-1 text-[11px] text-[#2E3834] hover:border-[#133A2E] hover:bg-[#E7F0EC] transition-colors cursor-pointer"
          >
            {example}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {aiResponse && !aiResponse.ai_available && (
        <div
          role="status"
          className="mt-3 flex items-start gap-2 rounded-xl border border-[#E6D5B4] bg-[#F6EFE1] p-3 text-xs text-[#755117]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">AI Filter Extraction Unavailable</p>
            <p className="mt-0.5">
              {aiResponse.fallback_reason ||
                'Gemini AI is currently unavailable. Please use the standard search bar and filter sidebar below.'}
            </p>
          </div>
        </div>
      )}

      {aiResponse && aiResponse.ai_available && aiResponse.needs_clarification && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#C8DBD2] bg-white p-3 text-xs text-[#1C2421]">
          <HelpCircle className="h-4 w-4 shrink-0 text-[#236B62] mt-0.5" />
          <div>
            <p className="font-semibold text-[#133A2E]">Need a little more detail</p>
            <p className="mt-0.5 text-[#525D59]">{aiResponse.clarification_question}</p>
          </div>
        </div>
      )}

      {aiResponse && aiResponse.ai_available && !aiResponse.needs_clarification && (
        <div className="mt-3 space-y-2 border-t border-[#DCE5DF] pt-3">
          {aiResponse.summary && (
            <p className="text-xs font-medium text-[#133A2E]">{aiResponse.summary}</p>
          )}
          {extractedBadges.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[#525D59]">Applied Criteria:</span>
              {extractedBadges.map((label) => (
                <Badge key={label} tone="emerald" className="text-[11px] py-0.5 capitalize">
                  {label}
                </Badge>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

