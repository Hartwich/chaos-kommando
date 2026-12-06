import type { CraterArenaBiomeId, CraterTerrainCarveOp, CraterTerrainState } from "./protocol.js";

export const WORLD_WIDTH = 1680;
export const WORLD_HEIGHT = 940;
export const TERRAIN_CELL_SIZE = 2;
export const MASK_WIDTH = WORLD_WIDTH / TERRAIN_CELL_SIZE;   // 840
export const MASK_HEIGHT = WORLD_HEIGHT / TERRAIN_CELL_SIZE; // 470
export const BASE_WATER_LEVEL = 852;

export function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class TerrainMask {
  readonly width = MASK_WIDTH;
  readonly height = MASK_HEIGHT;
  readonly cellSize = TERRAIN_CELL_SIZE;
  readonly data: Uint8Array;
  appliedCarves = 0;

  constructor(data?: Uint8Array) {
    this.data = data ? new Uint8Array(data) : new Uint8Array(MASK_WIDTH * MASK_HEIGHT);
  }

  clone(): TerrainMask {
    const copy = new TerrainMask(this.data);
    copy.appliedCarves = this.appliedCarves;
    return copy;
  }

  isSolidCell(cx: number, cy: number): boolean {
    if (cx < 0 || cy < 0 || cx >= this.width || cy >= this.height) {
      return false;
    }
    return this.data[cy * this.width + cx] !== 0;
  }

  isSolidWorld(wx: number, wy: number): boolean {
    const cx = Math.floor(wx / this.cellSize);
    const cy = Math.floor(wy / this.cellSize);
    return this.isSolidCell(cx, cy);
  }

  fillEllipseWorld(wx: number, wy: number, rx: number, ry: number, value: 0 | 1): void {
    const minCx = Math.max(0, Math.floor((wx - rx) / this.cellSize));
    const maxCx = Math.min(this.width - 1, Math.ceil((wx + rx) / this.cellSize));
    const minCy = Math.max(0, Math.floor((wy - ry) / this.cellSize));
    const maxCy = Math.min(this.height - 1, Math.ceil((wy + ry) / this.cellSize));
    const invRx2 = 1 / Math.max(1, rx * rx);
    const invRy2 = 1 / Math.max(1, ry * ry);

    for (let cy = minCy; cy <= maxCy; cy++) {
      const dy = (cy + 0.5) * this.cellSize - wy;
      const dyNorm = dy * dy * invRy2;
      if (dyNorm > 1) continue;
      const rowOffset = cy * this.width;
      for (let cx = minCx; cx <= maxCx; cx++) {
        const dx = (cx + 0.5) * this.cellSize - wx;
        if (dx * dx * invRx2 + dyNorm <= 1) {
          this.data[rowOffset + cx] = value;
        }
      }
    }
  }

  fillRectWorld(x0: number, y0: number, x1: number, y1: number, value: 0 | 1): void {
    const minCx = Math.max(0, Math.floor(Math.min(x0, x1) / this.cellSize));
    const maxCx = Math.min(this.width - 1, Math.ceil(Math.max(x0, x1) / this.cellSize));
    const minCy = Math.max(0, Math.floor(Math.min(y0, y1) / this.cellSize));
    const maxCy = Math.min(this.height - 1, Math.ceil(Math.max(y0, y1) / this.cellSize));
    for (let cy = minCy; cy <= maxCy; cy++) {
      const row = cy * this.width;
      for (let cx = minCx; cx <= maxCx; cx++) {
        this.data[row + cx] = value;
      }
    }
  }

  carveCircleWorld(wx: number, wy: number, radius: number): void {
    this.fillEllipseWorld(wx, wy, radius, radius, 0);
  }

  applyCarves(carves: readonly CraterTerrainCarveOp[]): void {
    for (let i = this.appliedCarves; i < carves.length; i++) {
      const op = carves[i];
      if (op.radius > 0) {
        this.carveCircleWorld(op.x, op.y, op.radius);
      }
    }
    this.appliedCarves = carves.length;
  }

  /**
   * Returns the top solid surface Y at world X, searching downward from `fromY`.
   */
  findGroundY(wx: number, fromY = 40, maxY = BASE_WATER_LEVEL - 8): number | null {
    const cx = Math.max(0, Math.min(this.width - 1, Math.floor(wx / this.cellSize)));
    const startCy = Math.max(0, Math.floor(fromY / this.cellSize));
    const endCy = Math.min(this.height - 1, Math.floor(maxY / this.cellSize));
    let sawAir = !this.isSolidCell(cx, startCy);
    for (let cy = startCy; cy <= endCy; cy++) {
      const solid = this.data[cy * this.width + cx] !== 0;
      if (!solid) {
        sawAir = true;
      } else if (sawAir) {
        return cy * this.cellSize;
      }
    }
    return null;
  }

  /**
   * Estimates the outward unit normal of solid terrain near (wx, wy).
   */
  computeNormal(wx: number, wy: number): { nx: number; ny: number } {
    let gx = 0;
    let gy = 0;
    const sampleRadius = 4;
    const baseCx = Math.floor(wx / this.cellSize);
    const baseCy = Math.floor(wy / this.cellSize);

    for (let dy = -sampleRadius; dy <= sampleRadius; dy++) {
      for (let dx = -sampleRadius; dx <= sampleRadius; dx++) {
        if (dx === 0 && dy === 0) continue;
        if (this.isSolidCell(baseCx + dx, baseCy + dy)) {
          gx -= dx;
          gy -= dy;
        }
      }
    }

    const mag = Math.hypot(gx, gy);
    if (mag < 0.001) {
      return { nx: 0, ny: -1 };
    }
    return { nx: gx / mag, ny: gy / mag };
  }

  /**
   * Steps along a ray in 2px increments until hitting solid terrain or maxDistance.
   */
  raycast(
    x0: number,
    y0: number,
    dirX: number,
    dirY: number,
    maxDistance: number
  ): { hit: boolean; x: number; y: number; distance: number } {
    const step = 2;
    const steps = Math.ceil(maxDistance / step);
    for (let i = 1; i <= steps; i++) {
      const dist = Math.min(maxDistance, i * step);
      const px = x0 + dirX * dist;
      const py = y0 + dirY * dist;
      if (px < 0 || px >= WORLD_WIDTH || py < 0 || py >= WORLD_HEIGHT) {
        return { hit: false, x: px, y: py, distance: dist };
      }
      if (this.isSolidWorld(px, py)) {
        return { hit: true, x: px, y: py, distance: dist };
      }
    }
    return {
      hit: false,
      x: x0 + dirX * maxDistance,
      y: y0 + dirY * maxDistance,
      distance: maxDistance
    };
  }
}

