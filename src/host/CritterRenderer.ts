import type {
  CraterBrigadeState,
  CraterUnitState,
  CraterWeaponId,
  CritterSpeciesId
} from "../protocol.js";
import { CRATER_WEAPON_MAP } from "../weapons.js";
import {
  createJellyState,
  drawSoftBodyMarshmallow,
  getMarshmallowHandColors,
  stepJellyPhysics,
  type MarshmallowJellyState
} from "./MarshmallowRenderer.js";
import { drawDetailedWeapon } from "./WeaponRenderer.js";

export interface UnitVisualRuntime {
  x: number;
  y: number;
  prevGrounded: boolean;
  prevAlive: boolean;
  walkCycle: number;
  breathePhase: number;
  squashX: number;
  squashY: number;
  spinAngle: number;
  recoil: number;
  lastFiredAt: number;
  lastDamagedAt: number;
  hurtFlash: number;
  blinkTimer: number;
  isBlinking: boolean;
  lastWeaponId: CraterWeaponId | null;
  weaponDrawPop: number;
  jelly: MarshmallowJellyState;
}

interface SpeciesColors {
  fur: string;
  furDark: string;
  belly: string;
  outline: string;
  earInner: string;
}

const SPECIES_PALETTES: Record<CritterSpeciesId, SpeciesColors> = {
  fox: { fur: "#f97316", furDark: "#c2410c", belly: "#fff7ed", outline: "#431407", earInner: "#fed7aa" },
  bear: { fur: "#92400e", furDark: "#5c2808", belly: "#e7cfa8", outline: "#291408", earInner: "#d6b892" },
  frog: { fur: "#22c55e", furDark: "#15803d", belly: "#bbf7d0", outline: "#14532d", earInner: "#86efac" },
  raccoon: { fur: "#94a3b8", furDark: "#475569", belly: "#f1f5f9", outline: "#0f172a", earInner: "#cbd5e1" },
  owl: { fur: "#a16207", furDark: "#713f12", belly: "#fef3c7", outline: "#291408", earInner: "#fde68a" },
  badger: { fur: "#f8fafc", furDark: "#1e293b", belly: "#e2e8f0", outline: "#0f172a", earInner: "#94a3b8" }
};

export class CritterRenderer {
  private runtimes = new Map<string, UnitVisualRuntime>();
  private performanceMode = false;

  setPerformanceMode(enabled: boolean): void {
    this.performanceMode = enabled;
  }

  reset(): void {
    this.runtimes.clear();
  }

  getVisualPosition(unitId: string): { x: number; y: number } | null {
    const rt = this.runtimes.get(unitId);
    return rt ? { x: rt.x, y: rt.y } : null;
  }

