'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/icons';

export interface FocalPoint { x: number; y: number; z: number } // x,y = focal %, z = zoom %

/**
 * Drag-to-reposition + zoom photo editor. Renders a fixed-aspect preview;
 * on save returns the focal point (x%, y%) and zoom (z%) which the caller
 * persists (e.g. users.cover_position / avatar_position as "x,y,z").
 */
export function PhotoEditor({ src, shape, initial, busy, onSave, onCancel }: {
  src: string;
  shape: 'rect' | 'circle';
  initial?: Partial<FocalPoint> | null;
  busy?: boolean;
  onSave: (f: FocalPoint) => void;
  onCancel: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(initial?.z ?? 100);
  const [offset, setOffset] = useState({ x: 0, y: 0 }); // px translate of img center vs box center
  const drag = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    const im = new window.Image();
    im.onload = () => setImgSize({ w: im.naturalWidth, h: im.naturalHeight });
    im.src = src;
    return () => { im.onload = null; };
  }, [src]);

  const boxW = shape === 'circle' ? 260 : 640;
  const boxH = shape === 'circle' ? 260 : 200;

  // cover-fit scale * zoom → rendered img size
  const fit = imgSize ? Math.max(boxW / imgSize.w, boxH / imgSize.h) : 1;
  const scale = fit * (zoom / 100);
  const dispW = imgSize ? imgSize.w * scale : 0;
  const dispH = imgSize ? imgSize.h * scale : 0;
  const maxX = Math.max(0, (dispW - boxW) / 2);
  const maxY = Math.max(0, (dispH - boxH) / 2);

  // initialize offset from stored focal point once image metrics are known
  useEffect(() => {
    if (!imgSize || initial?.x === undefined) return;
    const fx = (initial.x ?? 50) / 100;
    const fy = (initial.y ?? 50) / 100;
    setOffset({
      x: Math.min(maxX, Math.max(-maxX, (0.5 - fx) * dispW)),
      y: Math.min(maxY, Math.max(-maxY, (0.5 - fy) * dispH)),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imgSize]);

  function onPointerDown(e: React.PointerEvent) {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { sx: e.clientX, sy: e.clientY, ox: offset.x, oy: offset.y };
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!drag.current) return;
    const nx = drag.current.ox + (e.clientX - drag.current.sx);
    const ny = drag.current.oy + (e.clientY - drag.current.sy);
    setOffset({ x: Math.min(maxX, Math.max(-maxX, nx)), y: Math.min(maxY, Math.max(-maxY, ny)) });
  }
  function onPointerUp() { drag.current = null; }

  function focal(): FocalPoint {
    // focal point = box center expressed in image fractions
    const fx = dispW > 0 ? 0.5 - offset.x / dispW : 0.5;
    const fy = dispH > 0 ? 0.5 - offset.y / dispH : 0.5;
    return {
      x: Math.round(Math.min(1, Math.max(0, fx)) * 100),
      y: Math.round(Math.min(1, Math.max(0, fy)) * 100),
      z: zoom,
    };
  }

  const clip = shape === 'circle' ? '50%' : 12;
  const scaleStyle = { width: dispW || '100%', height: dispH || '100%', objectFit: 'cover' as const, transform: `translate(${offset.x}px, ${offset.y}px)`, maxWidth: 'none', maxHeight: 'none' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div
        ref={boxRef}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        style={{
          width: '100%', maxWidth: boxW, aspectRatio: shape === 'circle' ? '1 / 1' : `${boxW} / ${boxH}`,
          margin: '0 auto', borderRadius: clip, overflow: 'hidden', position: 'relative',
          background: 'var(--border)', cursor: 'grab', touchAction: 'none',
          border: '1px solid var(--border)', userSelect: 'none',
        }}
      >
        {imgSize && (
          <img src={src} alt="preview" draggable={false} style={scaleStyle} />
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, maxWidth: boxW, margin: '0 auto', width: '100%' }}>
        <Icon name="search" size={15} className="muted" />
        <input type="range" min={100} max={300} step={5} value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          style={{ flex: 1 }} aria-label="Zoom" />
        <span className="muted" style={{ fontSize: 12, width: 40, textAlign: 'right' }}>{zoom}%</span>
      </div>
      <div className="muted" style={{ fontSize: 12, textAlign: 'center' }}>
        Drag to reposition{shape === 'circle' ? ' — circular preview' : ''}
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className="btn sm btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="button" className="btn sm" onClick={() => onSave(focal())} disabled={busy || !imgSize}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}

/** Parse a stored "x,y,z" | "x,y" | 'top'|'center'|'bottom' position string. */
export function parsePosition(pos: string | null | undefined): FocalPoint | null {
  if (!pos) return null;
  if (pos === 'top') return { x: 50, y: 0, z: 100 };
  if (pos === 'bottom') return { x: 50, y: 100, z: 100 };
  if (pos === 'center') return { x: 50, y: 50, z: 100 };
  const parts = pos.split(',').map(Number);
  if (parts.length >= 2 && parts.every((n) => !Number.isNaN(n))) {
    return { x: parts[0], y: parts[1], z: parts[2] ?? 100 };
  }
  return null;
}

/** CSS style that reproduces a stored focal point on a cover-fit image. */
export function focalStyle(pos: string | null | undefined): React.CSSProperties {
  const p = parsePosition(pos);
  if (!p) return { objectFit: 'cover', objectPosition: 'center' };
  return {
    objectFit: 'cover',
    objectPosition: `${p.x}% ${p.y}%`,
    transform: `scale(${p.z / 100})`,
    transformOrigin: `${p.x}% ${p.y}%`,
  };
}
