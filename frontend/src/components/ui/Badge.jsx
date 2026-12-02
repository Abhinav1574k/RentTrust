import React from 'react';

const TONES = {
  emerald: 'bg-[#E7F0EC] text-[#133A2E] border-[#C8DBD2]',
  gold: 'bg-[#F6EFE1] text-[#8A611E] border-[#E6D5B4]',
  teal: 'bg-[#E6F1F0] text-[#1E5C54] border-[#C5DFDC]',
  neutral: 'bg-[#EFEFEA] text-[#454E4B] border-[#DFDFD8]',
};

export function Badge({ children, tone = 'emerald', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium tracking-tight ${TONES[tone] || TONES.emerald} ${className}`}
    >
      {children}
    </span>
  );
}

