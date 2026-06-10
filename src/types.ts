// planet-destroyer/src/types.ts

export type Particle = {
  x: number; y: number;
  vx: number; vy: number;
  life: number; age: number;
  size: number;
  color?: string;
  add?: boolean;
};

export type SonicBoom = { x: number; y: number; age: number; maxAge: number };

export type Star = { x: number; y: number; s: number; baseA: number; tw: number; phase: number };

export type Cloud = { x: number; y: number; w: number; a: number };

export type CloudLayerCfg = {
  parallax: number; drift: number; count: number;
  yMin: number; yMax: number; alpha: number;
  wMin: number; wMax: number;
};

export type Building = { x: number; y: number; w: number; h: number; destroyed: boolean };

export type Plane = {
  x: number; y: number; vx: number;
  alive: boolean; dir: 1 | -1;
  wobbleT: number; color: string;
};

export type OceanZone = { startX: number; endX: number };

export type Hero = {
  x: number; y: number; r: number;
  vx: number; vy: number;
  angle: number; speed: number;
  health: number; maxHealth: number;
  firingHeatVision: boolean;
};

export type Enemy = {
  x: number; y: number; r: number; alive: boolean;
  health: number; maxHealth: number;
};
