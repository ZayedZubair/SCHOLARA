import React, { useState } from 'react';
import { GraduationCap } from 'lucide-react';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  loading?: 'eager' | 'lazy';
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  loading = 'lazy',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#191D25] via-[#222833] to-[#101216] text-[#A5AAB4] ${className}`}
        role="img"
        aria-label={alt}
      >
        <GraduationCap className="h-9 w-9 text-[#A7E8D2]/60 mb-2" strokeWidth={1.5} />
        <span className="text-xs tracking-wide px-4 text-center">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
