import React from 'react';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md';
  onClick?: () => void;
}

export const Logo: React.FC<LogoProps> = ({ className = '', size = 'md', onClick }) => {
  const iconSize = size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const textSize = size === 'sm' ? 'text-[15px]' : 'text-[17px]';

  const content = (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none ${className}`}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        className={`${iconSize} shrink-0`}
        aria-hidden="true"
      >
        <rect width="64" height="64" rx="14" fill="#191D25" />
        <rect x="1.5" y="1.5" width="61" height="61" rx="12.5" stroke="#303640" strokeWidth="2.5" />
        <path d="M32 10L41 19L32 25L23 19L32 10Z" fill="#A7E8D2" />
        <path
          d="M12 26C19 25 26 27 32 32V49C26 44 19 42 12 43V26Z"
          stroke="#F5F5F5"
          strokeWidth="2.8"
          strokeLinejoin="round"
          fill="#101216"
        />
        <path
          d="M52 26C45 25 38 27 32 32V49C38 44 45 42 52 43V26Z"
          stroke="#A7E8D2"
          strokeWidth="2.8"
          strokeLinejoin="round"
          fill="#101216"
        />
        <path d="M32 32V49" stroke="#A7E8D2" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      <span className={`font-display font-extrabold tracking-[0.06em] text-[#F5F5F5] ${textSize}`}>
        SCHOL<span className="text-[#A7E8D2]">ARA</span>
      </span>
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A7E8D2]/70 rounded-lg cursor-pointer"
        aria-label="SCHOLARA Home"
      >
        {content}
      </button>
    );
  }

  return content;
};
