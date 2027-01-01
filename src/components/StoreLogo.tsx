import {useEffect, useState} from 'react';
import {DEFAULT_BRANDING} from '../config/martConfig';

interface StoreLogoProps {
  logoUrl?: string;
  coopName: string;
  themeColor: string;
  accentColor: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function StoreLogo({
  logoUrl,
  coopName,
  themeColor,
  accentColor,
  size = 'md',
  className = '',
}: StoreLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = logoUrl?.trim() || DEFAULT_BRANDING.logoUrl;

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const dim =
    size === 'sm'
      ? 'h-9 w-9'
      : size === 'lg'
        ? 'h-14 w-14 sm:h-16 sm:w-16'
        : 'h-10 w-10';

  if (src && !imgFailed) {
    return (
      <span
        className={`${dim} inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-[#D7DCE5] shadow-xs ${className}`}
      >
        <img
          src={src}
          alt={coopName}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full rounded-full object-cover"
        />
      </span>
    );
  }

  return (
    <span
      className={`${dim} flex shrink-0 items-center justify-center rounded-full text-white shadow-xs ring-2 ring-white ${className}`}
      style={{backgroundColor: themeColor}}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" className="h-6 w-6" fill="none">
        <path
          d="M9 15.5L11.3 9.5C11.6 8.8 12.2 8.4 13 8.4H23C23.8 8.4 24.4 8.8 24.7 9.5L27 15.5"
          stroke={accentColor}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M7.5 15.5H28.5C29.2 15.5 29.6 16.1 29.5 16.7L27.9 26.2C27.7 27.3 26.8 28 25.7 28H10.3C9.2 28 8.3 27.3 8.1 26.2L6.5 16.7C6.4 16.1 6.8 15.5 7.5 15.5Z"
          fill="#F6F7F9"
        />
        <path
          d="M13.5 19.8V23.8M18 19.8V23.8M22.5 19.8V23.8"
          stroke={themeColor}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
