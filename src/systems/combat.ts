import { clamp, normX, shortestDx, worldToScreenX, worldToScreenY } from '../worldUtils';
import type { Hero, Enemy, Particle } from '../types';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface FlashHit {
  sx: number; sy: number;
  age: number; maxAge: number;
}

export interface CombatState {
  // Quick punch
  tapDownTime: number;
  tapDownSX: number; tapDownSY: number;
  tapEnemyIdx: number | null;
  flashHits: FlashHit[];

  // Heat vision lock-on
  hvLockedIdx: number | null;
  hvHoldStart: number;
  hvPointerSX: number; hvPointerSY: number;

  // Dash charge
  dashCooldown: number;        // ms remaining (0 = ready)
  prevTapTime: number;         // for double-tap detection
  prevTapSX: number; prevTapSY: number;
  isDashing: boolean;
  dashTargetIdx: number | null;

  // Per-enemy (indexed parallel to enemies array)
  staggerMs: number[];         // stagger time remaining per enemy
  hitFlashMs: number[];        // red flash time remaining per enemy

  // Visual feedback
  vignetteAlpha: number;       // damage edge flash (0-1, decays automatically)
  blockCooldown: number;       // prevents rapid auto-block spam
}

export function createCombatState(enemyCount: number): CombatState {
  return {
    tapDownTime: 0, tapDownSX: 0, tapDownSY: 0, tapEnemyIdx: null,
    flashHits: [],
    hvLockedIdx: null, hvHoldStart: 0, hvPointerSX: 0, hvPointerSY: 0,
    dashCooldown: 0, prevTapTime: 0, prevTapSX: 0, prevTapSY: 0,
    isDashing: false, dashTargetIdx: null,
    staggerMs:    new Array(enemyCount).fill(0),
    hitFlashMs:   new Array(enemyCount).fill(0),
    vignetteAlpha: 0, blockCooldown: 0,
  };
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

function screenDist(
  sx: number, sy: number,
  e: Enemy,
  camX: number, camY: number, groundScreenY: number, W: number,
): number {
  return Math.hypot(
    sx - worldToScreenX(e.x, camX, W),
    sy - worldToScreenY(e.y, camY, groundScreenY),
  );
}

// ─── Pointer down ─────────────────────────────────────────────────────────────

export function handlePointerDown(
  cs: CombatState,
  sx: number, sy: number, now: number,
  hero: Hero,
  enemies: Enemy[],
  camX: number, camY: number, groundScreenY: number, W: number,
): void {
  cs.tapDownTime = now; cs.tapDownSX = sx; cs.tapDownSY = sy;

  // Punch target: nearest alive enemy within 120 screen px
  cs.tapEnemyIdx = null;
  let best = 120;
  for (let i = 0; i < enemies.length; i++) {
    if (!enemies[i].alive) continue;
    const d = screenDist(sx, sy, enemies[i], camX, camY, groundScreenY, W);
    if (d < best) { best = d; cs.tapEnemyIdx = i; }
  }

  // Double-tap dash: two taps on/near hero within 300 ms
  const hsx = worldToScreenX(hero.x, camX, W);
  const hsy = worldToScreenY(hero.y, camY, groundScreenY);
  if (Math.hypot(sx - hsx, sy - hsy) < 80) {
    if (now - cs.prevTapTime < 300 && cs.dashCooldown <= 0 && !cs.isDashing) {
      let nearest: number | null = null, nearDist = Infinity;
      for (let i = 0; i < enemies.length; i++) {
        if (!enemies[i].alive) continue;
        const d = Math.hypot(shortestDx(enemies[i].x, hero.x), enemies[i].y - hero.y);
        if (d < nearDist) { nearDist = d; nearest = i; }
      }
      if (nearest !== null) {
        cs.isDashing = true; cs.dashTargetIdx = nearest;
        cs.dashCooldown = 3000;
      }
    }
    cs.prevTapTime = now; cs.prevTapSX = sx; cs.prevTapSY = sy;
  }
}

// ─── Pointer up ───────────────────────────────────────────────────────────────

export interface PunchResult { shake: number; killedIdx: number | null; }

export function handlePointerUp(
  cs: CombatState,
  now: number,
  enemies: Enemy[],
  particles: Particle[],
  camX: number, camY: number, groundScreenY: number, W: number,
): PunchResult {
  const result: PunchResult = { shake: 0, killedIdx: null };

  if (now - cs.tapDownTime < 200 && cs.tapEnemyIdx !== null) {
    const idx = cs.tapEnemyIdx;
    const e = enemies[idx];
    if (e && e.alive) {
      const dmg = cs.staggerMs[idx] > 0 ? 68 : 34;
      e.health -= dmg;
      cs.hitFlashMs[idx] = 130;

      const esx = worldToScreenX(e.x, camX, W);
      const esy = worldToScreenY(e.y, camY, groundScreenY);
      cs.flashHits.push({ sx: esx, sy: esy, age: 0, maxAge: 150 });

      // 6 white/yellow impact particles
      for (let p = 0; p < 6; p++) {
        const ang = (Math.PI * 2 * p) / 6;
        particles.push({
          x: e.x, y: e.y,
          vx: Math.cos(ang) * 2.5, vy: Math.sin(ang) * 2.5 - 1,
          life: 350, age: 0, size: 2 + Math.random() * 2,
          color: p % 2 === 0 ? '#ffffff' : '#ffee44', add: true,
        });
      }

      if (e.health <= 0) { e.health = 0; e.alive = false; result.killedIdx = idx; }
      result.shake = 6;
    }
  }

  cs.tapEnemyIdx = null;
  return result;
}

// ─── Main frame update ────────────────────────────────────────────────────────

export interface CombatUpdateResult { shake: number; gameOver: boolean; }

export function updateCombat(
  cs: CombatState,
  dt: number, now: number,
  hero: Hero,
  enemies: Enemy[],
  particles: Particle[],
  isDragging: boolean,
  pointerSX: number, pointerSY: number,
  camX: number, camY: number, groundScreenY: number, W: number,
): CombatUpdateResult {
  let shake = 0, gameOver = false;

  // ── Decay all timers ──────────────────────────────────────────
  for (let i = 0; i < enemies.length; i++) {
    cs.staggerMs[i]  = Math.max(0, cs.staggerMs[i]  - dt);
    cs.hitFlashMs[i] = Math.max(0, cs.hitFlashMs[i] - dt);
  }
  cs.dashCooldown  = Math.max(0, cs.dashCooldown  - dt);
  cs.blockCooldown = Math.max(0, cs.blockCooldown - dt);
  cs.vignetteAlpha = Math.max(0, cs.vignetteAlpha - dt * 0.003);
  for (let i = cs.flashHits.length - 1; i >= 0; i--) {
    cs.flashHits[i].age += dt;
    if (cs.flashHits[i].age >= cs.flashHits[i].maxAge) cs.flashHits.splice(i, 1);
  }

  // ── Dash charge movement ──────────────────────────────────────
  if (cs.isDashing && cs.dashTargetIdx !== null) {
    const tgt = enemies[cs.dashTargetIdx];
    if (!tgt || !tgt.alive) {
      cs.isDashing = false; cs.dashTargetIdx = null;
    } else {
      const DASH_SPEED = 1.25; // world units / ms (5× BASE_MAX_SPEED)
      const dx = shortestDx(tgt.x, hero.x), dy = tgt.y - hero.y;
      const d  = Math.hypot(dx, dy);
      if (d > 1) {
        const move = DASH_SPEED * dt;
        hero.x = normX(hero.x + (dx / d) * move);
        hero.y += (dy / d) * move;
        hero.vx = (dx / d) * DASH_SPEED;
        hero.vy = (dy / d) * DASH_SPEED;
      }
      // Contact: stagger enemy, bounce back 100 world units
      if (d <= hero.r + tgt.r + 8) {
        const nd = Math.max(d, 0.001);
        cs.staggerMs[cs.dashTargetIdx]  = 2000;
        cs.hitFlashMs[cs.dashTargetIdx] = 250;
        tgt.x = normX(tgt.x + (dx / nd) * 100);
        tgt.y += (dy / nd) * 100;
        cs.isDashing = false; cs.dashTargetIdx = null;
        shake = Math.max(shake, 10);
        for (let i = 0; i < 12; i++) {
          const ang = (Math.PI * 2 * i) / 12;
          particles.push({ x: tgt.x, y: tgt.y, vx: Math.cos(ang) * 3.5, vy: Math.sin(ang) * 3.5 - 1, life: 420, age: 0, size: 2.5, color: '#ffaa00', add: true });
        }
      }
    }
  }

  // ── Heat vision lock-on ───────────────────────────────────────
  cs.hvPointerSX = pointerSX; cs.hvPointerSY = pointerSY;

  if (isDragging) {
    if (cs.hvLockedIdx !== null) {
      const locked = enemies[cs.hvLockedIdx];
      if (!locked || !locked.alive) {
        cs.hvLockedIdx = null; hero.firingHeatVision = false;
      } else {
        const esx = worldToScreenX(locked.x, camX, W);
        const esy = worldToScreenY(locked.y, camY, groundScreenY);
        if (Math.hypot(pointerSX - esx, pointerSY - esy) > 200) {
          // Pointer moved too far — break lock
          cs.hvLockedIdx = null; hero.firingHeatVision = false; cs.hvHoldStart = 0;
        } else {
          // Deal 2 hp per frame while locked on (staggered takes double)
          const dmg = cs.staggerMs[cs.hvLockedIdx] > 0 ? 4 : 2;
          locked.health -= dmg;
          cs.hitFlashMs[cs.hvLockedIdx] = 80;
          hero.firingHeatVision = true;
          // HV spark particles
          if (Math.random() < 0.3) {
            particles.push({
              x: locked.x + (Math.random() - 0.5) * locked.r * 2,
              y: locked.y + (Math.random() - 0.5) * locked.r * 2,
              vx: (Math.random() - 0.5) * 1.5, vy: -1 - Math.random() * 2,
              life: 160 + Math.random() * 100, age: 0,
              size: 1.5 + Math.random(), color: '#ff6600', add: true,
            });
          }
          if (locked.health <= 0) {
            locked.health = 0; locked.alive = false;
            cs.hvLockedIdx = null; hero.firingHeatVision = false;
          }
        }
      }
    } else {
      // Try to acquire lock — first enemy within 150 screen px of pointer
      let acquired = false;
      for (let i = 0; i < enemies.length; i++) {
        if (!enemies[i].alive) continue;
        if (screenDist(pointerSX, pointerSY, enemies[i], camX, camY, groundScreenY, W) < 150) {
          if (cs.hvHoldStart === 0) cs.hvHoldStart = now;
          if (now - cs.hvHoldStart > 500) { cs.hvLockedIdx = i; hero.firingHeatVision = true; }
          acquired = true; break;
        }
      }
      if (!acquired) cs.hvHoldStart = 0;
    }
  } else {
    if (cs.hvLockedIdx !== null) { cs.hvLockedIdx = null; hero.firingHeatVision = false; }
    cs.hvHoldStart = 0;
  }

  // ── Auto block — enemy too close without being attacked ───────
  if (cs.blockCooldown <= 0 && !cs.isDashing) {
    for (let i = 0; i < enemies.length; i++) {
      if (!enemies[i].alive) continue;
      if (i === cs.hvLockedIdx) continue;  // skip: we're already attacking it
      // shortestDx(enemies[i].x, hero.x) = direction from hero → enemy
      const dx = shortestDx(enemies[i].x, hero.x), dy = enemies[i].y - hero.y;
      const d  = Math.hypot(dx, dy);
      if (d < 60) {
        const nd = Math.max(d, 0.001);
        // Bounce enemy 100 world units away from hero
        enemies[i].x = normX(enemies[i].x + (dx / nd) * 100);
        enemies[i].y += (dy / nd) * 100;
        hero.health = Math.max(0, hero.health - 15);
        cs.vignetteAlpha = 1;
        shake = Math.max(shake, 8);
        cs.blockCooldown = 500;
        if (hero.health <= 0) { gameOver = true; break; }
      }
    }
  }

  return { shake, gameOver };
}

// ─── Drawing — all combat overlay effects in one call ────────────────────────

export function drawCombatEffects(
  ctx: CanvasRenderingContext2D,
  cs: CombatState,
  dpr: number,
  W: number, H: number,
  enemies: Enemy[],
  hero: Hero,
  camX: number, camY: number, groundScreenY: number,
  timeMs: number,
): void {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // ── Edge vignette — damage flash + low-health warning ─────────
  const lowHp = hero.health / hero.maxHealth < 0.3 ? 0.38 : 0;
  const vig   = Math.max(cs.vignetteAlpha, lowHp);
  if (vig > 0.01) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.8);
    g.addColorStop(0, 'rgba(200,0,0,0)');
    g.addColorStop(1, `rgba(200,0,0,${clamp(vig * 0.65, 0, 0.7)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // ── Yellow impact flash circles ────────────────────────────────
  for (const f of cs.flashHits) {
    const t = f.age / f.maxAge;
    const alpha = (1 - t) * 0.9;
    const r = 14 + t * 28;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#ffee44'; ctx.lineWidth = 2.5 * (1 - t);
    ctx.beginPath(); ctx.arc(f.sx, f.sy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = `rgba(255,240,80,${alpha * 0.22})`;
    ctx.beginPath(); ctx.arc(f.sx, f.sy, r * 0.45, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ── Per-enemy overlays ────────────────────────────────────────
  for (let i = 0; i < enemies.length; i++) {
    if (!enemies[i].alive) continue;
    const esx = worldToScreenX(enemies[i].x, camX, W);
    const esy = worldToScreenY(enemies[i].y, camY, groundScreenY);
    const er  = enemies[i].r;

    // Red hit flash
    if (cs.hitFlashMs[i] > 0) {
      ctx.save();
      ctx.globalAlpha = (cs.hitFlashMs[i] / 130) * 0.55;
      ctx.fillStyle = '#ff2200';
      ctx.beginPath(); ctx.arc(esx, esy, er * 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Stagger: pulsing dashed ring
    if (cs.staggerMs[i] > 0) {
      const pulse = 0.4 + 0.4 * Math.sin(timeMs * 0.02);
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.arc(esx, esy, er * 2.2, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  // ── Heat-vision lock-on reticle ───────────────────────────────
  if (cs.hvLockedIdx !== null) {
    const e = enemies[cs.hvLockedIdx];
    if (e && e.alive) {
      const esx = worldToScreenX(e.x, camX, W);
      const esy = worldToScreenY(e.y, camY, groundScreenY);
      const R   = e.r * 2.4 + 10;
      const t   = timeMs * 0.003;
      ctx.strokeStyle = '#ff3300'; ctx.lineWidth = 2;
      // Four rotating bracket corners
      for (let c = 0; c < 4; c++) {
        const ang = (c / 4) * Math.PI * 2 + t;
        const bx  = esx + Math.cos(ang) * R, by = esy + Math.sin(ang) * R;
        ctx.save();
        ctx.translate(bx, by); ctx.rotate(ang);
        ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(0, 0); ctx.lineTo(0, 7);
        ctx.stroke();
        ctx.restore();
      }
      // Pulsing centre dot
      const pulse = 0.5 + 0.5 * Math.sin(timeMs * 0.015);
      ctx.fillStyle = `rgba(255,50,0,${0.55 + pulse * 0.45})`;
      ctx.beginPath(); ctx.arc(esx, esy, 2.5 + pulse * 1.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  // ── Dash cooldown ring near Superman ─────────────────────────
  {
    const hsx = worldToScreenX(hero.x, camX, W);
    const hsy = worldToScreenY(hero.y, camY, groundScreenY);
    const cx  = hsx + 26, cy = hsy - 26, R = 13;
    const ready    = cs.dashCooldown <= 0;
    const progress = ready ? 1 : 1 - cs.dashCooldown / 3000;

    ctx.save();
    ctx.globalAlpha = 0.88;

    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();

    ctx.strokeStyle = ready ? '#00ddff' : '#446688';
    ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    ctx.stroke(); ctx.lineCap = 'butt';

    ctx.fillStyle = ready ? '#00ddff' : 'rgba(80,130,180,0.7)';
    ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('D', cx, cy);
    ctx.restore();
  }

  ctx.restore();
}

// ─── Kept for backward compatibility ────────────────────────────────────────

export function resolveCollisions(
  _hero: Hero,
  _enemies: Enemy[],
  _particles: Particle[],
): void {}
