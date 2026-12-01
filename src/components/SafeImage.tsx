import React, { useEffect, useState } from 'react';
import { User } from 'lucide-react';
import { resolveRealPhoto } from '../assets/realPhotos';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

const AVATAR_TONES = [
  'bg-[#F7EAE1] text-[#B84D24]',
  'bg-[#E8F2E9] text-[#2A6F2E]',
  'bg-[#F4ECDF] text-[#946B34]',
  'bg-[#EAEFF5] text-[#355A7D]',
  'bg-[#F2E9F2] text-[#724472]',
];

function getInitials(label: string): string {
  const cleaned = label
    .replace(/^Ảnh gia đình từ\s+/i, '')
    .replace(/^Ảnh xem trước.*/i, '')
    .trim();
  if (!cleaned) return '';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[parts.length - 2][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getToneClass(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 997;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
}) => {
  const resolvedSrc = resolveRealPhoto(src, fallbackLabel || alt);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (failed || !resolvedSrc) {
    const label = fallbackLabel || alt;
    const initials = getInitials(label);
    const toneClass = getToneClass(label || 'An Niên');

    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center select-none ${toneClass} ${className}`}
      >
        {initials ? (
          <span className="font-extrabold tracking-tight text-sm sm:text-base leading-none">
            {initials}
          </span>
        ) : (
          <User className="w-6 h-6 opacity-75" />
        )}
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
