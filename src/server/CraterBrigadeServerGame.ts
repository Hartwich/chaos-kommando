import {
  createBaseRoundState,
  transitionRoundState,
  type GameHostActionResult,
  type ScoreEntry,
  type ServerGame,
  type ServerGameContext,
  type SupportedLanguage
} from "@open-party-lab/game-core";
import { craterBrigadeManifest } from "../manifest.js";
import type {
  CraterArenaBiomeId,
  CraterArenaSetting,
  CraterBarrelState,
  CraterBrigadeInput,
  CraterBrigadeState,
  CraterCrateState,
  CraterExplosionSource,
  CraterMineState,
  CraterPlayerState,
  CraterProjectileState,
  CraterUnitState,
  CraterWeaponId,
  CraterWindState,
  CritterSpeciesId
} from "../protocol.js";
import {
  BASE_WATER_LEVEL,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  buildTerrainMaskFromState,
  createSeededRng,
  findSpawnPoints,
  generateBiomeTerrainMask,
  type TerrainMask
} from "../terrain.js";
import { CRATER_WEAPON_MAP, buildWeaponSummaries, createInitialAmmo } from "../weapons.js";

export const CHARGE_WINDOW_MS = 1_750;
const UNIT_RADIUS = 15;
const GRAVITY = 720;
const WALK_SPEED = 148;
const MAX_STEP_UP = 12;
const HOP_VX = 195;
const HOP_VY = -355;
const BACKFLIP_VX = -105;
const BACKFLIP_VY = -485;
const FALL_DAMAGE_MIN_DROP = 155;
const ROPE_MAX_LENGTH = 620;
const ROPE_MIN_LENGTH = 42;
const ROPE_REEL_SPEED = 220;
const TURN_PREP_MS = 1_050;
const SETTLE_HOLD_MS = 820;
const MAX_RESOLVE_MS = 11_000;
const DEATH_EXPLODE_DELAY_MS = 1_250;
const DEATH_FINISH_DELAY_MS = 2_100;
const SUDDEN_DEATH_TURN = 12;
const SUDDEN_DEATH_RISE_PX = 28;

const SPECIES_ORDER: readonly CritterSpeciesId[] = [
  "fox",
  "bear",
  "frog",
  "raccoon",
  "owl",
  "badger"
];

const BIOMES: readonly CraterArenaBiomeId[] = [
  "emerald_isles",
  "amber_canyon",
  "frost_fjord"
];

const CALLSIGNS: Readonly<Record<CritterSpeciesId, readonly string[]>> = {
  fox: ["Kip", "Vex", "Sora", "Fynn"],
  bear: ["Bram", "Koda", "Torg", "Milo"],
  frog: ["Pip", "Zing", "Bibo", "Kero"],
  raccoon: ["Riko", "Jinx", "Momo", "Taz"],
  owl: ["Nyx", "Orin", "Luma", "Sol"],
  badger: ["Grit", "Bolk", "Dax", "Roko"]
};

const RARE_CRATE_WEAPONS: readonly CraterWeaponId[] = [
  "holy_grenade",
  "banana_bomb",
  "airstrike",
  "dive_bomb",
  "homing_drone",
  "drill_rocket",
  "minigun",
  "cluster",
  "dynamite",
  "fire_bomb",
  "rail_rocket",
  "bubble_bomb"
];

interface CachedMask {
  key: string;
  mask: TerrainMask;
}

const maskCache = new Map<string, CachedMask>();

function setCachedMask(key: string, mask: TerrainMask): void {
  if (!maskCache.has(key)) {
    while (maskCache.size >= 24) {
      const oldest = maskCache.keys().next().value;
      if (!oldest) break;
      maskCache.delete(oldest);
    }
  }
  maskCache.set(key, { key, mask });
}

function getTerrainMask(state: CraterBrigadeState): TerrainMask {
  const key = `${state.terrain.biome}:${state.terrain.seed}`;
  let entry = maskCache.get(key);
  if (!entry || entry.mask.appliedCarves > state.terrain.carves.length) {
    const mask = buildTerrainMaskFromState(state.terrain);
    setCachedMask(key, mask);
    return mask;
  } else if (entry.mask.appliedCarves < state.terrain.carves.length) {
    entry.mask.applyCarves(state.terrain.carves);
  }
  return entry.mask;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function resolveSettings(raw: Readonly<Record<string, unknown>>): CraterBrigadeState["settings"] {
  const rawArena = String(raw.arena ?? "emerald_isles");
  const arena: CraterArenaSetting =
    rawArena === "random" || rawArena === "emerald_isles" || rawArena === "amber_canyon" || rawArena === "frost_fjord"
      ? rawArena
      : "emerald_isles";
  const characterStyle = String(raw.characterStyle ?? "marshmallows") === "critters" ? "critters" : "marshmallows";
  const rawSquad = Number(raw.squadSize ?? 3);
  const squadSize = Number.isFinite(rawSquad) ? clamp(Math.round(rawSquad), 2, 4) : 3;
  const rawTurn = Number(raw.turnSeconds ?? 35);
  const turnSeconds = Number.isFinite(rawTurn) ? clamp(Math.round(rawTurn), 20, 50) : 35;
  const suddenDeath = String(raw.suddenDeath ?? "on") !== "off";
  return { arena, characterStyle, squadSize, turnSeconds, suddenDeath };
}

function formatWindLabel(strength: number, language: SupportedLanguage): string {
  const abs = Math.round(Math.abs(strength) * 10);
  if (abs === 0) {
    return ({ de: "Windstill", en: "Calm", es: "Calma", fr: "Calme", "pt-BR": "Calmo" })[language] ?? "Calm";
  }
  const arrow = strength > 0 ? "→" : "←";
  const prefix = ({ de: "Wind", en: "Wind", es: "Viento", fr: "Vent", "pt-BR": "Vento" })[language] ?? "Wind";
  return `${prefix} ${arrow} ${abs}`;
}

function rollWind(seed: number, turnNumber: number, language: SupportedLanguage): CraterWindState {
  const rng = createSeededRng(seed ^ (turnNumber * 2654435761));
  const raw = (rng() * 2 - 1) * 0.95;
  const strength = Math.abs(raw) < 0.12 ? 0 : Math.round(raw * 10) / 10;
  return {
    strength,
    accelX: strength * 210,
    label: formatWindLabel(strength, language)
  };
}

function bannerCopy(
  kind: "turn" | "crate" | "sudden_death" | "win",
  language: SupportedLanguage,
  name?: string
): string {
  if (kind === "turn") {
    return ({
      de: `${name} ist dran!`,
      en: `${name}'s turn!`,
      es: `¡Turno de ${name}!`,
      fr: `Tour de ${name} !`,
      "pt-BR": `Vez de ${name}!`
    })[language];
  }
  if (kind === "crate") {
    return ({
      de: "Nachschub-Kiste abgeworfen!",
      en: "Supply crate incoming!",
      es: "¡Caja de suministros!",
      fr: "Caisse de ravitaillement !",
      "pt-BR": "Caixa de suprimentos!"
    })[language];
  }
  if (kind === "sudden_death") {
    return ({
      de: "STEIGENDE FLUT! Das Wasser steigt!",
      en: "RISING TIDE! Water is rising!",
      es: "¡MAREA CRECIENTE! ¡El agua sube!",
      fr: "MARÉE MONTANTE ! L'eau monte !",
      "pt-BR": "MARÉ ALTA! A água está subindo!"
    })[language];
  }
  return ({
    de: `${name} gewinnt die Schlacht!`,
    en: `${name} wins the battle!`,
    es: `¡${name} gana la batalla!`,
    fr: `${name} remporte la bataille !`,
    "pt-BR": `${name} vence a batalha!`
  })[language];
}

function pickSpecies(raw: unknown, index: number): CritterSpeciesId {
  if (typeof raw === "string" && (SPECIES_ORDER as readonly string[]).includes(raw)) {
    return raw as CritterSpeciesId;
  }
  return SPECIES_ORDER[index % SPECIES_ORDER.length];
}

function findUnit(state: CraterBrigadeState, unitId: string | null): CraterUnitState | null {
  if (!unitId) return null;
  for (const p of state.players) {
    const u = p.units.find((entry) => entry.id === unitId);
    if (u) return u;
  }
  return null;
}

function getAllUnits(state: CraterBrigadeState): CraterUnitState[] {
  const result: CraterUnitState[] = [];
  for (const p of state.players) {
    for (const u of p.units) result.push(u);
  }
  return result;
}

function cloneStateShallow(state: CraterBrigadeState, now: number): CraterBrigadeState {
  return {
    ...state,
    updatedAt: now,
    terrain: { ...state.terrain, carves: [...state.terrain.carves] },
    turn: { ...state.turn },
    players: state.players.map((p) => ({
      ...p,
      units: p.units.map((u) => ({ ...u, ammo: { ...u.ammo } }))
    })),
    projectiles: state.projectiles.map((pr) => ({ ...pr })),
    gravestones: state.gravestones.map((g) => ({ ...g })),
    mines: state.mines.map((m) => ({ ...m })),
    barrels: state.barrels.map((b) => ({ ...b })),
    crates: state.crates.map((c) => ({ ...c })),
    rope: state.rope ? { ...state.rope } : null,
    airstrike: state.airstrike ? { ...state.airstrike } : null,
    burst: state.burst ? { ...state.burst } : null,
    deathQueue: state.deathQueue.map((d) => ({ ...d })),
    activeDeath: state.activeDeath ? { ...state.activeDeath } : null,
    weaponActions: [...state.weaponActions],
    explosions: [...state.explosions],
    damageNumbers: [...state.damageNumbers],
    heldControls: Object.fromEntries(
      Object.entries(state.heldControls).map(([k, v]) => [k, { ...v }])
    )
  };
}

function pruneOldEvents(state: CraterBrigadeState, now: number): void {
  state.explosions = state.explosions.filter((e) => now - e.createdAt < 2_600);
  state.damageNumbers = state.damageNumbers.filter((d) => now - d.createdAt < 2_200);
  state.weaponActions = state.weaponActions.filter((w) => now - w.firedAt < 1_600);
}

function pushWeaponAction(
  state: CraterBrigadeState,
  unitId: string,
  weaponId: CraterWeaponId,
  x: number,
  y: number,
  angle: number,
  now: number,
  hitX?: number,
  hitY?: number
): void {
  state.weaponActions.push({
    id: state.nextEventId++,
    unitId,
    weaponId,
    x,
    y,
    angle,
    hitX,
    hitY,
    firedAt: now
  });
}

function pushDamageNumber(
  state: CraterBrigadeState,
  x: number,
  y: number,
  amount: number,
  unitId: string,
  color: string,
  now: number,
  kind: "damage" | "heal" | "splash" | "ammo" = "damage",
  label?: string
): void {
  state.damageNumbers.push({
    id: state.nextEventId++,
    x,
    y,
    amount,
    unitId,
    color,
    createdAt: now,
    kind,
    label
  });
}

function applyExplosion(
  state: CraterBrigadeState,
  mask: TerrainMask,
  x: number,
  y: number,
  blastRadius: number,
  carveRadius: number,
  maxDamage: number,
  knockbackPower: number,
  weaponId: CraterExplosionSource,
  ownerPlayerId: string | null,
  now: number,
  options: { isFire?: boolean; isHoly?: boolean } = {}
): void {
  const cx = clamp(x, 0, WORLD_WIDTH);
  const cy = clamp(y, 0, WORLD_HEIGHT);

  if (carveRadius > 0) {
    const carveOp = {
      id: state.nextEventId++,
      x: Math.round(cx),
      y: Math.round(cy),
      radius: Math.round(carveRadius),
      scorchRadius: Math.round(carveRadius + 10)
    };
    state.terrain.carves.push(carveOp);
    mask.applyCarves(state.terrain.carves);

    // Detach grappling rope if its rock anchor was blasted away!
    if (state.rope && !mask.isSolidWorld(state.rope.anchorX, state.rope.anchorY)) {
      const ropeUnit = findUnit(state, state.rope.unitId);
      state.rope = null;
      if (ropeUnit && ropeUnit.alive && !ropeUnit.dying) {
        ropeUnit.animState = "fall";
        ropeUnit.fallPeakY = ropeUnit.y;
      }
    }
  }

  state.explosions.push({
    id: state.nextEventId++,
    x: cx,
    y: cy,
    radius: blastRadius,
    weaponId,
    createdAt: now,
    isFire: options.isFire,
    isHoly: options.isHoly
  });

  // Damage & launch critters
  for (const player of state.players) {
    for (const unit of player.units) {
      if (!unit.alive || unit.dying) continue;
      const dx = unit.x - cx;
      const dy = (unit.y - 14) - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > blastRadius + UNIT_RADIUS) continue;

      const falloff = clamp(1 - dist / (blastRadius + UNIT_RADIUS + 8), 0.22, 1);
      const dmg = Math.max(4, Math.round(maxDamage * falloff));
      const angle = dist > 0.5 ? Math.atan2(dy, dx) : -Math.PI / 2;
      const launch = knockbackPower * (0.45 + 0.55 * falloff);

      unit.hp = Math.max(0, unit.hp - dmg);
      unit.lastDamagedAt = now;
      unit.vx += Math.cos(angle) * launch;
      unit.vy += Math.sin(angle) * launch - 150 * falloff;
      unit.grounded = false;
      unit.animState = "tumble";
      unit.fallPeakY = unit.y;

      if (state.rope && state.rope.unitId === unit.id) {
        state.rope = null;
      }

      if (ownerPlayerId && ownerPlayerId !== player.playerId) {
        const attacker = state.players.find((p) => p.playerId === ownerPlayerId);
        if (attacker) attacker.totalDamageDealt += dmg;
      }

      pushDamageNumber(state, unit.x, unit.y - 34, dmg, unit.id, "#f87171", now, "damage");

      if (unit.hp <= 0) {
        queueLandDeath(state, unit, ownerPlayerId);
      }
    }
  }

  // Push mines, crates & gravestones; chain-detonate barrels
  for (const mine of state.mines) {
    if (mine.exploded) continue;
    const dx = mine.x - cx;
    const dy = mine.y - cy;
    const dist = Math.hypot(dx, dy);
    if (dist < blastRadius + 16) {
      const falloff = clamp(1 - dist / (blastRadius + 20), 0.2, 1);
      const angle = dist > 0.5 ? Math.atan2(dy, dx) : -Math.PI / 2;
      mine.vx += Math.cos(angle) * knockbackPower * 0.75 * falloff;
      mine.vy += Math.sin(angle) * knockbackPower * 0.75 * falloff - 140;
      if (mine.armedAt === null) {
        mine.armedAt = now;
        mine.detonateAt = now + 900;
      }
    }
  }

  for (const crate of state.crates) {
    if (crate.collected) continue;
    const dx = crate.x - cx;
    const dy = crate.y - cy;
    const dist = Math.hypot(dx, dy);
    if (dist < blastRadius + 18) {
      const falloff = clamp(1 - dist / (blastRadius + 24), 0.2, 1);
      const angle = dist > 0.5 ? Math.atan2(dy, dx) : -Math.PI / 2;
      crate.vx += Math.cos(angle) * knockbackPower * 0.65 * falloff;
      crate.vy += Math.sin(angle) * knockbackPower * 0.65 * falloff - 140;
      crate.grounded = false;
    }
  }

  for (const grave of state.gravestones) {
    const dx = grave.x - cx;
    const dy = (grave.y - 10) - cy;
    const dist = Math.hypot(dx, dy);
    if (dist < blastRadius + 16) {
      const falloff = clamp(1 - dist / (blastRadius + 22), 0.2, 1);
      const angle = dist > 0.5 ? Math.atan2(dy, dx) : -Math.PI / 2;
      grave.vx += Math.cos(angle) * knockbackPower * 0.45 * falloff;
      grave.vy += Math.sin(angle) * knockbackPower * 0.45 * falloff - 110;
      grave.grounded = false;
    }
  }

  for (const barrel of state.barrels) {
    if (barrel.exploded) continue;
    const dx = barrel.x - cx;
    const dy = (barrel.y - 12) - cy;
    const dist = Math.hypot(dx, dy);
    if (dist < blastRadius + 18) {
      const dmg = Math.round(maxDamage * clamp(1 - dist / (blastRadius + 24), 0.25, 1));
      barrel.hp -= dmg;
      if (barrel.hp <= 0) {
        barrel.exploded = true;
        applyExplosion(
          state,
          mask,
          barrel.x,
          barrel.y - 10,
          76,
          52,
          42,
          440,
          "barrel",
          ownerPlayerId,
          now,
          { isFire: true }
        );
      }
    }
  }
}

