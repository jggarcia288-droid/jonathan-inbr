import React, { useEffect, useRef, useState } from 'react';

interface ScaledArtboardFrameProps {
  width: number;
  height: number;
  maxScale?: number;
  minScale?: number;
  className?: string;
  children: React.ReactNode;
}

/**
 * Fits a pixel-locked print artboard smoothly inside any viewport width
 * without altering internal layout metrics or causing horizontal overflow/overlap.
 */
export const ScaledArtboardFrame: React.FC<ScaledArtboardFrameProps> = ({
  width,
  height,
  maxScale = 0.92,
  minScale = 0.24,
  className = '',
  children,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState<number>(0.68);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const computeScale = () => {
      const availW = el.clientWidth;
      if (!availW) return;
      const next = Math.max(minScale, Math.min(maxScale, (availW - 8) / width));
      setScale(Number(next.toFixed(4)));
    };

    computeScale();
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(computeScale);
      obs.observe(el);
      return () => obs.disconnect();
    }
    window.addEventListener('resize', computeScale);
    return () => window.removeEventListener('resize', computeScale);
  }, [width, height, maxScale, minScale]);

  const scaledW = Math.round(width * scale);
  const scaledH = Math.round(height * scale);

  return (
    <div
      ref={wrapperRef}
      className={`w-full flex justify-center items-start overflow-hidden ${className}`}
    >
      <div
        style={{
          width: `${scaledW}px`,
          height: `${scaledH}px`,
          position: 'relative',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            width: `${width}px`,
            height: `${height}px`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
};
