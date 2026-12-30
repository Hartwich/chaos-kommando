import type { CraterUnitState, CritterSpeciesId } from "../protocol.js";

export interface RibbonNode {
  x: number;
  y: number;
}

export interface MarshmallowJellyState {
  topOffsetX: number;
  topVelX: number;
  squash: number;
  squashVel: number;
  prevVx: number;
  cheerUntilSec: number;
  ribbon: RibbonNode[];
}

interface MarshmallowFlavor {
  light: string;
  mid: string;
  shadow: string;
  topCap: string;
  outline: string;
  blush: string;
  boot: string;
  widthScale: number;
  heightScale: number;
}

const FLAVORS: Record<CritterSpeciesId, MarshmallowFlavor> = {
  // Vanille-Kommando
  fox: {
    light: "#ffffff",
    mid: "#fff7ed",
    shadow: "#dfd0be",
    topCap: "#ffffff",
    outline: "#5c3a21",
    blush: "rgba(251, 113, 133, 0.48)",
    boot: "#6b3e26",
    widthScale: 1.0,
    heightScale: 1.02
  },
  // Schoko-Kanonier (S'more — slightly stouter!)
  bear: {
    light: "#fffdf7",
    mid: "#f6ebd8",
    shadow: "#d6be9c",
    topCap: "#fffbeb",
    outline: "#451a03",
    blush: "rgba(249, 115, 22, 0.35)",
    boot: "#3b1d0c",
    widthScale: 1.12,
    heightScale: 0.96
  },
  // Erdbeer-Springer (Strawberry Swirl — bouncy & compact!)
  frog: {
    light: "#fff1f5",
    mid: "#fbcfe8",
    shadow: "#e598be",
    topCap: "#fff5f8",
    outline: "#701a45",
    blush: "rgba(244, 63, 94, 0.45)",
    boot: "#166534",
    widthScale: 1.02,
    heightScale: 0.95
  },
  // Karamell-Bastler (Toasted Caramel)
  raccoon: {
    light: "#fef9e7",
    mid: "#f7cd8a",
    shadow: "#cf934c",
    topCap: "#fef3c7",
    outline: "#5c2808",
    blush: "rgba(234, 88, 12, 0.35)",
    boot: "#334155",
    widthScale: 1.0,
    heightScale: 1.0
  },
  // Minz-Schütze (Cool Mint — slightly taller sniper silhouette!)
  owl: {
    light: "#f2fef9",
    mid: "#b7f4da",
    shadow: "#72cfb0",
    topCap: "#ecfdf5",
    outline: "#134e4a",
    blush: "rgba(45, 212, 191, 0.42)",
    boot: "#3f2412",
    widthScale: 0.94,
    heightScale: 1.1
  },
  // Blaubeer-Sprengmeister (Blueberry Blast — sturdy miner!)
  badger: {
    light: "#f4f6ff",
    mid: "#cbd5ff",
    shadow: "#919fe3",
    topCap: "#eef2ff",
    outline: "#2e2a6e",
    blush: "rgba(129, 140, 248, 0.48)",
    boot: "#1e293b",
    widthScale: 1.08,
    heightScale: 0.98
  }
};

export function getMarshmallowHandColors(species: CritterSpeciesId): { fill: string; outline: string } {
  const fl = FLAVORS[species];
  return { fill: fl.light, outline: fl.outline };
}

let cachedGrainCanvas: HTMLCanvasElement | null = null;
const patternCache = new WeakMap<CanvasRenderingContext2D, CanvasPattern | null>();

function getSugarGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (patternCache.has(ctx)) {
    return patternCache.get(ctx) ?? null;
  }
  if (typeof document === "undefined") {
    patternCache.set(ctx, null);
    return null;
  }
  if (!cachedGrainCanvas) {
    const c = document.createElement("canvas");
    c.width = 32;
    c.height = 32;
    const gctx = c.getContext("2d");
    if (gctx) {
      let seed = 1337;
      const next = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let y = 0; y < 32; y += 2) {
        for (let x = 0; x < 32; x += 2) {
          const r = next();
          if (r < 0.35) {
            gctx.fillStyle = "rgba(255, 255, 255, 0.7)";
            gctx.fillRect(x, y, 1.5, 1.5);
          } else if (r > 0.72) {
            gctx.fillStyle = "rgba(120, 75, 45, 0.45)";
            gctx.fillRect(x, y, 1.5, 1.5);
          }
        }
      }
    }
    cachedGrainCanvas = c;
  }
  const pattern = ctx.createPattern(cachedGrainCanvas, "repeat");
  patternCache.set(ctx, pattern);
  return pattern;
}

