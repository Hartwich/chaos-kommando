import type { CraterBrigadeState, CraterExplosionSource, CraterWeaponId } from "../protocol.js";

const UNLOCK_EVENTS = ["pointerdown", "keydown", "touchstart"] as const;

interface ChargeNodes {
  carrier: OscillatorNode;
  shimmer: OscillatorNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}

export class CraterAudioRig {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private chargeNodes: ChargeNodes | null = null;
  private removeListeners: Array<() => void> = [];
  private seenActions = new Set<number>();
  private seenExplosions = new Set<number>();
  private seenDamages = new Set<number>();
  private seenArmedMines = new Set<string>();
  private seenLandedCrates = new Set<string>();
  private lastDeathUnitId: string | null = null;
  private hadRope = false;
  private lastTurnNumber = 0;

  constructor() {
    if (typeof window === "undefined") return;
    const unlock = () => this.ensureContext();
    for (const evt of UNLOCK_EVENTS) {
      window.addEventListener(evt, unlock, { passive: true });
      this.removeListeners.push(() => window.removeEventListener(evt, unlock));
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => undefined);
    }
    if (!this.noiseBuffer && this.ctx) {
      const len = Math.floor(this.ctx.sampleRate * 0.8);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  destroy(): void {
    this.stopChargeLoop();
    for (const rm of this.removeListeners) rm();
    this.removeListeners = [];
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.noiseBuffer = null;
  }

  syncState(state: CraterBrigadeState | null): void {
    if (!state) {
      this.stopChargeLoop();
      return;
    }

    this.updateChargeLoop(state);

    if (state.turn.turnNumber !== this.lastTurnNumber) {
      this.lastTurnNumber = state.turn.turnNumber;
      this.playChime(state.turn.suddenDeathActive ? 220 : 520);
    }

    // Rope latch zip cue
    const hasRope = Boolean(state.rope);
    if (hasRope && !this.hadRope) {
      this.playRopeZip();
    }
    this.hadRope = hasRope;

    // Mine arming beep
    for (const mine of state.mines) {
      if (mine.armedAt !== null && !this.seenArmedMines.has(mine.id)) {
        this.seenArmedMines.add(mine.id);
        this.playChime(880);
      }
    }

    // Crate touchdown cue
    for (const crate of state.crates) {
      if ((crate.grounded || crate.landedAt !== null) && !this.seenLandedCrates.has(crate.id)) {
        this.seenLandedCrates.add(crate.id);
        if (crate.spawnedAt && state.updatedAt - crate.spawnedAt > 300) {
          this.playChime(620);
        }
      }
    }

    // Farewell death buildup tone
    if (state.activeDeath && state.activeDeath.unitId !== this.lastDeathUnitId) {
      this.lastDeathUnitId = state.activeDeath.unitId;
      this.playDeathFarewell();
    } else if (!state.activeDeath) {
      this.lastDeathUnitId = null;
    }

    // Weapon action sounds (covers instant hitscan weapons, minigun burst rounds & steam bat!)
    for (const action of state.weaponActions) {
      if (!this.seenActions.has(action.id)) {
        this.seenActions.add(action.id);
        this.playWeaponAction(action.weaponId);
      }
    }
    if (this.seenActions.size > 140) {
      const live = new Set(state.weaponActions.map((a) => a.id));
      for (const id of this.seenActions) if (!live.has(id)) this.seenActions.delete(id);
    }

    // Explosion sounds (incl. Hallelujah choral swell for Holy Grenade!)
    for (const exp of state.explosions) {
      if (!this.seenExplosions.has(exp.id)) {
        this.seenExplosions.add(exp.id);
        if (exp.isHoly) {
          this.playHolyChoir();
        }
        this.playExplosion(exp.radius, exp.weaponId);
      }
    }
    if (this.seenExplosions.size > 120) {
      const live = new Set(state.explosions.map((e) => e.id));
      for (const id of this.seenExplosions) if (!live.has(id)) this.seenExplosions.delete(id);
    }

    for (const dn of state.damageNumbers) {
      if (!this.seenDamages.has(dn.id)) {
        this.seenDamages.add(dn.id);
        if (dn.kind === "splash") this.playSplash();
        else if (dn.kind === "heal" || dn.kind === "ammo") this.playChime(740);
      }
    }
  }

  private updateChargeLoop(state: CraterBrigadeState): void {
    const charging =
      state.phase === "playing" &&
      !state.winnerPlayerId &&
      !state.turn.hasFired &&
      state.turn.chargeStartedAt !== null;

    if (!charging) {
      this.stopChargeLoop();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.chargeNodes) {
      const carrier = ctx.createOscillator();
      const shimmer = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      carrier.type = "triangle";
      shimmer.type = "sine";
      filter.type = "lowpass";
      filter.Q.value = 3;
      gain.gain.value = 0.001;
      carrier.connect(filter);
      shimmer.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      carrier.start();
      shimmer.start();
      this.chargeNodes = { carrier, shimmer, filter, gain };
    }

    const now = ctx.currentTime;
    const ratio = Math.max(0, Math.min(1, state.turn.chargeRatio));
    this.chargeNodes.carrier.frequency.setTargetAtTime(140 + ratio * 280, now, 0.06);
    this.chargeNodes.shimmer.frequency.setTargetAtTime(280 + ratio * 560, now, 0.06);
    this.chargeNodes.filter.frequency.setTargetAtTime(850 + ratio * 2_200, now, 0.08);
    this.chargeNodes.gain.gain.setTargetAtTime(0.02 + ratio * 0.055, now, 0.05);
  }

  private stopChargeLoop(): void {
    if (!this.chargeNodes || !this.ctx) {
      this.chargeNodes = null;
      return;
    }
    const now = this.ctx.currentTime;
    const nodes = this.chargeNodes;
    this.chargeNodes = null;
    try {
      nodes.gain.gain.cancelScheduledValues(now);
      nodes.gain.gain.setTargetAtTime(0.0001, now, 0.03);
      nodes.carrier.stop(now + 0.12);
      nodes.shimmer.stop(now + 0.12);
    } catch {
      /* ignore closed context */
    }
  }

  private playWeaponAction(weaponId: CraterWeaponId): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (weaponId === "power_bat") {
      // Crisp bat crack!
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.09);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
      return;
    }