  update(
    state: CraterBrigadeState,
    dt: number,
    timeSec: number,
    onFootstepDust?: (x: number, y: number, vx: number) => void,
    onLandDust?: (x: number, y: number) => void
  ): void {
    const seen = new Set<string>();
    const fallenTeamIds = new Set<string>();

    // First pass: detect fresh casualties so opposing squads can celebrate!
    for (const player of state.players) {
      for (const unit of player.units) {
        const existing = this.runtimes.get(unit.id);
        if (existing && existing.prevAlive && (!unit.alive || unit.dying)) {
          fallenTeamIds.add(player.playerId);
        }
      }
    }

    for (const player of state.players) {
      for (const unit of player.units) {
        seen.add(unit.id);
        let rt = this.runtimes.get(unit.id);
        if (!rt) {
          rt = {
            x: unit.x,
            y: unit.y,
            prevGrounded: unit.grounded,
            prevAlive: unit.alive && !unit.dying,
            walkCycle: 0,
            breathePhase: Math.random() * Math.PI * 2,
            squashX: 1,
            squashY: 1,
            spinAngle: 0,
            recoil: 0,
            lastFiredAt: unit.lastFiredAt,
            lastDamagedAt: unit.lastDamagedAt,
            hurtFlash: 0,
            blinkTimer: 1.5 + Math.random() * 3,
            isBlinking: false,
            lastWeaponId: null,
            weaponDrawPop: 0,
            jelly: createJellyState()
          };
          this.runtimes.set(unit.id, rt);
        }

        // Trigger joyful cheer hop when an opponent just fell!
        if (unit.alive && !unit.dying && fallenTeamIds.size > 0 && !fallenTeamIds.has(player.playerId)) {
          rt.jelly.cheerUntilSec = Math.max(rt.jelly.cheerUntilSec, timeSec + 2.2);
        }
        rt.prevAlive = unit.alive && !unit.dying;

        // Smooth interpolation toward authoritative server position
        const lerpRate = Math.min(1, dt * 18);
        const dx = unit.x - rt.x;
        const dy = unit.y - rt.y;
        if (Math.hypot(dx, dy) > 220) {
          rt.x = unit.x;
          rt.y = unit.y;
        } else {
          rt.x += dx * lerpRate;
          rt.y += dy * lerpRate;
        }

        // Breathing & eye blinks
        rt.breathePhase += dt * 3.4;
        rt.blinkTimer -= dt;
        if (rt.blinkTimer <= 0) {
          if (rt.isBlinking) {
            rt.isBlinking = false;
            rt.blinkTimer = 2.2 + Math.random() * 3.4;
          } else {
            rt.isBlinking = true;
            rt.blinkTimer = 0.13;
          }
        }

        // Jump launch & landing squash-and-stretch!
        const justJumped = rt.prevGrounded && !unit.grounded && (unit.animState === "jump" || unit.animState === "backflip");
        const justLanded = !rt.prevGrounded && unit.grounded;
        if (justJumped) {
          rt.squashX = 0.78;
          rt.squashY = 1.26;
          onLandDust?.(rt.x, rt.y);
        } else if (justLanded) {
          rt.squashX = 1.28;
          rt.squashY = 0.74;
          onLandDust?.(rt.x, rt.y);
        }
        rt.prevGrounded = unit.grounded;

        // Spring squash back to (1, 1)
        const spring = Math.min(1, dt * 12);
        rt.squashX += (1 - rt.squashX) * spring;
        rt.squashY += (1 - rt.squashY) * spring;

        // Walk stride cycle + periodic footstep dust
        if (unit.animState === "walk" && unit.grounded) {
          const prevSin = Math.sin(rt.walkCycle);
          rt.walkCycle += dt * 15;
          const nextSin = Math.sin(rt.walkCycle);
          if ((prevSin <= 0 && nextSin > 0) || (prevSin >= 0 && nextSin < 0)) {
            onFootstepDust?.(rt.x - unit.facing * 5, rt.y - 1, -unit.facing * 24);
          }
        } else {
          rt.walkCycle *= Math.pow(0.05, dt);
        }

        // Smooth backflip & tumble rotation
        if (unit.animState === "backflip") {
          rt.spinAngle -= unit.facing * dt * 12.5;
        } else if (unit.animState === "tumble") {
          rt.spinAngle += (unit.vx >= 0 ? 1 : -1) * dt * 11;
        } else if (unit.animState === "rope") {
          const targetTilt = Math.max(-0.55, Math.min(0.55, unit.vx * 0.0018));
          rt.spinAngle += (targetTilt - rt.spinAngle) * Math.min(1, dt * 10);
        } else {
          rt.spinAngle = Math.atan2(Math.sin(rt.spinAngle), Math.cos(rt.spinAngle));
          rt.spinAngle *= Math.pow(0.002, dt);
        }

        // Recoil & damage flash detection
        const justFired = unit.lastFiredAt > rt.lastFiredAt;
        if (justFired) {
          rt.lastFiredAt = unit.lastFiredAt;
          rt.recoil = 1;
          rt.squashX = 1.14;
          rt.squashY = 0.88;
        }
        rt.recoil = Math.max(0, rt.recoil - dt * 5.2);

        const justHurt = unit.lastDamagedAt > rt.lastDamagedAt;
        if (justHurt) {
          rt.lastDamagedAt = unit.lastDamagedAt;
          rt.hurtFlash = 1;
          rt.squashX = 1.25;
          rt.squashY = 0.78;
        }
        rt.hurtFlash = Math.max(0, rt.hurtFlash - dt * 3.8);

        const isActive = unit.id === state.turn.activeUnitId && !state.winnerPlayerId;
        const isCharging = isActive && state.turn.chargeStartedAt !== null;
        const activeWeapon = isActive && !state.turn.hasFired ? state.turn.currentWeaponId : null;
        if (activeWeapon && activeWeapon !== rt.lastWeaponId) {
          rt.weaponDrawPop = 1;
        }
        rt.lastWeaponId = activeWeapon;
        rt.weaponDrawPop = Math.max(0, rt.weaponDrawPop - dt * 6);

        // Step soft-body jelly spring physics for Marshmallows!
        stepJellyPhysics(
          rt.jelly,
          unit,
          dt,
          justJumped,
          justLanded,
          justFired,
          justHurt,
          Math.sin(rt.walkCycle),
          state.wind.strength,
          isCharging,
          isActive ? state.turn.chargeRatio : 0,
          timeSec
        );
      }
    }

    for (const key of this.runtimes.keys()) {
      if (!seen.has(key)) this.runtimes.delete(key);
    }
  }

