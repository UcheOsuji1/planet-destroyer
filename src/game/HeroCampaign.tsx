import React, { useEffect, useRef } from 'react';

import {
  WORLD_CIRC, GROUND_Y, SPACE_LIMIT, SKY_DARK_ALTITUDE, MAX_ALTITUDE, WATER_DEPTH,
  RAMP_EXP_PER_SEC, BASE_MAX_SPEED, SPEED_GAIN,
  DESTROY_SPEED, ALT_SPEED_MIN, ALT_SPEED_MAX, REENTRY_VY_THRESHOLD,
  SONIC_BOOM_THRESHOLD, SONIC_BOOM_COOLDOWN, SONIC_BOOM_ALTITUDE,
} from '../constants';

import {
  normX, shortestDx, clamp, lerp, lerpAngle,
  worldToScreenX, worldToScreenY, screenToWorldX, isInOcean,
} from '../worldUtils';

import { playSonicBoom } from '../audio';

import {
  drawBackground, drawStars, drawCloudLayers,
  drawMountainsAndGround, drawOceanZones,
  drawBuilding, drawEnemy, drawSonicBooms,
  drawHero, drawParticles, drawUnderwaterOverlay, drawMiniMap,
} from '../renderer';

import type { CombatState } from '../systems/combat';
import {
  createCombatState,
  handlePointerDown, handlePointerUp,
  updateCombat, drawCombatEffects,
} from '../systems/combat';

import type {
  Particle, SonicBoom, Star, Cloud, CloudLayerCfg, Building, Hero, Enemy, Plane,
} from '../types';

// ─── Level constants ───────────────────────────────────────────────────────────

const VILLAIN_SPEED     = 0.15;   // world units / ms
const BUILDINGS_TO_LOSE = 3;

// ─── Viltrumite AI entity (satisfies Enemy structurally) ──────────────────────

type ViltrumiteEnemy = {
  x: number; y: number; r: number; alive: boolean;
  health: number; maxHealth: number;
  targetBldgIdx: number | null;
};

// ─── World helpers ─────────────────────────────────────────────────────────────

function makeStars(): Star[] {
  const yMin = -MAX_ALTITUDE - 1500, yMax = -120;
  return Array.from({ length: Math.round(WORLD_CIRC / 7) }, () => ({
    x: Math.random() * WORLD_CIRC,
    y: yMin + Math.random() * (yMax - yMin),
    s: Math.random() * 1.8 + 0.25,
    baseA: Math.random() * 0.6 + 0.3,
    tw: Math.random() * 0.9 + 0.25,
    phase: Math.random() * Math.PI * 2,
  }));
}

const LAYER_CFGS: CloudLayerCfg[] = [
  { parallax: 0.35, drift: 0.0025, count: Math.round(WORLD_CIRC / 650),  yMin: -1100, yMax: -880,  alpha: 0.20, wMin: 110, wMax: 200 },
  { parallax: 0.55, drift: 0.0040, count: Math.round(WORLD_CIRC / 900),  yMin: -880,  yMax: -640,  alpha: 0.26, wMin: 140, wMax: 240 },
  { parallax: 0.75, drift: 0.0060, count: Math.round(WORLD_CIRC / 1200), yMin: -640,  yMax: -420,  alpha: 0.32, wMin: 160, wMax: 280 },
];

function makeCloudsFor(cfg: CloudLayerCfg): Cloud[] {
  return Array.from({ length: cfg.count }, () => ({
    x: Math.random() * WORLD_CIRC,
    y: cfg.yMin + Math.random() * (cfg.yMax - cfg.yMin),
    w: cfg.wMin + Math.random() * (cfg.wMax - cfg.wMin),
    a: cfg.alpha * (0.85 + Math.random() * 0.3),
  }));
}