export function generateBiomeTerrainMask(biome: CraterArenaBiomeId, seed: number): TerrainMask {
  const mask = new TerrainMask();
  const rng = createSeededRng(seed);
  const phase1 = rng() * Math.PI * 2;
  const phase2 = rng() * Math.PI * 2;
  const phase3 = rng() * Math.PI * 2;

  // Sculpt base landmass per biome using deterministic harmonic ridges + sculpted features.
  for (let cx = 0; cx < mask.width; cx++) {
    const wx = (cx + 0.5) * mask.cellSize;
    const t = wx / WORLD_WIDTH; // 0..1

    // Left and right water margins so players can always knock rivals into the sea!
    const edgeDrop =
      t < 0.08
        ? (0.08 - t) / 0.08
        : t > 0.92
          ? (t - 0.92) / 0.08
          : 0;

    if (edgeDrop > 0.92) {
      continue;
    }

    let surfaceY = 620;
    let bottomY = BASE_WATER_LEVEL + 48;

    if (biome === "emerald_isles") {
      // Twin sunlit hills with a lush valley + island edges
      const twinPeaks =
        Math.sin((t - 0.14) * Math.PI * 2.2) * 85 +
        Math.cos(t * Math.PI * 4.5 + phase1) * 42 +
        Math.sin(t * Math.PI * 10 + phase2) * 14;
      surfaceY = 535 - twinPeaks + edgeDrop * edgeDrop * 340;
      // Central sea channel notch beneath a natural arch
      const centerDist = Math.abs(t - 0.5);
      if (centerDist < 0.1) {
        surfaceY += (1 - centerDist / 0.1) * 95;
      }
    } else if (biome === "amber_canyon") {
      // Stepped desert mesas with dramatic terraces
      const raw =
        Math.sin(t * Math.PI * 3.1 + phase1 * 0.4) * 110 +
        Math.cos(t * Math.PI * 6.2 + phase2 * 0.5) * 38;
      // Quantize softly for mesa terrace plateaus
      const stepped = Math.round(raw / 44) * 44 * 0.68 + raw * 0.32;
      surfaceY = 510 - stepped + edgeDrop * edgeDrop * 360;
      const canyonCenter = Math.abs(t - 0.5);
      if (canyonCenter < 0.13) {
        surfaceY += Math.cos((canyonCenter / 0.13) * (Math.PI / 2)) * 165;
      }
    } else {
      // frost_fjord: dramatic jagged glacier spires & central amphitheater
      const spire =
        Math.abs(Math.sin(t * Math.PI * 3.4 + phase1 * 0.3)) * 145 +
        Math.sin(t * Math.PI * 8.5 + phase2) * 28 +
        Math.cos(t * Math.PI * 15 + phase3) * 10;
      surfaceY = 585 - spire + edgeDrop * edgeDrop * 350;
    }

    const startCy = Math.max(20, Math.floor(surfaceY / mask.cellSize));
    const endCy = Math.min(mask.height - 1, Math.floor(bottomY / mask.cellSize));
    for (let cy = startCy; cy <= endCy; cy++) {
      mask.data[cy * mask.width + cx] = 1;
    }
  }

  // Add signature biome overhangs, bridges, floating islets & caves for rope/tunnel play!
  if (biome === "emerald_isles") {
    // High central stone arch bridge over the valley
    for (let wx = 610; wx <= 1070; wx += 14) {
      const archT = (wx - 840) / 230;
      const archY = 390 + archT * archT * 85;
      mask.fillEllipseWorld(wx, archY, 34, 24, 1);
    }
    // Two floating sky islets (great for grappling hook vantage points!)
    mask.fillEllipseWorld(420, 290 + (rng() - 0.5) * 30, 92, 34, 1);
    mask.fillEllipseWorld(1260, 285 + (rng() - 0.5) * 30, 96, 34, 1);
    // Natural tunnels under the main hills
    mask.fillEllipseWorld(440, 680, 74, 48, 0);
    mask.fillEllipseWorld(1240, 675, 76, 48, 0);
    mask.fillEllipseWorld(840, 740, 95, 55, 0);
  } else if (biome === "amber_canyon") {
    // Canyon stone span connecting left and right mesas
    for (let wx = 620; wx <= 1060; wx += 12) {
      const spanT = (wx - 840) / 220;
      const y = 435 + spanT * spanT * 42;
      mask.fillEllipseWorld(wx, y, 28, 20, 1);
    }
    // Overhanging mesa lip & floating rock spires
    mask.fillEllipseWorld(840, 255, 118, 30, 1);
    mask.fillEllipseWorld(310, 325, 78, 28, 1);
    mask.fillEllipseWorld(1370, 325, 78, 28, 1);
    // Canyon caves
    mask.fillEllipseWorld(510, 670, 88, 52, 0);
    mask.fillEllipseWorld(1170, 670, 88, 52, 0);
  } else {
    // frost_fjord: vaulted ice arch & hovering glacier shelves
    for (let wx = 560; wx <= 1120; wx += 14) {
      const archT = (wx - 840) / 280;
      const y = 340 + archT * archT * 115;
      mask.fillEllipseWorld(wx, y, 36, 22, 1);
    }
    mask.fillEllipseWorld(340, 280, 86, 30, 1);
    mask.fillEllipseWorld(1340, 280, 86, 30, 1);
    // Ice cave beneath central arch
    mask.fillEllipseWorld(840, 650, 118, 68, 0);
    mask.fillEllipseWorld(460, 710, 68, 42, 0);
    mask.fillEllipseWorld(1220, 710, 68, 42, 0);
  }

  // Smooth jagged 1-cell noise spikes with a single morphological cleanup pass
  const copy = new Uint8Array(mask.data);
  for (let cy = 2; cy < mask.height - 2; cy++) {
    for (let cx = 2; cx < mask.width - 2; cx++) {
      let neighbors = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (copy[(cy + dy) * mask.width + (cx + dx)]) neighbors++;
        }
      }
      if (neighbors >= 6) mask.data[cy * mask.width + cx] = 1;
      else if (neighbors <= 2) mask.data[cy * mask.width + cx] = 0;
    }
  }

  return mask;
}

