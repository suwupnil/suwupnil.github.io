import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, Check, Copy, RotateCcw, Star } from 'lucide-react';
import { BLOOD_LANGUAGE, BLOOD_REWRITES, type BloodRewrite } from '../data/portfolioData';
import './BloodRewrites.css';

interface BloodRewritesProps {
  onHoverTick?: () => void;
}

interface TreemapEntry {
  id: string;
  label: string;
  size: string;
  ratio: string;
  className: string;
  colorA: string;
  colorB: string;
  duration: string;
}

const BLD_TREEMAP_CELLS: TreemapEntry[] = [
  {
    id: 'assets',
    label: 'archive/assets',
    size: '184.2 MB',
    ratio: '47.2%',
    className: 'tm-cell--hero',
    colorA: '#d94162',
    colorB: '#5a173e',
    duration: '12s',
  },
  {
    id: 'media',
    label: 'archive/frames',
    size: '96.4 MB',
    ratio: '24.7%',
    className: 'tm-cell--wide',
    colorA: '#b83254',
    colorB: '#3b0e24',
    duration: '10s',
  },
  {
    id: 'engine',
    label: 'bld_shaders.metal',
    size: '48.1 MB',
    ratio: '12.3%',
    className: 'tm-cell--mid',
    colorA: '#f29945',
    colorB: '#7a2038',
    duration: '14s',
  },
  {
    id: 'lib',
    label: 'libarchive',
    size: '31.7 MB',
    ratio: '8.1%',
    className: 'tm-cell--tall',
    colorA: '#c95186',
    colorB: '#4a122e',
    duration: '9s',
  },
  {
    id: 'aes',
    label: 'aes256_zip',
    size: '18.6 MB',
    ratio: '4.8%',
    className: 'tm-cell--foot-a',
    colorA: '#973057',
    colorB: '#280a16',
    duration: '13s',
  },
  {
    id: 'cli',
    label: 'cli_317kb',
    size: '11.0 MB',
    ratio: '2.9%',
    className: 'tm-cell--foot-b',
    colorA: '#d94162',
    colorB: '#350d1e',
    duration: '11s',
  },
];

interface TreeLine {
  glyph: string;
  name: string;
  kind: 'dir' | 'file' | 'dot';
  note?: string;
}

const TREE_LINES_COMPACT: TreeLine[] = [
  { glyph: '', name: '.', kind: 'dir' },
  { glyph: '├── ', name: 'Formula/', kind: 'dir' },
  { glyph: '│   └── ', name: 'bloodtree.rb', kind: 'file' },
  { glyph: '├── ', name: 'src/', kind: 'dir', note: 'pure Blood' },
  { glyph: '│   ├── ', name: 'main.blood', kind: 'file' },
  { glyph: '│   ├── ', name: 'walker.blood', kind: 'file' },
  { glyph: '│   └── ', name: 'format.blood', kind: 'file' },
  { glyph: '└── ', name: 'tests/', kind: 'dir', note: '82/82 parity' },
];

const TREE_LINES_ALL: TreeLine[] = [
  { glyph: '', name: '.', kind: 'dir' },
  { glyph: '├── ', name: '.gitignore', kind: 'dot' },
  { glyph: '├── ', name: 'Formula/', kind: 'dir' },
  { glyph: '├── ', name: 'src/', kind: 'dir', note: 'zero .c / unsafe' },
  { glyph: '│   ├── ', name: 'main.blood', kind: 'file' },
  { glyph: '│   ├── ', name: 'walker.blood', kind: 'file' },
  { glyph: '│   ├── ', name: 'charset.blood', kind: 'file', note: '17 charsets' },
  { glyph: '│   └── ', name: 'json_xml.blood', kind: 'file', note: 'OSC 8 + HTML' },
  { glyph: '└── ', name: 'target/bloodtree', kind: 'file', note: '375 KB' },
];

