import type { Hero } from '../types';

export function createSuperman(x: number, y: number): Hero {
  return { x, y, r: 18, vx: 0, vy: 0, angle: 0, speed: 0, health: 100, maxHealth: 100, firingHeatVision: false };
}
