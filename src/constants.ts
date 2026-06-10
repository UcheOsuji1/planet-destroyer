// planet-destroyer/src/constants.ts

export const WORLD_CIRC = 80000;
export const GROUND_Y = 0;
export const SPACE_LIMIT      = 4000;  // camera anchor + re-entry scale
export const SKY_DARK_ALTITUDE = 3000;  // sky reaches full black by here
export const MAX_ALTITUDE      = 6000;  // hard flight ceiling
export const WATER_DEPTH = 200;

// Speed rules
export const RAMP_EXP_PER_SEC = 1.08;
export const BASE_MAX_SPEED = 0.25;
export const SPEED_GAIN = 0.60;
export const DESTROY_SPEED = 0.6;
export const ALT_SPEED_MIN = 0.7;
export const ALT_SPEED_MAX = 1.35;
export const REENTRY_VY_THRESHOLD = 0.35;

// Sonic boom
export const SONIC_BOOM_THRESHOLD = 0.4;   // Speed increase needed to trigger
export const SONIC_BOOM_COOLDOWN = 800;     // Milliseconds between booms
export const SONIC_BOOM_ALTITUDE = 3000;    // Only triggers below this altitude

// Ocean zones (world-space X ranges)
import type { OceanZone } from "./types";
export const OCEAN_ZONES: OceanZone[] = [
  { startX: 1800, endX: 3500 },
  { startX: 5300, endX: 7000 },
];
