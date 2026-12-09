import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  fallbackLabel?: string;
  className?: string;
  darkSurface?: boolean;
}

export function SafeImage({
  src,
  alt,
  fallbackLabel,
  className = '',
  darkSurface = false,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center p-6 text-center select-none ${
          darkSurface
            ? 'bg-zinc-900 text-zinc-400 border border-zinc-800'
            : 'bg-zinc-100 text-zinc-500 border border-zinc-200'
        } ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImageOff className="w-5 h-5 mb-2 opacity-60" aria-hidden="true" />
        <span className="text-xs font-medium tracking-tight max-w-[18ch] truncate">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
