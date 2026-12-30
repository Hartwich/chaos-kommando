import type {
  CraterAirstrikePlaneState,
  CraterArenaBiomeId,
  CraterBarrelState,
  CraterBrigadeState,
  CraterCrateState,
  CraterExplosionSource,
  CraterGravestoneState,
  CraterMineState,
  CraterProjectileState,
  CraterWeaponActionEvent
} from "../protocol.js";
import { WORLD_WIDTH } from "../terrain.js";

type ParticleKind =
  | "circle"
  | "comic_fire"
  | "smoke"
  | "spark"
  | "shard"
  | "shell"
  | "bubble"
  | "flame"
  | "ring"
  | "ghost";

interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  secondaryColor?: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  grow: number;
  windFactor?: number;
  angle?: number;
  spin?: number;
}

interface Shockwave {
  x: number;
  y: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  isHoly?: boolean;
}

interface LightFlash {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface WaterRipple {
  x: number;
  y: number;
  maxRx: number;
  life: number;
  maxLife: number;
}

interface ActiveWeaponFlash {
  action: CraterWeaponActionEvent;
  life: number;
  maxLife: number;
}

interface DetachedChute {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: "medkit" | "weapon";
  life: number;
  maxLife: number;
  spin: number;
  angle: number;
}

const BIOME_SHARD_COLORS: Record<CraterArenaBiomeId, readonly [string, string, string]> = {
  emerald_isles: ["#4d7c0f", "#78350f", "#5c4033"],
  amber_canyon: ["#c2410c", "#f59e0b", "#7c2d12"],
  frost_fjord: ["#bae6fd", "#475569", "#94a3b8"]
};

export class VfxRenderer {
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private lightFlashes: LightFlash[] = [];
  private ripples: WaterRipple[] = [];
  private flashes: ActiveWeaponFlash[] = [];
  private detachedChutes: DetachedChute[] = [];
  private seenExplosions = new Set<number>();
  private seenSplashes = new Set<number>();
  private seenActions = new Set<number>();
  private landedCrates = new Set<string>();
  private shakeIntensity = 0;
  private hitstopSec = 0;
  private performanceMode = false;

  setPerformanceMode(enabled: boolean): void {
    this.performanceMode = enabled;
    if (enabled) {
      this.lightFlashes = [];
      if (this.particles.length > 150) {
        this.particles = this.particles.slice(-150);
      }
    }
  }

  reset(): void {
    this.particles = [];
    this.shockwaves = [];
    this.lightFlashes = [];
    this.ripples = [];
    this.flashes = [];
    this.detachedChutes = [];
    this.seenExplosions.clear();
    this.seenSplashes.clear();
    this.seenActions.clear();
    this.landedCrates.clear();
    this.shakeIntensity = 0;
    this.hitstopSec = 0;
  }

  consumeHitstop(dt: number): boolean {
    if (this.hitstopSec <= 0) return false;
    this.hitstopSec = Math.max(0, this.hitstopSec - dt);
    return true;
  }

  getCameraShakeOffset(timeSec: number): { dx: number; dy: number } {
    if (this.shakeIntensity <= 0.2) return { dx: 0, dy: 0 };
    return {
      dx: Math.sin(timeSec * 67) * this.shakeIntensity,
      dy: Math.cos(timeSec * 53) * this.shakeIntensity
    };
  }

