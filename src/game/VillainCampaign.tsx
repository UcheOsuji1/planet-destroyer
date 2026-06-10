import React, { useEffect, useRef } from 'react';

interface VillainCampaignProps {
  level: number;
  onComplete: () => void;
  onGameOver: () => void;
}

export default function VillainCampaign({ onGameOver }: VillainCampaignProps): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let raf: number;
    let t = 0;

    function resize() {
      canvas.width  = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener('resize', resize);

    function draw() {
      const W = canvas.width, H = canvas.height;

      ctx.fillStyle = '#04060a';
      ctx.fillRect(0, 0, W, H);

      // Pulsing blood-red glow
      const pulse = 0.5 + 0.5 * Math.sin(t * 0.025);
      const grd = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.min(W, H) * 0.48);
      grd.addColorStop(0, `rgba(140,10,10,${0.22 * pulse})`);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, W, H);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${Math.round(Math.min(W, H) * 0.075)}px 'Segoe UI', system-ui, sans-serif`;
      ctx.fillStyle = `rgba(190,20,20,${0.55 + 0.45 * pulse})`;
      ctx.fillText('VILLAIN CAMPAIGN', W / 2, H / 2 - 38);

      ctx.font = `${Math.round(Math.min(W, H) * 0.042)}px 'Segoe UI', system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(210,150,150,0.75)';
      ctx.fillText('Coming Soon', W / 2, H / 2 + 22);

      ctx.font = `${Math.round(Math.min(W, H) * 0.02)}px 'Segoe UI', system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(160,100,100,0.5)';
      ctx.fillText('Click anywhere to return', W / 2, H / 2 + 72);

      t++;
      raf = requestAnimationFrame(draw);
    }

    raf = requestAnimationFrame(draw);
    canvas.addEventListener('click', onGameOver);

    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('click', onGameOver);
      window.removeEventListener('resize', resize);
    };
  }, [onGameOver]);

  return (
    <canvas
      ref={canvasRef}
      style={{ display: 'block', width: '100vw', height: '100vh' }}
    />
  );
}