function queueLandDeath(
  state: CraterBrigadeState,
  unit: CraterUnitState,
  attackerPlayerId: string | null
): void {
  if (!unit.alive || unit.dying) return;
  unit.hp = 0;
  unit.dying = true;
  unit.animState = "dying";
  if (state.rope && state.rope.unitId === unit.id) {
    state.rope = null;
  }
  if (!state.deathQueue.some((d) => d.unitId === unit.id)) {
    state.deathQueue.push({ unitId: unit.id, attackerPlayerId });
  }
}

function finalizeDeath(
  state: CraterBrigadeState,
  unit: CraterUnitState,
  attackerPlayerId: string | null,
  now: number,
  drowned: boolean
): void {
  if (!unit.alive) return;
  unit.alive = false;
  unit.dying = false;
  unit.hp = 0;
  unit.animState = "dead";
  if (state.rope && state.rope.unitId === unit.id) {
    state.rope = null;
  }
  if (drowned) {
    pushDamageNumber(state, unit.x, state.terrain.waterLevel - 16, 0, unit.id, "#38bdf8", now, "splash", "SPLASH!");
  } else {
    state.gravestones.push({
      id: `grave-${state.nextEventId++}`,
      unitId: unit.id,
      playerId: unit.playerId,
      unitName: unit.name,
      species: unit.species,
      teamColor: unit.teamColor,
      x: unit.x,
      y: unit.y,
      vx: 0,
      vy: -135,
      grounded: false,
      createdAt: now
    });
  }
  if (attackerPlayerId && attackerPlayerId !== unit.playerId) {
    const attacker = state.players.find((p) => p.playerId === attackerPlayerId);
    if (attacker) attacker.kills += 1;
    const activeUnit = findUnit(state, state.turn.activeUnitId);
    if (activeUnit && activeUnit.playerId === attackerPlayerId) {
      activeUnit.kills += 1;
    }
  }
  const owner = state.players.find((p) => p.playerId === unit.playerId);
  if (owner) {
    owner.eliminated = owner.units.every((u) => !u.alive);
  }
}

function selectNextTurn(state: CraterBrigadeState, now: number, language: SupportedLanguage): void {
  const livingPlayers = state.players.filter((p) => p.units.some((u) => u.alive && !u.dying));
  if (livingPlayers.length <= 1) {
    const winner = livingPlayers[0] ?? null;
    state.winnerPlayerId = winner?.playerId ?? null;
    state.winnerName = winner?.name ?? null;
    state.turn.resolvingShot = false;
    state.turn.chargeStartedAt = null;
    state.turn.chargeRatio = 0;
    state.rope = null;
    state.burst = null;
    if (winner) {
      for (const u of winner.units) {
        if (u.alive) u.animState = "celebrate";
      }
      state.lastBanner = {
        id: state.nextEventId++,
        text: bannerCopy("win", language, winner.name),
        tone: "victory",
        expiresAt: now + 5_000
      };
    }
    return;
  }

  const nextTurnNumber = state.turn.turnNumber + 1;
  const currentIdx = state.players.findIndex((p) => p.playerId === state.turn.currentPlayerId);
  let chosenPlayer: CraterPlayerState = livingPlayers[0];

  for (let offset = 1; offset <= state.players.length; offset++) {
    const candidate = state.players[(currentIdx + offset) % state.players.length];
    if (candidate.units.some((u) => u.alive && !u.dying)) {
      chosenPlayer = candidate;
      break;
    }
  }

  const livingUnits = chosenPlayer.units.filter((u) => u.alive && !u.dying);
  const unit = livingUnits[chosenPlayer.nextUnitCursor % livingUnits.length];
  chosenPlayer.nextUnitCursor = (chosenPlayer.nextUnitCursor + 1) % Math.max(1, livingUnits.length);

  let suddenDeathActive = state.turn.suddenDeathActive;
  if (state.settings.suddenDeath && nextTurnNumber >= SUDDEN_DEATH_TURN) {
    suddenDeathActive = true;
    state.terrain.waterLevel = Math.max(430, state.terrain.waterLevel - SUDDEN_DEATH_RISE_PX);
    state.lastBanner = {
      id: state.nextEventId++,
      text: bannerCopy("sudden_death", language),
      tone: "warning",
      expiresAt: now + 2_600
    };
  } else {
    state.lastBanner = {
      id: state.nextEventId++,
      text: bannerCopy("turn", language, `${chosenPlayer.name} · ${unit.name}`),
      tone: "info",
      expiresAt: now + 2_100
    };
  }

  const activeCrates = state.crates.filter((c) => !c.collected);
  if ((nextTurnNumber === 2 || nextTurnNumber % 3 === 0) && activeCrates.length < 3) {
    const rng = createSeededRng(state.terrain.seed ^ (nextTurnNumber * 7919));
    const kind: "medkit" | "weapon" = rng() < 0.42 ? "medkit" : "weapon";
    const weaponId =
      kind === "weapon"
        ? RARE_CRATE_WEAPONS[Math.floor(rng() * RARE_CRATE_WEAPONS.length)]
        : undefined;
    state.crates.push({
      id: `crate-${state.nextEventId++}`,
      kind,
      weaponId,
      x: 240 + Math.round(rng() * (WORLD_WIDTH - 480)),
      y: -20,
      vx: 0,
      vy: 64,
      grounded: false,
      collected: false,
      spawnedAt: now,
      landedAt: null
    });
    if (!suddenDeathActive) {
      state.lastBanner = {
        id: state.nextEventId++,
        text: bannerCopy("crate", language),
        tone: "info",
        expiresAt: now + 2_200
      };
    }
  }

  const turnDurationMs = state.settings.turnSeconds * 1000;
  state.wind = rollWind(state.terrain.seed, nextTurnNumber, language);
  state.rope = null;
  state.burst = null;
  state.heldControls = {};
  state.turn = {
    turnNumber: nextTurnNumber,
    currentPlayerId: chosenPlayer.playerId,
    activeUnitId: unit.id,
    currentWeaponId: null,
    fuseSeconds: state.turn.fuseSeconds,
    shotsRemainingInTurn: 0,
    hasFired: false,
    prepEndsAt: now + TURN_PREP_MS,
    turnEndsAt: now + TURN_PREP_MS + turnDurationMs,
    retreatEndsAt: null,
    resolvingShot: false,
    settleSince: null,
    chargeStartedAt: null,
    chargeRatio: 0,
    suddenDeathActive
  };
}