  drawAll(
    ctx: CanvasRenderingContext2D,
    state: CraterBrigadeState,
    timeSec: number
  ): void {
    // Draw grappling rope first (behind active character)
    if (state.rope) {
      const unitRt = this.runtimes.get(state.rope.unitId);
      if (unitRt) {
        this.drawRope(ctx, state.rope.anchorX, state.rope.anchorY, unitRt.x, unitRt.y - 16, state.rope.length);
      }
    }

    // Determine global spectator gaze focus (flying projectile or active shooter)
    let focusPoint: { x: number; y: number } | null = null;
    if (state.projectiles.length > 0) {
      focusPoint = { x: state.projectiles[0].x, y: state.projectiles[0].y };
    } else if (state.turn.activeUnitId) {
      const activeRt = this.runtimes.get(state.turn.activeUnitId);
      if (activeRt) focusPoint = { x: activeRt.x, y: activeRt.y - 18 };
    }

    const activeUnitId = state.turn.activeUnitId;
    for (const player of state.players) {
      for (const unit of player.units) {
        if (!unit.alive) continue;
        const rt = this.runtimes.get(unit.id);
        if (!rt) continue;
        const isActive = unit.id === activeUnitId && !state.winnerPlayerId;

        let lookTargetAngle: number | undefined;
        if (!isActive && focusPoint) {
          const dx = focusPoint.x - rt.x;
          const dy = focusPoint.y - (rt.y - 18);
          if (Math.hypot(dx, dy) > 16) {
            lookTargetAngle = Math.atan2(dy, dx);
          }
        }

        // Check nearby ticking bombs/dynamite/armed mines for panic sweat reaction!
        const inDanger =
          state.projectiles.some(
            (pr) =>
              (pr.kind === "grenade" ||
                pr.kind === "cluster_shell" ||
                pr.kind === "banana_shell" ||
                pr.kind === "holy_grenade" ||
                pr.kind === "dynamite") &&
              Math.hypot(pr.x - rt.x, pr.y - (rt.y - 16)) < 135
          ) ||
          state.mines.some(
            (m) => m.armedAt !== null && !m.exploded && Math.hypot(m.x - rt.x, m.y - (rt.y - 16)) < 135
          );

        this.drawUnit(ctx, unit, rt, state, isActive, timeSec, lookTargetAngle, inDanger);
      }
    }
  }

