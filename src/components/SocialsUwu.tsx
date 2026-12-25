import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, Check, Copy } from 'lucide-react';
import './SocialsUwu.css';

interface SocialsUwuProps {
  onCopyHandle: (handle: string, label: string) => void;
  onSparkle?: (x: number, y: number) => void;
  onHoverTick?: () => void;
}

interface SocialItem {
  id: string;
  name: string;
  handle: string;
  url?: string;
  kaomoji: string;
  copyOnly?: boolean;
  icon: ReactNode;
}

const UWU_FACES = ['uwu', '>w<', '^w^', 'owo'] as const;

function UwuHandle({ text }: { text: string }) {
  const lower = text.toLowerCase();
  const uwuIdx = lower.indexOf('uwu');
  if (uwuIdx === -1) return <>{text}</>;

  const before = text.slice(0, uwuIdx);
  const uwu = text.slice(uwuIdx, uwuIdx + 3);
  const after = text.slice(uwuIdx + 3);

  const pnilIdx = after.toLowerCase().indexOf('pnil');
  const pnilPart = pnilIdx !== -1 ? after.slice(pnilIdx, pnilIdx + 4) : '';
  const tail = pnilIdx !== -1 ? after.slice(pnilIdx + 4) : after;
  const between = pnilIdx !== -1 ? after.slice(0, pnilIdx) : '';

  return (
    <span className="socials-handle-morphed">
      <span>{before}</span>
      <span className="socials-uwu-seg">
        <span className="socials-uwu-char socials-uwu-char--u1">{uwu[0]}</span>
        <span className="socials-uwu-char socials-uwu-char--w">{uwu[1]}</span>
        <span className="socials-uwu-char socials-uwu-char--u2">{uwu[2]}</span>
        <span className="socials-uwu-blush" aria-hidden="true" />
      </span>
      {between}
      {pnilPart && <span className="socials-pnil-seg">{pnilPart}</span>}
      {tail}
    </span>
  );
}