function fireHitscanBullet(
  state: CraterBrigadeState,
  mask: TerrainMask,
  unit: CraterUnitState,
  weaponId: CraterWeaponId,
  angle: number,
  maxDist: number,
  now: number
): void {
  const spec = CRATER_WEAPON_MAP[weaponId];
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  const muzzleX = unit.x + dirX * 22;
  const muzzleY = unit.y - 18 + dirY * 22;

  const terrainHit = mask.raycast(muzzleX, muzzleY, dirX, dirY, maxDist);
  let hitX = terrainHit.x;
  let hitY = terrainHit.y;
  let bestDist = terrainHit.distance;
  let hitUnit: CraterUnitState | null = null;

  for (const other of getAllUnits(state)) {
    if (!other.alive || other.dying || other.id === unit.id) continue;
    const toX = other.x - muzzleX;
    const toY = (other.y - 16) - muzzleY;
    const proj = toX * dirX + toY * dirY;
    if (proj < 0 || proj > bestDist) continue;
    const perp = Math.abs(toX * dirY - toY * dirX);
    if (perp <= UNIT_RADIUS + 8) {
      bestDist = proj;
      hitX = muzzleX + dirX * proj;
      hitY = muzzleY + dirY * proj;
      hitUnit = other;
    }
  }

  pushWeaponAction(state, unit.id, weaponId, muzzleX, muzzleY, angle, now, hitX, hitY);

  if (hitUnit) {
    applyExplosion(state, mask, hitX, hitY, spec.blastRadius, Math.min(18, spec.carveRadius), spec.damage, spec.knockback, weaponId, unit.playerId, now);
  } else if (terrainHit.hit) {
    applyExplosion(state, mask, hitX, hitY, spec.blastRadius, spec.carveRadius, spec.damage, spec.knockback, weaponId, unit.playerId, now);
  }
}

function fireSelectedWeapon(
  state: CraterBrigadeState,
  mask: TerrainMask,
  unit: CraterUnitState,
  chargeRatio: number,
  now: number
): void {
  const weaponId = state.turn.currentWeaponId;
  if (!weaponId) return;
  const spec = CRATER_WEAPON_MAP[weaponId];
  if (!spec) return;
  if (!spec.infinite && (unit.ammo[weaponId] ?? 0) <= 0) return;

  const dirX = Math.cos(unit.aimAngle);
  const dirY = Math.sin(unit.aimAngle);
  const muzzleX = unit.x + dirX * 22;
  const muzzleY = unit.y - 18 + dirY * 22;
  const clampedCharge = clamp(chargeRatio, 0.12, 1);
  const speed = spec.minSpeed + (spec.maxSpeed - spec.minSpeed) * clampedCharge;

  if (!spec.infinite && state.turn.shotsRemainingInTurn === spec.shotsPerTurn) {
    unit.ammo[weaponId] = Math.max(0, (unit.ammo[weaponId] ?? 0) - 1);
  }
  unit.lastFiredAt = now;

  if (weaponId === "bazooka" || weaponId === "rail_rocket" || weaponId === "drill_rocket") {
    pushWeaponAction(state, unit.id, weaponId, muzzleX, muzzleY, unit.aimAngle, now);
    state.projectiles.push({
      id: `proj-${state.nextEventId++}`,
      kind: weaponId === "bazooka" ? "rocket" : weaponId,
      weaponId,
      ownerPlayerId: unit.playerId,
      ownerUnitId: unit.id,
      x: muzzleX,
      y: muzzleY,
      vx: dirX * speed,
      vy: dirY * speed,
      radius: 6,
      bounces: 0,
      fuseEndsAt: null,
      spawnedAt: now,
      drillRemainingPx: weaponId === "drill_rocket" ? 155 : undefined,
      drilling: false,
      color: spec.accentColor
    });
  } else if (
    weaponId === "grenade" ||
    weaponId === "cluster" ||
    weaponId === "banana_bomb" ||
    weaponId === "holy_grenade" ||
    weaponId === "bubble_bomb"
  ) {
    pushWeaponAction(state, unit.id, weaponId, muzzleX, muzzleY, unit.aimAngle, now);
    const kindMap = {
      grenade: "grenade",
      cluster: "cluster_shell",
      banana_bomb: "banana_shell",
      holy_grenade: "holy_grenade",
      bubble_bomb: "bubble_bomb"
    } as const;
    state.projectiles.push({
      id: `proj-${state.nextEventId++}`,
      kind: kindMap[weaponId],
      weaponId,
      ownerPlayerId: unit.playerId,
      ownerUnitId: unit.id,
      x: muzzleX,
      y: muzzleY,
      vx: dirX * speed,
      vy: dirY * speed,
      radius: weaponId === "bubble_bomb" ? 10 : 7,
      bounces: 0,
      fuseEndsAt: now + state.turn.fuseSeconds * 1000,
      spawnedAt: now,
      color: spec.accentColor
    });
  } else if (weaponId === "shotgun") {
    fireHitscanBullet(state, mask, unit, "shotgun", unit.aimAngle, 560, now);
  } else if (weaponId === "minigun") {
    // Immediate first round + 5 rapid-fire follow-ups!
    fireHitscanBullet(state, mask, unit, "minigun", unit.aimAngle, 580, now);
    state.burst = {
      weaponId: "minigun",
      unitId: unit.id,
      playerId: unit.playerId,
      remaining: 5,
      nextAtMs: now + 95,
      intervalMs: 95,
      shotIndex: 1
    };
  } else if (weaponId === "homing_drone") {
    pushWeaponAction(state, unit.id, weaponId, muzzleX, muzzleY, unit.aimAngle, now);
    const aimPointX = unit.x + dirX * 360;
    const aimPointY = unit.y - 18 + dirY * 360;
    let bestTarget: CraterUnitState | null = null;
    let bestScore = Infinity;
    for (const other of getAllUnits(state)) {
      if (!other.alive || other.dying || other.playerId === unit.playerId) continue;
      const d = Math.hypot(other.x - aimPointX, other.y - aimPointY);
      if (d < bestScore) {
        bestScore = d;
        bestTarget = other;
      }
    }
    state.projectiles.push({
      id: `proj-${state.nextEventId++}`,
      kind: "homing_drone",
      weaponId,
      ownerPlayerId: unit.playerId,
      ownerUnitId: unit.id,
      x: muzzleX,
      y: muzzleY,
      vx: dirX * speed,
      vy: dirY * speed - 90,
      radius: 7,
      bounces: 0,
      fuseEndsAt: now + 6_500,
      spawnedAt: now,
      armedAt: now + 380,
      targetUnitId: bestTarget?.id ?? null,
      color: "#38bdf8"
    });
  } else if (weaponId === "dynamite") {
    pushWeaponAction(state, unit.id, weaponId, unit.x, unit.y - 12, unit.aimAngle, now);
    state.projectiles.push({
      id: `proj-${state.nextEventId++}`,
      kind: "dynamite",
      weaponId,
      ownerPlayerId: unit.playerId,
      ownerUnitId: unit.id,
      x: unit.x + unit.facing * 14,
      y: unit.y - 10,
      vx: unit.facing * 24,
      vy: -40,
      radius: 8,
      bounces: 0,
      fuseEndsAt: now + 5_000,
      spawnedAt: now,
      color: "#ef4444"
    });
  } else if (weaponId === "airstrike" || weaponId === "dive_bomb") {
    pushWeaponAction(state, unit.id, weaponId, muzzleX, muzzleY, unit.aimAngle, now);
    const direction: 1 | -1 = dirX >= 0 ? 1 : -1;
    const targetX = clamp(unit.x + dirX * 340, 200, WORLD_WIDTH - 200);
    state.airstrike = {
      id: state.nextEventId++,
      kind: weaponId === "dive_bomb" ? "dive_bomb" : "carpet",
      y: 74,
      direction,
      startX: direction > 0 ? -120 : WORLD_WIDTH + 120,
      targetX,
      startedAt: now,
      durationMs: 2_250,
      droppedCount: 0,
      totalBombs: weaponId === "dive_bomb" ? 1 : 5,
      ownerPlayerId: unit.playerId,
      ownerUnitId: unit.id
    };
  } else if (weaponId === "power_bat") {
    pushWeaponAction(state, unit.id, weaponId, unit.x + dirX * 18, unit.y - 18 + dirY * 14, unit.aimAngle, now);
    let hitAny = false;
    for (const other of getAllUnits(state)) {
      if (!other.alive || other.dying || other.id === unit.id) continue;
      const dx = other.x - unit.x;
      const dy = other.y - unit.y;
      if (Math.hypot(dx, dy) <= 66) {
        hitAny = true;
        const launchAngle = Math.atan2(
          Math.min(-0.35, dirY - 0.35),
          dirX >= 0 ? Math.max(0.45, dirX) : Math.min(-0.45, dirX)
        );
        other.hp = Math.max(0, other.hp - spec.damage);
        other.lastDamagedAt = now;
        other.vx = Math.cos(launchAngle) * spec.knockback;
        other.vy = Math.sin(launchAngle) * spec.knockback - 120;
        other.grounded = false;
        other.animState = "tumble";
        other.fallPeakY = other.y;
        const attacker = state.players.find((p) => p.playerId === unit.playerId);
        if (attacker && other.playerId !== unit.playerId) attacker.totalDamageDealt += spec.damage;
        pushDamageNumber(state, other.x, other.y - 34, spec.damage, other.id, "#fbbf24", now, "damage");
        if (other.hp <= 0) {
          queueLandDeath(state, other, unit.playerId);
        }
      }
    }
    state.explosions.push({
      id: state.nextEventId++,
      x: unit.x + dirX * 32,
      y: unit.y - 18 + dirY * 18,
      radius: hitAny ? 44 : 24,
      weaponId,
      createdAt: now
    });
  } else if (weaponId === "fire_bomb") {
    pushWeaponAction(state, unit.id, weaponId, muzzleX, muzzleY, unit.aimAngle, now);
    state.projectiles.push({
      id: `proj-${state.nextEventId++}`,
      kind: "fire_bottle",
      weaponId,
      ownerPlayerId: unit.playerId,
      ownerUnitId: unit.id,
      x: muzzleX,
      y: muzzleY,
      vx: dirX * speed,
      vy: dirY * speed,
      radius: 7,
      bounces: 0,
      fuseEndsAt: null,
      spawnedAt: now,
      color: "#fb7185"
    });
  }

  state.turn.chargeStartedAt = null;
  state.turn.chargeRatio = 0;
  state.turn.shotsRemainingInTurn = Math.max(0, state.turn.shotsRemainingInTurn - 1);

  if (state.turn.shotsRemainingInTurn <= 0) {
    state.turn.hasFired = true;
    state.turn.resolvingShot = true;
    state.turn.retreatEndsAt = now + spec.retreatMs;
    state.turn.settleSince = null;
  }
}