function genBuildings(): Building[] {
  const out: Building[] = [];
  let x = 80;
  while (x < WORLD_CIRC) {
    const w = 60 + Math.random() * 90;
    const h = 90 + Math.random() * 140;
    out.push({ x: normX(x), y: -h - 10, w, h, destroyed: false });
    x += w + 40 + Math.random() * 90;
  }
  return out;
}

// Builds an index of land buildings within RANGE world units of a given X.
// Falls back to all land buildings so there is always a valid target.
function nearLandBuildings(buildings: Building[], cx: number, range: number): number[] {
  const nearby = buildings
    .map((_, i) => i)
    .filter(i => !isInOcean(buildings[i].x) && Math.abs(shortestDx(buildings[i].x, cx)) < range);
  if (nearby.length > 0) return nearby;
  return buildings.map((_, i) => i).filter(i => !isInOcean(buildings[i].x));
}

function spawnViltrumites(buildings: Building[]): ViltrumiteEnemy[] {
  // Spawn within ≈600 world units of hero start (x=300) so they are on-screen immediately.
  // Y = -720 to -860 places them just above the viewport top; they descend into view quickly.
  const HX = 300;
  const localIdx = nearLandBuildings(buildings, HX, 3000);
  const pick = () =>
    localIdx.length > 0 ? localIdx[Math.floor(Math.random() * localIdx.length)] : null;

  return [
    { x: normX(HX - 450 + (Math.random() - 0.5) * 120), y: -(720 + Math.random() * 140), r: 18, alive: true, health: 100, maxHealth: 100, targetBldgIdx: pick() },
    { x: normX(HX +  80 + (Math.random() - 0.5) * 120), y: -(750 + Math.random() * 140), r: 18, alive: true, health: 100, maxHealth: 100, targetBldgIdx: pick() },
    { x: normX(HX + 560 + (Math.random() - 0.5) * 120), y: -(700 + Math.random() * 140), r: 18, alive: true, health: 100, maxHealth: 100, targetBldgIdx: pick() },
  ];
}

function spawnDebris(cx: number, cy: number, particles: Particle[], count = 28): void {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2, spd = 4 + Math.random() * 6;
    particles.push({
      x: cx, y: cy,
      vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 2,
      life: 700 + Math.random() * 500, age: 0,
      size: 2 + Math.random() * 3,
    });
  }
}

function spawnBuildingExplosion(
  cx: number, cy: number,
  bw: number, bh: number,
  particles: Particle[],
): void {
  // Large concrete chunks
  for (let i = 0; i < 14; i++) {
    const ang = Math.random() * Math.PI * 2, spd = 1.5 + Math.random() * 3;
    particles.push({
      x: cx + (Math.random() - 0.5) * bw * 0.5,
      y: cy + (Math.random() - 0.5) * bh * 0.4,
      vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 2,
      life: 1100 + Math.random() * 600, age: 0,
      size: 5 + Math.random() * 7,
      color: `hsl(${200 + (Math.random() * 30 | 0)},10%,${45 + (Math.random() * 20 | 0)}%)`,
    });
  }
  // Small rubble
  for (let i = 0; i < 40; i++) {
    const ang = Math.random() * Math.PI * 2, spd = 3 + Math.random() * 8;
    particles.push({
      x: cx + (Math.random() - 0.5) * bw * 0.6,
      y: cy + (Math.random() - 0.5) * bh * 0.5,
      vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 2.5,
      life: 700 + Math.random() * 400, age: 0,
      size: 2 + Math.random() * 3,
      color: `hsl(0,0%,${35 + (Math.random() * 30 | 0)}%)`,
    });
  }
  // Fire / embers (additive blend — bright orange/red)
  for (let i = 0; i < 24; i++) {
    const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5;
    const spd = 2 + Math.random() * 6;
    particles.push({
      x: cx + (Math.random() - 0.5) * bw * 0.35,
      y: cy + bh * 0.1,
      vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 2,
      life: 260 + Math.random() * 340, age: 0,
      size: 3 + Math.random() * 6,
      color: Math.random() < 0.55 ? '#ff8c00' : '#ff3300',
      add: true,
    });
  }
  // Dust cloud (large semi-transparent squares that linger)
  for (let i = 0; i < 22; i++) {
    const ang = Math.random() * Math.PI * 2, spd = 0.4 + Math.random() * 1.8;
    particles.push({
      x: cx + (Math.random() - 0.5) * bw,
      y: cy + bh * 0.2,
      vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 0.7,
      life: 1600 + Math.random() * 900, age: 0,
      size: 10 + Math.random() * 14,
      color: 'rgba(195,178,155,0.38)',
    });
  }
}

