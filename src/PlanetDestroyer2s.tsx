// planet-destroyer/src/PlanetDestroyer2s.tsx
//
// Main game component. Owns: canvas setup, entities, game loop, input.
// All rendering is delegated to renderer.ts.
// All audio is delegated to audio.ts.
// Constants live in constants.ts; types in types.ts; math in worldUtils.ts.

import React, { useEffect, useRef, useState } from "react";

import {
  WORLD_CIRC, GROUND_Y, SPACE_LIMIT, SKY_DARK_ALTITUDE, MAX_ALTITUDE, WATER_DEPTH,
  OCEAN_ZONES,
  RAMP_EXP_PER_SEC, BASE_MAX_SPEED, SPEED_GAIN,
  DESTROY_SPEED, ALT_SPEED_MIN, ALT_SPEED_MAX, REENTRY_VY_THRESHOLD,
  SONIC_BOOM_THRESHOLD, SONIC_BOOM_COOLDOWN, SONIC_BOOM_ALTITUDE,
} from "./constants";

import {
  normX, shortestDx, clamp, lerp, lerpAngle,
  worldToScreenX, worldToScreenY, screenToWorldX,
  isInOcean,
} from "./worldUtils";

import { playSonicBoom } from "./audio";

import {
  drawBackground, drawStars, drawCloudLayers,
  drawMountainsAndGround, drawOceanZones,
  drawBuilding, drawEnemy, drawSonicBooms,
  updatePlane, renderPlane,
  drawHero, drawParticles,
  drawMiniMap, drawUnderwaterOverlay,
} from "./renderer";

import type {
  Particle, SonicBoom, Star, Cloud, CloudLayerCfg,
  Building, Plane, Hero, Enemy,
} from "./types";

// ─── World generation helpers ──────────────────────────────────────────────────

function makeStars(): Star[] {
  const count = Math.round(WORLD_CIRC / 7);
  const yMin = -MAX_ALTITUDE - 1500, yMax = -120, span = yMax - yMin;
  return Array.from({ length: count }, () => ({
    x: Math.random() * WORLD_CIRC,
    y: yMin + Math.random() * span,
    s: Math.random() * 1.8 + 0.25,
    baseA: Math.random() * 0.6 + 0.3,
    tw: Math.random() * 0.9 + 0.25,
    phase: Math.random() * Math.PI * 2,
  }));
}

const LAYER_CFGS: CloudLayerCfg[] = [
  { parallax:0.35, drift:0.0025, count:Math.round(WORLD_CIRC/650),  yMin:-1100, yMax:-880,  alpha:0.20, wMin:110, wMax:200 },
  { parallax:0.55, drift:0.0040, count:Math.round(WORLD_CIRC/900),  yMin:-880,  yMax:-640,  alpha:0.26, wMin:140, wMax:240 },
  { parallax:0.75, drift:0.0060, count:Math.round(WORLD_CIRC/1200), yMin:-640,  yMax:-420,  alpha:0.32, wMin:160, wMax:280 },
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
    const gap = 40 + Math.random() * 90;
    out.push({ x: normX(x), y: -h - 10, w, h, destroyed: false });
    x += w + gap;
  }
  return out;
}

function genPlanes(n = 12): Plane[] {
  return Array.from({ length: n }, () => {
    const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    return {
      x: Math.random() * WORLD_CIRC,
      y: -(320 + Math.random() * 520),
      vx: (0.10 + Math.random() * 0.18) * dir,
      alive: true, dir,
      wobbleT: Math.random() * 1000,
      color: Math.random() < 0.5 ? "#dfe7ff" : "#ffdede",
    };
  });
}