function BloodTreemapVisual({ onHoverTick }: { onHoverTick?: () => void }) {
  const [activeId, setActiveId] = useState<string>(BLD_TREEMAP_CELLS[0].id);
  const active = BLD_TREEMAP_CELLS.find((c) => c.id === activeId) ?? BLD_TREEMAP_CELLS[0];

  return (
    <div className="treemap-frame" aria-label="Interactive blood-tank treemap preview">
      <div className="treemap-grid">
        {BLD_TREEMAP_CELLS.map((cell) => (
          <button
            key={cell.id}
            type="button"
            className={`tm-cell ${cell.className}`}
            data-active={activeId === cell.id ? 'true' : 'false'}
            style={
              {
                '--tm-a': cell.colorA,
                '--tm-b': cell.colorB,
                '--tm-dur': cell.duration,
              } as React.CSSProperties
            }
            onMouseEnter={() => {
              if (activeId !== cell.id) {
                setActiveId(cell.id);
                onHoverTick?.();
              }
            }}
            onFocus={() => setActiveId(cell.id)}
            onClick={() => {
              setActiveId(cell.id);
              onHoverTick?.();
            }}
          >
            <span className="tm-label">{cell.label}</span>
            <span className="tm-size">{cell.size}</span>
          </button>
        ))}
      </div>
      <div className="treemap-status">
        <span>
          entry: <strong>{active.label}</strong>
        </span>
        <span>
          {active.size} · {active.ratio}
        </span>
      </div>
    </div>
  );
}

function BloodTreeVisual({ onHoverTick }: { onHoverTick?: () => void }) {
  const [showAll, setShowAll] = useState(true);
  const [replayKey, setReplayKey] = useState(0);
  const lines = showAll ? TREE_LINES_ALL : TREE_LINES_COMPACT;

  const handleToggle = (all: boolean) => {
    setShowAll(all);
    setReplayKey((k) => k + 1);
    onHoverTick?.();
  };

  return (
    <div
      className="tree-frame"
      aria-label="Interactive bloodtree terminal preview"
      onMouseEnter={() => onHoverTick?.()}
    >
      <div className="tree-toolbar">
        <span className="tree-cmd">
          $ bloodtree <span className="tree-cmd-flag">{showAll ? '-a' : '-L 2'}</span>
        </span>
        <div className="tree-controls">
          <button
            type="button"
            className="tree-toggle"
            data-active={!showAll ? 'true' : 'false'}
            onClick={() => handleToggle(false)}
          >
            -L 2
          </button>
          <button
            type="button"
            className="tree-toggle"
            data-active={showAll ? 'true' : 'false'}
            onClick={() => handleToggle(true)}
          >
            -a
          </button>
          <button
            type="button"
            className="tree-toggle"
            aria-label="Replay tree animation"
            onClick={() => {
              setReplayKey((k) => k + 1);
              onHoverTick?.();
            }}
          >
            <RotateCcw size={12} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div key={`${showAll}-${replayKey}`} className="tree-lines">
        {lines.map((line, idx) => (
          <span
            key={`${line.name}-${idx}`}
            className="tree-line"
            style={{ animationDelay: `${idx * 38}ms` }}
          >
            <span className="tree-glyph">{line.glyph}</span>
            <span
              className={
                line.kind === 'dir'
                  ? 'tree-dir'
                  : line.kind === 'dot'
                    ? 'tree-dot'
                    : 'tree-file'
              }
            >
              {line.name}
            </span>
            {line.note ? <span className="tree-note">  {line.note}</span> : null}
          </span>
        ))}
      </div>

      <div className="tree-summary">
        <span>{showAll ? '4 directories, 5 files' : '3 directories, 4 files'}</span>
        <span>libc only · 0 unsafe</span>
      </div>
    </div>
  );
}

