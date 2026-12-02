import React from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../ui/Card';

export function AdminStatCard({ label, value, loading = false, toneClass = 'text-[#133A2E]', to }) {
  const inner = (
    <Card className="p-4 hover:border-[#C8DBD2] transition-colors h-full">
      <p className="text-xs font-medium text-[#5D6965]">{label}</p>
      {loading ? (
        <div className="mt-2 h-7 w-14 animate-pulse rounded bg-[#E8ECE9]" />
      ) : (
        <p className={`mt-1 font-['Plus_Jakarta_Sans'] text-2xl font-bold ${toneClass}`}>
          {value ?? 0}
        </p>
      )}
    </Card>
  );

  return to ? <Link to={to}>{inner}</Link> : inner;
}

