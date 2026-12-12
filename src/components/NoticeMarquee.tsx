import React, { useEffect, useRef, useState } from 'react';
import { Megaphone } from 'lucide-react';
import type { CustomerNotice } from '../types';

interface NoticeMarqueeProps {
  notices: CustomerNotice[];
  className?: string;
}

// Scroll speed in px/sec and gap between consecutive loops (2 seconds)
const SPEED_PX_PER_SEC = 75;
const GAP_SECONDS = 2;
const GAP_PX = SPEED_PX_PER_SEC * GAP_SECONDS;

const formatNoticeDate = (iso?: string): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
};

export const NoticeMarquee: React.FC<NoticeMarqueeProps> = ({ notices, className = '' }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const unitRef = useRef<HTMLDivElement | null>(null);
  const [copiesPerHalf, setCopiesPerHalf] = useState(3);
  const [durationSec, setDurationSec] = useState(24);

  useEffect(() => {
    if (!notices || notices.length === 0) return;

    const recalculate = () => {
      const containerW = containerRef.current?.offsetWidth || window.innerWidth || 1200;
      const unitW = unitRef.current?.offsetWidth || 400;
      if (unitW <= 0) return;

      // Ensure each half-track is at least as wide as the container so -50% -> 0% is seamless
      const neededCopies = Math.max(2, Math.ceil(containerW / unitW) + 1);
      const halfWidth = neededCopies * unitW;
      const nextDuration = Math.max(4, halfWidth / SPEED_PX_PER_SEC);

      setCopiesPerHalf(neededCopies);
      setDurationSec(Number(nextDuration.toFixed(2)));
    };

    recalculate();

    const observer = new ResizeObserver(() => {
      recalculate();
    });
    if (containerRef.current) observer.observe(containerRef.current);
    if (unitRef.current) observer.observe(unitRef.current);

    return () => observer.disconnect();
  }, [notices]);

  if (!notices || notices.length === 0) return null;

  const renderUnitContent = (keyPrefix: string, attachMeasureRef = false) => (
    <div
      key={keyPrefix}
      ref={attachMeasureRef ? unitRef : undefined}
      className="inline-flex shrink-0 items-center"
      style={{ paddingRight: `${GAP_PX}px` }}
    >
      {notices.map((notice, idx) => {
        const dateLabel = formatNoticeDate(notice.updatedAt);
        return (
          <React.Fragment key={`${keyPrefix}-${notice.id}`}>
            <div className="inline-flex items-center gap-2.5">
              <span className="neon-badge-amber inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold tracking-wider uppercase">
                <Megaphone className="h-3 w-3" />
                NOTICE
              </span>
              {dateLabel && (
                <span className="tabular-nums text-xs font-medium text-amber-200/80">
                  [{dateLabel}]
                </span>
              )}
              <span className="neon-text-gold text-sm font-semibold tracking-wide">
                {notice.message}
              </span>
            </div>
            {idx < notices.length - 1 && (
              <span className="neon-badge-amber mx-6 text-xs opacity-75" aria-hidden="true">
                ✦
              </span>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );

  const halfIndices = Array.from({ length: copiesPerHalf }, (_, i) => i);

  return (
    <div
      ref={containerRef}
      className={`neon-marquee-container no-print relative flex h-10 w-full items-center overflow-hidden border-y border-amber-400/40 bg-gradient-to-r from-slate-950 via-[#161206] to-slate-950 shadow-[inset_0_0_20px_rgba(250,204,21,0.1)] ${className}`}
      role="region"
      aria-label="선사 고객 공지"
    >
      {/* Subtle left & right edge fade */}
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-slate-950 to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-slate-950 to-transparent" />

      <div
        className="neon-marquee-track"
        style={{ '--marquee-duration': `${durationSec}s` } as React.CSSProperties}
      >
        {/* First half-track (first unit measured for exact width & 2s gap timing) */}
        {halfIndices.map((idx) => renderUnitContent(`a-${idx}`, idx === 0))}
        {/* Second identical half-track for seamless -50% -> 0% loop */}
        {halfIndices.map((idx) => renderUnitContent(`b-${idx}`))}
      </div>
    </div>
  );
};
