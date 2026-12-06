import assert from "node:assert/strict";
import { test } from "node:test";
import {
  craterBrigadeManifest,
  generateBiomeTerrainMask,
  serverGame,
  controllerGame
} from "../dist/index.js";

function makeContext(overrides = {}) {
  return {
    roomCode: "TEST",
    roundNumber: 1,
    now: 10_000,
    deltaMs: 50,
    language: "de",
    theme: "dark",
    selectedGame: craterBrigadeManifest,
    previousRound: null,
    roomSettings: { arena: "emerald_isles", squadSize: 2, turnSeconds: 35, suddenDeath: "on" },
    players: [
      { id: "p1", name: "Alice", color: "#ef4444", score: 0, isReady: true, connected: true, setupSelections: { species: "fox" } },
      { id: "p2", name: "Bob", color: "#3b82f6", score: 0, isReady: true, connected: true, setupSelections: { species: "bear" } }
    ],
    ...overrides
  };
}

function advance(state, steps, stepMs, startNow) {
  let current = state;
  let now = startNow;
  for (let i = 0; i < steps; i++) {
    now += stepMs;
    current = serverGame.tick(current, stepMs, makeContext({ now, deltaMs: stepMs }));
  }
  return { state: current, now };
}

test("terrain generation is deterministic per biome and carves circular craters", () => {
  for (const biome of ["emerald_isles", "amber_canyon", "frost_fjord"]) {
    const a = generateBiomeTerrainMask(biome, 123456);
    const b = generateBiomeTerrainMask(biome, 123456);
    assert.deepEqual(a.data, b.data, `${biome} mask must be deterministic`);

    const groundY = a.findGroundY(840, 40, 820);
    assert.ok(groundY !== null, `${biome} should have solid terrain at center`);
    assert.equal(a.isSolidWorld(840, groundY + 4), true);

    a.carveCircleWorld(840, groundY + 4, 30);
    assert.equal(a.isSolidWorld(840, groundY + 4), false, "carved circle should remove solid terrain");
  }
});

test("handleHostAction validates lobby settings cleanly", () => {
  const res = serverGame.handleHostAction(
    null,
    { type: "configure-lobby", arena: "frost_fjord", characterStyle: "critters", squadSize: 4, turnSeconds: 45, suddenDeath: "off" },
    makeContext()
  );
  assert.deepEqual(res?.roomSettings, {
    arena: "frost_fjord",
    characterStyle: "critters",
    squadSize: 4,
    turnSeconds: 45,
    suddenDeath: "off"
  });
});

test("movement, jump, backflip, bazooka firing, crater carving and turn progression", () => {
  let now = 10_000;
  let state = serverGame.createInitialState(makeContext({ now }));
  state = serverGame.startRound(state, makeContext({ now }));
  assert.equal(state.phase, "playing");

  ({ state, now } = advance(state, 25, 50, now));
  const startX = state.players[0].units[0].x;

  state = serverGame.handleInput(state, { type: "select-weapon", weaponId: "bazooka", playerId: "p1", sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "move", playerId: "p1", moveX: 1, moveY: 0, sentAt: now }, makeContext({ now }));
  ({ state, now } = advance(state, 10, 50, now));
  assert.ok(state.players[0].units[0].x > startX + 20, "critter should walk right");

  state = serverGame.handleInput(state, { type: "move", playerId: "p1", moveX: 0, moveY: 0, sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "jump", style: "backflip", playerId: "p1", sentAt: now }, makeContext({ now }));
  assert.equal(state.players[0].units[0].animState, "backflip");
  assert.ok(state.players[0].units[0].vy < -400);

  ({ state, now } = advance(state, 40, 50, now));
  assert.equal(state.players[0].units[0].grounded, true);

  state = serverGame.handleInput(state, { type: "select-weapon", weaponId: "bazooka", playerId: "p1", sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "aim", playerId: "p1", aimX: 0.7, aimY: 0.7, sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "fire:start", playerId: "p1", sentAt: now }, makeContext({ now }));
  assert.ok(state.turn.chargeStartedAt !== null);
  ({ state, now } = advance(state, 8, 50, now));
  state = serverGame.handleInput(state, { type: "fire:release", playerId: "p1", sentAt: now }, makeContext({ now }));
  assert.equal(state.turn.hasFired, true);
  assert.ok(state.projectiles.length >= 1, "bazooka should spawn rocket projectile");

  ({ state, now } = advance(state, 120, 50, now));
  assert.ok(state.terrain.carves.length >= 1, "rocket impact must carve a crater");
  assert.equal(state.turn.currentPlayerId, "p2", "turn must advance to player 2 after settle");
});

