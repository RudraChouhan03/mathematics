import { useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Check, Copy, Download, ExternalLink } from 'lucide-react';
import { EVENT_META } from '../constants/eventData';
import type { EventConfig } from '../types/registration';

interface ShareKitPanelProps {
  eventConfig: EventConfig;
}

export function ShareKitPanel({ eventConfig }: ShareKitPanelProps) {
  const defaultUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
  const [shareUrl, setShareUrl] = useState(defaultUrl);
  const [copiedLink, setCopiedLink] = useState(false);
  const qrWrapperRef = useRef<HTMLDivElement>(null);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleDownloadQrPng = () => {
    const sourceCanvas = qrWrapperRef.current?.querySelector('canvas');
    if (!sourceCanvas) return;

    const outCanvas = document.createElement('canvas');
    const width = 720;
    const height = 900;
    outCanvas.width = width;
    outCanvas.height = height;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, width - 48, height - 48);

    ctx.fillStyle = '#1E3A8A';
    ctx.font = '600 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(EVENT_META.university.toUpperCase(), width / 2, 82);

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 32px Georgia, serif';
    ctx.fillText('National Mathematics Day 2026', width / 2, 130);

    ctx.fillStyle = '#475569';
    ctx.font = '400 18px sans-serif';
    ctx.fillText(EVENT_META.department, width / 2, 164);

    const qrSize = 440;
    ctx.drawImage(sourceCanvas, (width - qrSize) / 2, 210, qrSize, qrSize);

    ctx.fillStyle = '#0F172A';
    ctx.font = '600 20px sans-serif';
    ctx.fillText('Scan to Register (1, 2, or all 3 Competitions)', width / 2, 705);

    ctx.fillStyle = '#334155';
    ctx.font = '400 17px sans-serif';
    ctx.fillText(
      'Mathematics Olympiad  ·  Poster Presentation  ·  Treasure Hunt 2.0',
      width / 2,
      742
    );

    ctx.fillStyle = '#1E3A8A';
    ctx.font = '600 18px monospace';
    ctx.fillText(`Deadline: ${eventConfig.deadlineLabel}`, width / 2, 795);

    ctx.fillStyle = '#64748B';
    ctx.font = 'italic 16px Georgia, serif';
    ctx.fillText(EVENT_META.motto, width / 2, 838);

    const url = outCanvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = 'national-mathematics-day-2026-registration-qr.png';
    link.click();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left 5 cols: QR Code preview & PNG download */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col items-center text-center">
        <p className="text-xs font-medium text-slate-500">Live Registration QR Code</p>
        <h3 className="font-serif text-xl font-semibold text-slate-950 mt-1">
          Printable Poster QR Card
        </h3>

        <div
          ref={qrWrapperRef}
          className="mt-6 p-5 bg-white border border-slate-200 rounded-lg inline-flex items-center justify-center"
        >
          <QRCodeCanvas
            value={shareUrl || 'https://iujharkhand.edu.in'}
            size={220}
            level="H"
            fgColor="#0F172A"
            bgColor="#FFFFFF"
            includeMargin
          />
        </div>

        <p className="mt-4 text-xs text-slate-500 max-w-xs leading-relaxed">
          Scan with any smartphone camera to test the live registration portal before circulating
          across campus.
        </p>

        <button
          type="button"
          onClick={handleDownloadQrPng}
          className="mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-950 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Download Printable QR Card (PNG)</span>
        </button>
      </div>

      {/* Right 7 cols: Share link */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h3 className="font-serif text-lg font-semibold text-slate-950">
            Respondent Registration URL
          </h3>
          <p className="mt-1 text-xs text-slate-600">
            This live link updates the QR code automatically. You can replace it if sharing a
            custom campus shortlink.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="url"
            value={shareUrl}
            onChange={(e) => setShareUrl(e.target.value)}
            aria-label="Registration form share URL"
            className="flex-1 px-3.5 py-2 text-xs font-mono text-slate-800 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
          />
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Link</span>
              </>
            )}
          </button>
        </div>

        <p className="pt-4 border-t border-slate-100 text-xs text-slate-500 flex items-center gap-1.5">
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          <span>
            Tip: Submit one test registration first and verify it in the Responses tab before
            sharing the QR code.
          </span>
        </p>
      </div>
    </div>
  );
}
