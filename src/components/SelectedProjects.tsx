import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowDown, ArrowUpRight, Star } from 'lucide-react';
import { SELECTED_PROJECTS, type SelectedProject } from '../data/portfolioData';
import { MoonphaseMini } from './MoonphaseMini';
import './SelectedProjects.css';

interface SelectedProjectsProps {
  onHoverTick?: () => void;
  onPlayNote?: (note: 'B' | 'C' | 'F' | 'E') => void;
}

type McpTab = 'modal' | 'card' | 'gate';
type DeployScope = 'guild' | 'staging' | 'thread';

const JADU_NOTES: Array<'B' | 'C' | 'F' | 'E'> = ['B', 'C', 'F', 'E'];

function SidnorezMcpPreview({ onHoverTick }: { onHoverTick?: () => void }) {
  const [tab, setTab] = useState<McpTab>('modal');
  const [scope, setScope] = useState<DeployScope>('guild');
  const [branch, setBranch] = useState('main');
  const [gateDecision, setGateDecision] = useState<'pending' | 'approved' | 'denied'>('pending');

  const switchTab = (next: McpTab) => {
    setTab(next);
    onHoverTick?.();
  };

  return (
    <div className="mcp-surface" aria-label="Interactive Discord MCP server preview">
      <div className="mcp-tablist" role="tablist" aria-label="sidnorez MCP tool previews">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'modal'}
          className="mcp-tab"
          onClick={() => switchTab('modal')}
        >
          discord_prompt_modal
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'card'}
          className="mcp-tab"
          onClick={() => switchTab('card')}
        >
          Components V2
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'gate'}
          className="mcp-tab"
          onClick={() => switchTab('gate')}
        >
          Approval Gate
        </button>
      </div>

      <div className="mcp-body" role="tabpanel">
        <div className="mcp-card-bar">
          <span className="mcp-endpoint">POST /mcp · DiscordControlServer</span>
          <span>rmcp 3.12.0</span>
        </div>

        {tab === 'modal' && (
          <>
            <div className="mcp-form-grid">
              <label className="mcp-field">
                <span className="mcp-label">target branch</span>
                <input
                  type="text"
                  className="mcp-input"
                  value={branch}
                  maxLength={28}
                  onChange={(e) => setBranch(e.target.value)}
                  aria-label="Target branch"
                />
              </label>

              <div className="mcp-field">
                <span className="mcp-label">scope</span>
                <div className="mcp-seg-group">
                  {(['guild', 'staging', 'thread'] as DeployScope[]).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className="mcp-seg"
                      data-active={scope === opt ? 'true' : 'false'}
                      onClick={() => {
                        setScope(opt);
                        onHoverTick?.();
                      }}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <pre className="mcp-json">
              <code>
                <span className="mcp-json-key">&quot;status&quot;</span>:{' '}
                <span className="mcp-json-val">&quot;submitted&quot;</span>,{'\n'}
                <span className="mcp-json-key">&quot;values&quot;</span>: {'{ '}
                <span className="mcp-json-key">&quot;branch&quot;</span>:{' '}
                <span className="mcp-json-val">&quot;{branch || 'main'}&quot;</span>,{' '}
                <span className="mcp-json-key">&quot;scope&quot;</span>:{' '}
                <span className="mcp-json-val">&quot;{scope}&quot;</span> {'}'}
              </code>
            </pre>
          </>
        )}

        {tab === 'card' && (
          <>
            <div className="v2-card">
              <div className="v2-head">
                <span className="v2-title">discord_post_card · worker report</span>
                <span className="v2-badge">Components V2</span>
              </div>
              <p className="museum-desc" style={{ fontSize: '0.86rem' }}>
                Structured container payload sent directly by an MCP agent with inline
                status blocks, action buttons, and thread continuity.
              </p>
              <div className="v2-grid">
                <div>
                  <span>subagents</span>
                  <strong>/crabs ×10</strong>
                </div>
                <div>
                  <span>memory</span>
                  <strong>SQLite FTS5</strong>
                </div>
                <div>
                  <span>preview</span>
                  <strong>/browser</strong>
                </div>
              </div>
            </div>
            <pre className="mcp-json">
              <code>
                <span className="mcp-json-key">&quot;tool&quot;</span>:{' '}
                <span className="mcp-json-val">&quot;discord_post_card&quot;</span>,{' '}
                <span className="mcp-json-key">&quot;crate&quot;</span>:{' '}
                <span className="mcp-json-val">&quot;sidnorez&quot;</span>
              </code>
            </pre>
          </>
        )}

        {tab === 'gate' && (
          <>
            <div className="gate-box">
              <div className="gate-title">
                <span className="gate-tag">[GATED]</span> discord_request_approval
              </div>
              <p className="gate-detail">
                Destructive guild or role mutations block execution until a human clicks{' '}
                <strong>Approve</strong> or <strong>Deny</strong> inside Discord.
              </p>
              <div className="gate-actions">
                <button
                  type="button"
                  className="gate-btn gate-btn--approve"
                  data-selected={gateDecision === 'approved' ? 'true' : 'false'}
                  onClick={() => {
                    setGateDecision('approved');
                    onHoverTick?.();
                  }}
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="gate-btn gate-btn--deny"
                  data-selected={gateDecision === 'denied' ? 'true' : 'false'}
                  onClick={() => {
                    setGateDecision('denied');
                    onHoverTick?.();
                  }}
                >
                  Deny
                </button>
              </div>
            </div>
            <pre className="mcp-json">
              <code>
                <span className="mcp-json-key">&quot;decision&quot;</span>:{' '}
                <span className="mcp-json-val">&quot;{gateDecision}&quot;</span>,{' '}
                <span className="mcp-json-key">&quot;blocking&quot;</span>:{' '}
                <span className="mcp-json-val">true</span>
              </code>
            </pre>
          </>
        )}
      </div>
    </div>
  );
}

