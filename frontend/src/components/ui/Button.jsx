import React from 'react';

const VARIANTS = {
  primary:
    'bg-[#133A2E] text-white hover:bg-[#0C2920] shadow-sm focus-visible:ring-[#133A2E]',
  secondary:
    'bg-[#FAF9F6] text-[#133A2E] border border-[#D4DDD8] hover:bg-[#EEF2EF] focus-visible:ring-[#133A2E]',
  accent:
    'bg-[#B88635] text-white hover:bg-[#9E7129] shadow-sm focus-visible:ring-[#B88635]',
  ghost:
    'bg-transparent text-[#1C2421] hover:bg-[#EAECE9] focus-visible:ring-[#133A2E]',
};

const SIZES = {
  sm: 'px-3.5 py-2 text-sm',
  md: 'px-5 py-2.5 text-sm',
  lg: 'px-6 py-3 text-base',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