export function buildTerrainMaskFromState(terrain: CraterTerrainState): TerrainMask {
  const mask = generateBiomeTerrainMask(terrain.biome, terrain.seed);
  mask.applyCarves(terrain.carves);
  return mask;
}

export function findSpawnPoints(
  mask: TerrainMask,
  count: number,
  seed: number,
  minSpacing = 74
): Array<{ x: number; y: number }> {
  const rng = createSeededRng(seed ^ 0x9e3779b9);
  const candidates: Array<{ x: number; y: number }> = [];

  for (let wx = 170; wx <= WORLD_WIDTH - 170; wx += 22) {
    // Check both upper surfaces (floating islands/bridges) and main ground
    const upperY = mask.findGroundY(wx, 80, 420);
    if (upperY !== null && upperY > 140 && hasHeadroom(mask, wx, upperY)) {
      candidates.push({ x: wx, y: upperY });
    }
    const mainY = mask.findGroundY(wx, 360, BASE_WATER_LEVEL - 54);
    if (mainY !== null && mainY > 180 && hasHeadroom(mask, wx, mainY)) {
      if (upperY === null || Math.abs(mainY - upperY) > 90) {
        candidates.push({ x: wx, y: mainY });
      }
    }
  }

  // Shuffle deterministically
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const chosen: Array<{ x: number; y: number }> = [];
  for (const spot of candidates) {
    if (chosen.length >= count) break;
    if (chosen.every((other) => Math.hypot(other.x - spot.x, other.y - spot.y) >= minSpacing)) {
      chosen.push(spot);
    }
  }

  // Relax spacing if tight
  for (const spot of candidates) {
    if (chosen.length >= count) break;
    if (chosen.every((other) => Math.hypot(other.x - spot.x, other.y - spot.y) >= 34)) {
      chosen.push(spot);
    }
  }

  while (chosen.length < count) {
    const fallbackX = 240 + ((chosen.length * 137) % (WORLD_WIDTH - 480));
    const y = mask.findGroundY(fallbackX, 60, BASE_WATER_LEVEL - 40) ?? 420;
    chosen.push({ x: fallbackX, y });
  }

  return chosen;
}

function hasHeadroom(mask: TerrainMask, wx: number, groundY: number): boolean {
  for (let dy = 8; dy <= 42; dy += 8) {
    if (
      mask.isSolidWorld(wx, groundY - dy) ||
      mask.isSolidWorld(wx - 12, groundY - dy) ||
      mask.isSolidWorld(wx + 12, groundY - dy)
    ) {
      return false;
    }
  }
  // Also require solid footing left/right so critters don't balance on 2px needles
  return mask.isSolidWorld(wx - 8, groundY + 6) && mask.isSolidWorld(wx + 8, groundY + 6);
}
