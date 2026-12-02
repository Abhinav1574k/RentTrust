import React from 'react';

export function Card({ children, className = '' }) {
  return (
    <div
      className={`rounded-2xl border border-[#E4E7E3] bg-white shadow-[0_2px_12px_-4px_rgba(19,58,46,0.06)] ${className}`}
    >
      {children}
    </div>
  );
}

