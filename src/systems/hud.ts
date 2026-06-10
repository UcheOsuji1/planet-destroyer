export interface HudState {
  score: number;
  level: number;
  lives: number;
}

export function createHudState(): HudState {
  return { score: 0, level: 1, lives: 3 };
}
