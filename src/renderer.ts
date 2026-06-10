// planet-destroyer/src/renderer.ts
//
// All canvas draw functions. Each function receives only what it needs —
// no globals. Import and call from the main game loop.

import {
  clamp, mixColor,
  worldToScreenX, worldToScreenY, parallaxScreenX,
  normX, isInOcean,
} from "./worldUtils";
import { WORLD_CIRC, GROUND_Y, WATER_DEPTH, OCEAN_ZONES, SPACE_LIMIT } from "./constants";
import type {
  Building, Enemy, Hero, Plane,
  Particle, SonicBoom, Star, Cloud, CloudLayerCfg,
} from "./types";

// ─── Background ────────────────────────────────────────────────────────────────

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  W: number, H: number,
  altK: number,
): void {
  const topSky = mixColor("#9fd3ff", "#0a0f1e", altK);
  const botSky = mixColor("#e7f3ff", "#0b0b14", altK);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, topSky);
  g.addColorStop(1, botSky);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const sunAlpha = 1 - altK;
  if (sunAlpha > 0.03) {
    ctx.globalAlpha = sunAlpha * 0.85;
    ctx.beginPath();
    ctx.arc(90, 90, 40, 0, Math.PI * 2);
    ctx.fillStyle = "#ffe07a";
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// ─── Stars ─────────────────────────────────────────────────────────────────────

export function drawStars(
  ctx: CanvasRenderingContext2D,
  stars: Star[],
  W: number, H: number,
  camX: number, camY: number, groundScreenY: number,
  altK: number,
  timeMs: number,
): void {
  const vis = clamp(altK * 1.2 - 0.05, 0, 1);
  if (vis <= 0) return;
  for (const s of stars) {
    const sx = worldToScreenX(s.x, camX, W);
    const sy = worldToScreenY(s.y, camY, groundScreenY);
    if (sx < -2 || sx > W + 2 || sy < -2 || sy > H + 2) continue;
    const tw = 0.6 + 0.4 * Math.sin(timeMs * 0.004 * s.tw + s.phase);
    const a = clamp(s.baseA * tw * (0.2 + 1.3 * vis), 0, 1);
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.fillRect(sx, sy, s.s, s.s);
  }
}

// ─── Clouds ────────────────────────────────────────────────────────────────────

export function drawCloudLayers(
  ctx: CanvasRenderingContext2D,
  clouds: { cfg: CloudLayerCfg; items: Cloud[] }[],
  W: number, H: number,
  camX: number, camY: number, groundScreenY: number,
  dt: number, altK: number,
): void {
  for (const layer of clouds) {
    const { cfg, items } = layer;
    for (const c of items) c.x = normX(c.x + cfg.drift * dt);
    for (const c of items) {
      const sx = parallaxScreenX(c.x, camX, cfg.parallax, W);
      const sy = worldToScreenY(c.y, camY, groundScreenY);
      const w = c.w, h = c.w * 0.45;
      if (sx < -w - 40 || sx > W + w + 40 || sy < -h - 40 || sy > H + 40) continue;
      const a = c.a * (0.8 - 0.4 * altK);
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(sx, sy,          w * 0.45, h * 0.55, 0, 0, Math.PI * 2);
      ctx.ellipse(sx - w * 0.25,   sy + h * 0.05, w * 0.35, h * 0.45, 0, 0, Math.PI * 2);
      ctx.ellipse(sx + w * 0.25,   sy + h * 0.10, w * 0.40, h * 0.50, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// ─── Mountains & Ground ────────────────────────────────────────────────────────

export function drawMountainsAndGround(
  ctx: CanvasRenderingContext2D,
  W: number, H: number,
  camX: number, camY: number, groundScreenY: number,
  altK: number,
): void {
  const gy = worldToScreenY(GROUND_Y, camY, groundScreenY);

  // Ground segments (skip ocean zones)
  for (let segStart = 0; segStart < WORLD_CIRC; segStart += 50) {
    const segMidX = normX(segStart + 25);
    if (!isInOcean(segMidX)) {
      const sx1 = worldToScreenX(segStart, camX, W);
      const sx2 = worldToScreenX(segStart + 50, camX, W);
      ctx.fillStyle = "#3a3a3a";
      ctx.fillRect(sx1, gy, sx2 - sx1, Math.max(0, H - gy));
    }
  }

  // Road (land only)
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 16]);
  ctx.beginPath();
  let prevInOcean = isInOcean(0);
  for (let x = 0; x <= WORLD_CIRC; x += 10) {
    const inOcean = isInOcean(x);
    const sx = worldToScreenX(x, camX, W);
    if (!inOcean && !prevInOcean) {
      if (x === 0) ctx.moveTo(sx, gy - 20);
      else         ctx.lineTo(sx, gy - 20);
    } else if (!inOcean && prevInOcean) {
      ctx.moveTo(sx, gy - 20);
    }
    prevInOcean = inOcean;
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Mountains
  const segs: [number, number][] = [
    [0,-100],[W*0.15,-170],[W*0.3,-100],[W*0.45,-160],
    [W*0.65,-110],[W,-160],[W,0],[0,0],
  ];
  ctx.fillStyle = mixColor("#acc9e8", "#324a6a", altK * 0.8);
  ctx.beginPath();
  ctx.moveTo(segs[0][0], worldToScreenY(GROUND_Y + segs[0][1], camY, groundScreenY));
  for (let i = 1; i < segs.length; i++) {
    ctx.lineTo(segs[i][0], worldToScreenY(GROUND_Y + segs[i][1], camY, groundScreenY));
  }
  ctx.closePath();
  ctx.fill();
}

// ─── Ocean ─────────────────────────────────────────────────────────────────────

export function drawOceanZones(
  ctx: CanvasRenderingContext2D,
  W: number, H: number,
  camX: number, camY: number, groundScreenY: number,
  timeMs: number,
  waterWaveOffsetRef: { value: number },
): void {
  waterWaveOffsetRef.value = (timeMs * 0.05) % (Math.PI * 2);
  const waveOffset = waterWaveOffsetRef.value;

  for (const zone of OCEAN_ZONES) {
    const zoneStartSX  = worldToScreenX(zone.startX, camX, W);
    const zoneEndSX    = worldToScreenX(zone.endX, camX, W);
    const waterY       = worldToScreenY(GROUND_Y, camY, groundScreenY);
    const waterBottomY = worldToScreenY(GROUND_Y + WATER_DEPTH, camY, groundScreenY);

    const gradient = ctx.createLinearGradient(0, waterY, 0, waterBottomY);
    gradient.addColorStop(0, "rgba(30, 144, 255, 0.7)");
    gradient.addColorStop(1, "rgba(0, 50, 150, 0.9)");
    ctx.fillStyle = gradient;
    ctx.fillRect(zoneStartSX, waterY, zoneEndSX - zoneStartSX, Math.max(0, H - waterY));

    // Animated surface
    ctx.strokeStyle = "rgba(100, 200, 255, 0.8)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    let first = true;
    for (let x = zone.startX; x <= zone.endX; x += 5) {
      const sx = worldToScreenX(x, camX, W);
      const wave = Math.sin(x * 0.02 + waveOffset) * 3;
      const sy = waterY + wave;
      if (first) { ctx.moveTo(sx, sy); first = false; }
      else         ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    // Highlight
    ctx.strokeStyle = "rgba(255, 255, 255, 0.4)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    first = true;
    for (let x = zone.startX; x <= zone.endX; x += 5) {
      const sx = worldToScreenX(x, camX, W);
      const wave = Math.sin(x * 0.02 + waveOffset) * 3;
      const sy = waterY + wave - 2;
      if (first) { ctx.moveTo(sx, sy); first = false; }
      else         ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  }
}

// ─── Building ──────────────────────────────────────────────────────────────────

export function drawBuilding(
  ctx: CanvasRenderingContext2D,
  b: Building,
  W: number,
  camX: number, camY: number, groundScreenY: number,
): void {
  if (b.destroyed) return;
  if (isInOcean(b.x)) return;
  const sx = worldToScreenX(b.x, camX, W);
  const sy = worldToScreenY(b.y, camY, groundScreenY);
  if (sx + b.w < -10 || sx - b.w > W + 10) return;

  // Deterministic palette keyed to building position — 5 styles
  const idx = ((b.x / 90) | 0) % 5;
  const FACE  = ['#7d8fa0','#9a8870','#7a9080','#8878a0','#a09090'][idx];
  const SHADE = ['#5a6878','#7a6a54','#5a6e60','#665a80','#7a6a6a'][idx];
  const TRIM  = ['#4e5c6a','#6a5c48','#4e6054','#564c6e','#685a5a'][idx];
  const W_LIT = ['#fff5c0','#ffe8a0','#d0ffcc','#e0d0ff','#ffd0d0'][idx];
  const W_DRK = ['#1a2230','#251a0a','#101e14','#14101e','#200e0e'][idx];

  // ── Main facade ────────────────────────────────────────────────
  ctx.fillStyle = FACE;
  ctx.fillRect(sx, sy, b.w, b.h);

  // Right-edge shadow strip — fake 3-D depth
  ctx.fillStyle = SHADE;
  ctx.fillRect(sx + b.w - 6, sy, 6, b.h);

  // Subtle horizontal floor-separation lines
  ctx.strokeStyle = TRIM;
  ctx.lineWidth = 0.7;
  ctx.globalAlpha = 0.45;
  for (let wy = b.y + 18; wy < b.y + b.h - 10; wy += 18) {
    const lsy = worldToScreenY(wy, camY, groundScreenY);
    ctx.beginPath(); ctx.moveTo(sx, lsy); ctx.lineTo(sx + b.w - 6, lsy); ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // ── Window grid (deterministic lit / dark per cell) ────────────
  const WIN_W = 8, WIN_H = 6, COL_START = 8, COL_STEP = 18, ROW_STEP = 18;
  for (let wy = b.y + 12; wy < b.y + b.h - 14; wy += ROW_STEP) {
    const wsy = worldToScreenY(wy, camY, groundScreenY);
    for (let col = COL_START; col + WIN_W < b.w - 6; col += COL_STEP) {
      const seed = (((b.x * 3 + wy * 7 + col * 11) | 0) >>> 0) % 13;
      ctx.fillStyle = seed > 3 ? W_LIT : W_DRK;
      ctx.fillRect(sx + col, wsy, WIN_W, WIN_H);
    }
  }

  // ── Base / lobby ───────────────────────────────────────────────
  ctx.fillStyle = TRIM;
  ctx.fillRect(sx, sy + b.h - 10, b.w, 10);
  const entW = Math.min(b.w * 0.38, 26);
  ctx.fillStyle = '#12181e';
  ctx.fillRect(sx + (b.w - entW) / 2, sy + b.h - 10, entW, 10);

  // ── Rooftop ────────────────────────────────────────────────────
  ctx.fillStyle = TRIM;
  ctx.fillRect(sx, sy, b.w, 3);                          // parapet cap
  if (b.h > 110) {                                       // AC unit on taller towers
    ctx.fillStyle = SHADE;
    ctx.fillRect(sx + b.w * 0.58, sy - 5, Math.max(b.w * 0.22, 12), 5);
  }
}

// ─── Enemy (Viltrumite) ─────────────────────────────────────────────────────────

// Inner body painter — called once for the ghost pass and once for the main pass.
function drawViltrumiteBody(
  ctx: CanvasRenderingContext2D,
  s: number,
  timeMs: number,
): void {
  const DARK_RED  = '#8B0000';
  const BLACK_ARM = '#3A0000';
  const ARMOR     = '#4B0A0A';
  const TRIM      = '#7A1515';
  const SKIN      = '#C8906A';
  const HAIR      = '#1A0800';
  const CAPE_DARK = '#550000';

  // ── Animation values ──────────────────────────────────────────
  const capeFlutter = Math.sin(timeMs * 0.009) * 3 * s;
  const bobY        = Math.sin(timeMs * 0.0035 + 1.5) * 3 * s;
  const hoverWobble = Math.sin(timeMs * 0.005  + 1.5) * 0.03;
  // breathK scales torso X ±3 % — subtle chest expansion
  const breathK     = 1 + Math.sin(timeMs * 0.004) * 0.03;
  // eyeGlow animates the bright pupil radius for a menacing pulse
  const eyeGlow     = (2 + Math.sin(timeMs * 0.01) * 0.5) * s;
  // armBob bobs fists in opposite phase — ready-to-strike look
  const armBob      = Math.sin(timeMs * 0.006) * 2 * s;

  ctx.save();
  ctx.translate(0, bobY);
  ctx.rotate(hoverWobble);

  // ── Tattered dark cape with flutter ───────────────────────────
  ctx.fillStyle = CAPE_DARK;
  ctx.beginPath();
  ctx.moveTo(-5 * s, -18 * s);
  ctx.lineTo(5 * s, -18 * s);
  ctx.lineTo(9 * s,  18 * s);
  ctx.lineTo(6 * s,  26 * s + capeFlutter);           // tatter right
  ctx.lineTo(3 * s,  20 * s + capeFlutter * 0.5);
  ctx.lineTo(0,       28 * s - capeFlutter);           // centre (opposite phase)
  ctx.lineTo(-2 * s,  21 * s - capeFlutter * 0.5);
  ctx.lineTo(-5 * s,  27 * s + capeFlutter * 0.8);    // tatter left
  ctx.lineTo(-9 * s,  17 * s);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(110,0,0,0.5)';
  ctx.lineWidth = 0.8 * s;
  ctx.beginPath();
  ctx.moveTo(0, -16 * s);
  ctx.lineTo(2 * s, 18 * s);
  ctx.stroke();

  // ── Torso with breathing scale on X ───────────────────────────
  const bx = (x: number) => x * breathK;
  ctx.fillStyle = ARMOR;
  ctx.beginPath();
  ctx.moveTo(bx(-9 * s), -17 * s); ctx.lineTo(bx(9 * s), -17 * s);
  ctx.lineTo(bx(11 * s), 0);       ctx.lineTo(bx(-11 * s), 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = TRIM;
  ctx.beginPath();
  ctx.moveTo(bx(-5 * s), -16 * s); ctx.lineTo(0, -18 * s);
  ctx.lineTo(bx(5 * s),  -16 * s); ctx.lineTo(bx(4 * s),  -8 * s);
  ctx.lineTo(0,            -6 * s); ctx.lineTo(bx(-4 * s), -8 * s);
  ctx.closePath();
  ctx.fill();

  // Shoulder pads (not scaled with breath — they're external armour)
  ctx.fillStyle = DARK_RED;
  ctx.beginPath();
  ctx.ellipse(-11 * s, -17 * s, 5 * s, 4 * s, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(11 * s, -17 * s, 5 * s, 4 * s, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // ── Lower body / legs ──────────────────────────────────────────
  ctx.fillStyle = ARMOR;
  ctx.beginPath();
  ctx.moveTo(-11 * s, 0);  ctx.lineTo(11 * s, 0);
  ctx.lineTo(12 * s, 12 * s); ctx.lineTo(-12 * s, 12 * s);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = BLACK_ARM;
  ctx.fillRect(-12 * s, 12 * s,  7 * s, 10 * s);
  ctx.fillRect(  5 * s, 12 * s,  7 * s, 10 * s);

  // ── Arms — opposite bob on each fist ──────────────────────────
  ctx.fillStyle = ARMOR;
  // Left arm
  ctx.beginPath();
  ctx.moveTo(-9 * s, -15 * s);
  ctx.lineTo(-17 * s, -8 * s + armBob); ctx.lineTo(-15 * s, 0 + armBob);
  ctx.lineTo(-9 * s, -4 * s);
  ctx.closePath();
  ctx.fill();
  // Right arm (opposite phase)
  ctx.beginPath();
  ctx.moveTo(9 * s, -15 * s);
  ctx.lineTo(17 * s, -8 * s - armBob); ctx.lineTo(15 * s, 0 - armBob);
  ctx.lineTo(9 * s, -4 * s);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = SKIN;
  ctx.beginPath(); ctx.arc(-15 * s, -3 * s + armBob,  3.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc( 15 * s, -3 * s - armBob,  3.5 * s, 0, Math.PI * 2); ctx.fill();

  // ── Head ───────────────────────────────────────────────────────
  const headY = -28 * s;

  ctx.fillStyle = SKIN;
  ctx.fillRect(-3 * s, -20 * s, 6 * s, 5 * s);     // neck
  ctx.beginPath(); ctx.arc(0, headY, 10 * s, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = HAIR;
  ctx.beginPath(); ctx.arc(0, headY, 10 * s, Math.PI * 1.1, Math.PI * 1.9); ctx.fill();
  ctx.fillRect(-10 * s, headY - 5 * s, 5 * s, 9 * s);
  ctx.fillRect(  5 * s, headY - 5 * s, 5 * s, 9 * s);

  ctx.fillStyle = '#7A5035';
  ctx.beginPath();
  ctx.moveTo(-7 * s, headY - 3 * s); ctx.lineTo(-1 * s, headY - 5 * s);
  ctx.lineTo( 1 * s, headY - 5 * s); ctx.lineTo( 7 * s, headY - 3 * s);
  ctx.lineTo( 6 * s, headY - 1 * s); ctx.lineTo( 0,     headY - 3.5 * s);
  ctx.lineTo(-6 * s, headY - 1 * s);
  ctx.closePath(); ctx.fill();

  // ── Eyes — outer sclera + animated glow pupil ─────────────────
  ctx.fillStyle = '#CC2200';
  ctx.beginPath(); ctx.ellipse(-3.5 * s, headY + 0.5 * s, 3 * s, 2 * s, -0.15, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse( 3.5 * s, headY + 0.5 * s, 3 * s, 2 * s,  0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#FF4400';
  ctx.beginPath(); ctx.arc(-3.5 * s, headY + 0.5 * s, eyeGlow, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc( 3.5 * s, headY + 0.5 * s, eyeGlow, 0, Math.PI * 2); ctx.fill();

  // ── Drooping mustache ─────────────────────────────────────────
  ctx.fillStyle = HAIR;
  ctx.beginPath();
  ctx.moveTo(-0.5 * s, headY + 4 * s);
  ctx.quadraticCurveTo(-5 * s, headY + 4 * s, -8 * s, headY + 8.5 * s);
  ctx.lineTo(-7 * s, headY + 9.5 * s);
  ctx.quadraticCurveTo(-4 * s, headY + 6 * s, -0.5 * s, headY + 5.5 * s);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0.5 * s, headY + 4 * s);
  ctx.quadraticCurveTo(5 * s, headY + 4 * s, 8 * s, headY + 8.5 * s);
  ctx.lineTo(7 * s, headY + 9.5 * s);
  ctx.quadraticCurveTo(4 * s, headY + 6 * s, 0.5 * s, headY + 5.5 * s);
  ctx.closePath(); ctx.fill();

  ctx.restore(); // undo bobY + hoverWobble
}

export function drawEnemy(
  ctx: CanvasRenderingContext2D,
  enemy: Enemy,
  W: number,
  camX: number, camY: number, groundScreenY: number,
  timeMs: number,
): void {
  if (!enemy.alive) return;
  const sx = worldToScreenX(enemy.x, camX, W);
  const sy = worldToScreenY(enemy.y, camY, groundScreenY);
  if (sx < -60 || sx > W + 60) return;

  const s = enemy.r / 12;

  ctx.save();
  ctx.translate(sx, sy);

  // ── Motion blur ghost (enemies are always diving — trail appears above) ────
  ctx.save();
  ctx.translate(0, -5 * s);
  ctx.globalAlpha = 0.15;
  drawViltrumiteBody(ctx, s, timeMs);
  ctx.restore();

  // ── Main sprite ───────────────────────────────────────────────
  drawViltrumiteBody(ctx, s, timeMs);

  ctx.restore();
}

// ─── Sonic booms ───────────────────────────────────────────────────────────────

export function drawSonicBooms(
  ctx: CanvasRenderingContext2D,
  sonicBooms: SonicBoom[],
  W: number,
  camX: number, camY: number, groundScreenY: number,
  dt: number,
): void {
  for (let i = sonicBooms.length - 1; i >= 0; i--) {
    const boom = sonicBooms[i];
    boom.age += dt;
    if (boom.age >= boom.maxAge) { sonicBooms.splice(i, 1); continue; }

    const progress = boom.age / boom.maxAge;
    const sx = worldToScreenX(boom.x, camX, W);
    const sy = worldToScreenY(boom.y, camY, groundScreenY);

    for (let j = 0; j < 3; j++) {
      const offset = j * 0.15;
      const ringProgress = clamp((progress - offset) / (1 - offset), 0, 1);
      if (ringProgress > 0) {
        const radius    = ringProgress * 120;
        const alpha     = (1 - ringProgress) * 0.6;
        const thickness = 3 * (1 - ringProgress);

        ctx.strokeStyle = `rgba(200, 230, 255, ${alpha})`;
        ctx.lineWidth = thickness;
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.5})`;
        ctx.lineWidth = thickness * 0.5;
        ctx.stroke();
      }
    }
  }
}

// ─── Planes ────────────────────────────────────────────────────────────────────

export function updatePlane(
  p: Plane,
  dt: number,
  particles: Particle[],
): void {
  p.x = normX(p.x + p.vx * dt);
  p.wobbleT += dt;
  if (Math.random() < 0.25) {
    const wobble = Math.sin(p.wobbleT * 0.004) * 6;
    particles.push({
      x: normX(p.x - p.dir * 16), y: p.y + wobble + 2,
      vx: -p.dir * 0.05 + (Math.random() - 0.5) * 0.02,
      vy: (Math.random() - 0.5) * 0.02,
      life: 900, age: 0, size: 2, color: "rgba(255,255,255,0.9)",
    });
  }
}

export function renderPlane(
  ctx: CanvasRenderingContext2D,
  p: Plane,
  W: number, H: number,
  camX: number, camY: number, groundScreenY: number,
): void {
  if (!p.alive) return;
  const wobble = Math.sin(p.wobbleT * 0.004) * 6;
  const sx = worldToScreenX(p.x, camX, W);
  const sy = worldToScreenY(p.y + wobble, camY, groundScreenY);
  if (sx < -80 || sx > W + 80 || sy < -60 || sy > H + 60) return;

  ctx.save();
  ctx.translate(sx, sy);
  if (p.dir < 0) ctx.scale(-1, 1);

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(20,30,50,0.8)";

  ctx.fillStyle = p.color;
  ctx.beginPath();
  ctx.moveTo(-18,0); ctx.lineTo(18,0); ctx.lineTo(8,-6); ctx.lineTo(-8,-6);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  ctx.fillStyle = "#c6cbd6";
  ctx.beginPath(); ctx.moveTo(0,-6); ctx.lineTo(12,-18); ctx.lineTo(-12,-18);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  ctx.fillStyle = "#b2b7c2";
  ctx.fillRect(-16,-2,6,2); ctx.strokeRect(-16,-2,6,2);

  ctx.restore();
}

// ─── Hero (Superman) ───────────────────────────────────────────────────────────

// Inner body painter — called once for the ghost pass and once for the main pass.
// Heat vision is drawn separately in drawHero so the ghost never shows it.
function drawSupermanBody(
  ctx: CanvasRenderingContext2D,
  s: number,
  speedK: number,
  timeMs: number,
  reentryK: number,
): void {
  const BLUE   = '#1546B0';
  const RED    = '#CC0000';
  const YELLOW = '#FFD700';
  const SKIN   = '#F5C5A0';
  const HAIR   = '#1A0800';

  // ── Animation values ──────────────────────────────────────────
  const hovering    = 1 - speedK;
  // Cape tip flutters constantly regardless of speed
  const capeFlutter = Math.sin(timeMs * 0.008) * 3 * s;
  // Gentle bob when near-stationary
  const bobY        = hovering * Math.sin(timeMs * 0.003) * 2 * s;
  // Subtle body-angle sway when hovering
  const hoverWobble = hovering * Math.sin(timeMs * 0.005) * 0.03;
  // Forward fist punches out faster at higher speed
  const armExtend   = clamp((speedK - 0.4) / 0.6, 0, 1) * 5 * s;
  // Hair curl endpoint oscillates slightly
  const curlEnd     = Math.PI * 0.9 + Math.sin(timeMs * 0.007) * 0.1;

  ctx.save();
  ctx.translate(0, bobY);
  ctx.rotate(hoverWobble);

  // ── Red cape — flutters + streams with speed ───────────────────
  const capeLen    = (28 + 60 * speedK) * s;
  const capeSpread = (10 + 18 * speedK) * s;

  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(2 * s, -5 * s);
  ctx.quadraticCurveTo(
    -capeLen * 0.35, -(capeSpread * 0.7 + capeFlutter * 0.6),
    -capeLen, -(capeSpread + capeFlutter),
  );
  ctx.lineTo(-capeLen, capeSpread - capeFlutter * 0.7);
  ctx.quadraticCurveTo(-capeLen * 0.35, capeSpread * 0.7, 2 * s, 5 * s);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(90,0,0,0.45)';
  ctx.lineWidth = s;
  ctx.beginPath();
  ctx.moveTo(0, -1 * s);
  ctx.quadraticCurveTo(-capeLen * 0.4, capeSpread * 0.2, -capeLen * 0.85, capeSpread * 0.7);
  ctx.stroke();

  // ── Re-entry glow ──────────────────────────────────────────────
  if (reentryK > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(-6 * s, 0, 2 * s, -10 * s, 0, 20 * s);
    glow.addColorStop(0, `rgba(255,196,64,${0.6 * reentryK})`);
    glow.addColorStop(1, 'rgba(255,96,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(-12 * s, 0, 22 * s + 30 * s * reentryK, 10 * s + 20 * s * reentryK, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ── Blue torso ─────────────────────────────────────────────────
  ctx.fillStyle = BLUE;
  ctx.beginPath();
  ctx.moveTo(0, -9 * s); ctx.lineTo(16 * s, -7 * s);
  ctx.lineTo(15 * s, 9 * s); ctx.lineTo(0, 9 * s);
  ctx.closePath(); ctx.fill();

  // ── Red trunks ─────────────────────────────────────────────────
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(1 * s, 3 * s); ctx.lineTo(15 * s, 3 * s);
  ctx.lineTo(14 * s, 9 * s); ctx.lineTo(1 * s, 9 * s);
  ctx.closePath(); ctx.fill();

  // ── Yellow belt + buckle ───────────────────────────────────────
  ctx.fillStyle = YELLOW;
  ctx.fillRect(1 * s, 2.5 * s, 14 * s, 2 * s);
  ctx.fillRect(6 * s, 1.8 * s, 4 * s, 3.4 * s);

  // ── S-shield ──────────────────────────────────────────────────
  ctx.fillStyle = YELLOW;
  ctx.beginPath();
  ctx.moveTo(8 * s,   -9 * s);   ctx.lineTo(12 * s,  -7.5 * s);
  ctx.lineTo(12 * s,  -3.5 * s); ctx.lineTo(9.5 * s, -1.5 * s);
  ctx.lineTo(5 * s,   -2.5 * s); ctx.lineTo(5 * s,   -7.5 * s);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = RED; ctx.lineWidth = 1.3 * s; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(9.5 * s, -7 * s,   2 * s, -0.2,        Math.PI,       false);
  ctx.arc(8 * s,   -4.5 * s, 2 * s, Math.PI * 2, Math.PI * 0.9, false);
  ctx.stroke(); ctx.lineCap = 'butt';

  // ── Blue arm — fist punches forward faster at speed ────────────
  ctx.fillStyle = BLUE;
  ctx.beginPath();
  ctx.moveTo(14 * s,              -7 * s);
  ctx.lineTo(22 * s + armExtend,  -3 * s);
  ctx.lineTo(20 * s + armExtend,   1 * s);
  ctx.lineTo(14 * s,               8 * s);
  ctx.closePath(); ctx.fill();

  // ── Blue legs ─────────────────────────────────────────────────
  ctx.fillStyle = BLUE;
  ctx.beginPath();
  ctx.moveTo(1 * s, 9 * s); ctx.lineTo(7 * s, 9 * s);
  ctx.lineTo((5 - 4 * speedK) * s, 21 * s);
  ctx.lineTo((-2 - 3 * speedK) * s, 21 * s);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8 * s, 9 * s); ctx.lineTo(14 * s, 9 * s);
  ctx.lineTo((12 + 2 * speedK) * s, 21 * s); ctx.lineTo(6 * s, 21 * s);
  ctx.closePath(); ctx.fill();

  // ── Red boots + yellow tops ───────────────────────────────────
  ctx.fillStyle = RED;
  ctx.fillRect((-2 - 3 * speedK) * s, 19 * s, 9 * s, 6 * s);
  ctx.fillRect(6 * s, 19 * s, 8 * s, 6 * s);
  ctx.fillStyle = YELLOW;
  ctx.fillRect((-2 - 3 * speedK) * s, 19 * s, 9 * s, 1.8 * s);
  ctx.fillRect(6 * s, 19 * s, 8 * s, 1.8 * s);

  // ── Head ──────────────────────────────────────────────────────
  const headX = 13 * s, headY = -16 * s, headR = 8 * s;

  ctx.fillStyle = SKIN;
  ctx.beginPath(); ctx.arc(headX, headY, headR, 0, Math.PI * 2); ctx.fill();

  // Hair: top arc + curl with animated endpoint
  ctx.fillStyle = HAIR;
  ctx.beginPath();
  ctx.arc(headX, headY, headR, Math.PI * 1.1, Math.PI * 1.9);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(headX + 1 * s, headY - headR + 2 * s, headR * 0.55, Math.PI * 0.05, curlEnd);
  ctx.fill();

  // Eyes
  ctx.fillStyle = '#9DDAFF';
  ctx.beginPath();
  ctx.ellipse(headX + 3.5 * s, headY - 0.5 * s, 2.5 * s, 1.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2277CC';
  ctx.beginPath();
  ctx.arc(headX + 4 * s, headY - 0.5 * s, 1.2 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore(); // undo bobY + hoverWobble
}

export function drawHero(
  ctx: CanvasRenderingContext2D,
  hero: Hero,
  W: number,
  camX: number, camY: number, groundScreenY: number,
  reentryK: number,
  timeMs: number,
): void {
  const mag = Math.hypot(hero.vx, hero.vy);
  const facing = mag > 0.01 ? Math.atan2(hero.vy, hero.vx) : hero.angle;
  const hx = worldToScreenX(hero.x, camX, W);
  const hy = worldToScreenY(hero.y, camY, groundScreenY);

  const s      = hero.r / 16;
  const speedK = clamp(hero.speed * 350, 0, 1);

  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(facing);

  // ── Motion blur ghost — translucent copy slightly behind ───────
  if (speedK > 0.3) {
    const blurK = clamp((speedK - 0.3) / 0.7, 0, 1);
    ctx.save();
    ctx.translate(-7 * s * blurK, 0);   // offset backward in flight direction
    ctx.globalAlpha = 0.2 * blurK;
    drawSupermanBody(ctx, s, speedK, timeMs, reentryK);
    ctx.restore();
  }

  // ── Main sprite ───────────────────────────────────────────────
  drawSupermanBody(ctx, s, speedK, timeMs, reentryK);

  // ── Heat vision — main pass only, uses real eye position ───────
  if (hero.firingHeatVision) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const headX = 13 * s, headY = -16 * s, headR = 8 * s;
    const eyeBaseX = headX + headR * 0.85;
    const beamLen  = 280;
    for (const oy of [-1.5 * s, 0.5 * s]) {
      const eyeY = headY + oy;
      const g = ctx.createLinearGradient(eyeBaseX, eyeY, eyeBaseX + beamLen, eyeY);
      g.addColorStop(0,    'rgba(255,60,0,1)');
      g.addColorStop(0.35, 'rgba(255,30,0,0.65)');
      g.addColorStop(1,    'rgba(200,0,0,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 2.5 * s; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(eyeBaseX, eyeY); ctx.lineTo(eyeBaseX + beamLen, eyeY);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,240,200,0.95)'; ctx.lineWidth = 0.7 * s;
      ctx.beginPath();
      ctx.moveTo(eyeBaseX, eyeY); ctx.lineTo(eyeBaseX + beamLen * 0.3, eyeY);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

// ─── Particles ─────────────────────────────────────────────────────────────────

export function drawParticles(
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
  W: number,
  camX: number, camY: number, groundScreenY: number,
  dt: number,
): void {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    p.vy += 0.7 * (dt / 16);
    p.x = normX(p.x + p.vx);
    p.y += p.vy;
    const life = clamp(1 - p.age / p.life, 0, 1);
    if (life <= 0) { particles.splice(i, 1); continue; }
    ctx.globalAlpha = life;
    if (p.add) ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = p.color || "#9aa6b2";
    ctx.fillRect(
      worldToScreenX(p.x, camX, W),
      worldToScreenY(p.y, camY, groundScreenY),
      p.size, p.size,
    );
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }
}

// ─── Mini-map ──────────────────────────────────────────────────────────────────

export function drawMiniMap(
  ctx: CanvasRenderingContext2D,
  dpr: number,
  H: number,
  hero: Hero,
  enemy: Enemy,
  buildings: Building[],
  planes: Plane[],
  isUnderwater: boolean,
): void {
  const cx = 96, cy = H - 96, R = 60;
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.35)";
  ctx.strokeStyle = "rgba(255,255,255,.25)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(cx - 80, cy - 80, 160, 160, 14);
  ctx.fill(); ctx.stroke();

  ctx.translate(cx, cy);
  ctx.strokeStyle = "rgba(255,255,255,.85)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();

  ctx.strokeStyle = "rgba(255,255,255,.55)";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const r1 = R - (i % 3 === 0 ? 10 : 6), r2 = R - 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a)*r1, Math.sin(a)*r1);
    ctx.lineTo(Math.cos(a)*r2, Math.sin(a)*r2);
    ctx.stroke();
  }

  const drawDot = (x: number, color: string, rad = 3) => {
    const ang = -Math.PI / 2 + (x / WORLD_CIRC) * Math.PI * 2;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(Math.cos(ang)*R, Math.sin(ang)*R, rad, 0, Math.PI * 2);
    ctx.fill();
  };

  for (const b of buildings) if (!b.destroyed) drawDot(b.x, "rgba(180,220,255,.9)", 2.5);
  if (enemy.alive) drawDot(enemy.x, "rgba(255,120,120,.95)", 3);
  for (const p of planes) if (p.alive) drawDot(p.x, "#7cd2ff", 2.5);
  drawDot(hero.x, "#fff", 4.2);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const lonDeg = Math.round(((hero.x / WORLD_CIRC) * 360 + 360) % 360);
  const alt = Math.round(-hero.y);
  ctx.fillStyle = "white";
  ctx.font = "12px system-ui,-apple-system,Segoe UI,Roboto";
  ctx.fillText(`Longitude: ${lonDeg}°`,          cx - 70, cy + 74);
  ctx.fillText(`Altitude: ${alt}`,                cx - 70, cy + 92);
  ctx.fillText(`Underwater: ${isUnderwater ? "YES" : "NO"}`, cx - 70, cy + 110);
  ctx.restore();
}

// ─── Underwater overlay ────────────────────────────────────────────────────────

export function drawUnderwaterOverlay(
  ctx: CanvasRenderingContext2D,
  W: number, H: number,
  heroSX: number, heroSY: number,
): void {
  ctx.save();
  ctx.globalAlpha = 0.2;
  const grad = ctx.createRadialGradient(heroSX, heroSY, 50, heroSX, heroSY, Math.max(W, H));
  grad.addColorStop(0, "rgba(0, 100, 200, 0.3)");
  grad.addColorStop(1, "rgba(0, 50, 150, 0.5)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.restore();
}
