import type { CraterWeaponId } from "../protocol.js";

export interface DrawDetailedWeaponParams {
  ctx: CanvasRenderingContext2D;
  ox: number;
  oy: number;
  aimAngle: number;
  facing: 1 | -1;
  weaponId: CraterWeaponId;
  recoil: number;
  chargeRatio: number;
  isActive: boolean;
  timeSec: number;
  handFill: string;
  handOutline: string;
}

const THROW_WEAPONS = new Set<CraterWeaponId>([
  "grenade",
  "cluster",
  "banana_bomb",
  "holy_grenade",
  "bubble_bomb",
  "fire_bomb"
]);

export function isThrowWeapon(weaponId: CraterWeaponId): boolean {
  return THROW_WEAPONS.has(weaponId);
}

/**
 * Renders high-craft miniature steampunk weapons with metallic specular
 * gradients, rivets, wood stocks, glowing lenses, animated spinning barrels,
 * throwing-arm anticipation/follow-through, and two-handed marshmallow mittens.
 */
export function drawDetailedWeapon(p: DrawDetailedWeaponParams): void {
  const {
    ctx,
    ox,
    oy,
    aimAngle,
    weaponId,
    recoil,
    chargeRatio,
    isActive,
    timeSec,
    handFill,
    handOutline
  } = p;

  const effectiveWeapon: CraterWeaponId = isActive ? weaponId : "bazooka";
  const flipY = Math.cos(aimAngle) < 0 ? -1 : 1;

  ctx.save();
  ctx.translate(ox, oy);

  // Throw-weapon anticipation wind-up & snap follow-through!
  if (isActive && THROW_WEAPONS.has(effectiveWeapon)) {
    const windup = -chargeRatio * 1.15 * flipY;
    const follow = recoil * 1.05 * flipY;
    ctx.rotate(aimAngle + windup + follow);
    ctx.scale(1, flipY);
    drawConnectedArm(ctx, 0, 1, 13, -1, handFill, handOutline);
    drawThrowableObject(ctx, 15, -1, effectiveWeapon, timeSec);
    drawMitten(ctx, 13, 1.5, 3.3, handFill, handOutline);
    ctx.restore();
    return;
  }

  // Power-bat full home-run swing arc!
  if (isActive && effectiveWeapon === "power_bat") {
    const swingAngle = recoil > 0.02 ? (1 - recoil) * 2.5 - 1.3 : -0.65;
    ctx.rotate(aimAngle + swingAngle * flipY);
    ctx.scale(1, flipY);
    drawConnectedArm(ctx, -1, 1, 7, 1, handFill, handOutline);
    drawPowerBat(ctx);
    drawMitten(ctx, 6, 1.5, 3.4, handFill, handOutline);
    ctx.restore();
    return;
  }

  ctx.rotate(aimAngle);
  const kick = recoil * 6.5;
  ctx.translate(-kick, 0);
  ctx.scale(1, flipY);

  // Back stabilizing arm & mitten
  drawConnectedArm(ctx, -2, 2, 13, 3, handFill, handOutline);

  switch (effectiveWeapon) {
    case "bazooka":
      drawBazooka(ctx, recoil, isActive);
      break;
    case "rail_rocket":
      drawRailRocket(ctx, recoil, timeSec);
      break;
    case "drill_rocket":
      drawDrillLauncher(ctx, timeSec);
      break;
    case "shotgun":
      drawDoubleShotgun(ctx);
      break;
    case "minigun":
      drawBrassMinigun(ctx, recoil, timeSec);
      break;
    case "homing_drone":
      drawHomingLauncher(ctx, timeSec);
      break;
    case "dynamite":
      drawDynamiteBundle(ctx, timeSec);
      break;
    case "airstrike":
    case "dive_bomb":
      drawRadioBeacon(ctx, effectiveWeapon === "dive_bomb", timeSec);
      break;
    default:
      drawBazooka(ctx, recoil, isActive);
      break;
  }

  // Crisp multi-layered muzzle flash on firing!
  if (recoil > 0.5 && effectiveWeapon !== "dynamite" && effectiveWeapon !== "airstrike" && effectiveWeapon !== "dive_bomb") {
    const fScale = (recoil - 0.5) * 2;
    ctx.save();
    ctx.translate(25, 0);
    ctx.fillStyle = `rgba(251, 146, 60, ${(0.85 * fScale).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(0, -6 * fScale);
    ctx.lineTo(15 * fScale, 0);
    ctx.lineTo(0, 6 * fScale);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(255, 251, 235, ${fScale.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(3, 0, 5.2 * fScale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Front trigger mitten + subtle rear support mitten
  drawMitten(ctx, 13, 3.2, 3.1, handFill, handOutline);
  drawMitten(ctx, 3, 3.6, 3.3, handFill, handOutline);

  ctx.restore();
}

function drawConnectedArm(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  fill: string,
  outline: string
): void {
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = outline;
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo((x0 + x1) * 0.5, (y0 + y1) * 0.5 + 3, x1, y1);
  ctx.stroke();

  ctx.strokeStyle = fill;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo((x0 + x1) * 0.5, (y0 + y1) * 0.5 + 3, x1, y1);
  ctx.stroke();
  ctx.restore();
}

function drawMitten(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
  outline: string
): void {
  ctx.fillStyle = fill;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawBazooka(ctx: CanvasRenderingContext2D, recoil: number, isActive: boolean): void {
  const brass = ctx.createLinearGradient(0, -5, 0, 5);
  brass.addColorStop(0, "#fde68a");
  brass.addColorStop(0.4, "#d97706");
  brass.addColorStop(1, "#78350f");

  // Rear exhaust bell
  ctx.fillStyle = "#5c2808";
  ctx.strokeStyle = "#291408";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-12, -5.5);
  ctx.lineTo(-7, -3.5);
  ctx.lineTo(-7, 3.5);
  ctx.lineTo(-12, 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Main tube
  ctx.fillStyle = brass;
  ctx.beginPath();
  ctx.roundRect(-8, -4.6, 28, 9.2, 3);
  ctx.fill();
  ctx.stroke();

  // Loaded red warhead nose peeking out of muzzle before firing!
  if (isActive && recoil < 0.08) {
    ctx.fillStyle = "#dc2626";
    ctx.strokeStyle = "#450a0a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(21, -3.5);
    ctx.quadraticCurveTo(28, 0, 21, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Flared iron muzzle collar + rivets
  ctx.fillStyle = "#475569";
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(16, -6, 6.2, 12, 2);
  ctx.fill();
  ctx.stroke();

  // Brass reinforcement bands + sight + wood grip
  ctx.fillStyle = "#fbbf24";
  ctx.fillRect(1, -5.2, 3.6, 10.4);
  ctx.strokeRect(1, -5.2, 3.6, 10.4);
  // Top optical sight
  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(6, -7.8, 5, 2.6);
  ctx.strokeRect(6, -7.8, 5, 2.6);
  // Wrapped grip
  ctx.fillStyle = "#78350f";
  ctx.fillRect(2, 4.5, 4.5, 4.5);
  ctx.strokeRect(2, 4.5, 4.5, 4.5);

  // Tiny rivet glints
  ctx.fillStyle = "#fef9c3";
  ctx.fillRect(18, -4, 1.5, 1.5);
  ctx.fillRect(18, 2.5, 1.5, 1.5);
}

function drawRailRocket(ctx: CanvasRenderingContext2D, recoil: number, timeSec: number): void {
  const pulse = 0.55 + 0.45 * Math.sin(timeSec * 12);
  const body = ctx.createLinearGradient(0, -5, 0, 5);
  body.addColorStop(0, "#f9a8d4");
  body.addColorStop(0.5, "#db2777");
  body.addColorStop(1, "#500724");

  ctx.fillStyle = body;
  ctx.strokeStyle = "#3b0724";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-8, -4.4, 30, 8.8, 3);
  ctx.fill();
  ctx.stroke();

  // Glowing energy rails
  ctx.fillStyle = `rgba(254, 240, 138, ${pulse.toFixed(2)})`;
  ctx.fillRect(0, -1.6, 20, 3.2);
  ctx.fillStyle = "#334155";
  ctx.fillRect(18, -5.5, 5, 11);
  ctx.strokeRect(18, -5.5, 5, 11);

  if (recoil < 0.08) {
    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.moveTo(23, -2.5);
    ctx.lineTo(29, 0);
    ctx.lineTo(23, 2.5);
    ctx.closePath();
    ctx.fill();
  }
}

function drawDrillLauncher(ctx: CanvasRenderingContext2D, timeSec: number): void {
  const brass = ctx.createLinearGradient(0, -5, 0, 5);
  brass.addColorStop(0, "#fde68a");
  brass.addColorStop(0.5, "#f59e0b");
  brass.addColorStop(1, "#78350f");

  ctx.fillStyle = brass;
  ctx.strokeStyle = "#451a03";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-7, -5, 19, 10, 3);
  ctx.fill();
  ctx.stroke();

  // Pressure gauge on side
  ctx.fillStyle = "#f8fafc";
  ctx.beginPath();
  ctx.arc(2, -1, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "#ef4444";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(2, -1);
  ctx.lineTo(3.8, -2.6);
  ctx.stroke();

  // Animated spinning steel drill cone!
  const steel = ctx.createLinearGradient(12, -6, 12, 6);
  steel.addColorStop(0, "#f1f5f9");
  steel.addColorStop(0.5, "#94a3b8");
  steel.addColorStop(1, "#334155");
  ctx.fillStyle = steel;
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(12, -6);
  ctx.lineTo(28, 0);
  ctx.lineTo(12, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Animated helical flutes scrolling along the auger
  const shift = (timeSec * 18) % 5;
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 1.5;
  for (let x = 14 + shift; x < 25; x += 5) {
    const h = ((28 - x) / 16) * 5.2;
    ctx.beginPath();
    ctx.moveTo(x - 1.2, -h);
    ctx.lineTo(x + 1.2, h);
    ctx.stroke();
  }
}

function drawDoubleShotgun(ctx: CanvasRenderingContext2D): void {
  // Carved walnut stock
  ctx.fillStyle = "#92400e";
  ctx.strokeStyle = "#451a03";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-9, 1);
  ctx.lineTo(4, -2.5);
  ctx.lineTo(5, 4.5);
  ctx.lineTo(-8, 6.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Brass receiver
  ctx.fillStyle = "#f59e0b";
  ctx.fillRect(3, -3.2, 6, 6.8);
  ctx.strokeRect(3, -3.2, 6, 6.8);

  // Twin blued steel over-under barrels
  ctx.fillStyle = "#475569";
  ctx.strokeStyle = "#0f172a";
  ctx.fillRect(8, -4, 18, 3.2);
  ctx.strokeRect(8, -4, 18, 3.2);
  ctx.fillStyle = "#334155";
  ctx.fillRect(8, -0.8, 17, 3);
  ctx.strokeRect(8, -0.8, 17, 3);

  // Wooden pump fore-end
  ctx.fillStyle = "#b45309";
  ctx.fillRect(11, 1.5, 8, 3.2);
  ctx.strokeRect(11, 1.5, 8, 3.2);
}

function drawBrassMinigun(ctx: CanvasRenderingContext2D, recoil: number, timeSec: number): void {
  ctx.fillStyle = "#334155";
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-7, -5.5, 14, 11, 3);
  ctx.fill();
  ctx.stroke();

  // Brass ammo drum
  ctx.fillStyle = "#d97706";
  ctx.beginPath();
  ctx.arc(0, 6.5, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rotating 6-barrel cluster!
  const spinOffset = recoil > 0.05 ? Math.sin(timeSec * 52) * 1.4 : 0;
  const barrelYs = [-4.2, -1.4, 1.4, 4.2];
  for (let i = 0; i < barrelYs.length; i++) {
    const by = barrelYs[i] + (i % 2 === 0 ? spinOffset * 0.5 : -spinOffset * 0.5);
    ctx.fillStyle = i % 2 === 0 ? "#cbd5e1" : "#64748b";
    ctx.fillRect(7, by - 1.2, 18, 2.4);
    ctx.strokeRect(7, by - 1.2, 18, 2.4);
  }

  // Hot-glowing barrel tips when firing!
  if (recoil > 0.15) {
    ctx.fillStyle = `rgba(251, 146, 60, ${(recoil * 0.85).toFixed(2)})`;
    ctx.fillRect(22, -4.5, 3.5, 9);
  }

  // Brass barrel clamps
  ctx.fillStyle = "#f59e0b";
  ctx.fillRect(14, -5.4, 3, 10.8);
  ctx.strokeRect(14, -5.4, 3, 10.8);
  ctx.fillRect(21, -5.4, 2.6, 10.8);
  ctx.strokeRect(21, -5.4, 2.6, 10.8);
}

function drawHomingLauncher(ctx: CanvasRenderingContext2D, timeSec: number): void {
  ctx.fillStyle = "#0369a1";
  ctx.strokeStyle = "#0c4a6e";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-5, -3.5, 16, 7, 3);
  ctx.fill();
  ctx.stroke();

  // Clockwork seeker drone perched on rail
  ctx.fillStyle = "#38bdf8";
  ctx.beginPath();
  ctx.ellipse(14, -1, 9, 5.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Spinning miniature brass rotor
  const rw = 4 + Math.abs(Math.sin(timeSec * 36)) * 6;
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(14 - rw, -8);
  ctx.lineTo(14 + rw, -8);
  ctx.stroke();
  // Glowing red seeker lens
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.arc(19, -1, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ef4444";
  ctx.beginPath();
  ctx.arc(19.6, -1, 1.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawDynamiteBundle(ctx: CanvasRenderingContext2D, timeSec: number): void {
  for (const dx of [7, 11, 15]) {
    ctx.fillStyle = dx === 11 ? "#ef4444" : "#b91c1c";
    ctx.strokeStyle = "#450a0a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(dx, -7, 4.5, 14, 1.5);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(6.5, -2, 13.5, 4);

  // Sparkling animated fuse
  ctx.strokeStyle = "#e7cfa8";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(13, -7);
  ctx.quadraticCurveTo(16, -12, 20, -11);
  ctx.stroke();

  const sparkR = 2.6 + Math.sin(timeSec * 34) * 1.1;
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.arc(20, -11, sparkR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.arc(20, -11, sparkR * 0.55, 0, Math.PI * 2);
  ctx.fill();
}

function drawRadioBeacon(ctx: CanvasRenderingContext2D, isDiveBomb: boolean, timeSec: number): void {
  ctx.fillStyle = isDiveBomb ? "#475569" : "#7e22ce";
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(7, -6.5, 10, 13, 2.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#1e293b";
  ctx.fillRect(9, -4, 6, 4);
  ctx.fillStyle = "#fbbf24";
  ctx.beginPath();
  ctx.arc(12, 3, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(14, -6.5);
  ctx.lineTo(14, -15.5);
  ctx.stroke();

  const wave = (timeSec * 2.2) % 1;
  ctx.strokeStyle = `rgba(250, 204, 21, ${(1 - wave).toFixed(2)})`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(14, -16, 3 + wave * 9, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = Math.sin(timeSec * 16) > 0 ? "#ef4444" : "#fef08a";
  ctx.beginPath();
  ctx.arc(14, -16, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawPowerBat(ctx: CanvasRenderingContext2D): void {
  const wood = ctx.createLinearGradient(0, -5, 0, 5);
  wood.addColorStop(0, "#fde68a");
  wood.addColorStop(0.5, "#d97706");
  wood.addColorStop(1, "#78350f");

  ctx.fillStyle = "#451a03";
  ctx.strokeStyle = "#291408";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-2, -2.5, 10, 5, 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = wood;
  ctx.beginPath();
  ctx.moveTo(7, -2.2);
  ctx.lineTo(25, -6);
  ctx.quadraticCurveTo(29, 0, 25, 6);
  ctx.lineTo(7, 2.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "#fef08a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(17, -4); ctx.lineTo(17, 4);
  ctx.moveTo(22, -5); ctx.lineTo(22, 5);
  ctx.stroke();
}

function drawThrowableObject(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  weaponId: CraterWeaponId,
  timeSec: number
): void {
  ctx.save();
  ctx.translate(x, y);

  if (weaponId === "holy_grenade") {
    for (let i = 0; i < 3; i++) {
      const a = timeSec * 4 + (i * Math.PI * 2) / 3;
      ctx.fillStyle = "#fef9c3";
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 10, Math.sin(a) * 10, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    const gold = ctx.createRadialGradient(-2, -2, 1, 0, 0, 8);
    gold.addColorStop(0, "#fffbeb");
    gold.addColorStop(0.6, "#facc15");
    gold.addColorStop(1, "#a16207");
    ctx.fillStyle = gold;
    ctx.strokeStyle = "#713f12";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 1, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(-1.5, -10.5, 3, 6.5);
    ctx.fillRect(-4.2, -8.5, 8.4, 2.6);
    ctx.strokeRect(-1.5, -10.5, 3, 6.5);
    ctx.fillStyle = "#dc2626";
    ctx.beginPath();
    ctx.arc(0, 1, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (weaponId === "banana_bomb") {
    ctx.fillStyle = "#fde047";
    ctx.strokeStyle = "#713f12";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 7.5, 0.25, Math.PI * 1.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#78350f";
    ctx.fillRect(4, -5, 3, 3);
  } else if (weaponId === "bubble_bomb") {
    const bub = ctx.createRadialGradient(-2.5, -2.5, 1, 0, 0, 9);
    bub.addColorStop(0, "rgba(255, 255, 255, 0.9)");
    bub.addColorStop(0.5, "rgba(103, 232, 249, 0.65)");
    bub.addColorStop(1, "rgba(192, 132, 252, 0.72)");
    ctx.fillStyle = bub;
    ctx.strokeStyle = "#0e7490";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (weaponId === "fire_bomb") {
    ctx.fillStyle = "rgba(251, 113, 133, 0.85)";
    ctx.strokeStyle = "#4c0519";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 2, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.arc(0, 3.5, 4, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = Math.sin(timeSec * 28) > 0 ? "#fef08a" : "#fb923c";
    ctx.beginPath();
    ctx.arc(1, -6.5, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const isCluster = weaponId === "cluster";
    ctx.fillStyle = isCluster ? "#eab308" : "#16a34a";
    ctx.strokeStyle = isCluster ? "#713f12" : "#052e16";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 1, 6.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = isCluster ? "#a16207" : "#14532d";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-5.5, 1); ctx.lineTo(5.5, 1);
    ctx.moveTo(0, -5); ctx.lineTo(0, 7);
    ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(-2.5, -7.5, 5, 2.8);
    const sp = 2.4 + Math.sin(timeSec * 30) * 0.9;
    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.arc(4, -7.5, sp, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