const SOCIAL_ITEMS: SocialItem[] = [
  {
    id: 'github',
    name: 'GitHub',
    handle: '@suwupnil',
    url: 'https://github.com/suwupnil',
    kaomoji: '( •̀ ω •́ )✧',
    icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21" />
      </svg>
    ),
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    handle: 'in/suwupnil',
    url: 'https://www.linkedin.com/in/suwupnil',
    kaomoji: '( ˘ω˘ )',
    icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <path d="M8 11v5M8 8v.01M12 16v-5m0 2c0-1.6 1.2-2.5 2.5-2.5S17 11.4 17 13v3" />
      </svg>
    ),
  },
  {
    id: 'x',
    name: 'X',
    handle: '@suwupnil',
    url: 'https://x.com/suwupnil',
    kaomoji: '(ﾉ◕ヮ◕)ﾉ',
    icon: (
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 4l11.7 16H20L8.3 4H4z" />
        <path d="M4 20l6.8-6.8M13.2 10.8L20 4" />
      </svg>
    ),
  },
  {
    id: 'reddit',
    name: 'Reddit',
    handle: 'u/suwupnil',
    url: 'https://www.reddit.com/user/suwupnil',
    kaomoji: '(=^･ω･^=)',
    icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="13.5" r="7" />
        <path d="M12 6.5l1.5-4 4 1" />
        <circle cx="18.2" cy="3.8" r="1.3" />
        <circle cx="9.2" cy="12.8" r="1" fill="currentColor" stroke="none" />
        <circle cx="14.8" cy="12.8" r="1" fill="currentColor" stroke="none" />
        <path d="M9.5 16.5c1.5 1.1 3.5 1.1 5 0" />
        <path d="M5.1 11.2a2.2 2.2 0 1 0 0 3.6M18.9 11.2a2.2 2.2 0 1 1 0 3.6" />
      </svg>
    ),
  },
  {
    id: 'discord',
    name: 'Discord',
    handle: '@suwupnil',
    kaomoji: '(≧▽≦)',
    copyOnly: true,
    icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8.5 7.5a11 11 0 0 1 7 0l2.2 1.2a16 16 0 0 1 2 8.8l-3.4 2a10 10 0 0 1-1.3-1.8m-6 0a10 10 0 0 1-1.3 1.8l-3.4-2a16 16 0 0 1 2-8.8L8.5 7.5z" />
        <path d="M8.2 16.8a11 11 0 0 0 7.6 0" />
        <circle cx="9.5" cy="12.8" r="1" fill="currentColor" stroke="none" />
        <circle cx="14.5" cy="12.8" r="1" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    id: 'youtube',
    name: 'YouTube',
    handle: '@suwupnil',
    url: 'https://www.youtube.com/@suwupnil',
    kaomoji: '(づ｡◕‿‿◕｡)づ',
    icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
        <path d="M10.2 9.4l5.2 2.6-5.2 2.6V9.4z" />
      </svg>
    ),
  },
  {
    id: 'instagram',
    name: 'Instagram',
    handle: '@suwupnil',
    url: 'https://www.instagram.com/suwupnil/',
    kaomoji: '(⁄ ⁄>⁄ ▽ ⁄<⁄ ⁄)',
    icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.2" cy="6.8" r="0.8" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    id: 'roblox',
    name: 'Roblox',
    handle: 'suwupnil',
    url: 'https://www.roblox.com/users/12282586807/profile',
    kaomoji: '(★ω★)',
    icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6.8 3.2l14 3.6-3.6 14-14-3.6L6.8 3.2z" />
        <path d="M10.7 10.2l3.1.8-.8 3.1-3.1-.8.8-3.1z" />
      </svg>
    ),
  },
  {
    id: 'devto',
    name: 'Dev.to',
    handle: '@suwupnil',
    url: 'https://dev.to/suwupnil',
    kaomoji: '(✧ω✧)',
    icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2.5" />
        <path d="M7.2 9.5v5M7.2 9.5h1.6a1.7 1.7 0 0 1 0 5H7.2" />
        <path d="M12.6 9.5v5m0-5h2.2m-2.2 2.5h1.7m-1.7 2.5h2.2" />
        <path d="M16.9 9.5l1.1 5 1.1-5" />
      </svg>
    ),
  },
];

