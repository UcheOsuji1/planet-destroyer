// planet-destroyer/src/worldUtils.ts
import { WORLD_CIRC, OCEAN_ZONES } from "./constants";

// ---------- pure math ----------
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp  = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerpAngle = (a: number, b: number, t: number) => {
  const d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  return a + d * t;
};

const hex = (n: number) => n.toString(16).padStart(2, "0");
export function mixColor(c1: string, c2: string, t: number): string {
  const a = { r: parseInt(c1.slice(1,3),16), g: parseInt(c1.slice(3,5),16), b: parseInt(c1.slice(5,7),16) };
  const b = { r: parseInt(c2.slice(1,3),16), g: parseInt(c2.slice(3,5),16), b: parseInt(c2.slice(5,7),16) };
  const r = Math.round(lerp(a.r,b.r,t)), g = Math.round(lerp(a.g,b.g,t)), bl = Math.round(lerp(a.b,b.b,t));
  return `#${hex(r)}${hex(g)}${hex(bl)}`;
}

// ---------- world-ring helpers ----------
export const normX = (x: number) => { x %= WORLD_CIRC; return x < 0 ? x + WORLD_CIRC : x; };

export const shortestDx = (a: number, b: number) => {
  let d = (a - b) % WORLD_CIRC;
  if (d >  WORLD_CIRC / 2) d -= WORLD_CIRC;
  if (d <= -WORLD_CIRC / 2) d += WORLD_CIRC;
  return d;
};

// ---------- screen ↔ world ----------
export const worldToScreenX = (x: number, camX: number, W: number) =>
  W / 2 + shortestDx(x, camX);

export const worldToScreenY = (y: number, camY: number, groundScreenY: number) =>
  y - camY + groundScreenY;

export const screenToWorldX = (sx: number, camX: number, W: number) =>
  normX(camX + (sx - W / 2));

export const parallaxScreenX = (x: number, camX: number, f: number, W: number) =>
  W / 2 + shortestDx(x, camX) * f;

// ---------- ocean ----------
export function isInOcean(x: number): boolean {
  const nx = normX(x);
  for (const zone of OCEAN_ZONES) {
    if (nx >= zone.startX && nx <= zone.endX) return true;
  }
  return false;
}
