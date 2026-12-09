import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, QrCode } from 'lucide-react';

interface QrCodeCardProps {
  url: string;
  label?: string;
  darkSurface?: boolean;
  compact?: boolean;
}

export function QrCodeCard({
  url,
  label = 'Scan to open live portfolio',
  darkSurface = false,
  compact = false,
}: QrCodeCardProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    QRCode.toString(url || 'https://folioforge-ai-pink.vercel.app', {
      type: 'svg',
      margin: 1,
      width: compact ? 116 : 148,
      color: {
        dark: darkSurface ? '#F4F4F5' : '#09090B',
        light: '#00000000',
      },
    })
      .then((svg) => {
        if (!cancelled) setSvgMarkup(svg);
      })
      .catch(() => {
        if (!cancelled) setError('Unable to generate QR code.');
      });
    return () => {
      cancelled = true;
    };
  }, [url, darkSurface, compact]);

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    const slugMatch = /\/p\/([^/?#]+)/.exec(url);
    a.download = `${slugMatch?.[1] || 'portfolio'}-qr.svg`;
    a.click();
    URL.revokeObjectURL(objectUrl);
  };

  return (
    <div
      className={`rounded-xl border p-4 flex flex-col sm:flex-row items-center gap-4 ${
        darkSurface
          ? 'border-zinc-800 bg-zinc-900/60 text-zinc-200'
          : 'border-zinc-200 bg-white text-zinc-800'
      }`}
    >
      <div
        className={`shrink-0 rounded-lg border p-2 flex items-center justify-center ${
          darkSurface ? 'border-zinc-700 bg-zinc-950' : 'border-zinc-200 bg-[#FAF9F6]'
        }`}
        aria-label={`QR code for ${url}`}
      >
        {error ? (
          <QrCode className="w-12 h-12 opacity-40" aria-hidden="true" />
        ) : svgMarkup ? (
          <div
            className="leading-none [&>svg]:block [&>svg]:max-w-full"
            dangerouslySetInnerHTML={{ __html: svgMarkup }}
          />
        ) : (
          <div className="w-[116px] h-[116px] animate-pulse bg-zinc-200/40 rounded" />
        )}
      </div>

      <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
        <div>
          <p className="text-xs font-semibold">{label}</p>
          <p
            className={`text-[11px] font-mono-tabular break-all mt-0.5 ${
              darkSurface ? 'text-zinc-400' : 'text-zinc-500'
            }`}
          >
            {url}
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadSvg}
          disabled={!svgMarkup}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
            darkSurface
              ? 'border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-100'
              : 'border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-800'
          }`}
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Download QR SVG</span>
        </button>
      </div>
    </div>
  );
}
