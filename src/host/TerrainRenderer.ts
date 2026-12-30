import type { CraterArenaBiomeId, CraterTerrainState } from "../protocol.js";
import {
  MASK_HEIGHT,
  MASK_WIDTH,
  TERRAIN_CELL_SIZE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  createSeededRng,
  generateBiomeTerrainMask,
  type TerrainMask
} from "../terrain.js";

interface BiomePalette {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunColor: string;
  sunGlow: string;
  farHill: string;
  midHill: string;
  cloudColor: string;
  waterBack: string;
  waterFront: string;
  foam: string;
  dirtA: [number, number, number];
  dirtB: [number, number, number];
  deepRock: [number, number, number];
  crustTop: [number, number, number];
  crustMid: [number, number, number];
  scorch: string;
}

const BIOME_PALETTES: Record<CraterArenaBiomeId, BiomePalette> = {
  emerald_isles: {
    skyTop: "#134e7a",
    skyMid: "#3b92c4",
    skyBottom: "#fde6b8",
    sunColor: "#fffbeb",
    sunGlow: "rgba(253, 224, 130, 0.36)",
    farHill: "#28657f",
    midHill: "#1f7a6d",
    cloudColor: "rgba(255, 250, 240, 0.78)",
    waterBack: "rgba(14, 116, 144, 0.78)",
    waterFront: "rgba(6, 182, 212, 0.68)",
    foam: "rgba(224, 247, 250, 0.85)",
    dirtA: [118, 76, 48],
    dirtB: [94, 59, 38],
    deepRock: [64, 52, 54],
    crustTop: [82, 196, 86],
    crustMid: [42, 138, 62],
    scorch: "rgba(28, 18, 14, 0.78)"
  },
  amber_canyon: {
    skyTop: "#2b193d",
    skyMid: "#a63d40",
    skyBottom: "#f7b267",
    sunColor: "#fff3c4",
    sunGlow: "rgba(251, 146, 60, 0.42)",
    farHill: "#5e2b3f",
    midHill: "#8c3b36",
    cloudColor: "rgba(254, 215, 170, 0.52)",
    waterBack: "rgba(124, 45, 18, 0.82)",
    waterFront: "rgba(234, 88, 12, 0.64)",
    foam: "rgba(254, 240, 138, 0.82)",
    dirtA: [168, 84, 46],
    dirtB: [132, 60, 34],
    deepRock: [82, 39, 32],
    crustTop: [228, 152, 74],
    crustMid: [184, 102, 48],
    scorch: "rgba(32, 14, 10, 0.82)"
  },
  frost_fjord: {
    skyTop: "#09152b",
    skyMid: "#13315c",
    skyBottom: "#2a5d84",
    sunColor: "#e0f2fe",
    sunGlow: "rgba(125, 211, 252, 0.25)",
    farHill: "#142f4f",
    midHill: "#1f476e",
    cloudColor: "rgba(186, 230, 253, 0.28)",
    waterBack: "rgba(15, 41, 74, 0.86)",
    waterFront: "rgba(29, 110, 158, 0.68)",
    foam: "rgba(224, 242, 254, 0.85)",
    dirtA: [72, 96, 128],
    dirtB: [51, 70, 99],
    deepRock: [34, 46, 68],
    crustTop: [236, 248, 255],
    crustMid: [147, 197, 253],
    scorch: "rgba(15, 23, 42, 0.78)"
  }
};

interface CloudProp {
  x: number;
  y: number;
  scale: number;
  speed: number;
}

interface AmbientMote {
  x: number;
  y: number;
  size: number;
  phase: number;
  speedY: number;
}

interface SurfaceProp {
  x: number;
  y: number;
  scale: number;
  lean: number;
  variant: number;
}

export class TerrainRenderer {
  private terrainCanvas: HTMLCanvasElement;
  private terrainCtx: CanvasRenderingContext2D;
  private miniCanvas: HTMLCanvasElement;
  private miniCtx: CanvasRenderingContext2D;
  private mask: TerrainMask | null = null;
  private surfaceProps: SurfaceProp[] = [];
  private currentKey = "";
  private appliedCarves = 0;
  private clouds: CloudProp[] = [];
  private motes: AmbientMote[] = [];
  private stars: Array<{ x: number; y: number; r: number; twinkle: number }> = [];
  private performanceMode = false;