const EXPO_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function SocialsUwu({
  onCopyHandle,
  onSparkle,
  onHoverTick,
}: SocialsUwuProps) {
  const [discordCopied, setDiscordCopied] = useState(false);
  const [headingPopped, setHeadingPopped] = useState(false);
  const [faceIdx, setFaceIdx] = useState(0);

  const handleHeadingClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    setHeadingPopped(true);
    setFaceIdx((prev) => (prev + 1) % UWU_FACES.length);
    onSparkle?.(e.clientX, e.clientY);
    onCopyHandle('suwupnil', 'handle');
    window.setTimeout(() => setHeadingPopped(false), 620);
  };

  const handleDiscordClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    setDiscordCopied(true);
    onCopyHandle('@suwupnil', 'Discord');
    onSparkle?.(e.clientX, e.clientY);
    window.setTimeout(() => setDiscordCopied(false), 1600);
  };

  return (
    <section
      id="socials"
      className="content-band content-band--void socials-band"
      aria-labelledby="socials-heading"
    >
      <div className="shell">
        <div className="socials-header">
          <div className="socials-heading-block">
            <span className="socials-lineage mono-meta">
              from <strong>pnil</strong>.me → s<em>uwu</em><strong>pnil</strong>
            </span>
            <h2 id="socials-heading" className="socials-heading">
              <span>Find me as</span>
              <button
                type="button"
                className={`socials-handle-trigger${
                  headingPopped ? ' socials-handle-trigger--pop' : ''
                }`}
                onClick={handleHeadingClick}
                onMouseEnter={() => onHoverTick?.()}
                aria-label="Copy handle suwupnil"
                title="Click to copy suwupnil & wink"
              >
                <svg
                  className="socials-heading-ears"
                  viewBox="0 0 40 18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 16L10 3l7 10M36 16L30 3l-7 10" />
                </svg>
                <span>s</span>
                <span className="socials-heading-uwu">
                  {UWU_FACES[faceIdx]}
                  <span className="socials-heading-blush" aria-hidden="true" />
                </span>
                <span className="socials-heading-pnil">pnil</span>
              </button>
            </h2>
          </div>

          <p className="socials-note">
            One handle everywhere.
            <br />
            <span className="socials-hint-hover">Hover softly (or click the uwu).</span>
            <span className="socials-hint-touch">Tap softly (try tapping uwu).</span>
          </p>
        </div>

        <ul className="socials-list">
          {SOCIAL_ITEMS.map((item, index) => (
            <motion.li
              key={item.id}
              className="socials-item"
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                duration: 0.5,
                delay: index * 0.04,
                ease: EXPO_EASE,
              }}
            >
              {item.copyOnly ? (
                <button
                  type="button"
                  className="socials-row"
                  onClick={handleDiscordClick}
                  onMouseEnter={() => onHoverTick?.()}
                  aria-label={`Copy ${item.name} handle ${item.handle}`}
                >
                  <span className="socials-platform">
                    <span className="socials-icon-box">
                      {item.icon}
                      <svg className="socials-peek-sparkle" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M12 1l2.4 7.6L22 12l-7.6 3.4L12 23l-2.4-7.6L2 12l7.6-3.4L12 1z" />
                      </svg>
                    </span>
                    <span className="socials-name">
                      {item.name}
                      <svg className="socials-ears-tiny" viewBox="0 0 28 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M3 12L7 2l5 7M25 12L21 2l-5 7" />
                      </svg>
                    </span>
                  </span>

                  <span className="socials-handle">
                    <UwuHandle text={item.handle} />
                  </span>

                  <span className="socials-kaomoji" aria-hidden="true">
                    {item.kaomoji}
                  </span>

                  <span
                    className={`socials-action${
                      discordCopied ? ' socials-action--copied' : ''
                    }`}
                  >
                    <span className="socials-action-label">
                      {discordCopied ? 'Copied' : 'Copy'}
                    </span>
                    {discordCopied ? (
                      <Check size={14} strokeWidth={2.3} aria-hidden="true" />
                    ) : (
                      <Copy size={13} strokeWidth={1.9} aria-hidden="true" />
                    )}
                  </span>
                </button>
              ) : (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="socials-row"
                  onMouseEnter={() => onHoverTick?.()}
                  onClick={(e) => onSparkle?.(e.clientX, e.clientY)}
                >
                  <span className="socials-platform">
                    <span className="socials-icon-box">
                      {item.icon}
                      <svg className="socials-peek-sparkle" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M12 1l2.4 7.6L22 12l-7.6 3.4L12 23l-2.4-7.6L2 12l7.6-3.4L12 1z" />
                      </svg>
                    </span>
                    <span className="socials-name">
                      {item.name}
                      <svg className="socials-ears-tiny" viewBox="0 0 28 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M3 12L7 2l5 7M25 12L21 2l-5 7" />
                      </svg>
                    </span>
                  </span>

                  <span className="socials-handle">
                    <UwuHandle text={item.handle} />
                  </span>

                  <span className="socials-kaomoji" aria-hidden="true">
                    {item.kaomoji}
                  </span>

                  <span className="socials-action">
                    <span className="socials-action-label">Visit</span>
                    <ArrowUpRight
                      size={14}
                      strokeWidth={2}
                      className="socials-action-arrow"
                      aria-hidden="true"
                    />
                  </span>
                </a>
              )}
            </motion.li>
          ))}
        </ul>
      </div>
    </section>
  );
}
