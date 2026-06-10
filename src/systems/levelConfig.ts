export interface LevelConfig {
  level: number;
  enemyCount: number;
  buildingCount: number;
}

export function getLevelConfig(level: number): LevelConfig {
  return { level, enemyCount: 0, buildingCount: 0 };
}