  private drawRope(
    ctx: CanvasRenderingContext2D,
    ax: number,
    ay: number,
    ux: number,
    uy: number,
    ropeLength: number
  ): void {
    const dx = ux - ax;
    const dy = uy - ay;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const slack = Math.max(0, Math.min(1, (ropeLength - dist) / Math.max(1, ropeLength))) * 24;
    const midX = (ax + ux) * 0.5;
    const midY = (ay + uy) * 0.5 + slack;

    ctx.save();
    ctx.strokeStyle = "#451a03";
    ctx.lineWidth = 4.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(midX, midY, ux, uy);
    ctx.stroke();

    ctx.strokeStyle = "#e7cfa8";
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(midX, midY, ux, uy);
    ctx.stroke();
    ctx.setLineDash([]);

    // 3-prong brass grappling claw embedded in rock anchor
    const pullAngle = Math.atan2(uy - ay, ux - ax);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(pullAngle + Math.PI);
    ctx.strokeStyle = "#451a03";
    ctx.fillStyle = "#f59e0b";
    ctx.lineWidth = 2;
    for (const prongAngle of [-0.75, 0, 0.75]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(prongAngle) * 10, Math.sin(prongAngle) * 10);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  private drawUnit(
    ctx: CanvasRenderingContext2D,
    unit: CraterUnitState,
    rt: UnitVisualRuntime,
    state: CraterBrigadeState,
    isActive: boolean,
    timeSec: number,
    lookTargetAngle?: number,
    inDanger = false
  ): void {
    const pal = SPECIES_PALETTES[unit.species];
    const facing = unit.facing;
    const isWalking = unit.animState === "walk" && unit.grounded;
    const stride = isWalking ? Math.sin(rt.walkCycle) : 0;
    const strideLift = isWalking ? Math.abs(Math.cos(rt.walkCycle)) * 4.5 : 0;
    const breathe = unit.grounded ? Math.sin(rt.breathePhase) * 1.3 : 0;
    const celebrateHop = unit.animState === "celebrate" ? Math.abs(Math.sin(timeSec * 8 + rt.breathePhase)) * 10 : 0;

    // Ground contact shadow
    if (unit.grounded) {
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.32)";
      ctx.beginPath();
      ctx.ellipse(rt.x, rt.y + 1, 14 * rt.squashX, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Active aiming guide & tapered segmented power beam (world-space behind character)
    if (isActive && !state.turn.hasFired && !unit.dying) {
      this.drawAimingGuide(
        ctx,
        rt.x,
        rt.y - 18,
        unit.aimAngle,
        state.turn.chargeRatio,
        state.wind.strength,
        state.turn.currentWeaponId,
        timeSec
      );
    }

    const showWeapon =
      isActive &&
      !state.turn.hasFired &&
      !unit.dying &&
      unit.animState !== "rope" &&
      unit.animState !== "tumble" &&
      state.turn.currentWeaponId !== null;
    const activeWeaponId = state.turn.currentWeaponId;

    let deathProgress = 0;
    if (state.activeDeath?.unitId === unit.id) {
      deathProgress = Math.max(
        0,
        Math.min(
          1,
          (state.updatedAt - state.activeDeath.startedAt) /
            Math.max(1, state.activeDeath.explodeAt - state.activeDeath.startedAt)
        )
      );
    } else if (unit.dying) {
      deathProgress = 0.35;
    }

    // Completely reimagined Soft-Body Volumetric Marshmallows!
    if (state.settings.characterStyle !== "critters") {
      ctx.save();
      ctx.translate(rt.x, rt.y);
      ctx.translate(0, -16);
      ctx.rotate(rt.spinAngle);
      ctx.translate(0, 16);

      const handColors = getMarshmallowHandColors(unit.species);
      drawSoftBodyMarshmallow({
        ctx,
        unit,
        jelly: rt.jelly,
        walkCycle: rt.walkCycle,
        breathePhase: rt.breathePhase,
        isBlinking: rt.isBlinking,
        hurtFlash: rt.hurtFlash,
        recoil: rt.recoil,
        isActive,
        chargeRatio: isActive ? state.turn.chargeRatio : 0,
        windStrength: state.wind.strength,
        timeSec,
        lookTargetAngle,
        inDanger,
        deathProgress,
        weaponDrawPop: rt.weaponDrawPop,
        performanceMode: this.performanceMode,
        drawHeldWeapon:
          showWeapon && activeWeaponId
            ? (ox, oy) => {
                ctx.save();
                if (rt.weaponDrawPop > 0.02) {
                  const popScale = 1 + rt.weaponDrawPop * 0.14;
                  ctx.translate(ox, oy);
                  ctx.scale(popScale, popScale);
                  ctx.translate(-ox, -oy);
                }
                drawDetailedWeapon({
                  ctx,
                  ox,
                  oy,
                  aimAngle: unit.aimAngle,
                  facing,
                  weaponId: activeWeaponId,
                  recoil: rt.recoil,
                  chargeRatio: isActive ? state.turn.chargeRatio : 0,
                  isActive,
                  timeSec,
                  handFill: handColors.fill,
                  handOutline: handColors.outline
                });
                ctx.restore();
              }
            : undefined
      });

      ctx.restore();
      const cheerOffset =
        unit.animState === "celebrate" || timeSec < rt.jelly.cheerUntilSec
          ? Math.abs(Math.sin(timeSec * 8.5 + rt.breathePhase)) * 10
          : 0;
      if (!unit.dying) {
        this.drawUnitBadge(ctx, rt.x, rt.y - 50 - cheerOffset, unit, isActive, timeSec);
      }
      return;
    }

    ctx.save();
    ctx.translate(rt.x, rt.y - celebrateHop);

    // Rotate around body center for backflips / tumbling / rope swing
    ctx.translate(0, -16);
    ctx.rotate(rt.spinAngle);
    ctx.scale(rt.squashX, rt.squashY);
    ctx.translate(0, 16);

    // Subtle walk forward lean
    if (isWalking) {
      ctx.rotate(facing * 0.08);
    }

    // 1. Back Tail / Cape (species-specific + wind flutter)
    this.drawTailOrCape(ctx, unit.species, facing, pal, unit.teamColor, timeSec, state.wind.strength, stride);

    // 2. Fluttering Team Scarf behind shoulder
    this.drawScarf(ctx, facing, unit.teamColor, timeSec, state.wind.strength, unit.vx);

    // 3. Articulated Legs & Boots
    const backFootX = -facing * 4 - stride * 7 * facing;
    const backFootY = -2 - Math.max(0, -stride) * 5;
    const frontFootX = facing * 4 + stride * 7 * facing;
    const frontFootY = -2 - Math.max(0, stride) * 5;

    // Back leg
    this.drawLeg(ctx, backFootX, backFootY, pal.furDark, pal.outline, !unit.grounded);
    // Front leg
    this.drawLeg(ctx, frontFootX, frontFootY, pal.fur, pal.outline, !unit.grounded);

    // 4. Torso + Team Bandolier / Vest
    const bodyY = -14 - strideLift * 0.35 + breathe * 0.5;
    ctx.fillStyle = pal.fur;
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, bodyY, unit.species === "bear" || unit.species === "badger" ? 13.5 : 11.5, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Belly patch
    ctx.fillStyle = pal.belly;
    ctx.beginPath();
    ctx.ellipse(facing * 3.5, bodyY + 1.5, 6.5, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Team-colored vest/bandolier strap
    ctx.strokeStyle = unit.teamColor;
    ctx.lineWidth = 4.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-facing * 8, bodyY - 7);
    ctx.lineTo(facing * 7, bodyY + 7);
    ctx.stroke();
    // Brass buckle
    ctx.fillStyle = "#fbbf24";
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, bodyY, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 5. Articulated Head + Species Ears/Gear + Aim-Tracking Eyes
    const headY = bodyY - 12.5 + breathe * 0.6;
    this.drawHead(ctx, unit, rt, headY, pal, timeSec);

    // 6. Held Weapon (only when active, armed, and ready to shoot!)
    if (showWeapon && activeWeaponId) {
      drawDetailedWeapon({
        ctx,
        ox: 0,
        oy: bodyY - 2,
        aimAngle: unit.aimAngle,
        facing,
        weaponId: activeWeaponId,
        recoil: rt.recoil,
        chargeRatio: isActive ? state.turn.chargeRatio : 0,
        isActive,
        timeSec,
        handFill: pal.belly,
        handOutline: pal.outline
      });
    }

    // Hurt flash overlay
    if (rt.hurtFlash > 0.05) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(rt.hurtFlash * 0.55).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(0, bodyY - 5, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // 7. Crisp In-World Floating Nameplate & HP Bar (upright, never rotated)
    this.drawUnitBadge(ctx, rt.x, rt.y - 48 - celebrateHop, unit, isActive, timeSec);
  }

  private drawLeg(
    ctx: CanvasRenderingContext2D,
    fx: number,
    fy: number,
    fill: string,
    outline: string,
    airborne: boolean
  ): void {
    ctx.save();
    ctx.fillStyle = fill;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    const drop = airborne ? 3 : 0;
    ctx.beginPath();
    ctx.ellipse(fx, fy + drop, 5.2, 3.6, airborne ? 0.35 : 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawTailOrCape(
    ctx: CanvasRenderingContext2D,
    species: CritterSpeciesId,
    facing: 1 | -1,
    pal: SpeciesColors,
    teamColor: string,
    timeSec: number,
    wind: number,
    stride: number
  ): void {
    const wag = Math.sin(timeSec * 5.2 + stride * 2) * 0.18 + wind * 0.25;
    ctx.save();
    ctx.translate(-facing * 9, -11);
    ctx.rotate(-facing * (0.35 + wag));

    if (species === "fox") {
      // Bushy orange tail with cream tip
      ctx.fillStyle = pal.fur;
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(-facing * 8, 0, 11, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.belly;
      ctx.beginPath();
      ctx.arc(-facing * 15, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (species === "raccoon") {
      // Striped tail
      ctx.fillStyle = pal.fur;
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(-facing * 8, 0, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-facing * 5, -4);
      ctx.lineTo(-facing * 5, 4);
      ctx.moveTo(-facing * 11, -4);
      ctx.lineTo(-facing * 11, 4);
      ctx.stroke();
    } else if (species === "owl") {
      // Feathered sniper capelet
      ctx.fillStyle = teamColor;
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.quadraticCurveTo(-facing * 15, -2, -facing * 13, 10);
      ctx.lineTo(-facing * 2, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (species === "bear" || species === "badger") {
      ctx.fillStyle = pal.furDark;
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(-facing * 3, 2, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawScarf(
    ctx: CanvasRenderingContext2D,
    facing: 1 | -1,
    teamColor: string,
    timeSec: number,
    wind: number,
    vx: number
  ): void {
    const flutter = Math.sin(timeSec * 9.5) * 3.5;
    const tailDir = Math.abs(vx) > 20 ? -Math.sign(vx) : wind !== 0 ? Math.sign(wind) : -facing;
    const len = 14 + Math.abs(wind) * 8 + Math.min(8, Math.abs(vx) * 0.04);

    ctx.save();
    ctx.strokeStyle = teamColor;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -21);
    ctx.quadraticCurveTo(tailDir * len * 0.55, -22 + flutter, tailDir * len, -18 - flutter * 0.6);
    ctx.stroke();
    ctx.restore();
  }

  private drawHead(
    ctx: CanvasRenderingContext2D,
    unit: CraterUnitState,
    rt: UnitVisualRuntime,
    headY: number,
    pal: SpeciesColors,
    timeSec: number
  ): void {
    const f = unit.facing;
    const earTwitch = Math.sin(timeSec * 4 + rt.breathePhase) * 0.06;

    ctx.save();
    ctx.translate(0, headY);

    // Ears (behind head)
    if (unit.species === "fox" || unit.species === "raccoon" || unit.species === "owl") {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * 7, -8);
        ctx.rotate(side * (0.22 + earTwitch));
        ctx.fillStyle = unit.species === "raccoon" ? pal.furDark : pal.fur;
        ctx.strokeStyle = pal.outline;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-4.5, 3);
        ctx.lineTo(0, -10);
        ctx.lineTo(4.5, 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal.earInner;
        ctx.beginPath();
        ctx.moveTo(-2, 2);
        ctx.lineTo(0, -5);
        ctx.lineTo(2, 2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    } else if (unit.species === "bear" || unit.species === "badger") {
      for (const side of [-1, 1]) {
        ctx.fillStyle = pal.furDark;
        ctx.strokeStyle = pal.outline;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(side * 9, -8, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Main head silhouette
    ctx.fillStyle = pal.fur;
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12.2, 10.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Species facial markings
    if (unit.species === "fox") {
      ctx.fillStyle = pal.belly;
      ctx.beginPath();
      ctx.ellipse(f * 3, 3.5, 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (unit.species === "raccoon") {
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.roundRect(-10, -4.5, 20, 6.5, 3);
      ctx.fill();
      ctx.fillStyle = pal.belly;
      ctx.beginPath();
      ctx.ellipse(f * 3, 4.2, 6.5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (unit.species === "badger") {
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.ellipse(-6, 1, 3.6, 7.5, 0.15, 0, Math.PI * 2);
      ctx.ellipse(6, 1, 3.6, 7.5, -0.15, 0, Math.PI * 2);
      ctx.fill();
    } else if (unit.species === "owl") {
      ctx.fillStyle = pal.belly;
      ctx.beginPath();
      ctx.arc(-4 + f * 1.5, -1, 5.2, 0, Math.PI * 2);
      ctx.arc(4.5 + f * 1.5, -1, 5.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (unit.species === "bear") {
      ctx.fillStyle = pal.belly;
      ctx.beginPath();
      ctx.ellipse(f * 3.5, 3.5, 6.2, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Expressive eyes tracking aim vector!
    const lookX = Math.cos(unit.aimAngle) * 1.5;
    const lookY = Math.sin(unit.aimAngle) * 1.3;
    const shocked = unit.animState === "tumble" || rt.hurtFlash > 0.2;
    const dying = unit.dying || unit.animState === "dying";
    const eyeY = unit.species === "frog" ? -7.5 : -1.5;

    for (const offset of [-3.5, 4.5]) {
      const ex = offset * f * 0.7 + f * 2.2;
      if (unit.species === "frog") {
        // Bulging frog eye sockets on top
        ctx.fillStyle = pal.fur;
        ctx.strokeStyle = pal.outline;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ex, eyeY, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (dying) {
        // Classic cartoon X-eyes right before farewell boom!
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ex - 2.4, eyeY - 2.4); ctx.lineTo(ex + 2.4, eyeY + 2.4);
        ctx.moveTo(ex + 2.4, eyeY - 2.4); ctx.lineTo(ex - 2.4, eyeY + 2.4);
        ctx.stroke();
      } else if (rt.isBlinking && !shocked) {
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ex - 2.2, eyeY);
        ctx.lineTo(ex + 2.2, eyeY);
        ctx.stroke();
      } else {
        ctx.fillStyle = unit.species === "frog" ? "#fef08a" : "#ffffff";
        ctx.beginPath();
        ctx.arc(ex, eyeY, shocked ? 3.4 : 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.arc(ex + lookX * 0.75, eyeY + lookY * 0.75, shocked ? 1.3 : 1.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(ex + lookX * 0.5 - 0.6, eyeY + lookY * 0.5 - 0.8, 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Nose / Beak
    if (unit.species === "owl") {
      ctx.fillStyle = "#f59e0b";
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(f * 3, 1);
      ctx.lineTo(f * 7.5, 3.5);
      ctx.lineTo(f * 2.5, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (unit.species !== "frog") {
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.ellipse(f * 5.2, 2.5, 2.4, 1.7, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(f * 2, 1.5, 5.5, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }

    // Signature Headgear per species!
    if (unit.species === "fox") {
      // Brass pilot goggles on forehead
      ctx.fillStyle = "#78350f";
      ctx.fillRect(-10, -9.5, 20, 3.5);
      for (const gx of [-3.5, 4.5]) {
        ctx.fillStyle = "#38bdf8";
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(gx * f * 0.65 + f * 1.8, -7.8, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (unit.species === "bear") {
      // Armored steel & brass helmet
      ctx.fillStyle = "#475569";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -5, 12.2, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(-12.5, -6.5, 25, 3.2);
    } else if (unit.species === "badger") {
      // Miner helmet with glowing warm beam!
      ctx.fillStyle = "#eab308";
      ctx.strokeStyle = "#422006";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -5.5, 11.5, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fef9c3";
      ctx.beginPath();
      ctx.arc(f * 6.5, -10, 3.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (unit.species === "owl") {
      // Brass sniper monocle over front eye
      ctx.strokeStyle = "#fbbf24";
      ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(f * 5.2, -1.5, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawAimingGuide(
    ctx: CanvasRenderingContext2D,
    ox: number,
    oy: number,
    aimAngle: number,
    chargeRatio: number,
    windStrength: number,
    weaponId: CraterWeaponId | null,
    timeSec: number
  ): void {
    const dirX = Math.cos(aimAngle);
    const dirY = Math.sin(aimAngle);
    const spec = weaponId ? CRATER_WEAPON_MAP[weaponId] : null;

    ctx.save();
    if (spec) {
      if (weaponId === "shotgun" || weaponId === "minigun") {
        // Crisp dashed hitscan sight line
        ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
        ctx.lineWidth = 4;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.moveTo(ox + dirX * 24, oy + dirY * 24);
        ctx.lineTo(ox + dirX * 140, oy + dirY * 140);
        ctx.stroke();

        ctx.strokeStyle = "rgba(254, 240, 138, 0.9)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ox + dirX * 24, oy + dirY * 24);
        ctx.lineTo(ox + dirX * 140, oy + dirY * 140);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (weaponId === "power_bat") {
        // Golden melee swing arc hint
        ctx.strokeStyle = "rgba(250, 204, 21, 0.72)";
        ctx.lineWidth = 3.5;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(ox, oy, 52, aimAngle - 0.85, aimAngle + 0.85);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (weaponId === "airstrike" || weaponId === "dive_bomb") {
        // Strike zone chevron & drop guide
        const tx = Math.max(120, Math.min(1560, ox + dirX * 260));
        ctx.strokeStyle = "rgba(245, 158, 11, 0.78)";
        ctx.lineWidth = 2.2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(tx, oy - 130);
        ctx.lineTo(tx, oy + 40);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // Spec-accurate outlined ballistic trajectory hint (8 dots)
        const previewRatio = Math.max(0.28, chargeRatio);
        const previewSpeed = spec.minSpeed + (spec.maxSpeed - spec.minSpeed) * previewRatio;
        const grav = 720 * spec.gravityFactor;
        const windAcc = windStrength * 210 * spec.windFactor;
        for (let i = 1; i <= 8; i++) {
          const t = i * 0.048;
          const px = ox + dirX * 22 + dirX * previewSpeed * t + 0.5 * windAcc * t * t;
          const py = oy + dirY * 22 + dirY * previewSpeed * t + 0.5 * grav * t * t;
          const r = Math.max(1.8, 4.1 - i * 0.28);
          const alpha = (1 - i / 9.2) * 0.92;
          ctx.fillStyle = chargeRatio > 0.02 ? `rgba(251, 146, 60, ${alpha.toFixed(2)})` : `rgba(255, 251, 235, ${alpha.toFixed(2)})`;
          ctx.strokeStyle = `rgba(15, 23, 42, ${(alpha * 0.85).toFixed(2)})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // Crisp dark-backed rotating crosshair reticle (shows cleanly when unarmed too for grapple aiming!)
    const rx = ox + dirX * 56;
    const ry = oy + dirY * 56;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(timeSec * (spec ? 1.4 : 0.9));
    const retRadius = spec ? 9 : 7.5;
    ctx.strokeStyle = "rgba(15, 23, 42, 0.78)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, retRadius, 0, Math.PI * 2);
    ctx.moveTo(-13, 0); ctx.lineTo(-5, 0);
    ctx.moveTo(5, 0); ctx.lineTo(13, 0);
    ctx.moveTo(0, -13); ctx.lineTo(0, -5);
    ctx.moveTo(0, 5); ctx.lineTo(0, 13);
    ctx.stroke();

    ctx.strokeStyle = spec ? "#fef08a" : "#e2e8f0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, retRadius, 0, Math.PI * 2);
    ctx.moveTo(-13, 0); ctx.lineTo(-5, 0);
    ctx.moveTo(5, 0); ctx.lineTo(13, 0);
    ctx.moveTo(0, -13); ctx.lineTo(0, -5);
    ctx.moveTo(0, 5); ctx.lineTo(0, 13);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // Upgraded Tapered Segmented Comic Energy Charge Beam!
    if (chargeRatio > 0.01 && spec) {
      const startDist = 20;
      const beamLen = 26 + 94 * chargeRatio;
      const endDist = startDist + beamLen;
      const wStart = 3.5;
      const wEnd = 4.8 + 9.2 * chargeRatio;
      const jitter = chargeRatio > 0.75 ? Math.sin(timeSec * 65) * 1.1 * (chargeRatio - 0.75) * 4 : 0;

      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(aimAngle);
      ctx.translate(0, jitter);

      const buildWedge = () => {
        ctx.beginPath();
        ctx.moveTo(startDist, -wStart);
        ctx.lineTo(endDist, -wEnd);
        ctx.lineTo(endDist + 5, 0);
        ctx.lineTo(endDist, wEnd);
        ctx.lineTo(startDist, wStart);
        ctx.closePath();
      };

      // Outer dark comic casing
      buildWedge();
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fill();

      // Clipped 12 glowing power chevron segments + traveling shimmer wave
      ctx.save();
      buildWedge();
      ctx.clip();

      const totalSegments = 12;
      const litSegments = Math.max(1, Math.ceil(chargeRatio * totalSegments));
      const fullEnd = startDist + 26 + 94;
      const stepW = (fullEnd - startDist) / totalSegments;
      const segColors = [
        "#4ade80", "#4ade80", "#84cc16",
        "#facc15", "#facc15", "#fbbf24",
        "#fb923c", "#fb923c", "#f97316",
        "#ef4444", "#ef4444", "#fffbeb"
      ];

      for (let i = 0; i < totalSegments; i++) {
        const sx = startDist + i * stepW;
        if (sx >= endDist + 4) break;
        const lit = i < litSegments;
        ctx.fillStyle = lit ? segColors[i] : "rgba(30, 41, 59, 0.5)";
        ctx.beginPath();
        ctx.moveTo(sx + 1, -wEnd - 4);
        ctx.lineTo(sx + stepW - 1.5, -wEnd - 4);
        ctx.lineTo(sx + stepW + 3, 0);
        ctx.lineTo(sx + stepW - 1.5, wEnd + 4);
        ctx.lineTo(sx + 1, wEnd + 4);
        ctx.lineTo(sx + 5, 0);
        ctx.closePath();
        ctx.fill();
      }

      // Animated high-energy pulse traveling up the wedge
      const pulseDist = startDist + ((timeSec * 190) % Math.max(18, beamLen));
      const pulseGrad = ctx.createLinearGradient(pulseDist - 16, 0, pulseDist + 16, 0);
      pulseGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
      pulseGrad.addColorStop(0.5, "rgba(255, 255, 255, 0.65)");
      pulseGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = pulseGrad;
      ctx.fillRect(pulseDist - 16, -wEnd - 4, 32, (wEnd + 4) * 2);

      // Top glossy ridge highlight
      ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
      ctx.fillRect(startDist, -wEnd, beamLen + 6, wEnd * 0.45);
      ctx.restore(); // end clip

      buildWedge();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Additive radiant tip bloom + muzzle charge sparks
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const glowColor = chargeRatio > 0.78 ? "rgba(254, 240, 138, 0.55)" : "rgba(251, 146, 60, 0.42)";
      const tipGlow = ctx.createRadialGradient(endDist, 0, 2, endDist, 0, 16 + chargeRatio * 14);
      tipGlow.addColorStop(0, glowColor);
      tipGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = tipGlow;
      ctx.beginPath();
      ctx.arc(endDist, 0, 16 + chargeRatio * 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (chargeRatio > 0.35) {
        const sparkCount = chargeRatio > 0.75 ? 5 : 3;
        ctx.fillStyle = "#fef08a";
        for (let i = 0; i < sparkCount; i++) {
          const phase = (timeSec * 4.5 + i * 0.27) % 1;
          const sy = (i % 2 === 0 ? 1 : -1) * (1 - phase) * (8 + i * 2.5);
          const sx = startDist + 6 + phase * 18;
          ctx.beginPath();
          ctx.arc(sx, sy, 1.8 * (1 - phase * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Crisp outlined tip arrowhead
      ctx.fillStyle = chargeRatio > 0.8 ? "#fffbeb" : "#fef08a";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(endDist + 13, 0);
      ctx.lineTo(endDist - 1, -wEnd - 3);
      ctx.lineTo(endDist + 3, 0);
      ctx.lineTo(endDist - 1, wEnd + 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();

      // Compact upright percentage badge beside the beam tip!
      const badgeX = ox + dirX * (endDist + 24);
      const badgeY = oy + dirY * (endDist + 24);
      const pctText = `${Math.round(chargeRatio * 100)}%`;
      ctx.save();
      ctx.font = '900 11px "Oxanium", "Nunito Sans", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = "#0f172a";
      ctx.strokeText(pctText, badgeX, badgeY);
      ctx.fillStyle = chargeRatio > 0.8 ? "#fca5a5" : "#fef08a";
      ctx.fillText(pctText, badgeX, badgeY);
      ctx.restore();
    }
  }

  private drawUnitBadge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    unit: CraterUnitState,
    isActive: boolean,
    timeSec: number
  ): void {
    ctx.save();
    // Active turn bouncing golden arrow
    if (isActive) {
      const bob = Math.sin(timeSec * 7.5) * 4;
      ctx.fillStyle = "#facc15";
      ctx.strokeStyle = "#451a03";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y - 16 + bob);
      ctx.lineTo(x - 8, y - 27 + bob);
      ctx.lineTo(x + 8, y - 27 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Pill backing (fixed dark ink artwork for high contrast over bright skies)
    const w = 52;
    const h = 19;
    ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
    ctx.strokeStyle = isActive ? "#facc15" : unit.teamColor;
    ctx.lineWidth = isActive ? 2 : 1.5;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 7);
    ctx.fill();
    ctx.stroke();

    // Name label
    ctx.fillStyle = "#f8fafc";
    ctx.font = '700 10px "Nunito Sans", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(unit.name, x, y - 3);

    // HP bar inside pill
    const barW = w - 10;
    const hpPct = Math.max(0, Math.min(1, unit.hp / unit.maxHp));
    ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
    ctx.fillRect(x - barW / 2, y + 3.5, barW, 4);
    ctx.fillStyle = hpPct > 0.5 ? "#4ade80" : hpPct > 0.25 ? "#facc15" : "#ef4444";
    ctx.fillRect(x - barW / 2, y + 3.5, barW * hpPct, 4);
    ctx.restore();
  }
}
