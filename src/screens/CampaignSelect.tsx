import React, { useState } from 'react';

interface CampaignSelectProps {
  onSelect: (campaign: 'hero' | 'villain') => void;
  onBack: () => void;
}

const HERO_DESC =
  'The Man of Steel. Fly at supersonic speed, level cities, and ' +
  'unleash heat vision on any resistance. Protect — or destroy — ' +
  'everything in your path.';

const VILLAIN_DESC =
  'A warrior of the Viltrum Empire. Crush all opposition with ' +
  'overwhelming strength. Your mission: total planetary conquest.';

type Hovered = 'hero' | 'villain' | 'back' | null;

export default function CampaignSelect({ onSelect, onBack }: CampaignSelectProps): React.ReactElement {
  const [hovered, setHovered] = useState<Hovered>(null);

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'radial-gradient(ellipse at 50% 55%, #0b1a35 0%, #030508 100%)',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      fontFamily: "'Segoe UI', system-ui, sans-serif",
      color: '#fff', userSelect: 'none',
      padding: '2em', gap: '1.8em', overflow: 'hidden',
    }}>
      <div style={{
        fontSize: '0.85rem', letterSpacing: '0.25em',
        textTransform: 'uppercase', color: 'rgba(150,185,255,0.6)',
      }}>
        Choose your campaign
      </div>

      {/* Cards row */}
      <div style={{
        display: 'flex', gap: '1.8em',
        flexWrap: 'wrap', justifyContent: 'center',
        width: '100%', maxWidth: 760,
      }}>
        <CampaignCard
          id="hero"
          accentColor="#1546B0"
          accentGlow="rgba(60,120,255,0.4)"
          borderColor={hovered === 'hero' ? '#5588ff' : 'rgba(70,120,255,0.28)'}
          bg={hovered === 'hero' ? 'rgba(18,55,175,0.7)' : 'rgba(12,35,110,0.38)'}
          lifted={hovered === 'hero'}
          title="Hero Campaign"
          subtitle="Play as Superman"
          subtitleColor="rgba(140,180,255,0.75)"
          descColor="rgba(175,205,255,0.7)"
          description={HERO_DESC}
          onHover={h => setHovered(h ? 'hero' : null)}
          onClick={() => onSelect('hero')}
        />
        <CampaignCard
          id="villain"
          accentColor="#8B0000"
          accentGlow="rgba(180,20,20,0.4)"
          borderColor={hovered === 'villain' ? '#cc3333' : 'rgba(160,30,30,0.28)'}
          bg={hovered === 'villain' ? 'rgba(120,8,8,0.7)' : 'rgba(75,5,5,0.38)'}
          lifted={hovered === 'villain'}
          title="Villain Campaign"
          subtitle="Play as Viltrumite"
          subtitleColor="rgba(255,140,140,0.75)"
          descColor="rgba(255,175,175,0.7)"
          description={VILLAIN_DESC}
          onHover={h => setHovered(h ? 'villain' : null)}
          onClick={() => onSelect('villain')}
        />
      </div>

      {/* Back button */}
      <button
        onMouseEnter={() => setHovered('back')}
        onMouseLeave={() => setHovered(null)}
        onClick={onBack}
        style={{
          marginTop: '0.4em',
          padding: '0.5em 2em',
          fontSize: '0.85rem',
          fontWeight: 600,
          letterSpacing: '0.18em',
          textTransform: 'uppercase',
          color: hovered === 'back' ? '#ffffff' : 'rgba(150,185,255,0.55)',
          background: 'transparent',
          border: `1px solid ${hovered === 'back' ? 'rgba(110,150,255,0.55)' : 'rgba(90,120,200,0.22)'}`,
          borderRadius: '4px',
          cursor: 'pointer',
          outline: 'none',
          transition: 'all 0.15s ease',
        }}
      >
        &larr; Back
      </button>
    </div>
  );
}

// ── Campaign card ──────────────────────────────────────────────────────────────

interface CardProps {
  id: string;
  accentColor: string;
  accentGlow: string;
  borderColor: string;
  bg: string;
  lifted: boolean;
  title: string;
  subtitle: string;
  subtitleColor: string;
  descColor: string;
  description: string;
  onHover: (on: boolean) => void;
  onClick: () => void;
}

function CampaignCard(p: CardProps): React.ReactElement {
  return (
    <div
      onMouseEnter={() => p.onHover(true)}
      onMouseLeave={() => p.onHover(false)}
      onClick={p.onClick}
      style={{
        flex: '1 1 280px',
        maxWidth: 340,
        borderRadius: '8px',
        border: `2px solid ${p.borderColor}`,
        background: p.bg,
        boxShadow: p.lifted ? `0 0 36px ${p.accentGlow}` : 'none',
        transform: p.lifted ? 'translateY(-5px)' : 'none',
        transition: 'all 0.18s ease',
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Accent bar */}
      <div style={{ height: 5, background: p.accentColor, opacity: p.lifted ? 1 : 0.65 }} />

      <div style={{ padding: '1.8em 1.6em', display: 'flex', flexDirection: 'column', gap: '0.75em' }}>
        <div style={{
          fontSize: '1.25rem', fontWeight: 800,
          letterSpacing: '0.08em', textTransform: 'uppercase',
          color: '#ffffff',
        }}>
          {p.title}
        </div>
        <div style={{ fontSize: '0.78rem', letterSpacing: '0.18em', textTransform: 'uppercase', color: p.subtitleColor }}>
          {p.subtitle}
        </div>

        {/* Divider */}
        <div style={{ height: 1, background: p.borderColor, opacity: 0.6, margin: '0.15em 0' }} />

        <div style={{ fontSize: '0.9rem', lineHeight: 1.6, color: p.descColor }}>
          {p.description}
        </div>
      </div>
    </div>
  );
}