function BloodPane({
  item,
  isRight,
  onHoverTick,
}: {
  item: BloodRewrite;
  isRight?: boolean;
  onHoverTick?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const maxTime = Math.max(...item.benchmarks.map((b) => b.timeSec));

  const copyBrew = () => {
    navigator.clipboard?.writeText(item.brewCmd).catch(() => {});
    setCopied(true);
    onHoverTick?.();
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSurfaceClick = (e: React.MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (target.closest('a, button, input, label, .treemap-frame, .tree-frame')) return;
    if (window.getSelection()?.toString()) return;
    window.open(item.repoUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <motion.article
      className={`blood-pane${isRight ? ' blood-pane--right' : ''}`}
      style={{ cursor: 'pointer' }}
      onClick={handleSurfaceClick}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.16 }}
      transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1], delay: isRight ? 0.08 : 0 }}
    >
      <div className="blood-pane-head">
        <div className="blood-pane-title-wrap">
          <a
            href={item.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="blood-pane-name"
            onMouseEnter={onHoverTick}
          >
            <span>{item.name}</span>
            <ArrowUpRight size={20} strokeWidth={1.8} aria-hidden="true" />
          </a>
          <p className="blood-pane-tagline">{item.tagline}</p>
        </div>

        <div className="blood-pane-meta">
          <span>{item.version}</span>
          <span>{item.license}</span>
          <span className="blood-star" aria-label={`${item.stars} GitHub stars`}>
            <Star size={12} aria-hidden="true" />
            {item.stars}
          </span>
        </div>
      </div>

      {item.id === 'bld' ? (
        <BloodTreemapVisual onHoverTick={onHoverTick} />
      ) : (
        <BloodTreeVisual onHoverTick={onHoverTick} />
      )}

      <p className="blood-desc">{item.description}</p>

      <div className="blood-metrics-row">
        {item.metrics.map((metric) => (
          <div key={metric.label} className="blood-metric">
            <span className="blood-metric-val">{metric.value}</span>
            <span className="blood-metric-lbl">{metric.label}</span>
          </div>
        ))}
      </div>

      <div className="blood-bench">
        <span className="blood-bench-note">{item.benchmarkNote}</span>
        {item.benchmarks.map((bar) => (
          <div key={bar.label} className="blood-bench-row">
            <span className="blood-bench-name" data-accent={bar.accent ? 'true' : 'false'}>
              {bar.label}
            </span>
            <div className="blood-bench-track">
              <motion.div
                className="blood-bench-fill"
                data-accent={bar.accent ? 'true' : 'false'}
                initial={{ scaleX: 0 }}
                whileInView={{ scaleX: bar.timeSec / maxTime }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>
            <span className="blood-bench-val" data-accent={bar.accent ? 'true' : 'false'}>
              {bar.displayTime} · {bar.sizeLabel}
            </span>
          </div>
        ))}
      </div>

      <ul className="blood-highlights">
        {item.highlights.map((hl) => (
          <li key={hl}>{hl}</li>
        ))}
      </ul>

      <div className="blood-actions">
        <a
          href={item.repoUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="blood-link"
          onMouseEnter={onHoverTick}
        >
          <span>GitHub</span>
          <ArrowUpRight size={13} aria-hidden="true" />
        </a>

        {item.liveUrl && (
          <a
            href={item.liveUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="blood-link"
            onMouseEnter={onHoverTick}
          >
            <span>{item.liveLabel ?? 'Live site'}</span>
            <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        )}

        <button
          type="button"
          className="brew-chip"
          data-copied={copied ? 'true' : 'false'}
          onClick={copyBrew}
          aria-label={`Copy command: ${item.brewCmd}`}
        >
          <span className="brew-prefix">$</span>
          <span>{copied ? 'copied to clipboard' : item.brewCmd}</span>
          {copied ? (
            <Check size={13} aria-hidden="true" />
          ) : (
            <Copy size={13} aria-hidden="true" />
          )}
        </button>
      </div>
    </motion.article>
  );
}

export function BloodRewrites({ onHoverTick }: BloodRewritesProps) {
  return (
    <section id="work" className="content-band blood-band" aria-labelledby="blood-heading">
      <div className="shell">
        <div className="blood-header">
          <div className="band-title-row">
            <h2 id="blood-heading" className="band-heading">
              Blood Rewrites
            </h2>
            <span className="band-index" aria-hidden="true">
              01
            </span>
          </div>

          <div className="blood-intro">
            <p className="blood-intro-copy">
              Fast native utilities written in{' '}
              <a
                href={BLOOD_LANGUAGE.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="blood-inline-link"
              >
                {BLOOD_LANGUAGE.name} ({BLOOD_LANGUAGE.pinnedVersion})
              </a>{' '}
              — an early {BLOOD_LANGUAGE.status.toLowerCase()} systems language by{' '}
              {BLOOD_LANGUAGE.creator}. {BLOOD_LANGUAGE.summary}
            </p>
            <div className="blood-traits">
              {BLOOD_LANGUAGE.traits.map((trait) => (
                <span key={trait}>{trait}</span>
              ))}
            </div>
          </div>
        </div>

        <div className="blood-duo">
          {BLOOD_REWRITES.map((item, idx) => (
            <BloodPane key={item.id} item={item} isRight={idx === 1} onHoverTick={onHoverTick} />
          ))}
        </div>

        <div className="blood-soon-row" aria-label="More Blood rewrites coming soon">
          <span className="blood-soon-index">03</span>
          <span className="blood-soon-title">
            <span className="blood-pulse-dot" aria-hidden="true" />
            <span>more coming soon</span>
          </span>
          <span className="blood-soon-meta">native CLI &amp; macOS tools in Blood</span>
        </div>
      </div>
    </section>
  );
}