function circleRectOverlap(cx: number, cy: number, cr: number, b: Building): boolean {
  const nx = clamp(cx, b.x, b.x + b.w), ny = clamp(cy, b.y, b.y + b.h);
  const dx = cx - nx, dy = cy - ny;
  return dx * dx + dy * dy <= cr * cr;
}
function circleRectOverlapWrapped(cx: number, cy: number, cr: number, b: Building): boolean {
  for (const off of [-WORLD_CIRC, 0, WORLD_CIRC]) {
    if (circleRectOverlap(cx, cy, cr, { ...b, x: b.x + off })) return true;
  }
  return false;
}

// ─── Campaign HUD ──────────────────────────────────────────────────────────────

function drawCampaignHUD(
  ctx: CanvasRenderingContext2D,
  dpr: number,
  W: number, H: number,
  hero: Hero,
  viltrumites: ViltrumiteEnemy[],
  buildingsLost: number,
  totalLandBuildings: number,
  level: number,
): void {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const remaining = viltrumites.filter(v => v.alive).length;

  // ── Top-left: level + villain count ────────────────────────────
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(10, 10, 216, 60);
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(`Level ${level}`, 20, 18);
  ctx.fillStyle = remaining > 0 ? '#ffaa44' : '#44ee77';
  ctx.fillText(`Villains remaining: ${remaining}`, 20, 40);

  // ── Top-right: Superman health bar ─────────────────────────────
  const BAR_W = 148, BAR_H = 13;
  const barX = W - BAR_W - 16, barY = 16;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(barX - 66, barY - 4, BAR_W + 74, BAR_H + 8);

  ctx.font = '11px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillText('SUPERMAN', barX - 6, barY + BAR_H / 2);

  const hp = clamp(hero.health / hero.maxHealth, 0, 1);
  ctx.fillStyle = '#1a0000';
  ctx.fillRect(barX, barY, BAR_W, BAR_H);
  ctx.fillStyle = hp > 0.5 ? '#22cc44' : hp > 0.25 ? '#ffaa00' : '#cc2200';
  ctx.fillRect(barX, barY, Math.round(BAR_W * hp), BAR_H);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(barX, barY, BAR_W, BAR_H);

  // ── Bottom-centre: buildings lost ──────────────────────────────
  const warn = buildingsLost >= 2;
  ctx.fillStyle = 'rgba(0,0,0,0.52)';
  ctx.fillRect(W / 2 - 132, H - 46, 264, 32);
  ctx.font = warn ? 'bold 14px system-ui, sans-serif' : '14px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = warn ? '#ff4444' : 'rgba(255,255,255,0.78)';
  const standing = totalLandBuildings - buildingsLost;
  ctx.fillText(`City: ${standing} / ${totalLandBuildings} buildings standing  ·  lose ${BUILDINGS_TO_LOSE} = game over`, W / 2, H - 30);

  ctx.restore();
}

// ─── Component ────────────────────────────────────────────────────────────────

interface HeroCampaignProps {
  level: number;
  onComplete: (score: number) => void;
  onGameOver: (score: number) => void;
}

