import { Fragment, useRef, useState } from 'react';
import { motion, useMotionValueEvent, useScroll, useTransform } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { CREATOR_DATA } from '../data/portfolioData';
import './CreatorTimeline.css';

interface CreatorTimelineProps {
  onHoverTick?: () => void;
}

const WAVE_HEIGHTS = [
  24, 38, 62, 48, 28, 70, 86, 54, 42, 68, 92, 50, 32, 76, 60, 40, 26, 64, 88, 74, 46, 30, 58, 82,
  56, 36, 66, 90, 62, 44, 28, 52, 78, 48, 34, 60, 72, 46, 32, 54, 68, 40, 26, 48, 62, 38, 22, 36,
];

function formatTimecode(progress: number): string {
  const totalFrames = Math.max(0, Math.min(1440, Math.round(progress * 1440))); // 60 s @ 24 fps
  const frames = totalFrames % 24;
  const totalSeconds = Math.floor(totalFrames / 24);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `TC 01:${pad(minutes)}:${pad(seconds)}:${pad(frames)}`;
}

export function CreatorTimeline({ onHoverTick }: CreatorTimelineProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [timecode, setTimecode] = useState('TC 01:00:14:08');

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  const playheadLeft = useTransform(scrollYProgress, [0.1, 0.9], ['4%', '94%']);

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    const clamped = Math.max(0, Math.min(1, (latest - 0.1) / 0.8));
    setTimecode(formatTimecode(clamped));
  });

  return (
    <section
      id="craft"
      ref={sectionRef}
      className="content-band creator-band"
      aria-labelledby="creator-heading"
    >
      <div className="shell">
        <div className="creator-header">
          <div className="band-title-row">
            <h2 id="creator-heading" className="band-heading">
              Motion &amp; Growth
            </h2>
            <span className="band-index" style={{ color: 'var(--solar)' }} aria-hidden="true">
              03
            </span>
          </div>

          <div className="creator-roles" aria-label="Creator roles">
            {CREATOR_DATA.roles.map((role, idx) => (
              <Fragment key={role}>
                {idx > 0 && (
                  <span className="creator-role-sep" aria-hidden="true">
                    ·
                  </span>
                )}
                <span>{role}</span>
              </Fragment>
            ))}
          </div>
        </div>

        {/* Scroll-scrubbed DaVinci Resolve-inspired Timeline */}
        <div className="resolve-deck" aria-label="Scroll-scrubbed editing timeline visualization">
          <div className="resolve-topbar">
            <div className="resolve-tc-wrap">
              <span className="resolve-rec-dot" aria-hidden="true" />
              <span className="resolve-tc">{timecode}</span>
              <span className="resolve-fps">24 fps · ProRes 4444</span>
            </div>
            <span className="resolve-suite-tag">DaVinci Resolve · Color &amp; Edit</span>
          </div>

          <div className="resolve-stage">
            <div className="resolve-ruler" aria-hidden="true">
              <div className="resolve-ruler-pad" />
              <div className="resolve-ticks">
                <span>00:00</span>
                <span>00:15</span>
                <span>00:30</span>
                <span>00:45</span>
                <span>01:00</span>
              </div>
            </div>

            <div className="resolve-tracks-area">
              <div className="resolve-track">
                <span className="resolve-track-label">V1 · EDIT</span>
                <div className="resolve-lane">
                  <div className="resolve-clip resolve-clip--v1" style={{ left: '2%', width: '32%' }}>
                    HOOK_A_CAM.mov
                  </div>
                  <div className="resolve-clip resolve-clip--v1" style={{ left: '35%', width: '28%' }}>
                    STORY_CUT_02.mov
                  </div>
                  <div className="resolve-clip resolve-clip--v1" style={{ left: '64%', width: '33%' }}>
                    OUTRO_PAYOFF.mov
                  </div>
                </div>
              </div>

              <div className="resolve-track">
                <span className="resolve-track-label">V2 · GRADE</span>
                <div className="resolve-lane">
                  <div className="resolve-clip resolve-clip--v2" style={{ left: '6%', width: '44%' }}>
                    CST → 2383 Warm Grade
                  </div>
                  <div className="resolve-clip resolve-clip--v2" style={{ left: '53%', width: '41%' }}>
                    Halation + Film Grain
                  </div>
                </div>
              </div>

              <div className="resolve-track">
                <span className="resolve-track-label">V3 · CHAT EDL</span>
                <div className="resolve-lane">
                  <div className="resolve-clip resolve-clip--v3" style={{ left: '16%', width: '24%' }}>
                    yt_chat_alpha_60fps
                  </div>
                  <div className="resolve-clip resolve-clip--v3" style={{ left: '47%', width: '30%' }}>
                    EDL_sync_markers.edl
                  </div>
                </div>
              </div>

              <div className="resolve-track">
                <span className="resolve-track-label">A1 · MIX</span>
                <div className="resolve-lane">
                  <div className="resolve-audio-lane" aria-hidden="true">
                    {WAVE_HEIGHTS.map((h, i) => (
                      <span key={i} className="resolve-wave-bar" style={{ height: `${h}%` }} />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="resolve-playhead-bounds" aria-hidden="true">
              <motion.div className="resolve-playhead" style={{ left: playheadLeft }} />
            </div>
          </div>
        </div>

        {/* Monumental Uncluttered Facts Strip */}
        <div className="creator-stats">
          {CREATOR_DATA.stats.map((stat, idx) => (
            <motion.div
              key={stat.label}
              className="creator-stat"
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.55, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
            >
              <span
                className={`creator-stat-value${stat.isText ? ' creator-stat-value--text' : ''}`}
              >
                {stat.value}
              </span>
              <span className="creator-stat-label">{stat.label}</span>
              <span className="creator-stat-detail">{stat.detail}</span>
            </motion.div>
          ))}
        </div>

        <div className="creator-bridge">
          <p className="creator-bridge-copy">
            Tired of clunky browser captures and broken alpha channels while cutting livestreams, I
            built <strong>{CREATOR_DATA.bridgeRepoName}</strong> to output hardware-accelerated 60
            fps ProRes 4444 overlays with EDL timeline sync straight into DaVinci Resolve.
          </p>
          <a
            href={CREATOR_DATA.bridgeRepoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="creator-bridge-link"
            onMouseEnter={onHoverTick}
          >
            <span>{CREATOR_DATA.bridgeRepoName}</span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