  setPerformanceMode(enabled: boolean): void {
    this.performanceMode = enabled;
  }

  constructor() {
    this.terrainCanvas = document.createElement("canvas");
    this.terrainCanvas.width = WORLD_WIDTH;
    this.terrainCanvas.height = WORLD_HEIGHT;
    this.terrainCtx = this.terrainCanvas.getContext("2d")!;

    this.miniCanvas = document.createElement("canvas");
    this.miniCanvas.width = 210;
    this.miniCanvas.height = 118;
    this.miniCtx = this.miniCanvas.getContext("2d")!;

    this.initAmbientProps(42);
  }

  private initAmbientProps(seed: number): void {
    const rng = createSeededRng(seed);
    this.clouds = Array.from({ length: 8 }, (_, i) => ({
      x: i * 240 + rng() * 140,
      y: 75 + rng() * 190,
      scale: 0.75 + rng() * 0.85,
      speed: 8 + rng() * 14
    }));
    this.motes = Array.from({ length: 42 }, () => ({
      x: rng() * WORLD_WIDTH,
      y: rng() * WORLD_HEIGHT,
      size: 1.5 + rng() * 2.5,
      phase: rng() * Math.PI * 2,
      speedY: 12 + rng() * 26
    }));
    this.stars = Array.from({ length: 65 }, () => ({
      x: rng() * WORLD_WIDTH,
      y: rng() * 340,
      r: 0.8 + rng() * 1.6,
      twinkle: rng() * Math.PI * 2
    }));
  }

  syncTerrain(terrain: CraterTerrainState): void {
    const key = `${terrain.biome}:${terrain.seed}`;
    if (key !== this.currentKey || terrain.carves.length < this.appliedCarves) {
      this.currentKey = key;
      this.appliedCarves = 0;
      this.initAmbientProps(terrain.seed ^ 0x55aa33);
      const mask = generateBiomeTerrainMask(terrain.biome, terrain.seed);
      this.mask = mask;
      this.generateSurfaceProps(mask, terrain.seed ^ 0x7711aa);
      this.bakeBaseTerrain(mask, terrain.biome, terrain.seed);
      this.applyNewCarves(terrain);
      this.refreshMinimap();
      return;
    }

    if (terrain.carves.length > this.appliedCarves) {
      this.applyNewCarves(terrain);
      this.refreshMinimap();
    }
  }

  private generateSurfaceProps(mask: TerrainMask, seed: number): void {
    const rng = createSeededRng(seed);
    const props: SurfaceProp[] = [];
    const xs = [160, 290, 420, 560, 700, 840, 980, 1120, 1260, 1390, 1510];
    for (const baseX of xs) {
      const x = baseX + Math.round((rng() - 0.5) * 44);
      const y = mask.findGroundY(x, 110, WORLD_HEIGHT - 130);
      if (y === null) continue;
      if (!mask.isSolidWorld(x - 10, y + 8) || !mask.isSolidWorld(x + 10, y + 8)) continue;
      props.push({
        x,
        y,
        scale: 0.72 + rng() * 0.45,
        lean: (rng() - 0.5) * 18,
        variant: Math.floor(rng() * 4)
      });
    }
    this.surfaceProps = props;
  }

