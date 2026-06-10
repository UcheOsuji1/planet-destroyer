import React, { useState, useMemo } from 'react';

interface MainMenuProps {
  onStart: () => void;
}

export default function MainMenu({ onStart }: MainMenuProps): React.ReactElement {
  const [btnHovered, setBtnHovered] = useState(false);
  const stars = useStars(140);

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'radial-gradient(ellipse at 50% 55%, #0b1a35 0%, #030508 100%)',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      fontFamily: "'Segoe UI', system-ui, sans-serif",
      color: '#fff', userSelect: 'none', overflow: 'hidden',
    }}>
      <StarField stars={stars} />

      <div style={{ position: 'relative', textAlign: 'center', zIndex: 1 }}>
        {/* Title */}
        <div style={{
          fontSize: 'clamp(44px, 7.5vw, 92px)',
          fontWeight: 900,
          letterSpacing: '0.05em',
          textTransform: 'uppercase',
          background: 'linear-gradient(180deg, #ffffff 0%, #aaccff 55%, #5588ff 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
          filter: 'drop-shadow(0 0 22px rgba(70,130,255,0.5))',
          lineHeight: 1.0,
        }}>
          Planet
        </div>
        <div style={{
          fontSize: 'clamp(44px, 7.5vw, 92px)',
          fontWeight: 900,
          letterSpacing: '0.05em',
          textTransform: 'uppercase',
          background: 'linear-gradient(180deg, #ff9966 0%, #cc2200 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
          filter: 'drop-shadow(0 0 20px rgba(200,50,0,0.5))',
          lineHeight: 1.05,
        }}>
          Destroyer
        </div>

        <div style={{
          marginTop: '0.8em', marginBottom: '2.6em',
          color: 'rgba(150,185,255,0.65)',
          fontSize: '0.95rem',
          letterSpacing: '0.22em',
          textTransform: 'uppercase',
        }}>
          A game of cosmic destruction
        </div>

        {/* Play button */}
        <button
          onMouseEnter={() => setBtnHovered(true)}
          onMouseLeave={() => setBtnHovered(false)}
          onClick={onStart}
          style={{
            padding: '0.75em 3.2em',
            fontSize: '1.15rem',
            fontWeight: 700,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: btnHovered ? '#ffffff' : '#b0ccff',
            background: btnHovered ? 'rgba(35,80,200,0.85)' : 'rgba(18,45,120,0.5)',
            border: `2px solid ${btnHovered ? '#6699ff' : 'rgba(70,120,255,0.45)'}`,
            borderRadius: '4px',
            cursor: 'pointer',
            outline: 'none',
            transition: 'all 0.15s ease',
            boxShadow: btnHovered ? '0 0 30px rgba(60,120,255,0.45)' : 'none',
          }}
        >
          Play
        </button>
      </div>
    </div>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────────

interface StarDot { left: string; top: string; size: number; opacity: number }

function useStars(count: number): StarDot[] {
  return useMemo(() => {
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) & 0xffffffff;
      return (seed >>> 0) / 0xffffffff;
    };
    return Array.from({ length: count }, () => ({
      left:    `${rand() * 100}%`,
      top:     `${rand() * 100}%`,
      size:    rand() * 2 + 0.4,
      opacity: rand() * 0.55 + 0.2,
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