function stepBurst(state: CraterBrigadeState, mask: TerrainMask, now: number): void {
  const burst = state.burst;
  if (!burst) return;
  const unit = findUnit(state, burst.unitId);
  if (!unit || !unit.alive || unit.dying) {
    state.burst = null;
    return;
  }

  while (burst.remaining > 0 && now >= burst.nextAtMs) {
    const spread = ((burst.shotIndex % 3) - 1) * 0.048 + Math.sin(burst.shotIndex * 2.1) * 0.025;
    unit.lastFiredAt = now;
    fireHitscanBullet(state, mask, unit, burst.weaponId, unit.aimAngle + spread, 580, now);
    burst.remaining -= 1;
    burst.shotIndex += 1;
    burst.nextAtMs += burst.intervalMs;
  }

  if (burst.remaining <= 0) {
    state.burst = null;
  }
}

function stepDeathSequence(state: CraterBrigadeState, mask: TerrainMask, now: number): void {
  // Don't start farewell explosions until projectiles, airstrike, burst & active retreat are done
  if (state.projectiles.length > 0 || state.airstrike !== null || state.burst !== null) {
    return;
  }
  if (state.turn.retreatEndsAt !== null && now < state.turn.retreatEndsAt) {
    return;
  }

  if (!state.activeDeath && state.deathQueue.length > 0) {
    const nextEntry = state.deathQueue.shift()!;
    const unit = findUnit(state, nextEntry.unitId);
    if (unit && unit.alive) {
      state.activeDeath = {
        unitId: unit.id,
        attackerPlayerId: nextEntry.attackerPlayerId,
        startedAt: now,
        explodeAt: now + DEATH_EXPLODE_DELAY_MS,
        exploded: false,
        finishAt: now + DEATH_FINISH_DELAY_MS
      };
    }
  }

  if (state.activeDeath) {
    const seq = state.activeDeath;
    const unit = findUnit(state, seq.unitId);
    if (!unit || !unit.alive) {
      state.activeDeath = null;
      return;
    }

    if (!seq.exploded && now >= seq.explodeAt) {
      seq.exploded = true;
      const ux = unit.x;
      const uy = unit.y - 12;
      finalizeDeath(state, unit, seq.attackerPlayerId, now, false);
      // Classic Worms farewell explosion!
      applyExplosion(state, mask, ux, uy, 68, 34, 22, 340, "death_blast", seq.attackerPlayerId, now);
    }

    if (now >= seq.finishAt) {
      state.activeDeath = null;
    }
  }
}

function stepUnits(state: CraterBrigadeState, mask: TerrainMask, dt: number, now: number): void {
  const activeUnitId = state.turn.activeUnitId;
  const activePlayerId = state.turn.currentPlayerId;
  const canControl =
    now >= state.turn.prepEndsAt &&
    !state.winnerPlayerId &&
    state.burst === null &&
    (!state.turn.resolvingShot || (state.turn.retreatEndsAt !== null && now < state.turn.retreatEndsAt));
  const held = activePlayerId ? state.heldControls[activePlayerId] : undefined;

  for (const unit of getAllUnits(state)) {
    if (!unit.alive) continue;

    const isControlled = canControl && !unit.dying && unit.id === activeUnitId;
    const isCharging = isControlled && state.turn.chargeStartedAt !== null;

    if (isControlled && held && Math.hypot(held.aimX, held.aimY) > 0.16) {
      unit.aimAngle = Math.atan2(held.aimY, held.aimX);
      if (Math.abs(held.aimX) > 0.12) {
        unit.facing = held.aimX >= 0 ? 1 : -1;
      }
    }

    // Rope pendulum simulation (supports BOTH reel button AND vertical left-stick!)
    if (state.rope && state.rope.unitId === unit.id) {
      const rope = state.rope;
      // Safety: if anchor rock disappeared, snap rope!
      if (!mask.isSolidWorld(rope.anchorX, rope.anchorY)) {
        state.rope = null;
        unit.animState = "fall";
        unit.fallPeakY = unit.y;
      } else {
        let effectiveReel: number = rope.reelInput;
        if (isControlled && held) {
          unit.vx += held.moveX * 440 * dt;
          if (effectiveReel === 0 && Math.abs(held.moveY) > 0.25) {
            effectiveReel = clamp(held.moveY, -1, 1);
          }
        }
        unit.vy += GRAVITY * dt;
        rope.length = clamp(rope.length + effectiveReel * ROPE_REEL_SPEED * dt, ROPE_MIN_LENGTH, ROPE_MAX_LENGTH);

        const nextX = unit.x + unit.vx * dt;
        const nextY = unit.y + unit.vy * dt;
        const dx = nextX - rope.anchorX;
        const dy = nextY - 14 - rope.anchorY;
        const dist = Math.hypot(dx, dy);

        if (dist > rope.length && dist > 0.01) {
          const nx = dx / dist;
          const ny = dy / dist;
          const constrainedX = rope.anchorX + nx * rope.length;
          const constrainedY = rope.anchorY + ny * rope.length + 14;
          const radialVel = unit.vx * nx + unit.vy * ny;
          if (radialVel > 0) {
            unit.vx -= radialVel * nx * 1.15;
            unit.vy -= radialVel * ny * 1.15;
          }
          if (!mask.isSolidWorld(constrainedX, constrainedY - 10)) {
            unit.x = constrainedX;
            unit.y = constrainedY;
          } else {
            unit.vx *= -0.3;
            unit.vy *= -0.3;
          }
        } else if (!mask.isSolidWorld(nextX, nextY - 10)) {
          unit.x = nextX;
          unit.y = nextY;
        } else {
          unit.vx *= -0.3;
          unit.vy *= -0.3;
        }

        unit.vx *= Math.pow(0.992, dt * 60);
        unit.vy *= Math.pow(0.992, dt * 60);
        unit.grounded = false;
        unit.animState = "rope";
        unit.fallPeakY = unit.y;
      }
    } else {
      const moveX = isControlled && !isCharging && held ? held.moveX : 0;

      if (unit.grounded && unit.animState !== "tumble" && !unit.dying) {
        if (Math.abs(moveX) > 0.14) {
          unit.facing = moveX >= 0 ? 1 : -1;
          if (!held || Math.hypot(held.aimX, held.aimY) <= 0.16) {
            const cos = Math.cos(unit.aimAngle);
            if ((unit.facing > 0 && cos < 0) || (unit.facing < 0 && cos > 0)) {
              unit.aimAngle = Math.atan2(Math.sin(unit.aimAngle), -cos);
            }
          }
          const stepDx = moveX * WALK_SPEED * dt;
          const targetX = clamp(unit.x + stepDx, 18, WORLD_WIDTH - 18);

          let climbed = false;
          for (let up = 0; up <= MAX_STEP_UP; up += 2) {
            if (
              !mask.isSolidWorld(targetX, unit.y - up - 6) &&
              !mask.isSolidWorld(targetX, unit.y - up - 22)
            ) {
              unit.x = targetX;
              unit.y -= up;
              climbed = true;
              break;
            }
          }

          if (climbed) {
            for (let down = 2; down <= MAX_STEP_UP; down += 2) {
              if (mask.isSolidWorld(unit.x, unit.y + 2)) break;
              unit.y += 2;
            }
          }
          unit.vx = climbed ? moveX * WALK_SPEED : 0;
          unit.animState = "walk";
        } else {
          unit.vx *= 0.6;
          if (Math.abs(unit.vx) < 4) unit.vx = 0;
          unit.animState = "idle";
        }

        if (
          !mask.isSolidWorld(unit.x, unit.y + 3) &&
          !mask.isSolidWorld(unit.x - 6, unit.y + 3) &&
          !mask.isSolidWorld(unit.x + 6, unit.y + 3)
        ) {
          unit.grounded = false;
          unit.fallPeakY = unit.y;
          unit.animState = "fall";
        }
      } else {
        if (isControlled && unit.animState !== "tumble" && Math.abs(moveX) > 0.15) {
          unit.vx = clamp(unit.vx + moveX * 260 * dt, -260, 260);
        }
        unit.vy = Math.min(820, unit.vy + GRAVITY * dt);
        if (unit.y < unit.fallPeakY) {
          unit.fallPeakY = unit.y;
        }

        const subSteps = Math.max(1, Math.ceil((Math.hypot(unit.vx, unit.vy) * dt) / 6));
        const subDt = dt / subSteps;

        for (let s = 0; s < subSteps; s++) {
          const nextX = unit.x + unit.vx * subDt;
          if (nextX < 14 || nextX > WORLD_WIDTH - 14) {
            unit.vx *= -0.45;
          } else if (mask.isSolidWorld(nextX + Math.sign(unit.vx) * 10, unit.y - 12)) {
            unit.vx *= -0.4;
          } else {
            unit.x = nextX;
          }

          const nextY = unit.y + unit.vy * subDt;
          if (unit.vy < 0 && mask.isSolidWorld(unit.x, nextY - 28)) {
            unit.vy = Math.abs(unit.vy) * 0.25;
          } else if (
            unit.vy >= 0 &&
            (mask.isSolidWorld(unit.x, nextY + 1) ||
              mask.isSolidWorld(unit.x - 5, nextY + 1) ||
              mask.isSolidWorld(unit.x + 5, nextY + 1))
          ) {
            const drop = nextY - unit.fallPeakY;
            if (!unit.dying && drop > FALL_DAMAGE_MIN_DROP && unit.vy > 360) {
              const fallDmg = Math.min(35, Math.round((drop - FALL_DAMAGE_MIN_DROP) * 0.14));
              if (fallDmg >= 3) {
                unit.hp = Math.max(0, unit.hp - fallDmg);
                unit.lastDamagedAt = now;
                pushDamageNumber(state, unit.x, unit.y - 34, fallDmg, unit.id, "#fb923c", now, "damage");
                if (unit.hp <= 0) {
                  queueLandDeath(state, unit, state.turn.currentPlayerId);
                }
              }
            }
            if (unit.animState === "tumble" && Math.abs(unit.vy) > 210) {
              unit.vy = -unit.vy * 0.34;
              unit.vx *= 0.62;
              unit.fallPeakY = unit.y;
            } else {
              unit.vy = 0;
              unit.vx *= 0.35;
              unit.grounded = true;
              unit.animState = unit.dying ? "dying" : "idle";
              for (let lift = 0; lift < 10 && mask.isSolidWorld(unit.x, unit.y - 2); lift++) {
                unit.y -= 1;
              }
              break;
            }
          } else {
            unit.y = nextY;
          }
        }
      }
    }

    // Drowning overrides land death immediately with splash
    if (unit.alive && (unit.y >= state.terrain.waterLevel + 10 || unit.x < -30 || unit.x > WORLD_WIDTH + 30)) {
      state.deathQueue = state.deathQueue.filter((d) => d.unitId !== unit.id);
      if (state.activeDeath?.unitId === unit.id) state.activeDeath = null;
      finalizeDeath(state, unit, state.turn.currentPlayerId, now, true);
    }

    // Crate pickup
    if (unit.alive && !unit.dying) {
      for (const crate of state.crates) {
        if (crate.collected) continue;
        if (Math.hypot(crate.x - unit.x, crate.y - (unit.y - 12)) <= 28) {
          crate.collected = true;
          if (crate.kind === "medkit") {
            const heal = Math.min(30, unit.maxHp - unit.hp);
            unit.hp = Math.min(unit.maxHp, unit.hp + 30);
            pushDamageNumber(state, unit.x, unit.y - 38, heal || 30, unit.id, "#4ade80", now, "heal", "+30 HP");
          } else if (crate.weaponId) {
            unit.ammo[crate.weaponId] = (unit.ammo[crate.weaponId] ?? 0) + 1;
            const summary = state.weapons.find((w) => w.id === crate.weaponId);
            pushDamageNumber(
              state,
              unit.x,
              unit.y - 38,
              1,
              unit.id,
              "#38bdf8",
              now,
              "ammo",
              `+1 ${summary?.displayName ?? crate.weaponId}`
            );
          }
        }
      }
    }
  }
}

