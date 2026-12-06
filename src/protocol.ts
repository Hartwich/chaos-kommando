import type { BaseRoundState, PlayerInput } from "@open-party-lab/game-core";

export type CritterSpeciesId =
  | "fox"
  | "bear"
  | "frog"
  | "raccoon"
  | "owl"
  | "badger";

export type CraterArenaBiomeId =
  | "emerald_isles"
  | "amber_canyon"
  | "frost_fjord";

export type CraterCharacterStyle = "marshmallows" | "critters";

export type CraterArenaSetting = CraterArenaBiomeId | "random";

export type CraterWeaponId =
  | "bazooka"
  | "rail_rocket"
  | "drill_rocket"
  | "grenade"
  | "cluster"
  | "banana_bomb"
  | "holy_grenade"
  | "bubble_bomb"
  | "shotgun"
  | "minigun"
  | "homing_drone"
  | "dynamite"
  | "airstrike"
  | "dive_bomb"
  | "power_bat"
  | "fire_bomb";

export type CraterWeaponFireMode = "charged" | "instant";

export interface CraterWeaponSummary {
  id: CraterWeaponId;
  displayName: string;
  description: string;
  fireMode: CraterWeaponFireMode;
  iconPath: string;
  accentColor: string;
  supportsFuse: boolean;
  maxCharges: number | null; // null = infinite
}

export type CritterAnimState =
  | "idle"
  | "walk"
  | "jump"
  | "backflip"
  | "fall"
  | "rope"
  | "tumble"
  | "dying"
  | "celebrate"
  | "dead";

export interface CraterUnitState {
  id: string;
  playerId: string;
  playerName: string;
  name: string;
  species: CritterSpeciesId;
  teamColor: string;
  portraitPath: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  aimAngle: number; // radians, 0 = right, -PI/2 = up
  hp: number;
  maxHp: number;
  alive: boolean;
  dying: boolean;
  grounded: boolean;
  animState: CritterAnimState;
  lastDamagedAt: number;
  lastFiredAt: number;
  fallPeakY: number;
  kills: number;
  ammo: Record<CraterWeaponId, number>;
  ropeUses: number;
}

export interface CraterPlayerState {
  playerId: string;
  name: string;
  color: string;
  species: CritterSpeciesId;
  eliminated: boolean;
  totalDamageDealt: number;
  kills: number;
  nextUnitCursor: number;
  units: CraterUnitState[];
}

export interface CraterTerrainCarveOp {
  id: number;
  x: number;
  y: number;
  radius: number;
  scorchRadius: number;
}

export interface CraterTerrainState {
  biome: CraterArenaBiomeId;
  seed: number;
  worldWidth: number;
  worldHeight: number;
  waterLevel: number;
  baseWaterLevel: number;
  carves: CraterTerrainCarveOp[];
}

export type CraterProjectileKind =
  | "rocket"
  | "rail_rocket"
  | "drill_rocket"
  | "grenade"
  | "cluster_shell"
  | "cluster_bomblet"
  | "banana_shell"
  | "banana_child"
  | "holy_grenade"
  | "bubble_bomb"
  | "homing_drone"
  | "dynamite"
  | "airstrike_bomb"
  | "dive_bomb"
  | "fire_bottle"
  | "fire_ember";

export interface CraterProjectileState {
  id: string;
  kind: CraterProjectileKind;
  weaponId: CraterWeaponId;
  ownerPlayerId: string;
  ownerUnitId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  bounces: number;
  fuseEndsAt: number | null;
  spawnedAt: number;
  targetUnitId?: string | null;
  armedAt?: number;
  /** For drill_rocket: remaining distance in px to bore through solid rock before exploding. */
  drillRemainingPx?: number;
  drilling?: boolean;
  color: string;
}

export type CraterExplosionSource = CraterWeaponId | "mine" | "barrel" | "death_blast";

export interface CraterExplosionEvent {
  id: number;
  x: number;
  y: number;
  radius: number;
  weaponId: CraterExplosionSource;
  createdAt: number;
  isFire?: boolean;
  isHoly?: boolean;
}

export interface CraterWeaponActionEvent {
  id: number;
  unitId: string;
  weaponId: CraterWeaponId;
  x: number;
  y: number;
  angle: number;
  hitX?: number;
  hitY?: number;
  firedAt: number;
}

export interface CraterDamageNumberEvent {
  id: number;
  x: number;
  y: number;
  amount: number;
  unitId: string;
  color: string;
  createdAt: number;
  kind: "damage" | "heal" | "splash" | "ammo";
  label?: string;
}