export default function HeroCampaign({ level, onComplete, onGameOver }: HeroCampaignProps): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // Keep callbacks and level fresh without restarting the effect
  const cbRef = useRef({ onComplete, onGameOver, level });
  cbRef.current = { onComplete, onGameOver, level };

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;

    // ── Canvas sizing ──────────────────────────────────────────────
    let dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    let W = 0, H = 0, groundScreenY = 0;

    function applySize(cssW: number, cssH: number) {
      canvas.style.width  = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      canvas.width  = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
      W = cssW; H = cssH; groundScreenY = H - 40;
    }
    function resizeDPR() {
      dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
      applySize(innerWidth, innerHeight);
    }
    applySize(innerWidth, innerHeight);

    // ── World state ────────────────────────────────────────────────
    const particles: Particle[]  = [];
    const sonicBooms: SonicBoom[] = [];
    let stars = makeStars();
    const clouds: { cfg: CloudLayerCfg; items: Cloud[] }[] = [];
    for (const cfg of LAYER_CFGS) clouds.push({ cfg, items: makeCloudsFor(cfg) });

    const buildings         = genBuildings();
    const landBuildingCount = buildings.filter(b => !isInOcean(b.x)).length;
    const viltrumites  = spawnViltrumites(buildings);

    const hero: Hero = {
      x: normX(300), y: -300, r: 16,
      vx: 0, vy: 0, angle: 0, speed: 0,
      health: 100, maxHealth: 100,
      firingHeatVision: false,
    };

    let buildingsLost = 0;
    let gameEnded     = false;
    const cs: CombatState = createCombatState(viltrumites.length);

    let camX = hero.x, camY = hero.y + groundScreenY - H * 0.5;
    let isUnderwater = false;
    const waterWaveOffsetRef = { value: 0 };

    let prevSpeed = 0, lastSonicBoomTime = 0, streakMs = 0, shakeMag = 0;

    // ── Input ──────────────────────────────────────────────────────
    let dragging = false;
    let targetX  = hero.x, targetY = hero.y;
    let lastPX = hero.x, lastPY = hero.y, lastPT = performance.now();
    let pointerSpeed = 0;
    // Screen-space pointer position fed to the combat system
    let pointerSX = 0, pointerSY = 0;

    function stw(rawSX: number, rawSY: number) {
      return { x: screenToWorldX(rawSX, camX, W), y: rawSY + camY - groundScreenY };
    }
    function trackMove(px: number, py: number, now: number) {
      const dt = now - lastPT;
      if (dt > 0) {
        const inst = Math.hypot(shortestDx(px, lastPX), py - lastPY) / dt;
        pointerSpeed = pointerSpeed * 0.6 + inst * 0.4;
      }
      lastPX = px; lastPY = py; lastPT = now;
    }
    function rawScreenCoords(e: PointerEvent | Touch, r: DOMRect) {
      return {
        rawSX: ((e.clientX - r.left) / r.width)  * W,
        rawSY: ((e.clientY - r.top)  / r.height) * H,
      };
    }

    function onPointerDown(e: PointerEvent) {
      canvas.setPointerCapture?.(e.pointerId); dragging = true;
      const r = canvas.getBoundingClientRect();
      const { rawSX, rawSY } = rawScreenCoords(e, r);
      pointerSX = rawSX; pointerSY = rawSY;
      const p = stw(rawSX, rawSY);
      targetX = p.x; targetY = p.y;
      lastPX = p.x; lastPY = p.y; lastPT = performance.now();
      handlePointerDown(cs, rawSX, rawSY, performance.now(), hero, viltrumites, camX, camY, groundScreenY, W);
    }
    function onPointerMove(e: PointerEvent) {
      if (!dragging) return;
      const r = canvas.getBoundingClientRect();
      const { rawSX, rawSY } = rawScreenCoords(e, r);
      pointerSX = rawSX; pointerSY = rawSY;
      const p = stw(rawSX, rawSY);
      targetX = p.x; targetY = p.y;
      trackMove(p.x, p.y, performance.now());
    }
    function onPointerUp() {
      dragging = false;
      const result = handlePointerUp(cs, performance.now(), viltrumites, particles, camX, camY, groundScreenY, W);
      shakeMag = Math.max(shakeMag, result.shake);
      if (result.killedIdx !== null) spawnDebris(viltrumites[result.killedIdx].x, viltrumites[result.killedIdx].y, particles, 44);
    }

    function onTouchStart(e: TouchEvent) {
      e.preventDefault(); dragging = true;
      const r = canvas.getBoundingClientRect(), t = e.touches[0] || e.changedTouches[0];
      const rawSX = ((t.clientX - r.left) / r.width) * W;
      const rawSY = ((t.clientY - r.top)  / r.height) * H;
      pointerSX = rawSX; pointerSY = rawSY;
      const p = stw(rawSX, rawSY);
      targetX = p.x; targetY = p.y;
      lastPX = p.x; lastPY = p.y; lastPT = performance.now();
      handlePointerDown(cs, rawSX, rawSY, performance.now(), hero, viltrumites, camX, camY, groundScreenY, W);
    }
    function onTouchMove(e: TouchEvent) {
      if (!dragging) return; e.preventDefault();
      const r = canvas.getBoundingClientRect(), t = e.touches[0] || e.changedTouches[0];
      const rawSX = ((t.clientX - r.left) / r.width) * W;
      const rawSY = ((t.clientY - r.top)  / r.height) * H;
      pointerSX = rawSX; pointerSY = rawSY;
      const p = stw(rawSX, rawSY);
      targetX = p.x; targetY = p.y;
      trackMove(p.x, p.y, performance.now());
    }
    function onTouchEnd() {
      dragging = false;
      const result = handlePointerUp(cs, performance.now(), viltrumites, particles, camX, camY, groundScreenY, W);
      shakeMag = Math.max(shakeMag, result.shake);
      if (result.killedIdx !== null) spawnDebris(viltrumites[result.killedIdx].x, viltrumites[result.killedIdx].y, particles, 44);
    }

    if ('PointerEvent' in window) {
      canvas.addEventListener('pointerdown',   onPointerDown);
      canvas.addEventListener('pointermove',   onPointerMove);
      canvas.addEventListener('pointerup',     onPointerUp);
      canvas.addEventListener('pointercancel', onPointerUp);
    } else {
      canvas.addEventListener('touchstart',  onTouchStart, { passive: false });
      canvas.addEventListener('touchmove',   onTouchMove,  { passive: false });
      canvas.addEventListener('touchend',    onTouchEnd);
      canvas.addEventListener('touchcancel', onTouchEnd);
    }

    function onResize() {
      const prevW = W; resizeDPR();
      if (Math.abs(W - prevW) > 10) {
        stars = makeStars();
        for (let i = 0; i < clouds.length; i++) clouds[i].items = makeCloudsFor(clouds[i].cfg);
      }
    }
    window.addEventListener('resize', onResize);

    // ── Game loop ──────────────────────────────────────────────────
    let raf = 0, last = performance.now();

    function frame(now: number) {
      if (gameEnded) return;
      const dt = Math.min(now - last, 50); last = now;

      streakMs += dt;
      shakeMag *= 0.9;
      const shakeX = (Math.random() - 0.5) * shakeMag;
      const shakeY = (Math.random() - 0.5) * shakeMag;

      // ── Hero movement (skipped while dash charge is active) ──────
      let step = 0;
      let dirX = 0, dirY = 0;
      if (!cs.isDashing) {
        const prevX = hero.x, prevY = hero.y;
        const dxw = shortestDx(targetX, hero.x), dyw = targetY - hero.y;
        const dist = Math.hypot(dxw, dyw);
        dirX = dist > 0 ? dxw / dist : 0;
        dirY = dist > 0 ? dyw / dist : 0;

        const altKMove = clamp((-hero.y) / SPACE_LIMIT, 0, 1);
        const ramp     = Math.pow(RAMP_EXP_PER_SEC, streakMs / 1000);
        const maxSpeed = (BASE_MAX_SPEED + pointerSpeed * SPEED_GAIN) * lerp(ALT_SPEED_MIN, ALT_SPEED_MAX, altKMove) * ramp;
        step = clamp(dist, 0, maxSpeed * dt);

        hero.x = normX(hero.x + dirX * step);
        hero.y = clamp(hero.y + dirY * step, -MAX_ALTITUDE, isInOcean(hero.x) ? GROUND_Y + WATER_DEPTH : -hero.r);
        hero.vx    = shortestDx(hero.x, prevX) / Math.max(dt, 0.0001);
        hero.vy    = (hero.y - prevY)           / Math.max(dt, 0.0001);
        hero.speed = lerp(hero.speed, Math.hypot(hero.vx, hero.vy), 0.5);
        hero.angle = lerpAngle(hero.angle, Math.atan2(hero.vy, hero.vx), 0.2);
      }

      // ── Underwater splashes ───────────────────────────────────────
      const wasUnderwater = isUnderwater;
      isUnderwater = isInOcean(hero.x) && hero.y > GROUND_Y;
      if (isUnderwater && !wasUnderwater) {
        for (let i = 0; i < 15; i++) {
          const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 3;
          particles.push({ x: hero.x, y: GROUND_Y, vx: Math.cos(a)*s, vy: Math.sin(a)*s-2, life: 500, age: 0, size: 2+Math.random()*2, color: 'rgba(150,200,255,0.8)' });
        }
      } else if (!isUnderwater && wasUnderwater && hero.y < GROUND_Y) {
        for (let i = 0; i < 12; i++) {
          const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 2.5;
          particles.push({ x: hero.x, y: GROUND_Y, vx: Math.cos(a)*s, vy: Math.sin(a)*s-1.5, life: 450, age: 0, size: 2+Math.random()*2, color: 'rgba(150,200,255,0.8)' });
        }
      }
      if (isUnderwater && Math.random() < 0.3) {
        particles.push({ x: hero.x+(Math.random()-0.5)*10, y: hero.y+(Math.random()-0.5)*10, vx: (Math.random()-0.5)*0.3, vy: -0.5-Math.random()*0.5, life: 800+Math.random()*400, age: 0, size: 2+Math.random()*2, color: 'rgba(200,230,255,0.6)' });
      }

      // ── Sonic boom ────────────────────────────────────────────────
      const speedIncrease = hero.speed - prevSpeed;
      if (!isUnderwater && -hero.y < SONIC_BOOM_ALTITUDE &&
          speedIncrease > SONIC_BOOM_THRESHOLD && now - lastSonicBoomTime > SONIC_BOOM_COOLDOWN) {
        sonicBooms.push({ x: hero.x, y: hero.y, age: 0, maxAge: 600 });
        playSonicBoom();
        shakeMag = Math.max(shakeMag, 8);
        for (let i = 0; i < 20; i++) {
          const a = (Math.PI * 2 * i) / 20;
          particles.push({ x: hero.x, y: hero.y, vx: Math.cos(a)*2, vy: Math.sin(a)*2, life: 400, age: 0, size: 2, color: 'rgba(200,230,255,0.9)', add: true });
        }
        lastSonicBoomTime = now;
      }
      prevSpeed = hero.speed;

      // ── Hero ↔ building collisions ────────────────────────────────
      const curSpeed = step / Math.max(dt, 0.0001);
      for (const b of buildings) {
        if (!b.destroyed && circleRectOverlapWrapped(hero.x, hero.y, hero.r, b)) {
          if (curSpeed >= DESTROY_SPEED) {
            b.destroyed = true; spawnBuildingExplosion(normX(b.x + b.w / 2), b.y + b.h / 2, b.w, b.h, particles); shakeMag = 20;
          } else {
            shakeMag = Math.max(shakeMag, 6);
          }
        }
      }

      // ── Hero ↔ Viltrumite collisions (flying fast = instant kill) ─
      for (let vi = 0; vi < viltrumites.length; vi++) {
        const v = viltrumites[vi];
        if (!v.alive) continue;
        const ddx = shortestDx(hero.x, v.x), ddy = hero.y - v.y;
        if (ddx * ddx + ddy * ddy <= (hero.r + v.r) ** 2) {
          if (curSpeed >= DESTROY_SPEED * 0.9) {
            v.alive = false; spawnDebris(v.x, v.y, particles, 44); shakeMag = Math.max(shakeMag, 12);
          } else {
            shakeMag = Math.max(shakeMag, 6);  // auto-block handles damage at larger radius
          }
        }
      }

      // ── Viltrumite AI — dive toward a building (halted while staggered) ─
      for (let vi = 0; vi < viltrumites.length; vi++) {
        const v = viltrumites[vi];
        if (!v.alive) continue;
        if (cs.staggerMs[vi] > 0) continue;  // staggered: frozen in place

        if (v.targetBldgIdx === null || buildings[v.targetBldgIdx]?.destroyed) {
          const candidates = nearLandBuildings(buildings, v.x, 4000)
            .filter(i => !buildings[i].destroyed);
          v.targetBldgIdx = candidates.length > 0
            ? candidates[Math.floor(Math.random() * candidates.length)]
            : null;
        }

        if (v.targetBldgIdx !== null) {
          const tgt = buildings[v.targetBldgIdx];
          const tx  = normX(tgt.x + tgt.w / 2), ty = tgt.y + tgt.h * 0.5;
          const ddx = shortestDx(tx, v.x), ddy = ty - v.y;
          const d   = Math.hypot(ddx, ddy);
          if (d > 1) {
            const move = VILLAIN_SPEED * dt;
            v.x = normX(v.x + (ddx / d) * move);
            v.y += (ddy / d) * move;
          }
          if (circleRectOverlapWrapped(v.x, v.y, v.r, tgt)) {
            tgt.destroyed = true; buildingsLost++;
            spawnBuildingExplosion(normX(tgt.x + tgt.w / 2), tgt.y + tgt.h / 2, tgt.w, tgt.h, particles);
            shakeMag = Math.max(shakeMag, 22);
            v.targetBldgIdx = null;
          }
        }
      }

      // ── Combat system update ──────────────────────────────────────
      const combatResult = updateCombat(
        cs, dt, now, hero, viltrumites, particles,
        dragging, pointerSX, pointerSY,
        camX, camY, groundScreenY, W,
      );
      shakeMag = Math.max(shakeMag, combatResult.shake);
      if (combatResult.gameOver) {
        gameEnded = true;
        cbRef.current.onGameOver(viltrumites.filter(v => !v.alive).length * 500);
        return;
      }
      // Update angle/speed from dash velocity so sprite faces dash direction
      if (cs.isDashing) {
        hero.speed = lerp(hero.speed, Math.hypot(hero.vx, hero.vy), 0.5);
        hero.angle = lerpAngle(hero.angle, Math.atan2(hero.vy, hero.vx), 0.35);
      }

      // ── Camera (after combat so dash position is current) ────────
      const altK   = clamp((-hero.y) / SPACE_LIMIT, 0, 1);
      const skyK   = clamp((-hero.y) / SKY_DARK_ALTITUDE, 0, 1);
      const anchor = lerp(0.5, 0.02, altK);
      camX = normX(camX + shortestDx(hero.x, camX) * 0.15);
      camY = lerp(camY, hero.y + groundScreenY - H * anchor, 0.12);

      // ── Re-entry heat particles ───────────────────────────────────
      const descent   = clamp((hero.vy - REENTRY_VY_THRESHOLD) / (REENTRY_VY_THRESHOLD * 2), 0, 1);
      const speedNorm = clamp(Math.hypot(hero.vx, hero.vy) / (BASE_MAX_SPEED * 3), 0, 1);
      const reentryK  = (1 - altK) * descent * speedNorm;
      if (reentryK > 0.25) {
        for (let i = 0; i < 3; i++) {
          const a = Math.atan2(-dirY, -dirX) + (Math.random() - 0.5) * 0.6;
          const s = 2 + Math.random() * 3 + reentryK * 3;
          particles.push({ x: normX(hero.x - Math.cos(a) * (8 + Math.random() * 6)), y: hero.y - Math.sin(a) * (8 + Math.random() * 6), vx: Math.cos(a) * s * -0.6, vy: Math.sin(a) * s * -0.6, life: 180 + Math.random() * 220, age: 0, size: 2 + Math.random() * 2, color: '#ffb247', add: true });
        }
      }

      // ── Win / Lose ────────────────────────────────────────────────
      const defeated = viltrumites.filter(v => !v.alive).length;

      if (viltrumites.every(v => !v.alive)) {
        gameEnded = true;
        cbRef.current.onComplete(defeated * 500 + Math.max(0, BUILDINGS_TO_LOSE - buildingsLost) * 300);
        return;
      }
      if (buildingsLost >= BUILDINGS_TO_LOSE || hero.health <= 0) {
        gameEnded = true;
        cbRef.current.onGameOver(defeated * 500);
        return;
      }

      // ── Draw ──────────────────────────────────────────────────────
      ctx.save();
      ctx.translate(shakeX, shakeY);

      drawBackground(ctx, W, H, skyK);
      drawStars(ctx, stars, W, H, camX, camY, groundScreenY, skyK, now);
      drawCloudLayers(ctx, clouds, W, H, camX, camY, groundScreenY, dt, skyK);
      drawSonicBooms(ctx, sonicBooms, W, camX, camY, groundScreenY, dt);
      drawMountainsAndGround(ctx, W, H, camX, camY, groundScreenY, skyK);
      drawOceanZones(ctx, W, H, camX, camY, groundScreenY, now, waterWaveOffsetRef);
      for (const b of buildings) drawBuilding(ctx, b, W, camX, camY, groundScreenY);
      for (const v of viltrumites) drawEnemy(ctx, v, W, camX, camY, groundScreenY, now);
      drawHero(ctx, hero, W, camX, camY, groundScreenY, reentryK, now);
      drawParticles(ctx, particles, W, camX, camY, groundScreenY, dt);

      ctx.restore();

      if (isUnderwater) {
        drawUnderwaterOverlay(
          ctx, W, H,
          worldToScreenX(hero.x, camX, W),
          worldToScreenY(hero.y, camY, groundScreenY),
        );
      }

      // Pass first alive Viltrumite to minimap, or a dummy when all are defeated
      const minimapEnemy: Enemy =
        (viltrumites.find(v => v.alive) as Enemy | undefined)
        ?? { x: 0, y: 0, r: 0, alive: false, health: 0, maxHealth: 0 };
      const noPlanes: Plane[] = [];
      drawMiniMap(ctx, dpr, H, hero, minimapEnemy, buildings, noPlanes, isUnderwater);

      drawCombatEffects(ctx, cs, dpr, W, H, viltrumites, hero, camX, camY, groundScreenY, now);

      drawCampaignHUD(ctx, dpr, W, H, hero, viltrumites, buildingsLost, landBuildingCount, cbRef.current.level);

      raf = requestAnimationFrame(frame);
    }

    raf = requestAnimationFrame(frame);

    return () => {
      gameEnded = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      if ('PointerEvent' in window) {
        canvas.removeEventListener('pointerdown',   onPointerDown);
        canvas.removeEventListener('pointermove',   onPointerMove);
        canvas.removeEventListener('pointerup',     onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerUp);
      } else {
        canvas.removeEventListener('touchstart',  onTouchStart);
        canvas.removeEventListener('touchmove',   onTouchMove);
        canvas.removeEventListener('touchend',    onTouchEnd);
        canvas.removeEventListener('touchcancel', onTouchEnd);
      }
    };
  }, []); // runs once on mount

  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none', cursor: 'crosshair' }}
      />
    </div>
  );
}