function stepProjectiles(state: CraterBrigadeState, mask: TerrainMask, dt: number, now: number): void {
  const remaining: CraterProjectileState[] = [];

  for (const proj of state.projectiles) {
    const spec = CRATER_WEAPON_MAP[proj.weaponId];
    let alive = true;

    // Homing drone steering
    if (proj.kind === "homing_drone" && proj.armedAt !== undefined && now >= proj.armedAt) {
      let target = findUnit(state, proj.targetUnitId ?? null);
      if (!target || !target.alive || target.dying) {
        target =
          getAllUnits(state)
            .filter((u) => u.alive && !u.dying && u.playerId !== proj.ownerPlayerId)
            .sort((a, b) => Math.hypot(a.x - proj.x, a.y - proj.y) - Math.hypot(b.x - proj.x, b.y - proj.y))[0] ??
          null;
        proj.targetUnitId = target?.id ?? null;
      }
      if (target) {
        const dx = target.x - proj.x;
        const dy = (target.y - 16) - proj.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const desiredSpeed = 540;
        const steer = 4.6 * dt;
        proj.vx += ((dx / dist) * desiredSpeed - proj.vx) * steer;
        proj.vy += ((dy / dist) * desiredSpeed - proj.vy) * steer;
      }
    }

    // Wind & gravity (drilling rockets bore straight without gravity/wind!)
    if (!proj.drilling) {
      const windMult =
        proj.kind === "cluster_bomblet" || proj.kind === "banana_child" || proj.kind === "fire_ember"
          ? 0.2
          : spec.windFactor;
      const gravMult =
        proj.kind === "homing_drone" && proj.armedAt !== undefined && now >= proj.armedAt
          ? 0.12
          : spec.gravityFactor;

      proj.vx += state.wind.accelX * windMult * dt;
      proj.vy += GRAVITY * gravMult * dt;
    }

    const subSteps = Math.max(1, Math.ceil((Math.hypot(proj.vx, proj.vy) * dt) / 5));
    const subDt = dt / subSteps;

    for (let s = 0; s < subSteps && alive; s++) {
      const stepDist = Math.hypot(proj.vx * subDt, proj.vy * subDt);
      proj.x += proj.vx * subDt;
      proj.y += proj.vy * subDt;

      if (proj.y >= state.terrain.waterLevel + 12 || proj.x < -120 || proj.x > WORLD_WIDTH + 120 || proj.y > WORLD_HEIGHT + 80) {
        alive = false;
        break;
      }

      const hitTerrain = mask.isSolidWorld(proj.x, proj.y);
      let hitUnit: CraterUnitState | null = null;
      const canHitOwner = now - proj.spawnedAt > 240;
      for (const u of getAllUnits(state)) {
        if (!u.alive || u.dying) continue;
        if (!canHitOwner && u.id === proj.ownerUnitId) continue;
        if (Math.hypot(u.x - proj.x, (u.y - 16) - proj.y) <= UNIT_RADIUS + proj.radius) {
          hitUnit = u;
          break;
        }
      }

      // Drill Rocket true tunneling mechanic!
      if (proj.kind === "drill_rocket") {
        if (hitUnit) {
          detonateProjectile(state, mask, proj, now, remaining);
          alive = false;
          break;
        }
        const curSpd = Math.max(1, Math.hypot(proj.vx, proj.vy));
        const ux = proj.vx / curSpd;
        const uy = proj.vy / curSpd;
        // Probe ahead of the freshly carved bore so the drill doesn't mistake its own tunnel for open air!
        const rockAhead = proj.drilling
          ? mask.isSolidWorld(proj.x + ux * 16, proj.y + uy * 16)
          : hitTerrain;

        if (rockAhead) {
          if (!proj.drilling) {
            proj.drilling = true;
            proj.vx = ux * 320;
            proj.vy = uy * 320;
          }
          const prevRem = proj.drillRemainingPx ?? 155;
          const nextRem = prevRem - stepDist;
          proj.drillRemainingPx = nextRem;
          if (Math.floor(nextRem / 12) !== Math.floor(prevRem / 12)) {
            state.terrain.carves.push({
              id: state.nextEventId++,
              x: Math.round(proj.x - ux * 6),
              y: Math.round(proj.y - uy * 6),
              radius: 17,
              scorchRadius: 21
            });
            mask.applyCarves(state.terrain.carves);
          }
          if (nextRem <= 0) {
            detonateProjectile(state, mask, proj, now, remaining);
            alive = false;
            break;
          }
        } else if (proj.drilling) {
          // Emerged out the far side of the cliff/wall — boom!
          detonateProjectile(state, mask, proj, now, remaining);
          alive = false;
          break;
        }
        continue;
      }

      const isBouncy =
        proj.kind === "grenade" ||
        proj.kind === "cluster_shell" ||
        proj.kind === "banana_shell" ||
        proj.kind === "banana_child" ||
        proj.kind === "holy_grenade" ||
        proj.kind === "bubble_bomb" ||
        proj.kind === "dynamite";

      if (hitTerrain || (hitUnit && !isBouncy)) {
        if (isBouncy) {
          const { nx, ny } = mask.computeNormal(proj.x, proj.y);
          proj.x -= proj.vx * subDt;
          proj.y -= proj.vy * subDt;
          const dot = proj.vx * nx + proj.vy * ny;
          if (dot < 0) {
            const restitution =
              proj.kind === "dynamite"
                ? 0.22
                : proj.kind === "banana_child"
                  ? 0.78
                  : proj.kind === "bubble_bomb"
                    ? 0.72
                    : 0.58;
            const friction = proj.kind === "banana_child" ? 0.94 : 0.86;
            proj.vx = (proj.vx - (1 + restitution) * dot * nx) * friction;
            proj.vy = (proj.vy - (1 + restitution) * dot * ny) * friction;
            proj.bounces += 1;
            if (proj.kind !== "banana_child" && Math.hypot(proj.vx, proj.vy) < 35) {
              proj.vx = 0;
              proj.vy = 0;
            }
          }
        } else {
          detonateProjectile(state, mask, proj, now, remaining);
          alive = false;
        }
      }
    }

    if (alive && proj.fuseEndsAt !== null && now >= proj.fuseEndsAt) {
      detonateProjectile(state, mask, proj, now, remaining);
      alive = false;
    }

    if (alive) {
      remaining.push(proj);
    }
  }

  state.projectiles = remaining;
}

function detonateProjectile(
  state: CraterBrigadeState,
  mask: TerrainMask,
  proj: CraterProjectileState,
  now: number,
  spawnInto: CraterProjectileState[]
): void {
  const spec = CRATER_WEAPON_MAP[proj.weaponId];

  if (proj.kind === "cluster_shell") {
    applyExplosion(state, mask, proj.x, proj.y, 44, 30, 18, 260, proj.weaponId, proj.ownerPlayerId, now);
    for (let i = 0; i < 5; i++) {
      const spreadAngle = -Math.PI / 2 + (i - 2) * 0.34;
      const spd = 280 + (i % 2) * 90;
      spawnInto.push({
        id: `proj-${state.nextEventId++}`,
        kind: "cluster_bomblet",
        weaponId: "cluster",
        ownerPlayerId: proj.ownerPlayerId,
        ownerUnitId: proj.ownerUnitId,
        x: proj.x,
        y: proj.y - 6,
        vx: Math.cos(spreadAngle) * spd,
        vy: Math.sin(spreadAngle) * spd,
        radius: 5,
        bounces: 0,
        fuseEndsAt: now + 3_500,
        spawnedAt: now,
        color: "#fde047"
      });
    }
    return;
  }

  if (proj.kind === "banana_shell") {
    applyExplosion(state, mask, proj.x, proj.y, 54, 36, 24, 320, proj.weaponId, proj.ownerPlayerId, now);
    for (let i = 0; i < 5; i++) {
      const spreadAngle = -Math.PI / 2 + (i - 2) * 0.36;
      const spd = 340 + (i % 3) * 85;
      spawnInto.push({
        id: `proj-${state.nextEventId++}`,
        kind: "banana_child",
        weaponId: "banana_bomb",
        ownerPlayerId: proj.ownerPlayerId,
        ownerUnitId: proj.ownerUnitId,
        x: proj.x,
        y: proj.y - 8,
        vx: Math.cos(spreadAngle) * spd,
        vy: Math.sin(spreadAngle) * spd,
        radius: 6,
        bounces: 0,
        fuseEndsAt: now + 1_250 + i * 160,
        spawnedAt: now,
        color: "#fde047"
      });
    }
    return;
  }

  if (proj.kind === "holy_grenade") {
    applyExplosion(
      state,
      mask,
      proj.x,
      proj.y,
      spec.blastRadius,
      spec.carveRadius,
      spec.damage,
      spec.knockback,
      "holy_grenade",
      proj.ownerPlayerId,
      now,
      { isHoly: true }
    );
    return;
  }

  if (proj.kind === "fire_bottle") {
    applyExplosion(state, mask, proj.x, proj.y, 38, 22, 16, 200, proj.weaponId, proj.ownerPlayerId, now, { isFire: true });
    for (let i = 0; i < 8; i++) {
      const angle = -Math.PI * 0.15 - (i / 7) * Math.PI * 0.7;
      const spd = 150 + (i % 3) * 65;
      spawnInto.push({
        id: `proj-${state.nextEventId++}`,
        kind: "fire_ember",
        weaponId: "fire_bomb",
        ownerPlayerId: proj.ownerPlayerId,
        ownerUnitId: proj.ownerUnitId,
        x: proj.x,
        y: proj.y - 6,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        radius: 4,
        bounces: 0,
        fuseEndsAt: now + 2_200,
        spawnedAt: now,
        color: "#f97316"
      });
    }
    return;
  }

  if (proj.kind === "fire_ember") {
    applyExplosion(state, mask, proj.x, proj.y, 28, 16, 11, 140, proj.weaponId, proj.ownerPlayerId, now, { isFire: true });
    return;
  }

  applyExplosion(
    state,
    mask,
    proj.x,
    proj.y,
    spec.blastRadius,
    spec.carveRadius,
    spec.damage,
    spec.knockback,
    proj.weaponId,
    proj.ownerPlayerId,
    now
  );
}