  spawnDust(x: number, y: number, vx = 0, count = 4): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        kind: "circle",
        x: x + (Math.random() - 0.5) * 10,
        y: y - Math.random() * 4,
        vx: vx + (Math.random() - 0.5) * 45,
        vy: -18 - Math.random() * 34,
        radius: 3 + Math.random() * 3.5,
        color: "rgba(241, 232, 214, 0.85)",
        alpha: 0.75,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.22,
        gravity: 35,
        grow: 6
      });
    }
  }

  private spawnWeaponAction(action: CraterWeaponActionEvent): void {
    this.flashes.push({
      action,
      life: 0,
      maxLife: action.weaponId === "power_bat" ? 0.26 : 0.16
    });

    // Bazooka & Rail Rocket rear backblast smoke & ember cone!
    if (action.weaponId === "bazooka" || action.weaponId === "rail_rocket") {
      const bx = -Math.cos(action.angle);
      const by = -Math.sin(action.angle);
      const originX = action.x + bx * 26;
      const originY = action.y + by * 26;
      for (let i = 0; i < 8; i++) {
        const spread = (Math.random() - 0.5) * 0.65;
        const a = Math.atan2(by, bx) + spread;
        const spd = 70 + Math.random() * 115;
        this.particles.push({
          kind: i < 3 ? "spark" : "smoke",
          x: originX,
          y: originY,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          radius: i < 3 ? 2.2 : 5 + Math.random() * 4,
          color: i < 3 ? "#fef08a" : "#cbd5e1",
          secondaryColor: "#64748b",
          alpha: 0.78,
          life: 0,
          maxLife: i < 3 ? 0.24 : 0.48,
          gravity: i < 3 ? 120 : -24,
          grow: i < 3 ? 0 : 12,
          windFactor: 0.5
        });
      }
    }

    // Eject spinning brass shell casings on Shotgun & Minigun!
    if (action.weaponId === "shotgun" || action.weaponId === "minigun") {
      const backDir = Math.cos(action.angle) >= 0 ? -1 : 1;
      this.particles.push({
        kind: "shell",
        x: action.x - Math.cos(action.angle) * 14,
        y: action.y - 4,
        vx: backDir * (65 + Math.random() * 45),
        vy: -120 - Math.random() * 55,
        radius: 3,
        color: "#fbbf24",
        alpha: 1,
        life: 0,
        maxLife: 0.58,
        gravity: 540,
        grow: 0,
        angle: Math.random() * Math.PI,
        spin: backDir * 14
      });
    }
  }

  private spawnExplosion(
    x: number,
    y: number,
    radius: number,
    source: CraterExplosionSource,
    biome: CraterArenaBiomeId,
    isFire: boolean,
    isHoly: boolean
  ): void {
    this.shakeIntensity = Math.min(22, Math.max(this.shakeIntensity, radius * (isHoly ? 0.28 : 0.2)));

    // Hitstop freeze-frame on heavy blows, farewell blasts & Holy Grenade!
    if (isHoly) {
      this.hitstopSec = Math.max(this.hitstopSec, 0.07);
    } else if (source === "death_blast") {
      this.hitstopSec = Math.max(this.hitstopSec, 0.055);
    } else if (source === "power_bat" && radius >= 40) {
      this.hitstopSec = Math.max(this.hitstopSec, 0.045);
    } else if (radius >= 75) {
      this.hitstopSec = Math.max(this.hitstopSec, 0.05);
    }

    // Classic Worms floating Angel Marshmallow Spirit + toasted crumbs on farewell detonation!
    if (source === "death_blast") {
      this.particles.push({
        kind: "ghost",
        x,
        y: y - 10,
        vx: 0,
        vy: -52,
        radius: 11,
        color: "#fffbeb",
        secondaryColor: "#fde047",
        alpha: 0.96,
        life: 0,
        maxLife: 1.9,
        gravity: 0,
        grow: 0,
        windFactor: 0.25
      });
      for (let i = 0; i < 8; i++) {
        const a = -Math.PI + Math.random() * Math.PI;
        const spd = 110 + Math.random() * 210;
        this.particles.push({
          kind: "shard",
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 60,
          radius: 3 + Math.random() * 3,
          color: i % 2 === 0 ? "#b45309" : "#fff7ed",
          alpha: 1,
          life: 0,
          maxLife: 0.75 + Math.random() * 0.35,
          gravity: 500,
          grow: -1,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 14
        });
      }
    }

    // Phase 1: Additive radiant flash lighting up surrounding terrain & units!
    if (!this.performanceMode) {
      this.lightFlashes.push({
        x,
        y,
        radius: radius * (isHoly ? 2.8 : 2.3),
        color: isHoly ? "#fef9c3" : source === "bubble_bomb" ? "#67e8f9" : "#fb923c",
        life: 0,
        maxLife: isHoly ? 0.36 : 0.24
      });
    }

    this.shockwaves.push({
      x,
      y,
      maxRadius: radius * (isHoly ? 1.75 : 1.45),
      life: 0,
      maxLife: isHoly ? 0.58 : 0.36,
      color: isHoly ? "#fef08a" : source === "bubble_bomb" ? "#a5f3fc" : isFire ? "#fb923c" : "#fef08a",
      isHoly
    });

    // Core blinding flash puff
    this.particles.push({
      kind: "circle",
      x,
      y,
      vx: 0,
      vy: 0,
      radius: radius * 0.65,
      color: "#fffbeb",
      alpha: 0.96,
      life: 0,
      maxLife: isHoly ? 0.24 : 0.14,
      gravity: 0,
      grow: radius * 2.4
    });

    // Bubble Bomb iridescent rainbow soap bubbles!
    if (source === "bubble_bomb") {
      const bubbleColors = ["#67e8f9", "#f9a8d4", "#c4b5fd", "#fde047"];
      for (let i = 0; i < 24; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 180;
        this.particles.push({
          kind: "bubble",
          x: x + Math.cos(a) * 14,
          y: y + Math.sin(a) * 14,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 55,
          radius: 5 + Math.random() * 9,
          color: bubbleColors[i % bubbleColors.length],
          alpha: 0.88,
          life: 0,
          maxLife: 0.8 + Math.random() * 0.7,
          gravity: -45,
          grow: 4,
          windFactor: 1.2
        });
      }
      return;
    }

    // Phase 2: Multi-lobe layered comic fireball clouds
    const fireCount = Math.min(22, Math.max(8, Math.round(radius * 0.26)));
    for (let i = 0; i < fireCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (0.18 + Math.random() * 0.8) * radius * 2.1;
      this.particles.push({
        kind: "comic_fire",
        x: x + Math.cos(a) * radius * 0.16,
        y: y + Math.sin(a) * radius * 0.16,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 42,
        radius: 7 + Math.random() * (radius * 0.24),
        color: isHoly ? "#fef08a" : "#fb923c",
        secondaryColor: isHoly ? "#eab308" : "#dc2626",
        alpha: 0.95,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.28,
        gravity: -35,
        grow: 18
      });
    }

    // Phase 3: Velocity-stretched golden/orange spark streaks!
    const sparkCount = Math.min(24, Math.max(10, Math.round(radius * 0.3)));
    for (let i = 0; i < sparkCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 190 + Math.random() * 360;
      this.particles.push({
        kind: "spark",
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 70,
        radius: 2.2,
        color: i % 2 === 0 ? "#fef08a" : "#fb923c",
        alpha: 1,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.26,
        gravity: 420,
        grow: 0
      });
    }

    // Phase 4: Biome-matched rotating jagged terrain shards!
    const shardPalette = BIOME_SHARD_COLORS[biome];
    const shardCount = Math.min(18, Math.max(6, Math.round(radius * 0.22)));
    for (let i = 0; i < shardCount; i++) {
      const a = -Math.PI + Math.random() * Math.PI;
      const spd = 120 + Math.random() * 290;
      this.particles.push({
        kind: "shard",
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 70,
        radius: 3.5 + Math.random() * 4.5,
        color: shardPalette[i % shardPalette.length],
        alpha: 1,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.45,
        gravity: 560,
        grow: -1.5,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 14
      });
    }

    // Phase 5: Two-tone shaded mushroom smoke pushed by wind
    const smokeCount = Math.min(16, Math.max(6, Math.round(radius * 0.2)));
    for (let i = 0; i < smokeCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 18 + Math.random() * radius * 0.95;
      this.particles.push({
        kind: "smoke",
        x: x + Math.cos(a) * radius * 0.22,
        y: y + Math.sin(a) * radius * 0.22,
        vx: Math.cos(a) * spd,
        vy: -38 - Math.random() * 68,
        radius: 8 + Math.random() * (radius * 0.22),
        color: isHoly ? "#f8fafc" : "#64748b",
        secondaryColor: isHoly ? "#cbd5e1" : "#1e293b",
        alpha: 0.72,
        life: 0,
        maxLife: 0.85 + Math.random() * 0.55,
        gravity: -26,
        grow: 20,
        windFactor: 0.9
      });
    }

    // Fire Bomb lingering flickering flame tongues!
    if (isFire || source === "fire_bomb") {
      for (let i = 0; i < 8; i++) {
        this.particles.push({
          kind: "flame",
          x: x + (Math.random() - 0.5) * radius * 0.9,
          y: y + (Math.random() - 0.5) * 12,
          vx: (Math.random() - 0.5) * 20,
          vy: -24 - Math.random() * 28,
          radius: 5 + Math.random() * 5,
          color: i % 2 === 0 ? "#f97316" : "#facc15",
          alpha: 0.9,
          life: 0,
          maxLife: 1.3 + Math.random() * 0.7,
          gravity: -14,
          grow: -2.2
        });
      }
    }
  }

  private spawnSplash(x: number, y: number): void {
    this.ripples.push({ x, y: y + 4, maxRx: 46, life: 0, maxLife: 0.65 });
    this.ripples.push({ x, y: y + 7, maxRx: 68, life: 0, maxLife: 0.9 });

    for (let i = 0; i < 26; i++) {
      const angle = -Math.PI * (0.2 + Math.random() * 0.6);
      const spd = 150 + Math.random() * 270;
      this.particles.push({
        kind: "circle",
        x: x + (Math.random() - 0.5) * 18,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        radius: 3 + Math.random() * 4.5,
        color: i % 2 === 0 ? "#e0f2fe" : "#38bdf8",
        alpha: 0.92,
        life: 0,
        maxLife: 0.58 + Math.random() * 0.35,
        gravity: 500,
        grow: -1
      });
    }
  }

  update(state: CraterBrigadeState, dt: number): void {
    for (const action of state.weaponActions) {
      if (!this.seenActions.has(action.id)) {
        this.seenActions.add(action.id);
        this.spawnWeaponAction(action);
      }
    }
    if (this.seenActions.size > 140) {
      const live = new Set(state.weaponActions.map((a) => a.id));
      for (const id of this.seenActions) if (!live.has(id)) this.seenActions.delete(id);
    }

    for (const exp of state.explosions) {
      if (!this.seenExplosions.has(exp.id)) {
        this.seenExplosions.add(exp.id);
        this.spawnExplosion(
          exp.x,
          exp.y,
          exp.radius,
          exp.weaponId,
          state.terrain.biome,
          Boolean(exp.isFire),
          Boolean(exp.isHoly)
        );
      }
    }
    if (this.seenExplosions.size > 120) {
      const liveIds = new Set(state.explosions.map((e) => e.id));
      for (const id of this.seenExplosions) if (!liveIds.has(id)) this.seenExplosions.delete(id);
    }

    for (const dn of state.damageNumbers) {
      if (dn.kind === "splash" && !this.seenSplashes.has(dn.id)) {
        this.seenSplashes.add(dn.id);
        this.spawnSplash(dn.x, state.terrain.waterLevel);
      }
    }

    // Crate parachute arrival sparkles + landing chute release!
    for (const crate of state.crates) {
      const isDescending = !crate.grounded && Math.abs(crate.vx) <= 8 && crate.vy >= 0;
      if (isDescending && Math.random() < 0.32) {
        this.particles.push({
          kind: "spark",
          x: crate.x + (Math.random() - 0.5) * 20,
          y: crate.y - 18 + (Math.random() - 0.5) * 10,
          vx: state.wind.strength * 20 + (Math.random() - 0.5) * 16,
          vy: -16 - Math.random() * 20,
          radius: 2,
          color: crate.kind === "medkit" ? "#86efac" : "#fde047",
          alpha: 0.85,
          life: 0,
          maxLife: 0.42,
          gravity: 25,
          grow: 0
        });
      }
      if ((crate.grounded || crate.landedAt !== null) && !this.landedCrates.has(crate.id)) {
        this.landedCrates.add(crate.id);
        this.spawnDust(crate.x, crate.y + 8, 0, 8);
        this.detachedChutes.push({
          x: crate.x,
          y: crate.y - 26,
          vx: (state.wind.strength * 65 || 28) + (Math.random() - 0.5) * 24,
          vy: -12,
          kind: crate.kind,
          life: 0,
          maxLife: 1.4,
          spin: (state.wind.strength >= 0 ? 1 : -1) * 1.1,
          angle: 0
        });
        this.particles.push({
          kind: "ring",
          x: crate.x,
          y: crate.y + 4,
          vx: 0,
          vy: 0,
          radius: 6,
          color: crate.kind === "medkit" ? "#4ade80" : "#facc15",
          alpha: 0.85,
          life: 0,
          maxLife: 0.45,
          gravity: 0,
          grow: 44
        });
      }
    }

    // Live projectile trails: rocket smoke rings, drill rock chips & friction sparks, glowing embers
    const shardPalette = BIOME_SHARD_COLORS[state.terrain.biome];
    for (const proj of state.projectiles) {
      if (proj.kind === "drill_rocket" && proj.drilling) {
        this.particles.push({
          kind: "shard",
          x: proj.x,
          y: proj.y,
          vx: -proj.vx * 0.35 + (Math.random() - 0.5) * 140,
          vy: -proj.vy * 0.35 - 70 - Math.random() * 90,
          radius: 3 + Math.random() * 3.5,
          color: shardPalette[Math.floor(Math.random() * shardPalette.length)],
          alpha: 1,
          life: 0,
          maxLife: 0.45,
          gravity: 520,
          grow: -1,
          angle: Math.random() * Math.PI,
          spin: 12
        });
        this.particles.push({
          kind: "spark",
          x: proj.x,
          y: proj.y,
          vx: -proj.vx * 0.45 + (Math.random() - 0.5) * 160,
          vy: -proj.vy * 0.45 + (Math.random() - 0.5) * 160,
          radius: 2.2,
          color: Math.random() < 0.5 ? "#fef08a" : "#fb923c",
          alpha: 0.95,
          life: 0,
          maxLife: 0.25,
          gravity: 340,
          grow: 0
        });
      } else if ((proj.kind === "rocket" || proj.kind === "rail_rocket") && Math.random() < 0.38) {
        this.particles.push({
          kind: "ring",
          x: proj.x,
          y: proj.y,
          vx: -proj.vx * 0.04,
          vy: -proj.vy * 0.04,
          radius: 3.5,
          color: proj.kind === "rail_rocket" ? "#f9a8d4" : "#e2e8f0",
          alpha: 0.55,
          life: 0,
          maxLife: 0.36,
          gravity: -10,
          grow: 20,
          windFactor: 0.5
        });
      } else {
        const color =
          proj.kind === "homing_drone"
            ? "#38bdf8"
            : proj.kind === "rail_rocket"
              ? "#f472b6"
              : proj.kind === "holy_grenade"
                ? "#fef08a"
                : proj.kind === "fire_ember" || proj.kind === "fire_bottle"
                  ? "#fb923c"
                  : proj.kind === "dynamite"
                    ? "#fef08a"
                    : "rgba(241, 245, 249, 0.78)";
        this.particles.push({
          kind: "circle",
          x: proj.x + (Math.random() - 0.5) * 4,
          y: proj.y + (Math.random() - 0.5) * 4,
          vx: -proj.vx * 0.06 + (Math.random() - 0.5) * 18,
          vy: -proj.vy * 0.06 - 12,
          radius: proj.kind === "rocket" || proj.kind === "rail_rocket" || proj.kind === "homing_drone" ? 4.5 : 3.2,
          color,
          alpha: 0.85,
          life: 0,
          maxLife: 0.34,
          gravity: -16,
          grow: 7,
          windFactor: 0.4
        });
      }
    }

    const windAccel = state.wind.strength * 55;
    const nextParticles: Particle[] = [];
    for (const p of this.particles) {
      p.life += dt;
      if (p.life >= p.maxLife) continue;
      if (p.windFactor) p.vx += windAccel * p.windFactor * dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.angle !== undefined && p.spin !== undefined) {
        p.angle += p.spin * dt;
      }
      p.radius = Math.max(0.5, p.radius + p.grow * dt);
      nextParticles.push(p);
    }
    this.particles = nextParticles.slice(-(this.performanceMode ? 150 : 520));

    this.shockwaves = this.shockwaves.filter((sw) => {
      sw.life += dt;
      return sw.life < sw.maxLife;
    });

    this.lightFlashes = this.lightFlashes.filter((lf) => {
      lf.life += dt;
      return lf.life < lf.maxLife;
    });

    this.ripples = this.ripples.filter((rp) => {
      rp.life += dt;
      return rp.life < rp.maxLife;
    });

    this.flashes = this.flashes.filter((f) => {
      f.life += dt;
      return f.life < f.maxLife;
    });

    this.detachedChutes = this.detachedChutes.filter((dc) => {
      dc.life += dt;
      dc.vx += windAccel * 0.6 * dt;
      dc.vy = Math.min(48, dc.vy + 35 * dt);
      dc.x += dc.vx * dt;
      dc.y += dc.vy * dt;
      dc.angle += dc.spin * dt;
      return dc.life < dc.maxLife;
    });

    this.shakeIntensity *= Math.pow(0.004, dt);
    if (this.shakeIntensity < 0.15) this.shakeIntensity = 0;
  }

  drawWorldProps(ctx: CanvasRenderingContext2D, state: CraterBrigadeState, now: number, timeSec: number): void {
    for (const grave of state.gravestones) this.drawGravestone(ctx, grave, now);
    for (const mine of state.mines) this.drawMine(ctx, mine, now, timeSec);
    for (const barrel of state.barrels) this.drawBarrel(ctx, barrel, timeSec);
    for (const crate of state.crates) this.drawCrate(ctx, crate, now, timeSec);
    if (state.airstrike) this.drawBiplane(ctx, state.airstrike, now, timeSec);
    for (const proj of state.projectiles) this.drawProjectile(ctx, proj, now, timeSec);
  }

  drawParticlesAndPopups(ctx: CanvasRenderingContext2D, state: CraterBrigadeState, now: number): void {
    // Expanding water splash surface ripples
    for (const rp of this.ripples) {
      const t = rp.life / rp.maxLife;
      const rx = 8 + rp.maxRx * t;
      ctx.save();
      ctx.strokeStyle = `rgba(224, 247, 250, ${((1 - t) * 0.85).toFixed(2)})`;
      ctx.lineWidth = Math.max(1.2, (1 - t) * 3.5);
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rx, rx * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Weapon muzzle flashes, bullet tracers & Steam Bat comic starburst!
    for (const fl of this.flashes) {
      const t = fl.life / fl.maxLife;
      const alpha = Math.max(0, 1 - t);
      const { action } = fl;

      ctx.save();
      if (action.weaponId === "power_bat") {
        ctx.strokeStyle = `rgba(254, 240, 138, ${(alpha * 0.92).toFixed(2)})`;
        ctx.lineWidth = 8 * alpha;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(action.x, action.y, 34, action.angle - 1.3, action.angle + 1.3);
        ctx.stroke();

        // Comic 8-point starburst at contact point!
        const sx = action.x + Math.cos(action.angle) * 26;
        const sy = action.y + Math.sin(action.angle) * 26;
        const starR = 16 * (0.6 + 0.5 * (1 - t));
        ctx.translate(sx, sy);
        ctx.fillStyle = `rgba(254, 240, 138, ${alpha.toFixed(2)})`;
        ctx.strokeStyle = `rgba(234, 88, 12, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const r = i % 2 === 0 ? starR : starR * 0.42;
          const a = (i * Math.PI) / 8;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        if (action.hitX !== undefined && action.hitY !== undefined) {
          ctx.strokeStyle = `rgba(254, 249, 195, ${(alpha * 0.95).toFixed(2)})`;
          ctx.lineWidth = action.weaponId === "shotgun" ? 3.5 * alpha : 2.4 * alpha;
          ctx.beginPath();
          ctx.moveTo(action.x, action.y);
          ctx.lineTo(action.hitX, action.hitY);
          ctx.stroke();
        }
        const ux = Math.cos(action.angle);
        const uy = Math.sin(action.angle);
        const len = action.weaponId === "bazooka" || action.weaponId === "rail_rocket" ? 30 : 22;
        ctx.fillStyle = `rgba(251, 146, 60, ${(alpha * 0.85).toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(action.x - uy * 7, action.y + ux * 7);
        ctx.lineTo(action.x + ux * len, action.y + uy * len);
        ctx.lineTo(action.x + uy * 7, action.y - ux * 7);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = `rgba(255, 251, 235, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(action.x + ux * 5, action.y + uy * 5, 5.5 * alpha, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Shockwaves + Holy Grenade celestial beam
    for (const sw of this.shockwaves) {
      const t = sw.life / sw.maxLife;
      const r = sw.maxRadius * (0.2 + 0.8 * Math.sqrt(t));
      ctx.save();
      if (sw.isHoly) {
        const beamW = sw.maxRadius * 0.65 * (1 - t);
        const beamGrad = ctx.createLinearGradient(sw.x, sw.y - 360, sw.x, sw.y + 40);
        beamGrad.addColorStop(0, "rgba(254, 240, 138, 0)");
        beamGrad.addColorStop(0.5, `rgba(254, 240, 138, ${((1 - t) * 0.55).toFixed(2)})`);
        beamGrad.addColorStop(1, "rgba(254, 240, 138, 0)");
        ctx.fillStyle = beamGrad;
        ctx.fillRect(sw.x - beamW / 2, sw.y - 360, beamW, 400);
      }
      ctx.globalAlpha = (1 - t) * 0.88;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(1.5, (1 - t) * (sw.isHoly ? 11 : 7));
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Multi-style Particles!
    for (const p of this.particles) {
      const t = p.life / p.maxLife;
      const alpha = Math.max(0, p.alpha * (1 - t));
      ctx.save();
      ctx.globalAlpha = alpha;

      if (p.kind === "shell") {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle ?? 0);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = "#78350f";
        ctx.lineWidth = 0.8;
        ctx.fillRect(-3.2, -1.5, 6.4, 3);
        ctx.strokeRect(-3.2, -1.5, 6.4, 3);
      } else if (p.kind === "comic_fire") {
        // 3-tone comic fireball lobe: dark crimson rim -> orange body -> bright cream core
        ctx.fillStyle = p.secondaryColor ?? "#dc2626";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 1.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x - p.radius * 0.1, p.y - p.radius * 0.1, p.radius * 0.88, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fffbeb";
        ctx.beginPath();
        ctx.arc(p.x - p.radius * 0.18, p.y - p.radius * 0.18, p.radius * 0.44, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "smoke") {
        // Two-tone shaded smoke puff (shadow underneath, sunlit upper crescent)
        ctx.fillStyle = p.secondaryColor ?? "#1e293b";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x - p.radius * 0.16, p.y - p.radius * 0.2, p.radius * 0.78, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "spark") {
        // Velocity-stretched glowing spark streak!
        const tailX = p.x - p.vx * 0.035;
        const tailY = p.y - p.vy * 0.035;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.radius;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      } else if (p.kind === "shard") {
        // Rotating jagged biome rock/grass/ice shard
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle ?? 0);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.2;
        const r = p.radius;
        ctx.beginPath();
        ctx.moveTo(-r, -r * 0.4);
        ctx.lineTo(r * 0.5, -r * 0.9);
        ctx.lineTo(r, r * 0.4);
        ctx.lineTo(-r * 0.4, r * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === "bubble") {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha * 0.55;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(p.x - p.radius * 0.35, p.y - p.radius * 0.35, Math.max(1, p.radius * 0.24), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "flame") {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(p.x - p.radius * 0.7, p.y + p.radius * 0.4);
        ctx.quadraticCurveTo(p.x, p.y - p.radius * 1.8, p.x + p.radius * 0.7, p.y + p.radius * 0.4);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === "ring") {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === "ghost") {
        // Ascending Marshmallow Angel Spirit with flapping wings & golden halo!
        const swayX = Math.sin(t * 10) * 7;
        const wingFlap = Math.sin(t * 28) * 5;
        ctx.translate(p.x + swayX, p.y);
        // Wings
        ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1.4;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * 6, -2);
          ctx.quadraticCurveTo(side * 19, -11 + wingFlap, side * 16, 2 + wingFlap * 0.6);
          ctx.quadraticCurveTo(side * 10, 4, side * 6, 3);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        // Floating glowing mini marshmallow body
        ctx.fillStyle = p.color;
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(-7.5, -10, 15, 19, 6);
        ctx.fill();
        ctx.stroke();
        // Peaceful closed happy eyes
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(-2.8, -2, 1.8, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(2.8, -2, 1.8, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        // Golden Halo
        ctx.strokeStyle = p.secondaryColor ?? "#fde047";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(0, -15, 7, 2.4, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Detached drifting crate parachutes collapsing gently after touchdown
    for (const dc of this.detachedChutes) {
      const t = dc.life / dc.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.translate(dc.x, dc.y);
      ctx.rotate(dc.angle);
      ctx.scale(1 - t * 0.35, 1 - t * 0.45);
      ctx.fillStyle = dc.kind === "medkit" ? "#f8fafc" : "#f59e0b";
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 18, Math.PI, 0);
      ctx.quadraticCurveTo(0, 5, -18, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Additive Explosion Light Blooms (strictly wrapped in save/restore!)
    if (!this.performanceMode && this.lightFlashes.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const lf of this.lightFlashes) {
        const t = lf.life / lf.maxLife;
        const alpha = Math.max(0, 1 - t) * 0.48;
        const grad = ctx.createRadialGradient(lf.x, lf.y, 2, lf.x, lf.y, lf.radius);
        grad.addColorStop(0, `rgba(255, 251, 235, ${alpha.toFixed(2)})`);
        grad.addColorStop(0.45, lf.color === "#67e8f9" ? `rgba(103, 232, 249, ${(alpha * 0.65).toFixed(2)})` : `rgba(251, 146, 60, ${(alpha * 0.65).toFixed(2)})`);
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(lf.x, lf.y, lf.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating Damage / Heal / Pickup / Splash Popups
    for (const dn of state.damageNumbers) {
      const age = (now - dn.createdAt) / 1000;
      if (age < 0 || age > 1.9) continue;
      const rise = age * 38;
      const scale = age < 0.14 ? 0.5 + (age / 0.14) * 0.72 : Math.max(0.85, 1.22 - (age - 0.14) * 0.25);
      const alpha = age > 1.3 ? Math.max(0, 1 - (age - 1.3) / 0.6) : 1;
      const text = dn.label ?? (dn.kind === "heal" ? `+${dn.amount}` : `-${dn.amount}`);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(dn.x, dn.y - rise);
      ctx.scale(scale, scale);
      ctx.font = '900 18px "Oxanium", "Nunito Sans", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = "#0f172a";
      ctx.strokeText(text, 0, 0);
      ctx.fillStyle = dn.color;
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
  }

  private drawGravestone(ctx: CanvasRenderingContext2D, grave: CraterGravestoneState, now: number): void {
    const ageSec = Math.max(0, (now - (grave.createdAt ?? 0)) / 1000);
    const popT = Math.min(1, ageSec / 0.45);
    const bounce = popT < 1 ? 1 + Math.sin(popT * Math.PI * 2.5) * 0.2 * (1 - popT) : 1;

    ctx.save();
    ctx.translate(grave.x, grave.y);
    ctx.scale(2 - bounce, bounce);

    // Grounded contact shadow
    ctx.fillStyle = "rgba(15, 23, 42, 0.38)";
    ctx.beginPath();
    ctx.ellipse(0, 1.5, 15, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stepped stone plinth base
    ctx.fillStyle = "#475569";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-14, -5, 28, 6, 2);
    ctx.fill();
    ctx.stroke();

    // Beveled granite stone tablet
    const stoneGrad = ctx.createLinearGradient(-12, -28, 12, -4);
    stoneGrad.addColorStop(0, "#cbd5e1");
    stoneGrad.addColorStop(0.55, "#94a3b8");
    stoneGrad.addColorStop(1, "#64748b");
    ctx.fillStyle = stoneGrad;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-11, -4);
    ctx.lineTo(-11, -19);
    ctx.arc(0, -19, 11, Math.PI, 0);
    ctx.lineTo(11, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hairline carved stone crack
    ctx.strokeStyle = "rgba(30, 41, 59, 0.55)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(6, -24);
    ctx.lineTo(3, -19);
    ctx.lineTo(7, -15);
    ctx.stroke();

    // Draped team color ribbon band
    ctx.fillStyle = grave.teamColor;
    ctx.fillRect(-10, -8.5, 20, 3.5);

    // Engraved "R.I.P." & tiny unit callsign
    ctx.fillStyle = "#1e293b";
    ctx.font = '900 6.5px "Oxanium", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("R.I.P.", 0, -21);
    ctx.font = '700 5.5px "Nunito Sans", sans-serif';
    ctx.fillText(grave.unitName.slice(0, 6), 0, -13);

    // Tiny toasted marshmallow skewer tribute planted beside the base
    ctx.save();
    ctx.translate(14, -1);
    ctx.rotate(0.28);
    ctx.strokeStyle = "#78350f";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.lineTo(0, -12);
    ctx.stroke();
    ctx.fillStyle = "#f59e0b";
    ctx.strokeStyle = "#451a03";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(-2.6, -15.5, 5.2, 4.5, 1.8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  private drawMine(ctx: CanvasRenderingContext2D, mine: CraterMineState, now: number, timeSec: number): void {
    ctx.save();
    ctx.translate(mine.x, mine.y);
    const armed = mine.armedAt !== null;

    // Ground shadow
    ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (armed) {
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 22);
      ctx.strokeStyle = `rgba(239, 68, 68, ${(0.28 + pulse * 0.52).toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -5, 17 + pulse * 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Protruding brass contact horns
    ctx.fillStyle = "#eab308";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.5;
    for (const hornAngle of [-2.25, -1.57, -0.89]) {
      const hx = Math.cos(hornAngle) * 10.5;
      const hy = -2 + Math.sin(hornAngle) * 10.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(hornAngle) * 6, -2 + Math.sin(hornAngle) * 6);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hx, hy, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Cast-iron dome with metallic specular highlight
    const domeGrad = ctx.createRadialGradient(-3, -7, 1, 0, -2, 10);
    domeGrad.addColorStop(0, "#64748b");
    domeGrad.addColorStop(0.65, "#334155");
    domeGrad.addColorStop(1, "#1e293b");
    ctx.fillStyle = domeGrad;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -2, 9, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hazard stripe collar & base rim
    ctx.fillStyle = "#facc15";
    ctx.fillRect(-9.5, -3, 19, 2.5);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(-4, -3, 3, 2.5);
    ctx.fillRect(2, -3, 3, 2.5);

    // Blinking sensor LED + armed glow halo
    const blink = armed ? Math.sin(now * 0.03) > 0 : Math.sin(timeSec * 2.5) > 0.7;
    if (blink) {
      ctx.fillStyle = armed ? "rgba(239, 68, 68, 0.45)" : "rgba(239, 68, 68, 0.22)";
      ctx.beginPath();
      ctx.arc(0, -8.5, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = blink ? "#ef4444" : "#7f1d1d";
    ctx.beginPath();
    ctx.arc(0, -8.5, 2.8, 0, Math.PI * 2);
    ctx.fill();

    if (armed) {
      ctx.fillStyle = "#fef08a";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 3;
      ctx.font = '900 12px "Oxanium", sans-serif';
      ctx.textAlign = "center";
      ctx.strokeText("!", 0, -20);
      ctx.fillText("!", 0, -20);
    }
    ctx.restore();
  }

  private drawBarrel(ctx: CanvasRenderingContext2D, barrel: CraterBarrelState, timeSec: number): void {
    ctx.save();
    ctx.translate(barrel.x, barrel.y);

    // Grounded contact shadow
    ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
    ctx.beginPath();
    ctx.ellipse(0, 1, 11, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3D cylindrical red drum body
    const drumGrad = ctx.createLinearGradient(-10, 0, 10, 0);
    drumGrad.addColorStop(0, "#991b1b");
    drumGrad.addColorStop(0.32, "#ef4444");
    drumGrad.addColorStop(0.7, "#dc2626");
    drumGrad.addColorStop(1, "#7f1d1d");
    ctx.fillStyle = drumGrad;
    ctx.strokeStyle = "#450a0a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-9.5, -24, 19, 24, 3.5);
    ctx.fill();
    ctx.stroke();

    // Dark steel top & bottom rim hoops + middle rib
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-10, -24, 20, 3);
    ctx.fillRect(-10, -3.5, 20, 3);

    // Yellow hazard band with black flame icon
    ctx.fillStyle = "#facc15";
    ctx.fillRect(-8.5, -16, 17, 6.5);
    ctx.fillStyle = "#450a0a";
    ctx.beginPath();
    ctx.moveTo(-2.5, -10.5);
    ctx.quadraticCurveTo(-3.5, -13.5, 0, -15.5);
    ctx.quadraticCurveTo(3.5, -13.5, 2.5, -10.5);
    ctx.closePath();
    ctx.fill();

    // Vertical metallic shine strip
    ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
    ctx.fillRect(-5.5, -21, 2.5, 17);

    // Warning smoke puff when damaged!
    if (barrel.hp < 24) {
      const ph = (timeSec * 2.2) % 1;
      ctx.fillStyle = `rgba(251, 146, 60, ${(0.8 - ph * 0.65).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(Math.sin(timeSec * 8) * 3, -27 - ph * 12, 3 + ph * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawCrate(ctx: CanvasRenderingContext2D, crate: CraterCrateState, now: number, timeSec: number): void {
    const isFallingOnChute = !crate.grounded && Math.abs(crate.vx) <= 8 && crate.vy >= 0;
    const sway = isFallingOnChute ? Math.sin(timeSec * 3.8 + crate.x * 0.02) * 0.16 : 0;

    // Touchdown squash-and-bounce spring
    let sx = 1;
    let sy = 1;
    if (crate.landedAt !== null && crate.grounded) {
      const landAge = Math.max(0, (now - crate.landedAt) / 1000);
      if (landAge < 0.45) {
        const k = 1 - landAge / 0.45;
        const osc = Math.sin(landAge * Math.PI * 5) * 0.22 * k;
        sx = 1 + osc;
        sy = 1 - osc;
      }
    }

    ctx.save();
    ctx.translate(crate.x, crate.y);

    // Downward arrival spotlight beam while parachuting in!
    if (isFallingOnChute) {
      const beamGrad = ctx.createLinearGradient(0, -12, 0, 90);
      beamGrad.addColorStop(0, crate.kind === "medkit" ? "rgba(74, 222, 128, 0.26)" : "rgba(250, 204, 21, 0.28)");
      beamGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(-10, -4);
      ctx.lineTo(10, -4);
      ctx.lineTo(28, 90);
      ctx.lineTo(-28, 90);
      ctx.closePath();
      ctx.fill();
    } else if (crate.grounded) {
      // Ground shadow + subtle pulsing pickup beacon ring
      ctx.fillStyle = "rgba(15, 23, 42, 0.34)";
      ctx.beginPath();
      ctx.ellipse(0, 10, 13, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();

      const pulse = (timeSec * 1.1) % 1;
      ctx.strokeStyle =
        crate.kind === "medkit"
          ? `rgba(74, 222, 128, ${((1 - pulse) * 0.55).toFixed(2)})`
          : `rgba(250, 204, 21, ${((1 - pulse) * 0.55).toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 9, 10 + pulse * 14, 3.5 + pulse * 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(sway);
    ctx.scale(sx, sy);

    if (isFallingOnChute) {
      // 4 taut parachute shroud lines + brass harness ring
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-8, -10); ctx.lineTo(-20, -29);
      ctx.moveTo(-3, -10); ctx.lineTo(-7, -31);
      ctx.moveTo(3, -10); ctx.lineTo(7, -31);
      ctx.moveTo(8, -10); ctx.lineTo(20, -29);
      ctx.stroke();

      // Striped billowing silk parachute canopy!
      ctx.fillStyle = crate.kind === "medkit" ? "#f8fafc" : "#f59e0b";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -28, 22, Math.PI, 0);
      ctx.quadraticCurveTo(10, -24, 0, -28);
      ctx.quadraticCurveTo(-10, -24, -22, -28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Center contrast stripe on canopy
      ctx.fillStyle = crate.kind === "medkit" ? "#ef4444" : "#334155";
      ctx.beginPath();
      ctx.moveTo(-8, -27);
      ctx.quadraticCurveTo(0, -52, 8, -27);
      ctx.closePath();
      ctx.fill();
    }

    // Beveled wood/medkit crate body + dark iron corner brackets & rivets
    ctx.fillStyle = crate.kind === "medkit" ? "#f8fafc" : "#b45309";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-11, -11, 22, 22, 4);
    ctx.fill();
    ctx.stroke();

    // Recessed inner panel
    ctx.fillStyle = crate.kind === "medkit" ? "#e2e8f0" : "#92400e";
    ctx.fillRect(-8, -8, 16, 16);
    if (crate.kind !== "medkit") {
      ctx.strokeStyle = "#78350f";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-8, -2); ctx.lineTo(8, -2);
      ctx.moveTo(-8, 3); ctx.lineTo(8, 3);
      ctx.stroke();
    }

    // Corner rivets
    ctx.fillStyle = "#475569";
    for (const [rx, ry] of [[-8.5, -8.5], [8.5, -8.5], [-8.5, 8.5], [8.5, 8.5]]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    if (crate.kind === "medkit") {
      ctx.fillStyle = "#ef4444";
      ctx.strokeStyle = "#991b1b";
      ctx.lineWidth = 1;
      ctx.fillRect(-2.6, -6.5, 5.2, 13);
      ctx.fillRect(-6.5, -2.6, 13, 5.2);
    } else {
      ctx.fillStyle = "#fef08a";
      ctx.strokeStyle = "#451a03";
      ctx.lineWidth = 2.2;
      ctx.font = "900 13px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeText("★", 0, 1);
      ctx.fillText("★", 0, 1);
    }
    ctx.restore();
  }

  private drawBiplane(
    ctx: CanvasRenderingContext2D,
    plane: CraterAirstrikePlaneState,
    now: number,
    timeSec: number
  ): void {
    const progress = Math.max(0, Math.min(1, (now - plane.startedAt) / plane.durationMs));
    const endX = plane.direction > 0 ? WORLD_WIDTH + 140 : -140;
    const x = plane.startX + (endX - plane.startX) * progress;
    const y = plane.y + Math.sin(timeSec * 8) * 3;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(plane.direction, 1);

    ctx.fillStyle = plane.kind === "dive_bomb" ? "#475569" : "#9333ea";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-36, -4);
    ctx.lineTo(28, -9);
    ctx.lineTo(36, 0);
    ctx.lineTo(26, 9);
    ctx.lineTo(-34, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = plane.kind === "dive_bomb" ? "#f59e0b" : "#c084fc";
    ctx.fillRect(-10, -19, 26, 6);
    ctx.strokeRect(-10, -19, 26, 6);
    ctx.fillRect(-6, 7, 22, 5);
    ctx.strokeRect(-6, 7, 22, 5);

    const propH = 6 + Math.abs(Math.sin(timeSec * 45)) * 12;
    ctx.strokeStyle = "#fef08a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(38, -propH);
    ctx.lineTo(38, propH);
    ctx.stroke();
    ctx.restore();
  }

  private drawProjectile(
    ctx: CanvasRenderingContext2D,
    proj: CraterProjectileState,
    now: number,
    timeSec: number
  ): void {
    ctx.save();
    ctx.translate(proj.x, proj.y);
    const angle = Math.atan2(proj.vy, proj.vx);

    if (proj.kind === "rocket" || proj.kind === "rail_rocket" || proj.kind === "airstrike_bomb" || proj.kind === "dive_bomb") {
      ctx.rotate(angle);
      const scale = proj.kind === "dive_bomb" ? 1.4 : 1;
      ctx.scale(scale, scale);
      ctx.fillStyle = proj.kind === "rail_rocket" ? "#ec4899" : proj.kind === "rocket" ? "#e2e8f0" : "#334155";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = proj.kind === "dive_bomb" ? "#facc15" : proj.kind === "rail_rocket" ? "#fef08a" : "#ef4444";
      ctx.beginPath();
      ctx.moveTo(6, -4);
      ctx.lineTo(13, 0);
      ctx.lineTo(6, 4);
      ctx.closePath();
      ctx.fill();
    } else if (proj.kind === "drill_rocket") {
      ctx.rotate(angle);
      ctx.fillStyle = "#f59e0b";
      ctx.strokeStyle = "#451a03";
      ctx.lineWidth = 2;
      ctx.fillRect(-10, -4.5, 12, 9);
      ctx.strokeRect(-10, -4.5, 12, 9);
      ctx.fillStyle = proj.drilling ? "#fed7aa" : "#cbd5e1";
      ctx.strokeStyle = "#0f172a";
      ctx.beginPath();
      ctx.moveTo(2, -5.5);
      ctx.lineTo(16, 0);
      ctx.lineTo(2, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Animated spinning spiral auger flutes!
      const fluteOffset = (timeSec * (proj.drilling ? 22 : 10)) % 1;
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) {
        const fx = 4 + ((i + fluteOffset) / 3) * 9;
        const halfH = Math.max(1, (1 - (fx - 2) / 14) * 4.5);
        ctx.beginPath();
        ctx.moveTo(fx - 1.5, -halfH);
        ctx.lineTo(fx + 1.5, halfH);
        ctx.stroke();
      }
      if (proj.drilling) {
        ctx.fillStyle = "#f97316";
        ctx.beginPath();
        ctx.arc(15, 0, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (proj.kind === "banana_shell" || proj.kind === "banana_child") {
      ctx.rotate(timeSec * 12);
      ctx.fillStyle = "#fde047";
      ctx.strokeStyle = "#713f12";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, proj.kind === "banana_shell" ? 8 : 6, 0.25, Math.PI * 1.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (proj.kind === "holy_grenade") {
      ctx.fillStyle = "rgba(254, 240, 138, 0.32)";
      ctx.beginPath();
      ctx.arc(0, 0, 15 + Math.sin(timeSec * 14) * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fef08a";
      ctx.strokeStyle = "#713f12";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#eab308";
      ctx.fillRect(-1.5, -12, 3, 6);
      ctx.fillRect(-4.5, -10, 9, 2.5);
    } else if (proj.kind === "bubble_bomb") {
      ctx.fillStyle = "rgba(103, 232, 249, 0.72)";
      ctx.strokeStyle = "#0e7490";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.beginPath();
      ctx.arc(-3.5, -3.5, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.kind === "homing_drone") {
      ctx.rotate(angle);
      ctx.fillStyle = "#0ea5e9";
      ctx.strokeStyle = "#0c4a6e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fef08a";
      ctx.beginPath();
      ctx.arc(5, 0, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.kind === "dynamite") {
      ctx.fillStyle = "#dc2626";
      ctx.strokeStyle = "#450a0a";
      ctx.lineWidth = 2;
      ctx.fillRect(-6, -9, 12, 18);
      ctx.strokeRect(-6, -9, 12, 18);
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(-7, -2, 14, 4);
    } else {
      ctx.rotate(timeSec * 8);
      ctx.fillStyle = proj.color;
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    if (
      proj.fuseEndsAt !== null &&
      (proj.kind === "grenade" ||
        proj.kind === "cluster_shell" ||
        proj.kind === "banana_shell" ||
        proj.kind === "holy_grenade" ||
        proj.kind === "bubble_bomb" ||
        proj.kind === "dynamite")
    ) {
      const sec = Math.max(1, Math.ceil((proj.fuseEndsAt - now) / 1000));
      ctx.save();
      ctx.font = '900 13px "Oxanium", sans-serif';
      ctx.textAlign = "center";
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = "#0f172a";
      ctx.strokeText(`${sec}`, proj.x, proj.y - 16);
      ctx.fillStyle = "#fef08a";
      ctx.fillText(`${sec}`, proj.x, proj.y - 16);
      ctx.restore();
    }
  }
}
