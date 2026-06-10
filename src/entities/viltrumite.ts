import type { Enemy } from '../types';

export function createViltrumite(x: number, y: number): Enemy {
  return { x, y, r: 18, alive: true, health: 100, maxHealth: 100 };
}
