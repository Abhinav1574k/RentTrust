import React from 'react';

export function SectionHeader({ eyebrow, title, description, align = 'left', className = '' }) {
  const alignment = align === 'center' ? 'mx-auto text-center max-w-2xl' : 'max-w-2xl';

  return (
    <div className={`${alignment} ${className}`}>
      {eyebrow && (
        <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#236B62]">
          {eyebrow}
        </p>
      )}
      <h2 className="text-2xl font-bold tracking-tight text-[#1C2421] sm:text-3xl lg:text-[2.15rem] lg:leading-[1.2]">
        {title}
      </h2>
      {description && (
        <p className="mt-3 text-base leading-relaxed text-[#525D59]">{description}</p>
      )}
    </div>
  );
}