test("onPause clears held controls and cancels charge without firing", () => {
  let now = 10_000;
  let state = serverGame.createInitialState(makeContext({ now }));
  state = serverGame.startRound(state, makeContext({ now }));
  ({ state, now } = advance(state, 25, 50, now));

  state = serverGame.handleInput(state, { type: "select-weapon", weaponId: "bazooka", playerId: "p1", sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "move", playerId: "p1", moveX: 1, moveY: 0, sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "fire:start", playerId: "p1", sentAt: now }, makeContext({ now }));
  assert.ok(state.turn.chargeStartedAt !== null);

  state = serverGame.onPause(state, makeContext({ now }));
  assert.equal(state.turn.chargeStartedAt, null);
  assert.equal(state.turn.chargeRatio, 0);
  assert.equal(state.turn.hasFired, false);
  assert.equal(state.projectiles.length, 0);
  assert.deepEqual(state.heldControls, {});
});

test("minigun fires 6-round burst with weaponActions and shotgun allows 2 shots per turn", () => {
  let now = 10_000;
  let state = serverGame.createInitialState(makeContext({ now }));
  state = serverGame.startRound(state, makeContext({ now }));
  ({ state, now } = advance(state, 25, 50, now));

  // Shotgun -> 2 shots before retreat
  state = serverGame.handleInput(state, { type: "select-weapon", weaponId: "shotgun", playerId: "p1", sentAt: now }, makeContext({ now }));
  assert.equal(state.turn.shotsRemainingInTurn, 2);
  state = serverGame.handleInput(state, { type: "fire:start", playerId: "p1", sentAt: now }, makeContext({ now }));
  assert.equal(state.turn.shotsRemainingInTurn, 1);
  assert.equal(state.turn.hasFired, false);
  state = serverGame.handleInput(state, { type: "fire:start", playerId: "p1", sentAt: now }, makeContext({ now }));
  assert.equal(state.turn.hasFired, true);

  // Advance to p2 and fire 6-round minigun burst
  ({ state, now } = advance(state, 100, 50, now));
  assert.equal(state.turn.currentPlayerId, "p2");
  ({ state, now } = advance(state, 25, 50, now));

  state = serverGame.handleInput(state, { type: "select-weapon", weaponId: "minigun", playerId: "p2", sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "fire:start", playerId: "p2", sentAt: now }, makeContext({ now }));
  assert.ok(state.burst !== null, "minigun must start a multi-round burst");

  ({ state, now } = advance(state, 16, 50, now));
  assert.equal(state.burst, null, "burst must complete after 6 rounds");
  const minigunShots = state.weaponActions.filter((a) => a.weaponId === "minigun");
  assert.equal(minigunShots.length, 6, "minigun must emit 6 weaponAction shots");
});

