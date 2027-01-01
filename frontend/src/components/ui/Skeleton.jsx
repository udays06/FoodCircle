import React from 'react';

export function Skeleton({ width = '100%', height = '1rem', radius = '6px', style = {} }) {
  return (
    <span
      className="fc-skeleton"
      aria-hidden="true"
      style={{
        display: 'block',
        width,
        height,
        borderRadius: radius,
        ...style,
      }}
    />
  );
}

export function SkeletonCard({ lines = 3 }) {
  return (
    <div className="card" aria-busy="true" aria-label="Loading content" style={{ padding: '1.25rem', display: 'grid', gap: '0.65rem' }}>
      <Skeleton width="65%" height="1.15rem" />
      <Skeleton width="42%" height="0.8rem" />
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton key={idx} width={idx === lines - 1 ? '55%' : '100%'} height="0.85rem" />
      ))}
    </div>
  );
}

export default Skeleton;