function MoonphaseSwatchStrip({
  swatches,
  onHoverTick,
}: {
  swatches: NonNullable<SelectedProject['swatches']>;
  onHoverTick?: () => void;
}) {
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const handleCopy = (hex: string) => {
    navigator.clipboard?.writeText(hex).catch(() => {});
    setCopiedHex(hex);
    onHoverTick?.();
    window.setTimeout(() => setCopiedHex((prev) => (prev === hex ? null : prev)), 1400);
  };

  return (
    <div className="swatch-strip" aria-label="Verified moonphase CSS color palette">
      {swatches.map((sw) => {
        const isCopied = copiedHex === sw.hex;
        return (
          <button
            key={sw.hex}
            type="button"
            className="swatch-btn"
            onClick={() => handleCopy(sw.hex)}
            aria-label={`Copy ${sw.role} color ${sw.hex}`}
          >
            <span className="swatch-chip" style={{ backgroundColor: sw.hex }} />
            <span className="swatch-hex">{isCopied ? 'copied' : sw.hex}</span>
            <span className="swatch-role">{sw.role}</span>
          </button>
        );
      })}
    </div>
  );
}

function MuseumRow({
  project,
  onHoverTick,
  onPlayNote,
}: {
  project: SelectedProject;
  onHoverTick?: () => void;
  onPlayNote?: (note: 'B' | 'C' | 'F' | 'E') => void;
}) {
  const [pressedNote, setPressedNote] = useState<string | null>(null);
  const [activeShortcut, setActiveShortcut] = useState<string | null>(null);

  const handleNoteClick = (
    e: React.MouseEvent<HTMLButtonElement>,
    note: 'B' | 'C' | 'F' | 'E'
  ) => {
    e.stopPropagation();
    setPressedNote(note);
    onPlayNote?.(note);
    window.setTimeout(() => setPressedNote((prev) => (prev === note ? null : prev)), 220);
  };

  const activeTarget = project.shortcuts?.find((s) => s.prefix === activeShortcut)?.target;

  const handleSurfaceClick = (e: React.MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (target.closest('a, button, input, label, .jadu-keys, .shortcut-bar')) return;
    if (window.getSelection()?.toString()) return;
    window.open(project.primaryUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <motion.article
      className="museum-row"
      style={{ cursor: 'pointer' }}
      onClick={handleSurfaceClick}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.18 }}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      onMouseEnter={onHoverTick}
    >
      <span className="museum-idx">{project.index}</span>

      <div className="museum-heading-col">
        <a
          href={project.primaryUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="museum-title"
        >
          <span>{project.name}</span>
          <ArrowUpRight size={17} strokeWidth={1.8} aria-hidden="true" />
        </a>
        <span className="museum-cat">{project.category}</span>
      </div>

      <div className="museum-body-col">
        <p className="museum-desc">{project.description}</p>

        {project.hasSynthKeys && (
          <div className="jadu-keys-bar">
            <div className="jadu-keys" role="group" aria-label="Call-Jadu synth notes">
              {JADU_NOTES.map((note) => (
                <button
                  key={note}
                  type="button"
                  className="jadu-key"
                  data-pressed={pressedNote === note ? 'true' : 'false'}
                  onClick={(e) => handleNoteClick(e, note)}
                  aria-label={`Play Jadu synth note ${note}`}
                >
                  {note}
                </button>
              ))}
            </div>
            <span className="jadu-hint">play B · C · F · E</span>
          </div>
        )}

        {project.shortcuts && (
          <div className="shortcut-bar" aria-label="Dynamic-Home search shortcuts">
            {project.shortcuts.map((sc) => (
              <button
                key={sc.prefix}
                type="button"
                className="shortcut-token"
                data-active={activeShortcut === sc.prefix ? 'true' : 'false'}
                onMouseEnter={() => {
                  setActiveShortcut(sc.prefix);
                  onHoverTick?.();
                }}
                onFocus={() => setActiveShortcut(sc.prefix)}
                onClick={() => setActiveShortcut(sc.prefix)}
              >
                {sc.prefix}
              </button>
            ))}
            {activeTarget ? <span className="shortcut-target">→ {activeTarget}</span> : null}
          </div>
        )}

        <div className="museum-specs">
          {project.specs.map((spec) => (
            <span key={spec}>{spec}</span>
          ))}
        </div>

        {project.bridgeLabel && project.bridgeHref && (
          <a href={project.bridgeHref} className="bridge-cue">
            <span>{project.bridgeLabel}</span>
            <ArrowDown size={13} aria-hidden="true" />
          </a>
        )}
      </div>

      <div className="museum-actions-col">
        <a
          href={project.repoUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="proj-link"
        >
          <span>GitHub</span>
          <ArrowUpRight size={13} aria-hidden="true" />
        </a>

        {project.liveUrl && (
          <a
            href={project.liveUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="proj-link"
          >
            <span>{project.liveLabel ?? 'Live'}</span>
            <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        )}

        <span className="museum-star" aria-label={`${project.stars} GitHub stars`}>
          <Star size={12} aria-hidden="true" />
          {project.stars}
        </span>
      </div>
    </motion.article>
  );
}

export function SelectedProjects({ onHoverTick, onPlayNote }: SelectedProjectsProps) {
  const sidnorez = SELECTED_PROJECTS[0];
  const moonphase = SELECTED_PROJECTS[1];
  const indexProjects = SELECTED_PROJECTS.slice(2);

  return (
    <section
      id="projects"
      className="content-band projects-band"
      aria-labelledby="projects-heading"
    >
      <div className="shell">
        <div className="projects-header">
          <div className="band-title-row">
            <h2 id="projects-heading" className="band-heading">
              Selected Projects
            </h2>
            <span className="band-index" style={{ color: 'var(--solar)' }} aria-hidden="true">
              02
            </span>
          </div>
          <span className="projects-count">06 repositories · open source</span>
        </div>

        {/* Flagship 1: sidnorez (zeron-dc-bot) */}
        <motion.article
          className="flagship"
          style={{ cursor: 'pointer' }}
          onClick={(e) => {
            const target = e.target as HTMLElement | null;
            if (!target || target.closest('a, button, input, label, .mcp-surface')) return;
            if (window.getSelection()?.toString()) return;
            window.open(sidnorez.primaryUrl, '_blank', 'noopener,noreferrer');
          }}
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.14 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="flagship-info">
            <div className="flagship-top-meta">
              <span className="flagship-idx">{sidnorez.index}</span>
              <span>{sidnorez.category}</span>
              <span>{sidnorez.license}</span>
              <span className="museum-star">
                <Star size={12} aria-hidden="true" />
                {sidnorez.stars}
              </span>
            </div>

            <div>
              <a
                href={sidnorez.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flagship-title"
                onMouseEnter={onHoverTick}
              >
                <span>{sidnorez.name}</span>
                <ArrowUpRight size={22} strokeWidth={1.8} aria-hidden="true" />
              </a>
              <p className="flagship-repo-sub">repo: {sidnorez.repoName} · {sidnorez.stack}</p>
            </div>

            <p className="flagship-desc">{sidnorez.description}</p>

            <div className="flagship-specs">
              {sidnorez.specs.map((spec) => (
                <span key={spec}>{spec}</span>
              ))}
            </div>

            <div className="flagship-actions">
              <a
                href={sidnorez.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="proj-link"
                onMouseEnter={onHoverTick}
              >
                <span>Open on GitHub</span>
                <ArrowUpRight size={13} aria-hidden="true" />
              </a>
            </div>
          </div>

          <SidnorezMcpPreview onHoverTick={onHoverTick} />
        </motion.article>

        {/* Flagship 2: moonphase */}
        <motion.article
          className="flagship flagship--reversed flagship--moonphase"
          style={{ cursor: 'pointer' }}
          onClick={(e) => {
            const target = e.target as HTMLElement | null;
            if (!target || target.closest('a, button, input, label, .moonphase-aperture, .swatch-strip')) return;
            if (window.getSelection()?.toString()) return;
            window.open(moonphase.primaryUrl, '_blank', 'noopener,noreferrer');
          }}
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.14 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="moonphase-aperture">
            <div className="moonphase-canvas-wrap">
              <MoonphaseMini />
            </div>
            <div className="moonphase-caption">
              <span>SYNODIC_MONTH = 29.53058867</span>
              <span>WGSL · 532 lines · 16 @param</span>
            </div>
          </div>

          <div className="flagship-info">
            <div className="flagship-top-meta">
              <span className="flagship-idx">{moonphase.index}</span>
              <span>{moonphase.category}</span>
              <span>{moonphase.license}</span>
              <span className="museum-star" style={{ color: 'var(--mp-muted)' }}>
                <Star size={12} aria-hidden="true" />
                {moonphase.stars}
              </span>
            </div>

            <div>
              <a
                href={moonphase.primaryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flagship-title"
                onMouseEnter={onHoverTick}
              >
                <span>{moonphase.name}</span>
                <ArrowUpRight size={22} strokeWidth={1.8} aria-hidden="true" />
              </a>
              <p className="flagship-repo-sub">{moonphase.stack}</p>
            </div>

            <p className="flagship-desc">{moonphase.description}</p>

            {moonphase.swatches && (
              <MoonphaseSwatchStrip swatches={moonphase.swatches} onHoverTick={onHoverTick} />
            )}

            <div className="flagship-actions">
              <a
                href={moonphase.primaryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="proj-link proj-link--mp"
                onMouseEnter={onHoverTick}
              >
                <span>{moonphase.primaryLabel}</span>
                <ArrowUpRight size={13} aria-hidden="true" />
              </a>

              {moonphase.liveUrl && (
                <a
                  href={moonphase.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="proj-link proj-link--mp"
                  onMouseEnter={onHoverTick}
                >
                  <span>{moonphase.liveLabel}</span>
                  <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              )}

              <a
                href={moonphase.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="proj-link proj-link--mp"
                onMouseEnter={onHoverTick}
              >
                <span>Repo</span>
                <ArrowUpRight size={13} aria-hidden="true" />
              </a>
            </div>
          </div>
        </motion.article>

        {/* Museum Index for remaining 4 repos */}
        <div className="museum-list">
          {indexProjects.map((project) => (
            <MuseumRow
              key={project.id}
              project={project}
              onHoverTick={onHoverTick}
              onPlayNote={onPlayNote}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