    if (weaponId === "minigun") {
      // Snappy mechanical brass rattle
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(240 + Math.random() * 40, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.06);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
      return;
    }

    if (weaponId === "drill_rocket") {
      // Grinding drill launch
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.linearRampToValueAtTime(310, now + 0.22);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = weaponId === "homing_drone" || weaponId === "rail_rocket" ? "sawtooth" : "triangle";
    osc.frequency.setValueAtTime(weaponId === "shotgun" ? 210 : weaponId === "bubble_bomb" ? 440 : 320, now);
    osc.frequency.exponentialRampToValueAtTime(weaponId === "bubble_bomb" ? 680 : 95, now + 0.16);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  private playHolyChoir(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Warm radiant D-major choral triad swell!
    const freqs = [293.66, 369.99, 440.0, 587.33];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.065, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.9);
    }
  }

  private playRopeZip(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.12);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  private playExplosion(radius: number, source: CraterExplosionSource): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const power = Math.min(1.1, Math.max(0.28, radius / 95));

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(source === "holy_grenade" ? 140 : 110, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.36);
    subGain.gain.setValueAtTime(0.28 * power, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.42);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(source === "bubble_bomb" ? 1600 : 950, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + 0.45);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.24 * power, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.5);
  }

  private playSplash(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1200, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.35);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.4);
  }

  private playDeathFarewell(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.55);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.65);
  }

  private playChime(freq: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + 0.14);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }
}