function spawnDebris(
  cx: number, cy: number,
  particles: Particle[],
  count = 28,
): void {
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

// ─── Collision helpers ────────────────────────────────────────────────────────

function circleRectOverlap(cx: number, cy: number, cr: number, r: Building): boolean {
  const nx = clamp(cx, r.x, r.x + r.w), ny = clamp(cy, r.y, r.y + r.h);
  const dx = cx - nx, dy = cy - ny;
  return dx*dx + dy*dy <= cr*cr;
}
function circleRectOverlapWrapped(cx: number, cy: number, cr: number, r: Building): boolean {
  for (const off of [-WORLD_CIRC, 0, WORLD_CIRC]) {
    if (circleRectOverlap(cx, cy, cr, { ...r, x: r.x + off })) return true;
  }
  return false;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function PlanetDestroyer2s(): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [playing, setPlaying] = useState(true);
  const [, setStartedAt] = useState<number>(0);

  useEffect(() => {
    if (!playing) return;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;

    // ── Canvas sizing ──────────────────────────────────────────────────────────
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

    // ── World state ───────────────────────────────────────────────────────────
    const particles: Particle[] = [];
    const sonicBooms: SonicBoom[] = [];
    let stars = makeStars();
    const clouds: { cfg: CloudLayerCfg; items: Cloud[] }[] = [];
    for (const cfg of LAYER_CFGS) clouds.push({ cfg, items: makeCloudsFor(cfg) });

    const buildings = genBuildings();
    const planes    = genPlanes();
    const enemy: Enemy = { x: normX(1400), y: -108, r: 12, alive: true, health: 100, maxHealth: 100 };
    const hero: Hero   = { x: normX(260),  y: -220, r: 12, vx: 0, vy: 0, angle: 0, speed: 0, health: 100, maxHealth: 100, firingHeatVision: false };

    let camX = hero.x, camY = hero.y + groundScreenY - H * 0.5;
    let isUnderwater = false;
    let waterWaveOffsetRef = { value: 0 };

    // ── Timers / streak ────────────────────────────────────────────────────────
    let prevSpeed = 0;
    let lastSonicBoomTime = 0;
    let streakMs = 0;
    let shakeMag = 0;

    // ── Input ──────────────────────────────────────────────────────────────────
    let dragging = false;
    let targetX = hero.x, targetY = hero.y;
    let lastPointerX = hero.x, lastPointerY = hero.y;
    let lastPointerT = performance.now();
    let pointerSpeed = 0;

    function screenToWorldSXY(sx: number, sy: number) {
      return { x: screenToWorldX(sx, camX, W), y: sy + camY - groundScreenY };
    }

    function onPointerDown(e: PointerEvent) {
      canvas.setPointerCapture?.(e.pointerId); dragging = true;
      const r = canvas.getBoundingClientRect();
      const p = screenToWorldSXY(((e.clientX-r.left)/r.width)*W, ((e.clientY-r.top)/r.height)*H);
      targetX=p.x; targetY=p.y; lastPointerX=p.x; lastPointerY=p.y; lastPointerT=performance.now();
    }
    function onPointerMove(e: PointerEvent) {
      if (!dragging) return;
      const r = canvas.getBoundingClientRect();
      const p = screenToWorldSXY(((e.clientX-r.left)/r.width)*W, ((e.clientY-r.top)/r.height)*H);
      targetX=p.x; targetY=p.y;
      const now=performance.now(), dt=now-lastPointerT;
      if (dt>0) {
        const dx=shortestDx(p.x,lastPointerX), dy=p.y-lastPointerY;
        const inst=Math.hypot(dx,dy)/dt;
        pointerSpeed = pointerSpeed*0.6 + inst*0.4;
      }
      lastPointerX=p.x; lastPointerY=p.y; lastPointerT=now;
    }
    function onPointerUp() { dragging = false; }

    function onTouchStart(e: TouchEvent) {
      e.preventDefault(); dragging=true;
      const r=canvas.getBoundingClientRect(), t=e.touches[0]||e.changedTouches[0];
      const p=screenToWorldSXY(((t.clientX-r.left)/r.width)*W, ((t.clientY-r.top)/r.height)*H);
      targetX=p.x; targetY=p.y; lastPointerX=p.x; lastPointerY=p.y; lastPointerT=performance.now();
    }
    function onTouchMove(e: TouchEvent) {
      if (!dragging) return; e.preventDefault();
      const r=canvas.getBoundingClientRect(), t=e.touches[0]||e.changedTouches[0];
      const p=screenToWorldSXY(((t.clientX-r.left)/r.width)*W, ((t.clientY-r.top)/r.height)*H);
      targetX=p.x; targetY=p.y;
      const now=performance.now(), dt=now-lastPointerT;
      if (dt>0) {
        const dx=shortestDx(p.x,lastPointerX), dy=p.y-lastPointerY;
        pointerSpeed = pointerSpeed*0.6 + Math.hypot(dx,dy)/dt*0.4;
      }
      lastPointerX=p.x; lastPointerY=p.y; lastPointerT=now;
    }
    function onTouchEnd() { dragging = false; }

    if ("PointerEvent" in window) {
      canvas.addEventListener("pointerdown",   onPointerDown);
      canvas.addEventListener("pointermove",   onPointerMove);
      canvas.addEventListener("pointerup",     onPointerUp);
      canvas.addEventListener("pointercancel", onPointerUp);
    } else {
      canvas.addEventListener("touchstart",  onTouchStart, { passive: false });
      canvas.addEventListener("touchmove",   onTouchMove,  { passive: false });
      canvas.addEventListener("touchend",    onTouchEnd);
      canvas.addEventListener("touchcancel", onTouchEnd);
    }

    function onResize() {
      const prevW = W; resizeDPR();
      if (Math.abs(W - prevW) > 10) {
        stars = makeStars();
        for (let i = 0; i < clouds.length; i++) clouds[i].items = makeCloudsFor(clouds[i].cfg);
      }
    }
    window.addEventListener("resize", onResize);

    // ── Game loop ──────────────────────────────────────────────────────────────
    let raf = 0, last = performance.now();
    const start = performance.now(); setStartedAt(start);

    function registerHit() { streakMs = 0; }

    function frame(now: number) {
      const dt = now - last; last = now;

      streakMs += dt;
      const ramp = Math.pow(RAMP_EXP_PER_SEC, streakMs / 1000);

      shakeMag *= 0.9;
      const sx = (Math.random() - 0.5) * shakeMag;
      const sy = (Math.random() - 0.5) * shakeMag;

      // ── Hero movement ────────────────────────────────────────────────────────
      const prevX = hero.x, prevY = hero.y;
      const dxw = shortestDx(targetX, hero.x), dyw = targetY - hero.y;
      const dist = Math.hypot(dxw, dyw);
      const dirX = dist > 0 ? dxw / dist : 0;
      const dirY = dist > 0 ? dyw / dist : 0;

      const altKMove = clamp((-hero.y) / SPACE_LIMIT, 0, 1);
      const altMult  = lerp(ALT_SPEED_MIN, ALT_SPEED_MAX, altKMove);
      const maxSpeed = (BASE_MAX_SPEED + pointerSpeed * SPEED_GAIN) * altMult * ramp;
      const step     = clamp(dist, 0, maxSpeed * dt);

      hero.x = normX(hero.x + dirX * step);
      const minY = isInOcean(hero.x) ? GROUND_Y + WATER_DEPTH : -hero.r;
      hero.y = clamp(hero.y + dirY * step, -MAX_ALTITUDE, minY);

      hero.vx = shortestDx(hero.x, prevX) / Math.max(dt, 0.0001);
      hero.vy = (hero.y - prevY)          / Math.max(dt, 0.0001);
      const instSpeed = Math.hypot(hero.vx, hero.vy);
      hero.speed = lerp(hero.speed, instSpeed, 0.5);
      hero.angle = lerpAngle(hero.angle, Math.atan2(hero.vy, hero.vx), 0.2);

      // ── Underwater state ──────────────────────────────────────────────────────
      const wasUnderwater = isUnderwater;
      isUnderwater = isInOcean(hero.x) && hero.y > GROUND_Y;

      if (isUnderwater && !wasUnderwater) {
        for (let i = 0; i < 15; i++) {
          const angle = Math.random() * Math.PI * 2, speed = 1 + Math.random() * 3;
          particles.push({ x:hero.x, y:GROUND_Y, vx:Math.cos(angle)*speed, vy:Math.sin(angle)*speed-2, life:500, age:0, size:2+Math.random()*2, color:"rgba(150,200,255,0.8)" });
        }
      } else if (!isUnderwater && wasUnderwater && hero.y < GROUND_Y) {
        for (let i = 0; i < 12; i++) {
          const angle = Math.random() * Math.PI * 2, speed = 1 + Math.random() * 2.5;
          particles.push({ x:hero.x, y:GROUND_Y, vx:Math.cos(angle)*speed, vy:Math.sin(angle)*speed-1.5, life:450, age:0, size:2+Math.random()*2, color:"rgba(150,200,255,0.8)" });
        }
      }

      if (isUnderwater && Math.random() < 0.3) {
        particles.push({ x:hero.x+(Math.random()-0.5)*10, y:hero.y+(Math.random()-0.5)*10, vx:(Math.random()-0.5)*0.3, vy:-0.5-Math.random()*0.5, life:800+Math.random()*400, age:0, size:2+Math.random()*2, color:"rgba(200,230,255,0.6)" });
      }

      // ── Sonic boom ────────────────────────────────────────────────────────────
      const currentAltitude = -hero.y;
      const speedIncrease   = hero.speed - prevSpeed;
      if (!isUnderwater && currentAltitude < SONIC_BOOM_ALTITUDE &&
          speedIncrease > SONIC_BOOM_THRESHOLD &&
          now - lastSonicBoomTime > SONIC_BOOM_COOLDOWN) {
        sonicBooms.push({ x:hero.x, y:hero.y, age:0, maxAge:600 });
        playSonicBoom();
        shakeMag = Math.max(shakeMag, 8);
        for (let i = 0; i < 20; i++) {
          const angle = (Math.PI * 2 * i) / 20;
          particles.push({ x:hero.x, y:hero.y, vx:Math.cos(angle)*2, vy:Math.sin(angle)*2, life:400, age:0, size:2, color:"rgba(200,230,255,0.9)", add:true });
        }
        lastSonicBoomTime = now;
      }
      prevSpeed = hero.speed;

      // ── Camera ────────────────────────────────────────────────────────────────
      const altK   = clamp((-hero.y) / SPACE_LIMIT, 0, 1);
      const skyK   = clamp((-hero.y) / SKY_DARK_ALTITUDE, 0, 1);
      const anchor = lerp(0.5, 0.02, altK);
      camX = normX(camX + shortestDx(hero.x, camX) * 0.15);
      camY = lerp(camY, hero.y + groundScreenY - H * anchor, 0.12);

      // ── Collisions ────────────────────────────────────────────────────────────
      const curSpeed = step / Math.max(dt, 0.0001);
      for (const b of buildings) {
        if (!b.destroyed && circleRectOverlapWrapped(hero.x, hero.y, hero.r, b)) {
          if (curSpeed >= DESTROY_SPEED) { b.destroyed=true; spawnDebris(hero.x,hero.y,particles,60); shakeMag=16; }
          else { registerHit(); shakeMag=Math.max(shakeMag,6); }
        }
      }
      if (enemy.alive) {
        const dx=shortestDx(hero.x,enemy.x), dy=hero.y-enemy.y;
        if (dx*dx+dy*dy <= (hero.r+enemy.r)**2) {
          if (curSpeed>=DESTROY_SPEED*0.9) { enemy.alive=false; spawnDebris(enemy.x,enemy.y,particles,24); shakeMag=10; }
          else { registerHit(); shakeMag=Math.max(shakeMag,6); }
        }
      }
      for (const p of planes) {
        if (!p.alive) continue;
        updatePlane(p, dt, particles);
        const wy=p.y+Math.sin(p.wobbleT*0.004)*6;
        const dx=shortestDx(hero.x,p.x), dy=hero.y-wy, rr=hero.r+14;
        if (dx*dx+dy*dy<=rr*rr) {
          if (curSpeed>=DESTROY_SPEED*0.8) { p.alive=false; spawnDebris(p.x,wy,particles,32); shakeMag=Math.max(shakeMag,10); }
          else { registerHit(); shakeMag=Math.max(shakeMag,6); }
        }
      }

      // ── Re-entry heat ─────────────────────────────────────────────────────────
      const descent   = clamp((hero.vy - REENTRY_VY_THRESHOLD)/(REENTRY_VY_THRESHOLD*2), 0, 1);
      const speedNorm = clamp(Math.hypot(hero.vx,hero.vy)/(BASE_MAX_SPEED*3), 0, 1);
      const reentryK  = (1 - altK) * descent * speedNorm;

      if (reentryK > 0.25) {
        for (let i = 0; i < 3; i++) {
          const ang = Math.atan2(-dirY, -dirX) + (Math.random()-0.5)*0.6;
          const spd = 2 + Math.random()*3 + reentryK*3;
          particles.push({
            x: normX(hero.x - Math.cos(ang)*(8+Math.random()*6)),
            y: hero.y   - Math.sin(ang)*(8+Math.random()*6),
            vx: Math.cos(ang)*spd*-0.6, vy: Math.sin(ang)*spd*-0.6,
            life:180+Math.random()*220, age:0, size:2+Math.random()*2,
            color:"#ffb247", add:true,
          });
        }
      }

      // ── Draw ──────────────────────────────────────────────────────────────────
      const cam = { camX, camY, groundScreenY };

      ctx.save();
      ctx.translate(sx, sy);

      drawBackground(ctx, W, H, skyK);
      drawStars(ctx, stars, W, H, camX, camY, groundScreenY, skyK, now);
      drawCloudLayers(ctx, clouds, W, H, camX, camY, groundScreenY, dt, skyK);
      drawSonicBooms(ctx, sonicBooms, W, camX, camY, groundScreenY, dt);
      for (const p of planes) renderPlane(ctx, p, W, H, camX, camY, groundScreenY);
      drawMountainsAndGround(ctx, W, H, camX, camY, groundScreenY, skyK);
      drawOceanZones(ctx, W, H, camX, camY, groundScreenY, now, waterWaveOffsetRef);
      for (const b of buildings) drawBuilding(ctx, b, W, camX, camY, groundScreenY);
      drawEnemy(ctx, enemy, W, camX, camY, groundScreenY, now);
      drawHero(ctx, hero, W, camX, camY, groundScreenY, reentryK, now);
      drawParticles(ctx, particles, W, camX, camY, groundScreenY, dt);

      ctx.restore();

      if (isUnderwater) {
        const heroSX = worldToScreenX(hero.x, camX, W);
        const heroSY = worldToScreenY(hero.y, camY, groundScreenY);
        drawUnderwaterOverlay(ctx, W, H, heroSX, heroSY);
      }

      drawMiniMap(ctx, dpr, H, hero, enemy, buildings, planes, isUnderwater);

      raf = requestAnimationFrame(frame);
    }

    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      if ("PointerEvent" in window) {
        canvas.removeEventListener("pointerdown",   onPointerDown);
        canvas.removeEventListener("pointermove",   onPointerMove);
        canvas.removeEventListener("pointerup",     onPointerUp);
        canvas.removeEventListener("pointercancel", onPointerUp);
      } else {
        canvas.removeEventListener("touchstart",  onTouchStart);
        canvas.removeEventListener("touchmove",   onTouchMove);
        canvas.removeEventListener("touchend",    onTouchEnd);
        canvas.removeEventListener("touchcancel", onTouchEnd);
      }
    };
  }, [playing]);

  function replay() {
    setPlaying(false);
    requestAnimationFrame(() => setPlaying(true));
  }

  return (
    <div style={{ position:"fixed", inset:0 }}>
      <canvas
        ref={canvasRef}
        style={{ width:"100%", height:"100%", display:"block", touchAction:"none", cursor:"crosshair" }}
      />
      <button
        onClick={replay}
        style={{
          position:"fixed", left:16, bottom:16,
          padding:"8px 12px", borderRadius:12, border:"1px solid rgba(255,255,255,.3)",
          color:"#fff", background:"rgba(0,0,0,.45)", backdropFilter:"blur(6px)", cursor:"pointer",
        }}
      >
        Replay
      </button>
    </div>
  );
}