export interface CraterGravestoneState {
  id: string;
  unitId: string;
  playerId: string;
  unitName: string;
  species: CritterSpeciesId;
  teamColor: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  createdAt: number;
}

export interface CraterMineState {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  armedAt: number | null;
  detonateAt: number | null;
  exploded: boolean;
}

export interface CraterBarrelState {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  exploded: boolean;
}

export interface CraterCrateState {
  id: string;
  kind: "medkit" | "weapon";
  weaponId?: CraterWeaponId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  collected: boolean;
  spawnedAt: number;
  landedAt: number | null;
}

export interface CraterRopeState {
  unitId: string;
  anchorX: number;
  anchorY: number;
  length: number;
  reelInput: -1 | 0 | 1;
}

export interface CraterAirstrikePlaneState {
  id: number;
  kind: "carpet" | "dive_bomb";
  y: number;
  direction: 1 | -1;
  startX: number;
  targetX: number;
  startedAt: number;
  durationMs: number;
  droppedCount: number;
  totalBombs: number;
  ownerPlayerId: string;
  ownerUnitId: string;
}

export interface CraterBurstState {
  weaponId: CraterWeaponId;
  unitId: string;
  playerId: string;
  remaining: number;
  nextAtMs: number;
  intervalMs: number;
  shotIndex: number;
}

export interface CraterDeathSequenceState {
  unitId: string;
  attackerPlayerId: string | null;
  startedAt: number;
  explodeAt: number;
  exploded: boolean;
  finishAt: number;
}

export interface CraterWindState {
  strength: number; // -1 to +1
  accelX: number;   // px/s^2 applied to wind-affected projectiles
  label: string;
}

export interface CraterTurnState {
  turnNumber: number;
  currentPlayerId: string | null;
  activeUnitId: string | null;
  currentWeaponId: CraterWeaponId | null;
  fuseSeconds: number;
  shotsRemainingInTurn: number;
  hasFired: boolean;
  prepEndsAt: number;
  turnEndsAt: number;
  retreatEndsAt: number | null;
  resolvingShot: boolean;
  settleSince: number | null;
  chargeStartedAt: number | null;
  chargeRatio: number;
  suddenDeathActive: boolean;
}

export interface CraterHeldControlState {
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
}

export interface CraterBrigadeState extends BaseRoundState {
  settings: {
    arena: CraterArenaSetting;
    characterStyle: CraterCharacterStyle;
    squadSize: number;
    turnSeconds: number;
    suddenDeath: boolean;
  };
  terrain: CraterTerrainState;
  wind: CraterWindState;
  turn: CraterTurnState;
  weapons: CraterWeaponSummary[];
  players: CraterPlayerState[];
  projectiles: CraterProjectileState[];
  gravestones: CraterGravestoneState[];
  mines: CraterMineState[];
  barrels: CraterBarrelState[];
  crates: CraterCrateState[];
  rope: CraterRopeState | null;
  airstrike: CraterAirstrikePlaneState | null;
  burst: CraterBurstState | null;
  deathQueue: Array<{ unitId: string; attackerPlayerId: string | null }>;
  activeDeath: CraterDeathSequenceState | null;
  weaponActions: CraterWeaponActionEvent[];
  explosions: CraterExplosionEvent[];
  damageNumbers: CraterDamageNumberEvent[];
  heldControls: Record<string, CraterHeldControlState>;
  winnerPlayerId: string | null;
  winnerName: string | null;
  nextEventId: number;
  lastBanner?: {
    id: number;
    text: string;
    tone: "info" | "warning" | "victory";
    expiresAt: number;
  } | null;
}

export type CraterBrigadeInput =
  | (PlayerInput & { type: "move"; moveX: number; moveY: number })
  | (PlayerInput & { type: "aim"; aimX: number; aimY: number })
  | (PlayerInput & { type: "jump"; style?: "hop" | "backflip" })
  | (PlayerInput & { type: "select-weapon"; weaponId: CraterWeaponId })
  | (PlayerInput & { type: "select-unit"; unitId: string })
  | (PlayerInput & { type: "set-fuse"; seconds: number })
  | (PlayerInput & { type: "fire:start" })
  | (PlayerInput & { type: "fire:release" })
  | (PlayerInput & { type: "rope:toggle" })
  | (PlayerInput & { type: "rope:reel"; direction: -1 | 0 | 1 })
  | (PlayerInput & { type: "end-turn" });
