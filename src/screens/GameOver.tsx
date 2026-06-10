import React, { useState, useMemo } from 'react';

interface GameOverProps {
  score: number;
  onRestart: () => void;
}

export default function GameOver({ score, onRestart }: GameOverProps): React.ReactElement {
  const [hovered, setHovered] = useState(false);
  const stars = useStars(120);

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'radial-gradient(ellipse at 50% 45%, #1a0505 0%, #030305 100%)',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      fontFamily: "'Segoe UI', system-ui, sans-serif",
      color: '#fff', userSelect: 'none', overflow: 'hidden',
    }}>
      <StarField stars={stars} />

      <div style={{ position: 'relative', textAlign: 'center', zIndex: 1 }}>
        <div style={{
          fontSize: 'clamp(52px, 9vw, 108px)',
          fontWeight: 900,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          background: 'linear-gradient(180deg, #ff6644 0%, #cc1100 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
          filter: 'drop-shadow(0 0 28px rgba(200,30,0,0.6))',
          lineHeight: 1.0,
        }}>
          Game Over
        </div>

        <div style={{
          marginTop: '1em',
          fontSize: '1.15rem',
          color: 'rgba(255,200,180,0.7)',
          letterSpacing: '0.12em',
        }}>
          The city has fallen.
        </div>

        <div style={{
          marginTop: '0.6em',
          fontSize: '1.4rem',
          fontWeight: 700,
          color: 'rgba(255,220,200,0.85)',
          letterSpacing: '0.06em',
        }}>
          Score: {score.toLocaleString()}
        </div>

        <button
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onClick={onRestart}
          style={{
            marginTop: '2.2em',
            padding: '0.72em 3em',
            fontSize: '1.1rem',
            fontWeight: 700,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            color: hovered ? '#ffffff' : '#ffbbaa',
            background: hovered ? 'rgba(180,30,20,0.8)' : 'rgba(100,15,10,0.45)',
            border: `2px solid ${hovered ? '#ff5533' : 'rgba(200,60,40,0.45)'}`,
            borderRadius: '4px',
            cursor: 'pointer',
            outline: 'none',
            transition: 'all 0.15s ease',
            boxShadow: hovered ? '0 0 28px rgba(200,40,20,0.45)' : 'none',
          }}
        >
          Try Again
        </button>
      </div>
    </div>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────────

interface StarDot { left: string; top: string; size: number; opacity: number }

function useStars(count: number): StarDot[] {
  return useMemo(() => {
    let seed = 17;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) & 0xffffffff;
      return (seed >>> 0) / 0xffffffff;
    };
    return Array.from({ length: count }, () => ({
      left:    `${rand() * 100}%`,
      top:     `${rand() * 100}%`,
      size:    rand() * 1.8 + 0.4,
      opacity: rand() * 0.45 + 0.15,
    }));
  }, [count]);
}

function StarField({ stars }: { stars: StarDot[] }): React.ReactElement {
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {stars.map((s, i) => (
        <div key={i} style={{
          position: 'absolute',
          left: s.left, top: s.top,
          width: s.size, height: s.size,
          borderRadius: '50%',
          background: '#ffffff',
          opacity: s.opacity,
        }} />
      ))}
    </div>
  );
}