  private bakeBaseTerrain(mask: TerrainMask, biome: CraterArenaBiomeId, seed: number): void {
    const palette = BIOME_PALETTES[biome];
    const ctx = this.terrainCtx;
    ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Paint crisp pixel-level geological strata at mask resolution, then upscale smoothly + add top foliage/details
    const off = document.createElement("canvas");
    off.width = MASK_WIDTH;
    off.height = MASK_HEIGHT;
    const octx = off.getContext("2d")!;
    const img = octx.createImageData(MASK_WIDTH, MASK_HEIGHT);
    const data = img.data;

    for (let cy = 0; cy < MASK_HEIGHT; cy++) {
      for (let cx = 0; cx < MASK_WIDTH; cx++) {
        const idx = cy * MASK_WIDTH + cx;
        if (mask.data[idx] === 0) continue;

        // Measure depth from top surface above this cell (up to 10 cells)
        let airAbove = -1;
        for (let up = 1; up <= 9; up++) {
          if (cy - up < 0 || mask.data[(cy - up) * MASK_WIDTH + cx] === 0) {
            airAbove = up;
            break;
          }
        }
        // Check if near underside overhang
        const airBelow = cy + 3 >= MASK_HEIGHT || mask.data[(cy + 3) * MASK_WIDTH + cx] === 0;

        // Deterministic strata wave + fine mineral grain
        const strataWave = Math.sin(cx * 0.045 + Math.sin(cy * 0.03) * 2.2) * 10 + cy;
        const band = ((Math.floor(strataWave / 14) % 3) + 3) % 3;
        const hash = (((cx * 374761393 + cy * 668265263 + seed) ^ (cx * 1274126177)) >>> 0) % 255;
        const grain = (hash / 255 - 0.5) * 18;

        let r: number;
        let g: number;
        let b: number;

        if (airAbove > 0 && airAbove <= 4) {
          r = palette.crustTop[0] + grain * 0.6;
          g = palette.crustTop[1] + grain * 0.6;
          b = palette.crustTop[2] + grain * 0.6;
          if (airAbove === 1) {
            // Crisp dark rim highlight on very top surface
            r = r * 0.85 + 24;
            g = g * 0.85 + 24;
            b = b * 0.85 + 16;
          }
        } else if (airAbove > 4 && airAbove <= 7) {
          r = palette.crustMid[0] + grain * 0.7;
          g = palette.crustMid[1] + grain * 0.7;
          b = palette.crustMid[2] + grain * 0.7;
        } else {
          const base = band === 0 ? palette.dirtA : band === 1 ? palette.dirtB : palette.deepRock;
          const depthDarken = Math.min(28, (cy / MASK_HEIGHT) * 32);
          // Subtle subsurface ambient-occlusion shadow directly beneath turf overhang!
          const lipShadow = airAbove > 7 && airAbove <= 10 ? 16 : 0;
          r = base[0] - depthDarken - lipShadow + grain;
          g = base[1] - depthDarken - lipShadow + grain;
          b = base[2] - depthDarken - lipShadow + grain;
        }

        // Subtle dark bevel on overhangs/undersides for crisp volume
        if (airBelow) {
          r *= 0.68;
          g *= 0.68;
          b *= 0.72;
        }

        // Dark outer outline on left/right edges
        const edgeLeft = cx > 0 && mask.data[idx - 1] === 0;
        const edgeRight = cx + 1 < MASK_WIDTH && mask.data[idx + 1] === 0;
        if (edgeLeft || edgeRight) {
          r *= 0.58;
          g *= 0.58;
          b *= 0.62;
        }

        const p = idx * 4;
        data[p] = Math.max(0, Math.min(255, r));
        data[p + 1] = Math.max(0, Math.min(255, g));
        data[p + 2] = Math.max(0, Math.min(255, b));
        data[p + 3] = 255;
      }
    }

    octx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Paint subtle embedded stones / surface grass tufts clipped strictly to terrain alpha
    ctx.save();
    ctx.globalCompositeOperation = "source-atop";
    const rng = createSeededRng(seed ^ 0x13579bdf);

    // Embedded geological details inside rock
    for (let i = 0; i < 180; i++) {
      const rx = rng() * WORLD_WIDTH;
      const ry = 210 + rng() * (WORLD_HEIGHT - 250);
      const rad = 7 + rng() * 16;
      if (biome === "frost_fjord" && i % 5 === 0) {
        // Crystalline cyan ice vein inside cliff
        ctx.strokeStyle = "rgba(186, 230, 253, 0.16)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(rx - rad, ry);
        ctx.lineTo(rx, ry - rad * 0.4);
        ctx.lineTo(rx + rad * 1.1, ry + rad * 0.25);
        ctx.stroke();
      } else if (biome === "amber_canyon" && i % 6 === 0) {
        // Spiral canyon fossil / sandstone crack
        ctx.strokeStyle = "rgba(69, 26, 3, 0.22)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(rx, ry, rad * 0.55, 0, Math.PI * 1.65);
        ctx.stroke();
      } else {
        ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.16)";
        ctx.beginPath();
        ctx.ellipse(rx, ry, rad * 1.3, rad * 0.75, (rng() - 0.5) * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Hanging vines / frost icicles under cliff overhangs
    for (let wx = 120; wx < WORLD_WIDTH - 120; wx += 44) {
      if (rng() > 0.42) continue;
      for (let y = 180; y < WORLD_HEIGHT - 160; y += 20) {
        if (mask.isSolidWorld(wx, y) && !mask.isSolidWorld(wx, y + 10)) {
          if (biome === "emerald_isles") {
            ctx.strokeStyle = "rgba(21, 128, 61, 0.78)";
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(wx, y);
            ctx.quadraticCurveTo(wx + 4, y + 10, wx - 1, y + 18 + rng() * 12);
            ctx.stroke();
          } else if (biome === "frost_fjord") {
            ctx.fillStyle = "rgba(224, 242, 254, 0.85)";
            ctx.beginPath();
            ctx.moveTo(wx - 3, y);
            ctx.lineTo(wx, y + 12 + rng() * 10);
            ctx.lineTo(wx + 3, y);
            ctx.closePath();
            ctx.fill();
          }
          break;
        }
      }
    }

    // Top-surface detail tufts (flowers / grass blades / snow sparkles / desert pebbles)
    for (let wx = 85; wx < WORLD_WIDTH - 85; wx += 14) {
      const topY = mask.findGroundY(wx, 60, WORLD_HEIGHT - 60);
      if (topY === null) continue;
      if (biome === "emerald_isles") {
        if (rng() < 0.65) {
          ctx.strokeStyle = "#86efac";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(wx, topY + 2);
          ctx.lineTo(wx - 2, topY - 4);
          ctx.moveTo(wx + 3, topY + 2);
          ctx.lineTo(wx + 5, topY - 3);
          ctx.stroke();
        }
        if (rng() < 0.35) {
          ctx.fillStyle = rng() < 0.5 ? "#fef08a" : "#f472b6";
          ctx.beginPath();
          ctx.arc(wx, topY + 2.5, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (biome === "amber_canyon" && rng() < 0.45) {
        ctx.fillStyle = "rgba(254, 215, 170, 0.45)";
        ctx.beginPath();
        ctx.ellipse(wx, topY + 3, 3.2, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (biome === "frost_fjord" && rng() < 0.6) {
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.fillRect(wx, topY + 2, 4, 2);
      }
    }
    ctx.restore();
  }

  private applyNewCarves(terrain: CraterTerrainState): void {
    const ctx = this.terrainCtx;
    const palette = BIOME_PALETTES[terrain.biome];

    for (let i = this.appliedCarves; i < terrain.carves.length; i++) {
      const op = terrain.carves[i];
      if (op.radius <= 0) continue;

      // Paint charred scorch rim + subtle radial cliff fracture lines onto remaining terrain!
      ctx.save();
      ctx.globalCompositeOperation = "source-atop";
      const grad = ctx.createRadialGradient(
        op.x,
        op.y,
        Math.max(1, op.radius * 0.72),
        op.x,
        op.y,
        op.scorchRadius + 8
      );
      grad.addColorStop(0, palette.scorch);
      grad.addColorStop(0.55, "rgba(35, 22, 18, 0.62)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(op.x, op.y, op.scorchRadius + 8, 0, Math.PI * 2);
      ctx.fill();

      // Radial rock fracture cracks around larger blast craters
      if (op.radius >= 24) {
        ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
        ctx.lineWidth = 1.6;
        for (let k = 0; k < 5; k++) {
          const a = ((op.id * 1.7 + k * 1.25) % (Math.PI * 2));
          const r1 = op.radius * 0.92;
          const r2 = op.scorchRadius + 8 + ((k % 2) * 6);
          ctx.beginPath();
          ctx.moveTo(op.x + Math.cos(a) * r1, op.y + Math.sin(a) * r1);
          ctx.lineTo(op.x + Math.cos(a + 0.08) * ((r1 + r2) * 0.5), op.y + Math.sin(a + 0.08) * ((r1 + r2) * 0.5));
          ctx.lineTo(op.x + Math.cos(a) * r2, op.y + Math.sin(a) * r2);
          ctx.stroke();
        }
      }
      ctx.restore();

      // Now carve clean pixel hole
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath();
      ctx.arc(op.x, op.y, op.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    this.appliedCarves = terrain.carves.length;
    this.mask?.applyCarves(terrain.carves);
  }

  private refreshMinimap(): void {
    const ctx = this.miniCtx;
    ctx.clearRect(0, 0, this.miniCanvas.width, this.miniCanvas.height);
    ctx.drawImage(this.terrainCanvas, 0, 0, this.miniCanvas.width, this.miniCanvas.height);
  }

  getMinimapCanvas(): HTMLCanvasElement {
    return this.miniCanvas;
  }

  drawSkyAndParallax(
    ctx: CanvasRenderingContext2D,
    viewWidth: number,
    viewHeight: number,
    camX: number,
    camY: number,
    biome: CraterArenaBiomeId,
    windStrength: number,
    timeSec: number
  ): void {
    const palette = BIOME_PALETTES[biome];

    // Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, viewHeight);
    skyGrad.addColorStop(0, palette.skyTop);
    skyGrad.addColorStop(0.58, palette.skyMid);
    skyGrad.addColorStop(1, palette.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    // Stars + Aurora Borealis for Frost Fjord
    if (biome === "frost_fjord") {
      for (const star of this.stars) {
        const sx = ((star.x - camX * 0.05) % viewWidth + viewWidth) % viewWidth;
        const sy = (star.y / WORLD_HEIGHT) * viewHeight;
        const alpha = 0.4 + 0.55 * Math.sin(timeSec * 2.1 + star.twinkle);
        ctx.fillStyle = `rgba(224, 242, 254, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Shimmering Aurora ribbons
      if (!this.performanceMode) {
        ctx.save();
        for (let ribbon = 0; ribbon < 2; ribbon++) {
          const auroraGrad = ctx.createLinearGradient(0, viewHeight * 0.05, 0, viewHeight * 0.42);
          auroraGrad.addColorStop(0, "rgba(16, 185, 129, 0)");
          auroraGrad.addColorStop(0.45, ribbon === 0 ? "rgba(52, 211, 153, 0.22)" : "rgba(139, 92, 246, 0.18)");
          auroraGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
          ctx.fillStyle = auroraGrad;
          ctx.beginPath();
          ctx.moveTo(0, viewHeight * 0.36);
          for (let x = 0; x <= viewWidth; x += 36) {
            const wave =
              Math.sin(x * 0.006 + timeSec * (0.55 + ribbon * 0.2) + ribbon * 2) * 32 +
              Math.cos(x * 0.012 - timeSec * 0.35) * 16;
            ctx.lineTo(x, viewHeight * (0.16 + ribbon * 0.07) + wave);
          }
          ctx.lineTo(viewWidth, viewHeight * 0.44);
          ctx.lineTo(0, viewHeight * 0.44);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Sun / Moon disc + soft atmospheric halo
    const sunX = viewWidth * 0.78 - camX * 0.04;
    const sunY = viewHeight * (biome === "amber_canyon" ? 0.42 : 0.22) - camY * 0.03;
    const halo = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, viewWidth * 0.22);
    halo.addColorStop(0, palette.sunGlow);
    halo.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, viewWidth * 0.22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = palette.sunColor;
    ctx.beginPath();
    ctx.arc(sunX, sunY, biome === "amber_canyon" ? 42 : 28, 0, Math.PI * 2);
    ctx.fill();

    // Distant Parallax Mountain Silhouettes (Ultra-Far, Far & Mid + Horizon Mist)
    ctx.save();
    ctx.globalAlpha = 0.45;
    this.drawMountainBand(ctx, viewWidth, viewHeight, camX * 0.06, viewHeight * 0.65, 118, 0.0022, 0.4, palette.farHill);
    ctx.restore();
    this.drawMountainBand(ctx, viewWidth, viewHeight, camX * 0.12, viewHeight * 0.72, 95, 0.0032, 1.1, palette.farHill);
    this.drawMountainBand(ctx, viewWidth, viewHeight, camX * 0.24, viewHeight * 0.80, 68, 0.0054, 2.7, palette.midHill);

    // Subtle gliding distant silhouettes (birds in emerald isles)
    if (biome === "emerald_isles") {
      ctx.save();
      ctx.strokeStyle = "rgba(15, 23, 42, 0.35)";
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        const bx = ((viewWidth * (0.2 + i * 0.14) + timeSec * (24 + i * 5) - camX * 0.15) % (viewWidth + 120)) - 60;
        const by = viewHeight * (0.2 + (i % 2) * 0.07) + Math.sin(timeSec * 3 + i) * 6;
        const flap = Math.sin(timeSec * 8 + i * 1.4) * 3.5;
        ctx.beginPath();
        ctx.moveTo(bx - 7, by + flap);
        ctx.quadraticCurveTo(bx - 3, by - 3, bx, by);
        ctx.quadraticCurveTo(bx + 3, by - 3, bx + 7, by + flap);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Two-tone Volumetric Wind-Drifting Clouds (cool shadow underside + sunlit top puffs)
    const windDrift = windStrength * 45 + 10;
    for (const cloud of this.clouds) {
      const span = viewWidth + 320;
      const cx = (((cloud.x + timeSec * (cloud.speed + windDrift) - camX * 0.18) % span) + span) % span - 160;
      const cy = (cloud.y / WORLD_HEIGHT) * viewHeight * 0.78;
      const s = cloud.scale;
      ctx.fillStyle = "rgba(15, 23, 42, 0.12)";
      ctx.beginPath();
      ctx.ellipse(cx + 22 * s, cy + 12 * s, 42 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = palette.cloudColor;
      ctx.beginPath();
      ctx.arc(cx, cy, 24 * s, 0, Math.PI * 2);
      ctx.arc(cx + 22 * s, cy - 8 * s, 28 * s, 0, Math.PI * 2);
      ctx.arc(cx + 48 * s, cy - 2 * s, 22 * s, 0, Math.PI * 2);
      ctx.arc(cx + 24 * s, cy + 8 * s, 20 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawMountainBand(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    offsetX: number,
    baseY: number,
    amp: number,
    freq: number,
    phase: number,
    color: string
  ): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 32; x += 32) {
      const wx = x + offsetX;
      const y =
        baseY -
        Math.abs(Math.sin(wx * freq + phase)) * amp -
        Math.sin(wx * freq * 2.3 + phase * 1.7) * (amp * 0.35);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }

  drawTerrainWorld(ctx: CanvasRenderingContext2D): void {
    ctx.drawImage(this.terrainCanvas, 0, 0);
  }

  /**
   * Draws biome-specific trees, cacti & snow pines that sway with wind and
   * automatically disappear once the terrain beneath their roots is blasted away.
   */
  drawDestructibleProps(
    ctx: CanvasRenderingContext2D,
    biome: CraterArenaBiomeId,
    windStrength: number,
    timeSec: number
  ): void {
    if (!this.mask) return;
    for (const prop of this.surfaceProps) {
      if (!this.mask.isSolidWorld(prop.x, prop.y + 8)) continue;
      const sway = Math.sin(timeSec * 2.1 + prop.x * 0.03) * (2.5 + Math.abs(windStrength) * 5) + windStrength * 6;

      ctx.save();
      ctx.translate(prop.x, prop.y + 2);
      ctx.scale(prop.scale, prop.scale);

      // Grounded contact shadow under surface prop
      ctx.fillStyle = "rgba(15, 23, 42, 0.26)";
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      if (biome === "emerald_isles") {
        if (prop.variant === 3) {
          // Lush island fern & coconut shrub cluster
          for (let i = -2; i <= 2; i++) {
            const ang = -Math.PI / 2 + i * 0.34 + sway * 0.025;
            ctx.fillStyle = i % 2 === 0 ? "#16a34a" : "#22c55e";
            ctx.strokeStyle = "#14532d";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.ellipse(Math.cos(ang) * 14, Math.sin(ang) * 14, 11, 4.5, ang, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.fillStyle = "#78350f";
          ctx.beginPath();
          ctx.arc(-4, -2, 3.8, 0, Math.PI * 2);
          ctx.arc(4, -2, 3.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Stylized swaying island palm / leafy tree
          const topX = prop.lean + sway;
          const topY = -62;
          ctx.strokeStyle = "#5c3a21";
          ctx.lineWidth = 8;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(topX * 0.35, -32, topX, topY);
          ctx.stroke();

          ctx.strokeStyle = "#92623a";
          ctx.lineWidth = 4;
          ctx.stroke();

          // Lush fronds
          for (let i = 0; i < 6; i++) {
            const angle = -Math.PI + (i / 5) * Math.PI * 1.15 - 0.1;
            const fx = topX + Math.cos(angle) * 32;
            const fy = topY + Math.sin(angle) * 18 + 10;
            ctx.fillStyle = i % 2 === 0 ? "#16a34a" : "#22c55e";
            ctx.strokeStyle = "#14532d";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(topX, topY);
            ctx.quadraticCurveTo((topX + fx) * 0.5, topY - 12, fx, fy);
            ctx.quadraticCurveTo((topX + fx) * 0.5, topY + 2, topX, topY);
            ctx.fill();
            ctx.stroke();
          }
        }
      } else if (biome === "amber_canyon") {
        if (prop.variant === 3) {
          // Layered red sandstone rock cairn + desert shrub
          ctx.fillStyle = "#c2410c";
          ctx.strokeStyle = "#451a03";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(-14, -14, 28, 15, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#ea580c";
          ctx.beginPath();
          ctx.roundRect(-9, -24, 18, 12, 4);
          ctx.fill();
          ctx.stroke();
        } else {
          // Stylized desert saguaro cactus
          ctx.fillStyle = "#2f855a";
          ctx.strokeStyle = "#1c4532";
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.roundRect(-6, -48, 12, 50, 6);
          ctx.fill();
          ctx.stroke();
          // Left arm
          ctx.beginPath();
          ctx.roundRect(-18, -36, 12, 8, 4);
          ctx.roundRect(-18, -46, 8, 18, 4);
          ctx.fill();
          ctx.stroke();
          // Right arm
          ctx.beginPath();
          ctx.roundRect(6, -30, 12, 8, 4);
          ctx.roundRect(10, -42, 8, 18, 4);
          ctx.fill();
          ctx.stroke();
          // Tiny blossom on top
          if (prop.variant === 0) {
            ctx.fillStyle = "#fbbf24";
            ctx.beginPath();
            ctx.arc(0, -49, 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        if (prop.variant === 3) {
          // Luminous frost crystal cluster
          for (const [cx, h, rot] of [[-7, 22, -0.22], [0, 30, 0.04], [7, 19, 0.25]] as const) {
            ctx.save();
            ctx.rotate(rot);
            ctx.fillStyle = "#bae6fd";
            ctx.strokeStyle = "#0369a1";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(cx - 4.5, 0);
            ctx.lineTo(cx, -h);
            ctx.lineTo(cx + 4.5, 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        } else {
          // Frost Fjord snow-laden evergreen pine
          const tipX = sway * 0.55;
          ctx.fillStyle = "#5c3a21";
          ctx.fillRect(-4, -14, 8, 16);
          const tiers = [
            { y: -12, w: 24, h: 22 },
            { y: -28, w: 19, h: 20 },
            { y: -42, w: 14, h: 18 }
          ];
          for (const tier of tiers) {
            ctx.fillStyle = "#1e4d5c";
            ctx.strokeStyle = "#0f2933";
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(tipX * (Math.abs(tier.y) / 50), tier.y - tier.h);
            ctx.lineTo(-tier.w, tier.y);
            ctx.lineTo(tier.w, tier.y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Snow cap highlight
            ctx.fillStyle = "rgba(240, 249, 255, 0.88)";
            ctx.beginPath();
            ctx.moveTo(tipX * (Math.abs(tier.y) / 50), tier.y - tier.h);
            ctx.lineTo(-tier.w * 0.55, tier.y - tier.h * 0.42);
            ctx.lineTo(tier.w * 0.55, tier.y - tier.h * 0.42);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }
  }

  drawWaterBack(
    ctx: CanvasRenderingContext2D,
    biome: CraterArenaBiomeId,
    waterLevel: number,
    timeSec: number
  ): void {
    const palette = BIOME_PALETTES[biome];
    ctx.fillStyle = palette.waterBack;
    ctx.beginPath();
    ctx.moveTo(-80, WORLD_HEIGHT + 120);
    for (let x = -80; x <= WORLD_WIDTH + 80; x += 28) {
      const wave = Math.sin(x * 0.014 - timeSec * 2.2) * 5 + Math.cos(x * 0.028 + timeSec * 1.4) * 2.5;
      ctx.lineTo(x, waterLevel - 4 + wave);
    }
    ctx.lineTo(WORLD_WIDTH + 80, WORLD_HEIGHT + 120);
    ctx.closePath();
    ctx.fill();
  }

  drawWaterFront(
    ctx: CanvasRenderingContext2D,
    biome: CraterArenaBiomeId,
    waterLevel: number,
    timeSec: number,
    suddenDeathActive: boolean
  ): void {
    const palette = BIOME_PALETTES[biome];

    const waterGrad = ctx.createLinearGradient(0, waterLevel - 8, 0, WORLD_HEIGHT + 40);
    waterGrad.addColorStop(0, palette.waterFront);
    waterGrad.addColorStop(0.55, palette.waterBack);
    waterGrad.addColorStop(1, "rgba(2, 6, 23, 0.92)");
    ctx.fillStyle = waterGrad;
    ctx.beginPath();
    ctx.moveTo(-80, WORLD_HEIGHT + 120);
    for (let x = -80; x <= WORLD_WIDTH + 80; x += 22) {
      const wave = Math.sin(x * 0.019 + timeSec * 3.1) * 6 + Math.sin(x * 0.042 - timeSec * 2.0) * 2.5;
      ctx.lineTo(x, waterLevel + 3 + wave);
    }
    ctx.lineTo(WORLD_WIDTH + 80, WORLD_HEIGHT + 120);
    ctx.closePath();
    ctx.fill();

    // Specular foam ribbon + shimmering highlights along wave crest
    ctx.strokeStyle = suddenDeathActive ? "rgba(254, 215, 170, 0.92)" : palette.foam;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = -80; x <= WORLD_WIDTH + 80; x += 22) {
      const wave = Math.sin(x * 0.019 + timeSec * 3.1) * 6 + Math.sin(x * 0.042 - timeSec * 2.0) * 2.5;
      if (x === -80) ctx.moveTo(x, waterLevel + 3 + wave);
      else ctx.lineTo(x, waterLevel + 3 + wave);
    }
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 255, 255, 0.48)";
    for (let x = 60; x < WORLD_WIDTH - 40; x += 110) {
      const gx = x + Math.sin(timeSec * 1.4 + x) * 18;
      const gy = waterLevel + 16 + Math.cos(timeSec * 2 + x) * 4;
      ctx.beginPath();
      ctx.ellipse(gx, gy, 16, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (suddenDeathActive) {
      ctx.fillStyle = "rgba(254, 240, 138, 0.65)";
      for (let i = 0; i < 8; i++) {
        const bx = (i * 210 + 90 + Math.sin(timeSec * 2 + i) * 22) % WORLD_WIDTH;
        const ph = (timeSec * 0.9 + i * 0.27) % 1;
        ctx.beginPath();
        ctx.arc(bx, waterLevel + 40 - ph * 38, 2.5 + ph * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawWindMotes(
    ctx: CanvasRenderingContext2D,
    biome: CraterArenaBiomeId,
    windStrength: number,
    timeSec: number
  ): void {
    if (this.performanceMode) return;
    ctx.save();
    const color =
      biome === "frost_fjord"
        ? "rgba(240, 249, 255, 0.72)"
        : biome === "amber_canyon"
          ? "rgba(254, 215, 170, 0.45)"
          : "rgba(254, 252, 232, 0.55)";
    ctx.fillStyle = color;

    for (const mote of this.motes) {
      const mx = (((mote.x + timeSec * (windStrength * 145 + 14)) % WORLD_WIDTH) + WORLD_WIDTH) % WORLD_WIDTH;
      const my = (((mote.y + timeSec * mote.speedY) % (WORLD_HEIGHT - 80)) + (WORLD_HEIGHT - 80)) % (WORLD_HEIGHT - 80);
      const sway = Math.sin(timeSec * 2.2 + mote.phase) * 6;
      ctx.beginPath();
      ctx.arc(mx + sway, my, mote.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export { TERRAIN_CELL_SIZE };