export function createJellyState(): MarshmallowJellyState {
  return {
    topOffsetX: 0,
    topVelX: 0,
    squash: 0,
    squashVel: 0,
    prevVx: 0,
    cheerUntilSec: 0,
    ribbon: [
      { x: -12, y: -26 },
      { x: -17.5, y: -25 },
      { x: -23, y: -23.5 },
      { x: -28.5, y: -21.5 }
    ]
  };
}

export function stepJellyPhysics(
  jelly: MarshmallowJellyState,
  unit: CraterUnitState,
  dt: number,
  justJumped: boolean,
  justLanded: boolean,
  justFired: boolean,
  justHurt: boolean,
  walkStrideSin: number,
  windStrength = 0,
  isCharging = false,
  chargeRatio = 0,
  timeSec = 0
): void {
  const accelX = (unit.vx - jelly.prevVx) / Math.max(0.012, dt);
  jelly.prevVx = unit.vx;
  jelly.topVelX -= Math.max(-240, Math.min(240, accelX * 0.045)) * dt * 8;

  if (justJumped) {
    jelly.squashVel -= 3.2;
    jelly.topVelX += unit.facing * 26;
  }
  if (justLanded) {
    jelly.squashVel += 4.2;
  }
  if (justFired) {
    jelly.topVelX -= Math.cos(unit.aimAngle) * 58;
    jelly.squashVel += 2.2;
  }
  if (justHurt) {
    jelly.squashVel += 4.5;
    jelly.topVelX += (Math.random() - 0.5) * 90;
  }

  // Coiled anticipation lean while charging a shot!
  let targetTopX = unit.animState === "walk" && unit.grounded ? unit.facing * 3.2 : 0;
  let targetSquash = unit.animState === "walk" && unit.grounded ? Math.abs(walkStrideSin) * -0.07 : 0;
  if (isCharging && chargeRatio > 0.02) {
    targetTopX = -Math.cos(unit.aimAngle) * 4.5 * chargeRatio;
    targetSquash += chargeRatio * 0.1;
  }

  const topForce = (targetTopX - jelly.topOffsetX) * 185 - jelly.topVelX * 14;
  jelly.topVelX += topForce * dt;
  jelly.topOffsetX = Math.max(-9, Math.min(9, jelly.topOffsetX + jelly.topVelX * dt));

  const sqForce = (targetSquash - jelly.squash) * 215 - jelly.squashVel * 13;
  jelly.squashVel += sqForce * dt;
  jelly.squash = Math.max(-0.26, Math.min(0.32, jelly.squash + jelly.squashVel * dt));

  // Step 4-segment dynamic ribbon chain!
  const f = unit.facing;
  const anchorX = jelly.topOffsetX - f * 11;
  const anchorY = unit.species === "owl" ? -10 : -26;
  jelly.ribbon[0].x = anchorX;
  jelly.ribbon[0].y = anchorY;

  const segLen = 5.5;
  const flutterDir =
    Math.abs(unit.vx) > 20 ? -Math.sign(unit.vx) : Math.abs(windStrength) > 0.08 ? Math.sign(windStrength) : -f;

  for (let i = 1; i < jelly.ribbon.length; i++) {
    const prev = jelly.ribbon[i - 1];
    const node = jelly.ribbon[i];
    const flutter = Math.sin(timeSec * 11 - i * 1.15) * (2.2 + Math.abs(windStrength) * 3.5);
    node.x += (flutterDir * (14 + Math.abs(windStrength) * 18) - unit.vx * 0.04) * dt;
    node.y += (8 + flutter * 4 - unit.vy * 0.025) * dt;

    const dx = node.x - prev.x;
    const dy = node.y - prev.y;
    const dist = Math.max(0.001, Math.hypot(dx, dy));
    node.x = prev.x + (dx / dist) * segLen;
    node.y = prev.y + (dy / dist) * segLen;
  }
}

export interface DrawMarshmallowParams {
  ctx: CanvasRenderingContext2D;
  unit: CraterUnitState;
  jelly: MarshmallowJellyState;
  walkCycle: number;
  breathePhase: number;
  isBlinking: boolean;
  hurtFlash: number;
  recoil: number;
  isActive: boolean;
  chargeRatio: number;
  windStrength: number;
  timeSec: number;
  lookTargetAngle?: number;
  inDanger?: boolean;
  deathProgress?: number;
  weaponDrawPop?: number;
  performanceMode?: boolean;
  drawHeldWeapon?: (ox: number, oy: number) => void;
}

