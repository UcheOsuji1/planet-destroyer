import type { Enemy } from '../types';

export function createDefender(x: number, y: number): Enemy {
  return { x, y, r: 14, alive: true, health: 80, maxHealth: 80 };
}