function stepPropsAndAirstrike(state: CraterBrigadeState, mask: TerrainMask, dt: number, now: number): void {
  if (state.airstrike) {
    const plane = state.airstrike;
    const progress = clamp((now - plane.startedAt) / plane.durationMs, 0, 1);
    const endX = plane.direction > 0 ? WORLD_WIDTH + 140 : -140;
    const currentX = plane.startX + (endX - plane.startX) * progress;

    while (plane.droppedCount < plane.totalBombs) {
      const bombOffset =
        plane.kind === "dive_bomb"
          ? 0
          : (plane.droppedCount - 2) * 58 * plane.direction;
      const dropX = plane.targetX + bombOffset;
      const reached = plane.direction > 0 ? currentX >= dropX : currentX <= dropX;
      if (!reached) break;
      plane.droppedCount += 1;
      state.projectiles.push({
        id: `proj-${state.nextEventId++}`,
        kind: plane.kind === "dive_bomb" ? "dive_bomb" : "airstrike_bomb",
        weaponId: plane.kind === "dive_bomb" ? "dive_bomb" : "airstrike",
        ownerPlayerId: plane.ownerPlayerId,
        ownerUnitId: plane.ownerUnitId,
        x: dropX,
        y: plane.y + 18,
        vx: plane.kind === "dive_bomb" ? 0 : plane.direction * 95,
        vy: plane.kind === "dive_bomb" ? 210 : 85,
        radius: plane.kind === "dive_bomb" ? 9 : 6,
        bounces: 0,
        fuseEndsAt: null,
        spawnedAt: now,
        color: plane.kind === "dive_bomb" ? "#facc15" : "#c084fc"
      });
    }

    if (progress >= 1) {
      state.airstrike = null;
    }
  }

  // Mines physics + proximity trigger
  for (const mine of state.mines) {
    if (mine.exploded) continue;
    if (!mask.isSolidWorld(mine.x, mine.y + 2)) {
      mine.vy = Math.min(620, mine.vy + GRAVITY * dt);
      mine.x += mine.vx * dt;
      mine.y += mine.vy * dt;
      if (mine.y >= state.terrain.waterLevel + 10) {
        mine.exploded = true;
        continue;
      }
      if (mask.isSolidWorld(mine.x, mine.y + 1)) {
        mine.vx *= 0.4;
        mine.vy = 0;
      }
    } else {
      mine.vx *= 0.7;
      mine.vy = 0;
    }

    if (mine.armedAt === null) {
      for (const u of getAllUnits(state)) {
        if (!u.alive || u.dying) continue;
        if (Math.hypot(u.x - mine.x, (u.y - 10) - mine.y) <= 38) {
          mine.armedAt = now;
          mine.detonateAt = now + 1_550;
          break;
        }
      }
    } else if (mine.detonateAt !== null && now >= mine.detonateAt) {
      mine.exploded = true;
      applyExplosion(state, mask, mine.x, mine.y - 4, 70, 48, 40, 420, "mine", state.turn.currentPlayerId, now);
    }
  }
  state.mines = state.mines.filter((m) => !m.exploded);

  // Barrels settle gently
  for (const barrel of state.barrels) {
    if (barrel.exploded) continue;
    if (!mask.isSolidWorld(barrel.x, barrel.y + 2)) {
      barrel.vy = Math.min(600, barrel.vy + GRAVITY * dt);
      barrel.y += barrel.vy * dt;
      if (barrel.y >= state.terrain.waterLevel + 10) {
        barrel.exploded = true;
      } else if (mask.isSolidWorld(barrel.x, barrel.y + 1)) {
        barrel.vy = 0;
      }
    }
  }
  state.barrels = state.barrels.filter((b) => !b.exploded);

  // Physical gravestones fall & settle cleanly
  for (const grave of state.gravestones) {
    if (!grave.grounded || !mask.isSolidWorld(grave.x, grave.y + 2)) {
      grave.grounded = false;
      grave.vy = Math.min(620, grave.vy + GRAVITY * dt);
      grave.x = clamp(grave.x + grave.vx * dt, 12, WORLD_WIDTH - 12);
      grave.y += grave.vy * dt;
      if (mask.isSolidWorld(grave.x, grave.y + 1)) {
        grave.vx *= 0.35;
        grave.vy = 0;
        grave.grounded = true;
      }
    }
  }
  state.gravestones = state.gravestones.filter((g) => g.y < state.terrain.waterLevel + 24);

  // Parachute crates float smoothly down OR bounce with knockback physics
  for (const crate of state.crates) {
    if (crate.collected) continue;
    if (!crate.grounded) {
      if (Math.abs(crate.vx) > 8 || crate.vy < 0) {
        // Knocked airborne by a blast
        crate.vy = Math.min(600, crate.vy + GRAVITY * dt);
        crate.x = clamp(crate.x + crate.vx * dt, 24, WORLD_WIDTH - 24);
        crate.y += crate.vy * dt;
        crate.vx *= Math.pow(0.95, dt * 60);
      } else {
        // Gentle parachute descent
        crate.x = clamp(crate.x + state.wind.strength * 28 * dt, 90, WORLD_WIDTH - 90);
        crate.y += 66 * dt;
      }
      if (crate.y >= state.terrain.waterLevel + 8) {
        crate.collected = true;
      } else if (mask.isSolidWorld(crate.x, crate.y + 8)) {
        crate.grounded = true;
        crate.vx = 0;
        crate.vy = 0;
        crate.landedAt = crate.landedAt ?? now;
      }
    } else if (!mask.isSolidWorld(crate.x, crate.y + 9)) {
      crate.grounded = false;
    }
  }
  state.crates = state.crates.filter((c) => !c.collected);
}

function toSlimControllerState(
  state: CraterBrigadeState,
  players: CraterPlayerState[]
): CraterBrigadeState {
  return {
    ...state,
    terrain: {
      ...state.terrain,
      carves: []
    },
    players,
    projectiles: [],
    gravestones: [],
    mines: [],
    barrels: [],
    crates: [],
    deathQueue: [],
    activeDeath: null,
    airstrike: null,
    burst: null,
    weaponActions: [],
    explosions: [],
    damageNumbers: [],
    heldControls: {}
  };
}

function isWorldIdle(
  state: CraterBrigadeState,
  mask: TerrainMask,
  now: number,
  activePlayerDisconnected: boolean
): boolean {
  if (state.weapons.length === 0) return false;
  if (
    state.explosions.some((e) => now - e.createdAt >= 2_600) ||
    state.damageNumbers.some((d) => now - d.createdAt >= 2_200) ||
    state.weaponActions.some((w) => now - w.firedAt >= 1_600)
  ) {
    return false;
  }
  if (state.turn.chargeStartedAt !== null && !state.turn.hasFired) return false;
  if (!state.turn.resolvingShot && now >= state.turn.turnEndsAt) return false;
  if (state.turn.resolvingShot) return false;
  if (
    state.burst !== null ||
    state.projectiles.length > 0 ||
    state.airstrike !== null ||
    state.rope !== null ||
    state.activeDeath !== null ||
    state.deathQueue.length > 0
  ) {
    return false;
  }

  const activePlayerId = state.turn.currentPlayerId;
  const activeUnit = findUnit(state, state.turn.activeUnitId);
  if (!activeUnit || !activeUnit.alive || activeUnit.dying) return false;

  const held = activePlayerId ? state.heldControls[activePlayerId] : undefined;
  if (held) {
    if (activePlayerDisconnected) {
      if (held.moveX !== 0 || held.moveY !== 0 || held.aimX !== 0 || held.aimY !== 0) {
        return false;
      }
    } else if (now >= state.turn.prepEndsAt) {
      if (Math.abs(held.moveX) > 0.14) return false;
      if (Math.hypot(held.aimX, held.aimY) > 0.16) {
        const nextAim = Math.atan2(held.aimY, held.aimX);
        const nextFacing: 1 | -1 | null =
          Math.abs(held.aimX) > 0.12 ? (held.aimX >= 0 ? 1 : -1) : null;
        if (
          activeUnit.aimAngle !== nextAim ||
          (nextFacing !== null && activeUnit.facing !== nextFacing)
        ) {
          return false;
        }
      }
    }
  }

  let livingPlayers = 0;
  for (const p of state.players) {
    if (p.units.some((u) => u.alive && !u.dying)) livingPlayers += 1;
  }
  if (livingPlayers <= 1) return false;

  for (const u of getAllUnits(state)) {
    if (!u.alive) continue;
    if (
      !u.grounded ||
      u.dying ||
      u.vx !== 0 ||
      u.vy !== 0 ||
      u.animState !== "idle" ||
      u.y >= state.terrain.waterLevel + 10 ||
      u.x < -30 ||
      u.x > WORLD_WIDTH + 30
    ) {
      return false;
    }
    if (
      !mask.isSolidWorld(u.x, u.y + 3) &&
      !mask.isSolidWorld(u.x - 6, u.y + 3) &&
      !mask.isSolidWorld(u.x + 6, u.y + 3)
    ) {
      return false;
    }
    for (const crate of state.crates) {
      if (!crate.collected && Math.hypot(crate.x - u.x, crate.y - (u.y - 12)) <= 28) {
        return false;
      }
    }
  }

  for (const mine of state.mines) {
    if (mine.exploded) continue;
    if (mine.armedAt !== null || mine.vx !== 0 || mine.vy !== 0 || !mask.isSolidWorld(mine.x, mine.y + 2)) {
      return false;
    }
    for (const u of getAllUnits(state)) {
      if (!u.alive || u.dying) continue;
      if (Math.hypot(u.x - mine.x, (u.y - 10) - mine.y) <= 38) {
        return false;
      }
    }
  }

  for (const barrel of state.barrels) {
    if (barrel.exploded) continue;
    if (barrel.vy !== 0 || !mask.isSolidWorld(barrel.x, barrel.y + 2)) {
      return false;
    }
  }

  for (const grave of state.gravestones) {
    if (
      !grave.grounded ||
      grave.vx !== 0 ||
      grave.vy !== 0 ||
      grave.y >= state.terrain.waterLevel + 24 ||
      !mask.isSolidWorld(grave.x, grave.y + 2)
    ) {
      return false;
    }
  }

  for (const crate of state.crates) {
    if (crate.collected) continue;
    if (
      !crate.grounded ||
      crate.vx !== 0 ||
      crate.vy !== 0 ||
      crate.y >= state.terrain.waterLevel + 8 ||
      !mask.isSolidWorld(crate.x, crate.y + 9)
    ) {
      return false;
    }
  }

  return true;
}