export function drawSoftBodyMarshmallow(p: DrawMarshmallowParams): void {
  const {
    ctx,
    unit,
    jelly,
    walkCycle,
    breathePhase,
    isBlinking,
    hurtFlash,
    isActive,
    chargeRatio,
    timeSec,
    lookTargetAngle,
    inDanger = false,
    deathProgress = 0,
    performanceMode = false,
    drawHeldWeapon
  } = p;

  const flavor = FLAVORS[unit.species];
  const f = unit.facing;
  const dying = unit.dying || unit.animState === "dying";
  const dp = dying ? Math.max(0.12, Math.min(1, deathProgress)) : 0;
  const isWalking = unit.animState === "walk" && unit.grounded && !dying;
  const isCheering = (unit.animState === "celebrate" || timeSec < jelly.cheerUntilSec) && !dying;
  const isCharging = isActive && chargeRatio > 0.04 && !dying;
  const stride = isWalking ? Math.sin(walkCycle) : 0;
  const stepBounce = isWalking ? Math.abs(Math.sin(walkCycle)) * 2.8 : 0;
  const cheerHop = isCheering ? Math.abs(Math.sin(timeSec * 8.5 + breathePhase)) * 10 : 0;
  const breathe = unit.grounded && !dying ? Math.sin(breathePhase) * 0.025 : 0;
  const chargeJitter = isCharging && chargeRatio > 0.65 ? Math.sin(timeSec * 55) * 1.4 * chargeRatio : 0;
  const deathJitter = dying ? Math.sin(timeSec * 65) * 2.5 * dp : 0;
  const deathSwell = dying ? 1 + dp * 0.28 + Math.sin(timeSec * 36) * 0.06 * dp : 1;

  const volSquash = jelly.squash + breathe;
  const scaleX = (1 + volSquash) * flavor.widthScale * deathSwell;
  const scaleY = (1 / Math.max(0.72, 1 + volSquash)) * flavor.heightScale * (dying ? 1 + dp * 0.14 : 1);

  const baseW = 13.5 * scaleX;
  const topW = 12.8 * scaleX;
  const bodyH = 29.5 * scaleY;
  const footH = 4.2;
  const baseY = -footH - stepBounce - cheerHop;
  const topY = baseY - bodyH;
  const topX = jelly.topOffsetX + chargeJitter + deathJitter;
  const midX = topX * 0.45 + deathJitter * 0.6;
  const midY = (baseY + topY) * 0.5;

  const hpRatio = Math.max(0, Math.min(1, unit.hp / Math.max(1, unit.maxHp)));
  const toastiness = Math.max(0, Math.min(1, (0.85 - hpRatio) / 0.72));

  // 1. Connected Articulated Boots
  const backFootX = -f * 4.2 - stride * 6.5 * f;
  const backFootY = -2.2 - Math.max(0, -stride) * 4.5 - cheerHop;
  const frontFootX = f * 4.2 + stride * 6.5 * f;
  const frontFootY = -2.2 - Math.max(0, stride) * 4.5 - cheerHop;

  drawMarshmallowBoot(ctx, backFootX, backFootY, flavor.boot, flavor.outline, !unit.grounded, f);
  drawMarshmallowBoot(ctx, frontFootX, frontFootY, flavor.boot, flavor.outline, !unit.grounded, f);

  // 2. 4-Segment Dynamic Headband / Scarf Ribbon Chain BEHIND body!
  if (unit.species === "fox" || unit.species === "owl") {
    const ribbonColor = unit.species === "owl" ? "#451a03" : unit.teamColor;
    const pts = jelly.ribbon;
    const anchorDy = (unit.species === "owl" ? baseY - 6 : topY + 7) - pts[0].y;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // Dark outline behind ribbon
    ctx.strokeStyle = flavor.outline;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y + anchorDy);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y + anchorDy);
    }
    ctx.stroke();

    ctx.strokeStyle = ribbonColor;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y + anchorDy);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y + anchorDy);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 3. Soft-Body Curved Volumetric Marshmallow Cylinder!
  ctx.save();
  const buildBodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(-baseW, baseY - 4);
    ctx.quadraticCurveTo(0, baseY + 3.2, baseW, baseY - 4);
    ctx.quadraticCurveTo(midX + baseW * 1.07, midY, topX + topW, topY + 4);
    ctx.quadraticCurveTo(topX, topY - 4.8, topX - topW, topY + 4);
    ctx.quadraticCurveTo(midX - baseW * 1.07, midY, -baseW, baseY - 4);
    ctx.closePath();
  };

  buildBodyPath();
  if (performanceMode) {
    ctx.fillStyle = flavor.mid;
  } else {
    const cylGrad = ctx.createLinearGradient(midX - baseW * 1.1, midY, midX + baseW * 1.1, midY);
    cylGrad.addColorStop(0, f > 0 ? flavor.shadow : flavor.light);
    cylGrad.addColorStop(0.28, flavor.light);
    cylGrad.addColorStop(0.68, flavor.mid);
    cylGrad.addColorStop(1, flavor.shadow);
    ctx.fillStyle = cylGrad;
  }
  ctx.fill();

  ctx.save();
  buildBodyPath();
  ctx.clip();

  // Cached powdered-sugar micro-grain texture for plush matte feel!
  const grainPattern = getSugarGrainPattern(ctx);
  if (grainPattern) {
    ctx.save();
    ctx.globalAlpha = 0.09;
    ctx.fillStyle = grainPattern;
    ctx.fillRect(-baseW - 14, topY - 10, baseW * 2 + 28, bodyH + 20);
    ctx.restore();
  }

  // Subtle subsurface-scattering warm rim light along sunlit & backlit edge
  ctx.save();
  ctx.strokeStyle = "rgba(255, 251, 235, 0.36)";
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(topX - topW + 1.5, topY + 5);
  ctx.quadraticCurveTo(midX - baseW * 1.02, midY, -baseW + 1.5, baseY - 5);
  ctx.stroke();
  ctx.restore();

  // Soft bottom ground-bounce shading
  if (!performanceMode) {
    const bottomShade = ctx.createLinearGradient(0, baseY - 9, 0, baseY + 3);
    bottomShade.addColorStop(0, "rgba(69, 26, 3, 0)");
    bottomShade.addColorStop(1, "rgba(69, 26, 3, 0.16)");
    ctx.fillStyle = bottomShade;
    ctx.fillRect(-baseW - 12, baseY - 10, baseW * 2 + 24, 16);
  }

  // Dynamic Campfire Toastiness overlay + caramelized blisters as HP drops!
  if (toastiness > 0.05) {
    if (performanceMode) {
      ctx.fillStyle = `rgba(180, 83, 9, ${(toastiness * 0.42).toFixed(2)})`;
    } else {
      const toastGrad = ctx.createRadialGradient(
        topX + f * 4,
        topY + 6,
        2,
        topX + f * 3,
        midY - 2,
        bodyH * 0.85
      );
      toastGrad.addColorStop(0, `rgba(180, 83, 9, ${(toastiness * 0.65).toFixed(2)})`);
      toastGrad.addColorStop(0.55, `rgba(217, 119, 6, ${(toastiness * 0.32).toFixed(2)})`);
      toastGrad.addColorStop(1, "rgba(217, 119, 6, 0)");
      ctx.fillStyle = toastGrad;
    }
    ctx.fillRect(-baseW - 14, topY - 10, baseW * 2 + 28, bodyH + 20);

    if (toastiness > 0.42) {
      const blisterAlpha = Math.min(1, (toastiness - 0.42) * 1.4);
      ctx.fillStyle = `rgba(120, 53, 15, ${(blisterAlpha * 0.42).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(topX - f * 6, topY + 9, 4.5, 2.8, -0.25, 0, Math.PI * 2);
      ctx.ellipse(topX + f * 8, midY - 4, 3.2, 2.2, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    if (toastiness > 0.5) {
      const charAlpha = (toastiness - 0.5) * 1.1;
      ctx.fillStyle = `rgba(41, 18, 8, ${(charAlpha * 0.65).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(topX - f * 8, topY + 6, 7, 4, -0.3, 0, Math.PI * 2);
      ctx.ellipse(topX + f * 9, topY + 11, 5, 3.5, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Molten inner overload glow + sizzling crust cracks right before farewell detonation!
  if (dying) {
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 28);
    if (performanceMode) {
      ctx.fillStyle = `rgba(239, 68, 68, ${(0.22 + dp * 0.45 * pulse).toFixed(2)})`;
    } else {
      const moltenGrad = ctx.createRadialGradient(midX, midY, 2, midX, midY, bodyH * 0.8);
      moltenGrad.addColorStop(0, `rgba(254, 240, 138, ${(0.25 + dp * 0.55 * pulse).toFixed(2)})`);
      moltenGrad.addColorStop(0.55, `rgba(239, 68, 68, ${(0.2 + dp * 0.5).toFixed(2)})`);
      moltenGrad.addColorStop(1, "rgba(185, 28, 28, 0)");
      ctx.fillStyle = moltenGrad;
    }
    ctx.fillRect(-baseW - 14, topY - 10, baseW * 2 + 28, bodyH + 20);

    ctx.strokeStyle = `rgba(41, 18, 8, ${(0.35 + dp * 0.5).toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(midX - 7, midY - 6);
    ctx.lineTo(midX - 2, midY - 1);
    ctx.lineTo(midX - 5, midY + 5);
    ctx.moveTo(midX + 6, midY - 4);
    ctx.lineTo(midX + 2, midY + 2);
    ctx.lineTo(midX + 7, midY + 7);
    ctx.stroke();
  }

  // Team color sash / headband / chocolate dip inside clip!
  if (unit.species === "bear") {
    ctx.fillStyle = "#5c2808";
    ctx.beginPath();
    ctx.moveTo(topX - topW - 4, topY - 6);
    ctx.lineTo(topX + topW + 4, topY - 6);
    ctx.lineTo(topX + topW + 4, topY + 9);
    ctx.quadraticCurveTo(topX + topW * 0.55, topY + 15, topX + topW * 0.2, topY + 9);
    ctx.quadraticCurveTo(topX - topW * 0.15, topY + 16, topX - topW * 0.55, topY + 9.5);
    ctx.quadraticCurveTo(topX - topW * 0.85, topY + 14, topX - topW - 4, topY + 9);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(253, 224, 138, 0.45)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(topX - 6, topY + 3);
    ctx.quadraticCurveTo(topX, topY + 1, topX + 6, topY + 3.5);
    ctx.stroke();
    ctx.fillStyle = unit.teamColor;
    ctx.fillRect(-baseW - 4, baseY - 8.5, baseW * 2 + 8, 4.2);
  } else if (unit.species === "fox") {
    ctx.fillStyle = unit.teamColor;
    ctx.beginPath();
    ctx.moveTo(topX - topW - 4, topY + 5);
    ctx.quadraticCurveTo(topX, topY + 9.5, topX + topW + 4, topY + 5);
    ctx.lineTo(topX + topW + 4, topY + 10.5);
    ctx.quadraticCurveTo(topX, topY + 15, topX - topW - 4, topY + 10.5);
    ctx.closePath();
    ctx.fill();
  } else if (unit.species === "owl") {
    ctx.fillStyle = "#451a03";
    ctx.beginPath();
    ctx.moveTo(-baseW - 4, baseY - 9);
    ctx.quadraticCurveTo(0, baseY - 4, baseW + 4, baseY - 9);
    ctx.lineTo(baseW + 4, baseY - 2);
    ctx.quadraticCurveTo(0, baseY + 3, -baseW - 4, baseY - 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = unit.teamColor;
    ctx.fillRect(-baseW - 4, baseY - 7.5, baseW * 2 + 8, 2.2);
  } else if (unit.species === "raccoon") {
    ctx.strokeStyle = unit.teamColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(topX - topW, topY + 9);
    ctx.lineTo(baseW, baseY - 4);
    ctx.stroke();
  } else {
    ctx.fillStyle = unit.teamColor;
    ctx.beginPath();
    ctx.moveTo(-baseW - 4, baseY - 8);
    ctx.quadraticCurveTo(0, baseY - 4, baseW + 4, baseY - 8);
    ctx.lineTo(baseW + 4, baseY - 4);
    ctx.quadraticCurveTo(0, baseY, -baseW - 4, baseY - 4);
    ctx.closePath();
    ctx.fill();
  }

  if (unit.species !== "bear" && unit.species !== "badger") {
    ctx.fillStyle = flavor.topCap;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.ellipse(topX, topY + 3.2, topW * 0.86, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  ctx.restore(); // end clip

  buildBodyPath();
  ctx.strokeStyle = flavor.outline;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // 4. Headgear perched cleanly ON the bent top cap!
  drawMarshmallowHeadgear(ctx, unit.species, topX, topY, topW, f, unit.teamColor);

  // 5. 2.5D Curved-Cylinder Expressive Face (spectators track active projectile/action!)
  const gazeAngle = isActive ? unit.aimAngle : (lookTargetAngle ?? unit.aimAngle);
  const lookX = Math.cos(gazeAngle);
  const lookY = Math.sin(gazeAngle);
  const faceX = topX * 0.72 + f * 3.0 + lookX * 1.4;
  const faceY = midY - 1.2 + lookY * 1.1;

  drawMarshmallowFace(
    ctx,
    faceX,
    faceY,
    f,
    lookX,
    lookY,
    flavor.blush,
    flavor.outline,
    unit,
    isBlinking,
    hurtFlash > 0.15,
    isCharging,
    isCheering,
    inDanger,
    toastiness,
    timeSec
  );

  // Rising campfire steam wisps when crispy-toasted (< 42% HP)!
  if (toastiness > 0.55 && !dying) {
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const phase = (timeSec * 1.4 + i * 0.5) % 1;
      const sx = topX + (i === 0 ? -4 : 5) + Math.sin(timeSec * 4 + i * 2) * 3;
      const sy = topY - 4 - phase * 14;
      ctx.fillStyle = `rgba(241, 245, 249, ${((1 - phase) * 0.55).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.2 + phase * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Flickering angel halo above doomed fighter!
  if (dying) {
    const haloBob = Math.sin(timeSec * 9) * 2;
    const haloY = topY - 12 - dp * 5 + haloBob;
    ctx.save();
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(topX, haloY, 9.5, 3.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 251, 235, 0.7)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(topX, haloY, 9.5, 3.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 6. Held Weapon OR Expressive Unarmed Marshmallow Mittens!
  if (dying) {
    // Left hand holds tiny white surrender flag, right hand holds blinking farewell detonator!
    const lx = midX - (baseW + 2);
    const ly = midY - 7 + Math.sin(timeSec * 14) * 2;
    ctx.save();
    ctx.strokeStyle = "#78350f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx - 4, ly - 15);
    ctx.stroke();
    ctx.fillStyle = "#f8fafc";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(lx - 4, ly - 15);
    ctx.lineTo(lx - 15, ly - 12 + Math.sin(timeSec * 18) * 1.8);
    ctx.lineTo(lx - 14, ly - 6 + Math.sin(timeSec * 18) * 1.8);
    ctx.lineTo(lx - 3, ly - 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const rx = midX + (baseW + 2);
    const ry = midY - 4;
    ctx.fillStyle = "#dc2626";
    ctx.strokeStyle = "#450a0a";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(rx - 3.5, ry - 8, 7, 8, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = Math.sin(timeSec * 30) > 0 ? "#fef08a" : "#ef4444";
    ctx.beginPath();
    ctx.arc(rx, ry - 10, 2.6, 0, Math.PI * 2);
    ctx.fill();

    for (const [hx, hy] of [[lx, ly], [rx, ry]]) {
      ctx.fillStyle = flavor.light;
      ctx.strokeStyle = flavor.outline;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(hx, hy, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  } else if (isCheering && !drawHeldWeapon) {
    for (const side of [-1, 1]) {
      const hx = midX + side * (baseW + 1.5);
      const hy = midY - 8 - Math.abs(Math.sin(timeSec * 10)) * 4;
      ctx.fillStyle = flavor.light;
      ctx.strokeStyle = flavor.outline;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(hx, hy, 4.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (unit.animState === "rope") {
    // Overhead rope grip handle & mittens
    ctx.save();
    ctx.fillStyle = "#f59e0b";
    ctx.strokeStyle = "#451a03";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(midX - 5, topY - 6, 10, 4.5, 2);
    ctx.fill();
    ctx.stroke();
    for (const side of [-1, 1]) {
      ctx.fillStyle = flavor.light;
      ctx.strokeStyle = flavor.outline;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(midX + side * 4.5, topY - 3, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  } else if (drawHeldWeapon) {
    drawHeldWeapon(midX + f * 2, midY + 3);
  } else if (inDanger) {
    // Hands pressed nervously to cheeks!
    for (const side of [-1, 1]) {
      const hx = midX + side * (baseW - 0.5);
      const hy = midY - 2 + Math.sin(timeSec * 22) * 0.8;
      ctx.fillStyle = flavor.light;
      ctx.strokeStyle = flavor.outline;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(hx, hy, 3.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    // Relaxed unarmed mittens swinging gently at sides
    const airLift = !unit.grounded ? -5 : 0;
    const armSwing = isWalking ? stride * 4.5 : Math.sin(breathePhase + 0.8) * 1.1;
    const backHx = midX - f * (baseW - 1.5) + armSwing;
    const backHy = midY + 3 + airLift - (isWalking ? Math.abs(stride) * 1.5 : 0);
    const frontHx = midX + f * (baseW - 1.5) - armSwing;
    const frontHy = midY + 3.5 + airLift - (isWalking ? Math.abs(stride) * 1.5 : 0);
    for (const [hx, hy] of [[backHx, backHy], [frontHx, frontHy]]) {
      ctx.fillStyle = flavor.light;
      ctx.strokeStyle = flavor.outline;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(hx, hy, 3.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  if (hurtFlash > 0.05) {
    buildBodyPath();
    ctx.fillStyle = `rgba(255, 255, 255, ${(hurtFlash * 0.55).toFixed(2)})`;
    ctx.fill();
  }

  ctx.restore();
}

function drawMarshmallowBoot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  fill: string,
  outline: string,
  airborne: boolean,
  facing: 1 | -1
): void {
  ctx.save();
  ctx.translate(x, y);
  if (airborne) ctx.rotate(facing * 0.25);
  ctx.fillStyle = fill;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.ellipse(facing * 0.8, 0, 5.2, 3.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
  ctx.beginPath();
  ctx.arc(facing * 2.2, -1, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMarshmallowHeadgear(
  ctx: CanvasRenderingContext2D,
  species: CritterSpeciesId,
  topX: number,
  topY: number,
  topW: number,
  f: 1 | -1,
  teamColor: string
): void {
  ctx.save();
  ctx.translate(topX, topY);

  if (species === "fox") {
    for (const gx of [-3.5, 4.5]) {
      const cx = gx * f * 0.65 + f * 2.2;
      ctx.fillStyle = "#38bdf8";
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, 7.5, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.beginPath();
      ctx.arc(cx - 1.1, 6.4, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (species === "frog") {
    ctx.fillStyle = "#16a34a";
    ctx.strokeStyle = "#14532d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 1.5, topW * 0.92, 5.2, f * -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#14532d";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.quadraticCurveTo(f * 3, -9, f * 6, -7);
    ctx.stroke();
  } else if (species === "raccoon") {
    ctx.fillStyle = "#334155";
    ctx.fillRect(-topW - 1, 4.5, topW * 2 + 2, 3.8);
    ctx.fillStyle = "#fbbf24";
    ctx.strokeStyle = "#78350f";
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(f * -1.2, 6.5, 3.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(f * 5.8, 6.5, 3.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (species === "badger") {
    ctx.fillStyle = "#eab308";
    ctx.strokeStyle = "#422006";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 5.5, topW + 1.2, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ca8a04";
    ctx.fillRect(-topW - 2.5, 4, topW * 2 + 5, 3.2);
    ctx.fillStyle = "rgba(254, 240, 138, 0.32)";
    ctx.beginPath();
    ctx.arc(f * 6.5, 0.5, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fef9c3";
    ctx.strokeStyle = "#78350f";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(f * 6.5, 0.5, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (species === "bear") {
    ctx.fillStyle = teamColor;
    ctx.strokeStyle = "#451a03";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(f * 6, 4, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawMarshmallowFace(
  ctx: CanvasRenderingContext2D,
  fx: number,
  fy: number,
  f: 1 | -1,
  lookX: number,
  lookY: number,
  blushColor: string,
  outline: string,
  unit: CraterUnitState,
  isBlinking: boolean,
  isHurt: boolean,
  isCharging: boolean,
  isCheering: boolean,
  inDanger: boolean,
  toastiness: number,
  timeSec: number
): void {
  ctx.save();
  ctx.translate(fx, fy);

  const dying = unit.dying || unit.animState === "dying";
  const tumbling = unit.animState === "tumble" || isHurt;
  const airborne = !unit.grounded && !tumbling && !dying;
  const panicked = inDanger && !dying && !isCheering && !tumbling;

  // Rosy cheeks
  ctx.fillStyle = blushColor;
  ctx.beginPath();
  ctx.ellipse(-6.2, 3.2, 2.8, 1.7, 0, 0, Math.PI * 2);
  ctx.ellipse(6.2, 3.2, 2.8, 1.7, 0, 0, Math.PI * 2);
  ctx.fill();

  const eyeOffsets = [-4.2, 4.2];
  for (let i = 0; i < eyeOffsets.length; i++) {
    const ex = eyeOffsets[i];
    const ey = -1;

    if (dying) {
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex - 2.3, ey - 2.3); ctx.lineTo(ex + 2.3, ey + 2.3);
      ctx.moveTo(ex + 2.3, ey - 2.3); ctx.lineTo(ex - 2.3, ey + 2.3);
      ctx.stroke();
    } else if (isCheering) {
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(ex, ey + 1, 2.8, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else if (isBlinking && !tumbling && !isCharging && !panicked) {
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ex - 2.4, ey);
      ctx.lineTo(ex + 2.4, ey);
      ctx.stroke();
    } else {
      const r = tumbling ? 3.2 : panicked ? 3.4 : 2.7;
      if (panicked) {
        // Wide white sclera + pinpoint pupil!
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(ex, ey, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#1e1b18";
        ctx.beginPath();
        ctx.arc(ex + lookX * 0.8, ey + lookY * 0.8, 1.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#1e1b18";
        ctx.beginPath();
        ctx.arc(ex + lookX * 0.6, ey + lookY * 0.6, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(ex + lookX * 0.6 - 0.8, ey + lookY * 0.6 - 1.0, 1.05, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + lookX * 0.6 + 0.9, ey + lookY * 0.6 + 0.8, 0.55, 0, Math.PI * 2);
        ctx.fill();
      }

      if (panicked) {
        // Worried raised brows
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        const tilt = i === 0 ? -1.4 : 1.4;
        ctx.beginPath();
        ctx.moveTo(ex - 2.6, ey - 4.8 - tilt * 0.4);
        ctx.lineTo(ex + 2.6, ey - 4.8 + tilt * 0.4);
        ctx.stroke();
      } else if (isCharging || unit.species === "bear") {
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.8;
        ctx.lineCap = "round";
        const tilt = i === 0 ? 1.5 : -1.5;
        ctx.beginPath();
        ctx.moveTo(ex - 2.8, ey - 4.2 - tilt * 0.4);
        ctx.lineTo(ex + 2.8, ey - 4.2 + tilt * 0.4);
        ctx.stroke();
      }
    }
  }

  // Animated blue sweat drop when a ticking grenade/dynamite/mine is right next to them!
  if (panicked) {
    const dropPh = (timeSec * 1.8) % 1;
    const sx = -f * 8.5;
    const sy = -6 + dropPh * 7;
    ctx.fillStyle = `rgba(56, 189, 248, ${(1 - dropPh * 0.6).toFixed(2)})`;
    ctx.strokeStyle = "#0369a1";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 3);
    ctx.quadraticCurveTo(sx + 2.4, sy + 1, sx, sy + 2.5);
    ctx.quadraticCurveTo(sx - 2.4, sy + 1, sx, sy - 3);
    ctx.fill();
    ctx.stroke();
  }

  // Brass sniper monocle over front eye for Minz-Schütze
  if (unit.species === "owl") {
    const mx = f > 0 ? 4.2 : -4.2;
    ctx.strokeStyle = "#f59e0b";
    ctx.fillStyle = "rgba(56, 189, 248, 0.24)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(mx, -1, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Band-aid on cheek when heavily toasted
  if (toastiness > 0.52 && !dying) {
    ctx.save();
    ctx.translate(-f * 7.2, 4.2);
    ctx.rotate(-0.35);
    ctx.fillStyle = "#fde68a";
    ctx.strokeStyle = "#92400e";
    ctx.lineWidth = 1;
    ctx.fillRect(-3.5, -1.6, 7, 3.2);
    ctx.strokeRect(-3.5, -1.6, 7, 3.2);
    ctx.restore();
  }

  // Dynamic Mouth
  ctx.strokeStyle = "#291408";
  ctx.lineWidth = 1.9;
  ctx.lineCap = "round";
  if (dying || tumbling) {
    ctx.fillStyle = "#fb7185";
    ctx.beginPath();
    ctx.ellipse(0, 4.6, 2.8, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (panicked) {
    // Tense wavy panic mouth
    ctx.beginPath();
    ctx.moveTo(-3.4, 4.5);
    ctx.quadraticCurveTo(-1.7, 3.1, 0, 4.5);
    ctx.quadraticCurveTo(1.7, 5.9, 3.4, 4.5);
    ctx.stroke();
  } else if (isCheering) {
    ctx.fillStyle = "#fb7185";
    ctx.beginPath();
    ctx.arc(0, 3.4, 3.8, 0.1, Math.PI - 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (airborne) {
    ctx.fillStyle = "#9f1239";
    ctx.beginPath();
    ctx.arc(0, 4.4, 2.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (isCharging) {
    ctx.beginPath();
    ctx.moveTo(-2.5, 4.4);
    ctx.quadraticCurveTo(0, 3.2, 2.5, 4.4);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 2.8, 3.0, 0.22, Math.PI - 0.22);
    ctx.stroke();
  }

  ctx.restore();
}
