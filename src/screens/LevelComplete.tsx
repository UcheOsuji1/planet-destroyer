import React, { useState, useMemo } from 'react';

interface LevelCompleteProps {
  level: number;
  score: number;
  onNext: () => void;
}

export default function LevelComplete({ level, score, onNext }: LevelCompleteProps): React.ReactElement {
  const [hovered, setHovered] = useState(false);
  const stars = useStars(130);

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'radial-gradient(ellipse at 50% 45%, #071428 0%, #030508 100%)',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      fontFamily: "'Segoe UI', system-ui, sans-serif",
      color: '#fff', userSelect: 'none', overflow: 'hidden',
    }}>
      <StarField stars={stars} />

      <div style={{ position: 'relative', textAlign: 'center', zIndex: 1 }}>
        {/* Subtitle */}
        <div style={{
          fontSize: '0.85rem',
          letterSpacing: '0.3em',
          textTransform: 'uppercase',
          color: 'rgba(150,185,255,0.6)',
          marginBottom: '0.4em',
        }}>
          Mission Complete
        </div>

        {/* Title */}
        <div style={{
          fontSize: 'clamp(44px, 7.5vw, 88px)',
          fontWeight: 900,
          letterSpacing: '0.05em',
          textTransform: 'uppercase',
          background: 'linear-gradient(180deg, #ffffff 0%, #ffe066 55%, #ffaa00 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
          filter: 'drop-shadow(0 0 22px rgba(255,180,0,0.5))',
          lineHeight: 1.05,
        }}>
          Level {level}
        </div>

        <div style={{
          fontSize: 'clamp(40px, 6.5vw, 76px)',
          fontWeight: 900,
          letterSpacing: '0.05em',
          textTransform: 'uppercase',
          background: 'linear-gradient(180deg, #aaccff 0%, #5588ff 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
          filter: 'drop-shadow(0 0 18px rgba(80,130,255,0.45))',
          lineHeight: 1.0,
        }}>
          Complete!
        </div>

        {/* Score */}
        <div style={{
          marginTop: '1em',
          fontSize: '1.5rem',
          fontWeight: 700,
          color: 'rgba(220,235,255,0.9)',
          letterSpacing: '0.08em',
        }}>
          Score: {score.toLocaleString()}
        </div>

        {/* Stars rating */}
        <StarRating score={score} />

        <button
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onClick={onNext}
          style={{
            marginTop: '2em',
            padding: '0.72em 3em',
            fontSize: '1.1rem',
            fontWeight: 700,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            color: hovered ? '#ffffff' : '#b0ccff',
            background: hovered ? 'rgba(35,80,200,0.85)' : 'rgba(18,45,120,0.5)',
            border: `2px solid ${hovered ? '#6699ff' : 'rgba(70,120,255,0.45)'}`,
            borderRadius: '4px',
            cursor: 'pointer',
            outline: 'none',
            transition: 'all 0.15s ease',
            boxShadow: hovered ? '0 0 28px rgba(60,120,255,0.45)' : 'none',
          }}
        >
          Continue
        </button>
      </div>
    </div>
  );
}

// ── Star rating (1–3 stars based on score) ─────────────────────────────────────

function StarRating({ score }: { score: number }): React.ReactElement {
  // Thresholds: 1 star ≥ 500, 2 stars ≥ 1200, 3 stars ≥ 2000
  const filled = score >= 2000 ? 3 : score >= 1200 ? 2 : score >= 500 ? 1 : 0;
  return (
    <div style={{ display: 'flex', gap: '0.5em', justifyContent: 'center', marginTop: '0.8em' }}>
      {[0, 1, 2].map(i => (
        <div key={i} style={{
          fontSize: '2rem',
          color: i < filled ? '#ffcc00' : 'rgba(255,255,255,0.18)',
          filter: i < filled ? 'drop-shadow(0 0 6px rgba(255,200,0,0.6))' : 'none',
          transition: 'all 0.2s',
        }}>
          &#9733;
        </div>
      ))}
    </div>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────────

interface StarDot { left: string; top: string; size: number; opacity: number }

function useStars(count: number): StarDot[] {
  return useMemo(() => {
    let seed = 99;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) & 0xffffffff;
      return (seed >>> 0) / 0xffffffff;
    };
    return Array.from({ length: count }, () => ({
      left:    `${rand() * 100}%`,
      top:     `${rand() * 100}%`,
      size:    rand() * 1.8 + 0.4,
      opacity: rand() * 0.5 + 0.2,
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