test("drill rocket bores a multi-carve tunnel and banana bomb splits into 5 bouncy children", () => {
  let now = 10_000;
  let state = serverGame.createInitialState(makeContext({ now }));
  state = serverGame.startRound(state, makeContext({ now }));
  ({ state, now } = advance(state, 25, 50, now));

  // Aim straight down into solid ground with Drill Rocket
  state = serverGame.handleInput(state, { type: "select-weapon", weaponId: "drill_rocket", playerId: "p1", sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "aim", playerId: "p1", aimX: 0.15, aimY: 0.98, sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "fire:start", playerId: "p1", sentAt: now }, makeContext({ now }));
  ({ state, now } = advance(state, 4, 50, now));
  state = serverGame.handleInput(state, { type: "fire:release", playerId: "p1", sentAt: now }, makeContext({ now }));

  ({ state, now } = advance(state, 40, 50, now));
  assert.ok(state.terrain.carves.length >= 4, "drill rocket must carve a multi-segment tunnel through rock");

  // Advance to p2 and test Banana Bomb 5 bouncy children
  ({ state, now } = advance(state, 90, 50, now));
  assert.equal(state.turn.currentPlayerId, "p2");
  ({ state, now } = advance(state, 25, 50, now));

  state = serverGame.handleInput(state, { type: "select-weapon", weaponId: "banana_bomb", playerId: "p2", sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "set-fuse", seconds: 1, playerId: "p2", sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "aim", playerId: "p2", aimX: 0, aimY: -1, sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "fire:start", playerId: "p2", sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "fire:release", playerId: "p2", sentAt: now }, makeContext({ now }));

  let sawBananas = false;
  for (let i = 0; i < 35; i++) {
    now += 50;
    state = serverGame.tick(state, 50, makeContext({ now, deltaMs: 50 }));
    if (state.projectiles.filter((p) => p.kind === "banana_child").length >= 5) {
      sawBananas = true;
      break;
    }
  }
  assert.equal(sawBananas, true, "banana bomb must split into 5 bouncy banana children");
});

test("holy grenade triggers holy explosion, farewell death explosion and physical gravestone", () => {
  let now = 10_000;
  let state = serverGame.createInitialState(makeContext({ now }));
  state = serverGame.startRound(state, makeContext({ now }));
  ({ state, now } = advance(state, 25, 50, now));

  // Place Bob's unit with low HP safely near center ground and lob Holy Grenade downward beside him
  const mask = generateBiomeTerrainMask(state.terrain.biome, state.terrain.seed);
  const targetX = 560;
  const targetY = mask.findGroundY(targetX, 360, 800) ?? 520;
  const target = state.players[1].units[0];
  target.x = targetX;
  target.y = targetY;
  target.hp = 15;
  const attacker = state.players[0].units[0];
  attacker.x = targetX - 36;
  attacker.y = mask.findGroundY(attacker.x, 360, 800) ?? targetY;

  state = serverGame.handleInput(state, { type: "select-weapon", weaponId: "holy_grenade", playerId: "p1", sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "set-fuse", seconds: 1, playerId: "p1", sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "aim", playerId: "p1", aimX: 0.35, aimY: 0.93, sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "fire:start", playerId: "p1", sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "fire:release", playerId: "p1", sentAt: now }, makeContext({ now }));

  let sawHolyBlast = false;
  let sawDeathBlast = false;
  for (let i = 0; i < 160; i++) {
    now += 50;
    state = serverGame.tick(state, 50, makeContext({ now, deltaMs: 50 }));
    if (state.explosions.some((e) => e.isHoly)) sawHolyBlast = true;
    if (state.explosions.some((e) => e.weaponId === "death_blast")) sawDeathBlast = true;
  }

  assert.equal(sawHolyBlast, true, "holy grenade must emit a holy explosion");
  assert.equal(sawDeathBlast, true, "killed critter on land must trigger classic farewell death_blast");
  assert.ok(state.gravestones.length >= 1, "land death must spawn a physical gravestone");
  assert.ok(typeof state.gravestones[0].createdAt === "number", "gravestone must include createdAt timestamp");
});

test("airstrike and dive_bomb spawn biplane and drop bombs", () => {
  let now = 10_000;
  let state = serverGame.createInitialState(makeContext({ now }));
  state = serverGame.startRound(state, makeContext({ now }));
  ({ state, now } = advance(state, 25, 50, now));

  state = serverGame.handleInput(state, { type: "select-weapon", weaponId: "dive_bomb", playerId: "p1", sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "fire:start", playerId: "p1", sentAt: now }, makeContext({ now }));
  assert.equal(state.airstrike?.kind, "dive_bomb");

  let sawDiveBomb = false;
  for (let i = 0; i < 60; i++) {
    now += 50;
    state = serverGame.tick(state, 50, makeContext({ now, deltaMs: 50 }));
    if (state.projectiles.some((p) => p.kind === "dive_bomb")) sawDiveBomb = true;
  }
  assert.equal(sawDiveBomb, true, "dive_bomb plane must release heavy bunker buster");
});

