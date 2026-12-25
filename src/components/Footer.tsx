import { useEffect, useState } from 'react';
import { Copy, RotateCcw } from 'lucide-react';
import './Footer.css';

interface FooterProps {
  rendererBackend: 'webgpu' | 'webgl2' | 'canvas2d';
  onReplayIntro: () => void;
  onCopyEmail: () => void;
}

const BACKEND_DISPLAY: Record<FooterProps['rendererBackend'], string> = {
  webgpu: 'WebGPU',
  webgl2: 'WebGL2',
  canvas2d: 'Canvas2D',
};

function formatIST(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

export function Footer({
  rendererBackend,
  onReplayIntro,
  onCopyEmail,
}: FooterProps) {
  const [timeStr, setTimeStr] = useState<string>(() => formatIST(new Date()));

  useEffect(() => {
    const id = window.setInterval(() => {
      setTimeStr(formatIST(new Date()));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <footer className="site-footer" aria-label="Site footer">
      <div className="shell">
        <div className="site-footer__grid">
          <div className="site-footer__left">
            <span className="site-footer__wordmark">pnil.me</span>
            <button
              type="button"
              className="site-footer__email"
              onClick={onCopyEmail}
              aria-label="Copy email sw@pnil.me"
            >
              <span>sw@pnil.me</span>
              <Copy size={12} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <div className="site-footer__center">
            <time className="site-footer__clock tabular" aria-label="Current time in India Standard Time">
              {timeStr} IST
            </time>
            <span className="site-footer__location">India</span>
          </div>

          <div className="site-footer__right">
            <button
              type="button"
              className="site-footer__replay"
              onClick={onReplayIntro}
            >
              <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
              <span>Replay intro</span>
            </button>
            <span className="site-footer__renderer">
              <span className="site-footer__renderer-dot" aria-hidden="true" />
              Rendered via {BACKEND_DISPLAY[rendererBackend]}
            </span>
          </div>
        </div>

        <div className="site-footer__bottom">
          <span className="site-footer__credit">
            Swapnil · suwupnil · built from scratch
          </span>
          <span className="site-footer__credit tabular">
            © {new Date().getFullYear()} pnil.me
          </span>
        </div>
      </div>
    </footer>
  );
}