function isWorldSettled(state: CraterBrigadeState, now: number): boolean {
  if (
    state.projectiles.length > 0 ||
    state.airstrike !== null ||
    state.burst !== null ||
    state.activeDeath !== null ||
    state.deathQueue.length > 0
  ) {
    return false;
  }
  if (state.mines.some((m) => m.armedAt !== null && !m.exploded)) return false;
  if (state.turn.retreatEndsAt !== null && now < state.turn.retreatEndsAt) return false;
  for (const u of getAllUnits(state)) {
    if (!u.alive) continue;
    if (!u.grounded || Math.hypot(u.vx, u.vy) > 25) return false;
  }
  return true;
}

export const craterBrigadeServerGame: ServerGame<CraterBrigadeState, CraterBrigadeInput> = {
  manifest: craterBrigadeManifest,

  handleHostAction(
    _state: CraterBrigadeState | null,
    action: unknown,
    context: ServerGameContext
  ): GameHostActionResult<CraterBrigadeState> | null {
    if (!action || typeof action !== "object") return null;
    const payload = action as Record<string, unknown>;
    if (payload.type !== "configure-lobby") return null;

    const current = resolveSettings(context.roomSettings);
    const nextSettings: Record<string, unknown> = {
      arena: current.arena,
      characterStyle: current.characterStyle,
      squadSize: current.squadSize,
      turnSeconds: current.turnSeconds,
      suddenDeath: current.suddenDeath ? "on" : "off"
    };

    if (typeof payload.arena === "string" && ["random", "emerald_isles", "amber_canyon", "frost_fjord"].includes(payload.arena)) {
      nextSettings.arena = payload.arena;
    }
    if (typeof payload.characterStyle === "string" && (payload.characterStyle === "marshmallows" || payload.characterStyle === "critters")) {
      nextSettings.characterStyle = payload.characterStyle;
    }
    if (payload.squadSize !== undefined) {
      const n = Number(payload.squadSize);
      if (Number.isFinite(n)) nextSettings.squadSize = clamp(Math.round(n), 2, 4);
    }
    if (payload.turnSeconds !== undefined) {
      const n = Number(payload.turnSeconds);
      if (Number.isFinite(n)) nextSettings.turnSeconds = clamp(Math.round(n), 20, 50);
    }
    if (typeof payload.suddenDeath === "string" && (payload.suddenDeath === "on" || payload.suddenDeath === "off")) {
      nextSettings.suddenDeath = payload.suddenDeath;
    }

    return { roomSettings: nextSettings };
  },

  createInitialState(context: ServerGameContext): CraterBrigadeState {
    const settings = resolveSettings(context.roomSettings);
    const seed = (context.now ^ (context.roundNumber * 0x45d9f3b)) >>> 0;
    const rng = createSeededRng(seed);
    const biome: CraterArenaBiomeId =
      settings.arena === "random"
        ? BIOMES[Math.floor(rng() * BIOMES.length)]
        : settings.arena;

    const mask = generateBiomeTerrainMask(biome, seed);
    setCachedMask(`${biome}:${seed}`, mask);

    const totalUnits = context.players.length * settings.squadSize;
    const mineCount = 5;
    const barrelCount = 4;
    const allSpots = findSpawnPoints(mask, totalUnits + mineCount + barrelCount, seed, 66);

    let spotIdx = 0;
    const players: CraterPlayerState[] = context.players.map((p, playerIndex) => {
      const chosenSpecies = pickSpecies(p.setupSelections?.species ?? p.selectedCharacterId, playerIndex);
      const names = CALLSIGNS[chosenSpecies];
      const units: CraterUnitState[] = [];

      for (let i = 0; i < settings.squadSize; i++) {
        const spot = allSpots[spotIdx++] ?? { x: 260 + i * 90, y: 420 };
        const facing: 1 | -1 = spot.x < WORLD_WIDTH / 2 ? 1 : -1;
        units.push({
          id: `${p.id}-u${i + 1}`,
          playerId: p.id,
          playerName: p.name,
          name: names[i % names.length],
          species: chosenSpecies,
          teamColor: p.color,
          portraitPath:
            settings.characterStyle === "marshmallows"
              ? `/chaos-kommando/portraits/m_${chosenSpecies}.svg`
              : `/chaos-kommando/portraits/${chosenSpecies}.svg`,
          x: spot.x,
          y: spot.y,
          vx: 0,
          vy: 0,
          facing,
          aimAngle: facing > 0 ? -0.35 : Math.PI + 0.35,
          hp: 100,
          maxHp: 100,
          alive: true,
          dying: false,
          grounded: true,
          animState: "idle",
          lastDamagedAt: 0,
          lastFiredAt: 0,
          fallPeakY: spot.y,
          kills: 0,
          ammo: createInitialAmmo(),
          ropeUses: 3
        });
      }

      return {
        playerId: p.id,
        name: p.name,
        color: p.color,
        species: chosenSpecies,
        eliminated: false,
        totalDamageDealt: 0,
        kills: 0,
        nextUnitCursor: 0,
        units
      };
    });

    const mines: CraterMineState[] = [];
    for (let i = 0; i < mineCount && spotIdx < allSpots.length; i++) {
      const spot = allSpots[spotIdx++];
      mines.push({
        id: `mine-${i + 1}`,
        x: spot.x,
        y: spot.y,
        vx: 0,
        vy: 0,
        armedAt: null,
        detonateAt: null,
        exploded: false
      });
    }

    const barrels: CraterBarrelState[] = [];
    for (let i = 0; i < barrelCount && spotIdx < allSpots.length; i++) {
      const spot = allSpots[spotIdx++];
      barrels.push({
        id: `barrel-${i + 1}`,
        x: spot.x,
        y: spot.y,
        vx: 0,
        vy: 0,
        hp: 24,
        exploded: false
      });
    }

    const firstPlayer = players[0] ?? null;
    const firstUnit = firstPlayer?.units[0] ?? null;
    const wind = rollWind(seed, 1, context.language);
    const base = createBaseRoundState("round_intro", context.now, {
      durationMs: craterBrigadeManifest.phaseDurations.roundIntroMs
    });

    return {
      ...base,
      settings,
      terrain: {
        biome,
        seed,
        worldWidth: WORLD_WIDTH,
        worldHeight: WORLD_HEIGHT,
        waterLevel: BASE_WATER_LEVEL,
        baseWaterLevel: BASE_WATER_LEVEL,
        carves: []
      },
      wind,
      turn: {
        turnNumber: 1,
        currentPlayerId: firstPlayer?.playerId ?? null,
        activeUnitId: firstUnit?.id ?? null,
        currentWeaponId: null,
        fuseSeconds: 3,
        shotsRemainingInTurn: 0,
        hasFired: false,
        prepEndsAt: context.now + TURN_PREP_MS,
        turnEndsAt: context.now + TURN_PREP_MS + settings.turnSeconds * 1000,
        retreatEndsAt: null,
        resolvingShot: false,
        settleSince: null,
        chargeStartedAt: null,
        chargeRatio: 0,
        suddenDeathActive: false
      },
      weapons: buildWeaponSummaries(context.language),
      players,
      projectiles: [],
      gravestones: [],
      mines,
      barrels,
      crates: [],
      rope: null,
      airstrike: null,
      burst: null,
      deathQueue: [],
      activeDeath: null,
      weaponActions: [],
      explosions: [],
      damageNumbers: [],
      heldControls: {},
      winnerPlayerId: null,
      winnerName: null,
      nextEventId: 1,
      lastBanner: firstPlayer && firstUnit
        ? {
            id: 0,
            text: bannerCopy("turn", context.language, `${firstPlayer.name} · ${firstUnit.name}`),
            tone: "info",
            expiresAt: context.now + 4_500
          }
        : null
    };
  },

  startRound(state: CraterBrigadeState, context: ServerGameContext): CraterBrigadeState {
    const next = cloneStateShallow(state, context.now);
    const turnMs = next.settings.turnSeconds * 1000;
    next.turn.prepEndsAt = context.now + TURN_PREP_MS;
    next.turn.turnEndsAt = context.now + TURN_PREP_MS + turnMs;
    next.weapons = buildWeaponSummaries(context.language);
    next.wind = { ...next.wind, label: formatWindLabel(next.wind.strength, context.language) };
    return transitionRoundState(next, "playing", context.now, {
      startedAt: context.now
    });
  },

  onPause(state: CraterBrigadeState, context: ServerGameContext): CraterBrigadeState {
    const next = cloneStateShallow(state, context.now);
    next.heldControls = {};
    next.turn.chargeStartedAt = null;
    next.turn.chargeRatio = 0;
    if (next.rope) {
      next.rope.reelInput = 0;
    }
    return next;
  },

  handleInput(
    state: CraterBrigadeState,
    input: CraterBrigadeInput,
    context: ServerGameContext
  ): CraterBrigadeState {
    if (state.phase !== "playing" || state.winnerPlayerId) {
      return state;
    }

    const playerId = input.playerId;
    if (playerId !== state.turn.currentPlayerId) {
      return state;
    }
    if (context.players.find((p) => p.id === playerId)?.connected === false) {
      return state;
    }

    const now = context.now;
    if (now < state.turn.prepEndsAt || state.burst !== null) {
      return state;
    }

    const next = cloneStateShallow(state, now);
    const unit = findUnit(next, next.turn.activeUnitId);
    if (!unit || !unit.alive || unit.dying) {
      return state;
    }

    const inRetreat = next.turn.resolvingShot && next.turn.retreatEndsAt !== null && now < next.turn.retreatEndsAt;
    if (next.turn.resolvingShot && !inRetreat) {
      return state;
    }

    const held = next.heldControls[playerId] ?? { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
    next.heldControls[playerId] = held;

    switch (input.type) {
      case "move": {
        held.moveX = clamp(Number(input.moveX) || 0, -1, 1);
        held.moveY = clamp(Number(input.moveY) || 0, -1, 1);
        return next;
      }

      case "aim": {
        held.aimX = clamp(Number(input.aimX) || 0, -1, 1);
        held.aimY = clamp(Number(input.aimY) || 0, -1, 1);
        if (Math.hypot(held.aimX, held.aimY) > 0.16) {
          unit.aimAngle = Math.atan2(held.aimY, held.aimX);
          if (Math.abs(held.aimX) > 0.12) {
            unit.facing = held.aimX >= 0 ? 1 : -1;
          }
        }
        return next;
      }

      case "jump": {
        if (next.turn.chargeStartedAt !== null) return state;
        if (next.rope && next.rope.unitId === unit.id) {
          next.rope = null;
          unit.vy = Math.min(unit.vy, -280);
          unit.animState = "jump";
          unit.fallPeakY = unit.y;
          return next;
        }
        if (!unit.grounded) return state;

        const isBackflip = input.style === "backflip";
        unit.grounded = false;
        unit.fallPeakY = unit.y;
        if (isBackflip) {
          unit.vx = unit.facing * BACKFLIP_VX;
          unit.vy = BACKFLIP_VY;
          unit.animState = "backflip";
        } else {
          unit.vx = unit.facing * HOP_VX;
          unit.vy = HOP_VY;
          unit.animState = "jump";
        }
        return next;
      }

      case "select-weapon": {
        if (next.turn.hasFired || next.turn.chargeStartedAt !== null) return state;
        const spec = CRATER_WEAPON_MAP[input.weaponId];
        if (!spec) return state;
        if (!spec.infinite && (unit.ammo[input.weaponId] ?? 0) <= 0) return state;
        next.turn.currentWeaponId = input.weaponId;
        next.turn.shotsRemainingInTurn = spec.shotsPerTurn;
        return next;
      }

      case "set-fuse": {
        if (next.turn.hasFired || next.turn.chargeStartedAt !== null) return state;
        const sec = Math.round(Number(input.seconds));
        if (sec >= 1 && sec <= 5) {
          next.turn.fuseSeconds = sec;
        }
        return next;
      }

      case "rope:toggle": {
        if (next.turn.chargeStartedAt !== null) return state;
        if (next.rope && next.rope.unitId === unit.id) {
          next.rope = null;
          unit.animState = "fall";
          unit.fallPeakY = unit.y;
          return next;
        }
        if (next.turn.hasFired || unit.ropeUses <= 0) return state;
        const mask = getTerrainMask(next);
        const dirX = Math.cos(unit.aimAngle);
        const dirY = Math.sin(unit.aimAngle);
        const hit = mask.raycast(unit.x + dirX * 14, unit.y - 18 + dirY * 14, dirX, dirY, ROPE_MAX_LENGTH - 14);
        if (!hit.hit || hit.distance < 18) return state;
        unit.ropeUses -= 1;
        unit.grounded = false;
        unit.animState = "rope";
        next.rope = {
          unitId: unit.id,
          anchorX: hit.x,
          anchorY: hit.y,
          length: clamp(hit.distance + 14, ROPE_MIN_LENGTH, ROPE_MAX_LENGTH),
          reelInput: 0
        };
        return next;
      }

      case "rope:reel": {
        if (!next.rope || next.rope.unitId !== unit.id) return state;
        const dir = input.direction === -1 ? -1 : input.direction === 1 ? 1 : 0;
        next.rope.reelInput = dir;
        return next;
      }

      case "fire:start": {
        if (next.turn.hasFired || inRetreat || !next.turn.currentWeaponId) return state;
        if (!unit.grounded && !next.rope) return state;
        const spec = CRATER_WEAPON_MAP[next.turn.currentWeaponId];
        if (!spec) return state;
        if (!spec.infinite && (unit.ammo[spec.id] ?? 0) <= 0) return state;

        if (spec.fireMode === "instant") {
          const mask = getTerrainMask(next);
          fireSelectedWeapon(next, mask, unit, 1, now);
          return next;
        }

        next.turn.chargeStartedAt = now;
        next.turn.chargeRatio = 0;
        return next;
      }

      case "fire:release": {
        if (next.turn.chargeStartedAt === null || next.turn.hasFired) return state;
        const ratio = clamp((now - next.turn.chargeStartedAt) / CHARGE_WINDOW_MS, 0.12, 1);
        const mask = getTerrainMask(next);
        fireSelectedWeapon(next, mask, unit, ratio, now);
        return next;
      }

      case "end-turn": {
        if (next.turn.hasFired) return state;
        next.turn.hasFired = true;
        next.turn.resolvingShot = true;
        next.turn.retreatEndsAt = now;
        next.turn.chargeStartedAt = null;
        next.turn.chargeRatio = 0;
        next.rope = null;
        return next;
      }

      default:
        return state;
    }
  },

  tick(state: CraterBrigadeState, deltaMs: number, context: ServerGameContext): CraterBrigadeState {
    if (state.phase !== "playing" || state.winnerPlayerId) {
      return state;
    }

    const now = context.now;
    const dt = clamp(deltaMs / 1000, 0.005, 0.06);
    const activePlayerId = state.turn.currentPlayerId;
    const activePlayerDisconnected =
      activePlayerId !== null &&
      context.players.find((p) => p.id === activePlayerId)?.connected === false;
    const existingMask = getTerrainMask(state);

    if (isWorldIdle(state, existingMask, now, activePlayerDisconnected)) {
      return state;
    }

    const next = cloneStateShallow(state, now);
    const mask = existingMask;

    if (activePlayerDisconnected && activePlayerId) {
      if (next.heldControls[activePlayerId]) {
        next.heldControls[activePlayerId] = { moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
      }
      if (next.rope && next.rope.unitId === next.turn.activeUnitId) {
        next.rope.reelInput = 0;
      }
    }

    if (next.weapons.length === 0) {
      next.weapons = buildWeaponSummaries(context.language);
    }

    pruneOldEvents(next, now);

    if (next.turn.chargeStartedAt !== null && !next.turn.hasFired) {
      const ratio = clamp((now - next.turn.chargeStartedAt) / CHARGE_WINDOW_MS, 0, 1);
      next.turn.chargeRatio = ratio;
      if (ratio >= 1) {
        const unit = findUnit(next, next.turn.activeUnitId);
        if (unit && unit.alive && !unit.dying) {
          fireSelectedWeapon(next, mask, unit, 1, now);
        } else {
          next.turn.chargeStartedAt = null;
          next.turn.chargeRatio = 0;
        }
      }
    }

    if (!next.turn.resolvingShot && now >= next.turn.turnEndsAt) {
      if (next.turn.chargeStartedAt !== null && next.turn.currentWeaponId) {
        const unit = findUnit(next, next.turn.activeUnitId);
        if (unit && unit.alive && !unit.dying) {
          fireSelectedWeapon(next, mask, unit, next.turn.chargeRatio || 0.4, now);
        }
      }
      next.turn.hasFired = true;
      next.turn.resolvingShot = true;
      next.turn.retreatEndsAt = now;
      next.turn.chargeStartedAt = null;
      next.turn.chargeRatio = 0;
      next.rope = null;
    }

    stepBurst(next, mask, now);
    stepUnits(next, mask, dt, now);
    stepProjectiles(next, mask, dt, now);
    stepPropsAndAirstrike(next, mask, dt, now);
    stepDeathSequence(next, mask, now);

    const activeUnit = findUnit(next, next.turn.activeUnitId);
    if ((!activeUnit || !activeUnit.alive || activeUnit.dying) && !next.turn.resolvingShot) {
      next.turn.hasFired = true;
      next.turn.resolvingShot = true;
      next.turn.retreatEndsAt = now;
      next.turn.chargeStartedAt = null;
      next.turn.chargeRatio = 0;
      next.rope = null;
    }

    if (next.turn.resolvingShot) {
      const resolveElapsed =
        next.turn.retreatEndsAt !== null ? now - next.turn.retreatEndsAt : 0;

      if (isWorldSettled(next, now)) {
        if (next.turn.settleSince === null) {
          next.turn.settleSince = now;
        } else if (now - next.turn.settleSince >= SETTLE_HOLD_MS) {
          selectNextTurn(next, now, context.language);
        }
      } else {
        next.turn.settleSince = null;
        if (resolveElapsed > MAX_RESOLVE_MS) {
          next.projectiles = [];
          next.airstrike = null;
          next.burst = null;
          // Flush any pending dying units cleanly
          while (next.deathQueue.length > 0) {
            const d = next.deathQueue.shift()!;
            const u = findUnit(next, d.unitId);
            if (u && u.alive) finalizeDeath(next, u, d.attackerPlayerId, now, false);
          }
          if (next.activeDeath) {
            const u = findUnit(next, next.activeDeath.unitId);
            if (u && u.alive) finalizeDeath(next, u, next.activeDeath.attackerPlayerId, now, false);
            next.activeDeath = null;
          }
          selectNextTurn(next, now, context.language);
        }
      }
    }

    const livingPlayers = next.players.filter((p) => p.units.some((u) => u.alive && !u.dying));
    if (livingPlayers.length <= 1 && isWorldSettled(next, now)) {
      selectNextTurn(next, now, context.language);
    }

    return next;
  },

  isRoundFinished(state: CraterBrigadeState): boolean {
    if (state.winnerPlayerId) return true;
    const livingPlayers = state.players.filter((p) => p.units.some((u) => u.alive && !u.dying));
    return (
      livingPlayers.length <= 1 &&
      state.projectiles.length === 0 &&
      state.airstrike === null &&
      state.burst === null &&
      state.activeDeath === null &&
      state.deathQueue.length === 0
    );
  },

  toControllerState(state: CraterBrigadeState): CraterBrigadeState {
    return toSlimControllerState(state, state.players);
  },

  toControllerStateForPlayer(
    state: CraterBrigadeState,
    _context: ServerGameContext,
    playerId: string
  ): CraterBrigadeState {
    const activeUnitId = state.turn.activeUnitId;
    const filteredPlayers = state.players.map((player) =>
      player.playerId === playerId
        ? player
        : {
            ...player,
            units: player.units.filter((unit) => unit.id === activeUnitId)
          }
    );
    return toSlimControllerState(state, filteredPlayers);
  },

  buildScore(state: CraterBrigadeState): ScoreEntry[] {
    return state.players.map((player) => {
      const aliveUnits = player.units.filter((u) => u.alive && !u.dying).length;
      const isWinner = state.winnerPlayerId === player.playerId;
      const delta = (isWinner ? 5 : 0) + player.kills * 2 + aliveUnits;
      return {
        playerId: player.playerId,
        delta,
        reason: isWinner ? "victory" : player.kills > 0 ? "eliminations" : "participation"
      };
    });
  }
};