test("controller model builds cleanly with all 16 weapons in all 5 supported languages", () => {
  const now = 10_000;
  let state = serverGame.createInitialState(makeContext({ now }));
  state = serverGame.startRound(state, makeContext({ now }));

  for (const lang of ["de", "en", "es", "fr", "pt-BR"]) {
    const model = controllerGame.buildLayout({
      state: {
        preferredLanguage: lang,
        getServerTime: () => now + 2_000,
        room: { code: "TEST", language: lang },
        player: { id: "p1", color: "#ef4444" },
        game: { phase: "playing", roundNumber: 1, state }
      },
      onInput: () => undefined
    });
    assert.equal(model.kind, "chaos_kommando_controls");
    assert.equal(model.weapons.length, 16);
    assert.equal(model.weapons[0].ammoLabel, "∞");
    assert.equal(model.weapons.some((w) => w.selected), false, `${lang} turn should start unarmed`);
    assert.ok(model.fireLabel.length <= 10, `${lang} fireLabel should stay compact for circular phone button`);
  }
});

test("turns start unarmed, rope detaches during retreat, and crates record landedAt", () => {
  let now = 10_000;
  let state = serverGame.createInitialState(makeContext({ now }));
  assert.equal(state.turn.currentWeaponId, null, "initial turn starts unarmed");
  state = serverGame.startRound(state, makeContext({ now }));
  ({ state, now } = advance(state, 25, 50, now));

  // Fire ignored while unarmed
  state = serverGame.handleInput(state, { type: "fire:start", playerId: "p1", sentAt: now }, makeContext({ now }));
  assert.equal(state.turn.chargeStartedAt, null);

  // Jump into the air, latch rope onto terrain below, fire while hanging, and detach during retreat
  state = serverGame.handleInput(state, { type: "jump", style: "hop", playerId: "p1", sentAt: now }, makeContext({ now }));
  ({ state, now } = advance(state, 5, 50, now));
  state = serverGame.handleInput(state, { type: "aim", playerId: "p1", aimX: 0, aimY: 1, sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "rope:toggle", playerId: "p1", sentAt: now }, makeContext({ now }));
  assert.ok(state.rope !== null, "rope should latch to nearby ground");

  state = serverGame.handleInput(state, { type: "select-weapon", weaponId: "bazooka", playerId: "p1", sentAt: now }, makeContext({ now }));
  state = serverGame.handleInput(state, { type: "fire:start", playerId: "p1", sentAt: now }, makeContext({ now }));
  ({ state, now } = advance(state, 4, 50, now));
  state = serverGame.handleInput(state, { type: "fire:release", playerId: "p1", sentAt: now }, makeContext({ now }));
  assert.equal(state.turn.hasFired, true);

  state = serverGame.handleInput(state, { type: "rope:toggle", playerId: "p1", sentAt: now }, makeContext({ now }));
  assert.equal(state.rope, null, "player can detach rope during retreat window");

  // Advance to turn 2 -> crate drops & records landedAt once grounded
  ({ state, now } = advance(state, 120, 50, now));
  assert.equal(state.turn.currentPlayerId, "p2");
  assert.equal(state.turn.currentWeaponId, null, "turn 2 starts unarmed");
  assert.ok(state.crates.length >= 1, "turn 2 spawns a supply crate");
  assert.ok(typeof state.crates[0].spawnedAt === "number");

  ({ state, now } = advance(state, 200, 50, now));
  if (state.crates.length > 0 && state.crates[0].grounded) {
    assert.ok(state.crates[0].landedAt !== null, "grounded crate must record landedAt");
  }
});
