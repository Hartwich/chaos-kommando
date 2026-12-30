import type { HostGameStateSource, SupportedLanguage } from "@open-party-lab/game-core";
import type { CraterBrigadeState } from "../protocol.js";
import { WORLD_HEIGHT, WORLD_WIDTH } from "../terrain.js";
import { CraterAudioRig } from "./AudioRig.js";
import { CritterRenderer } from "./CritterRenderer.js";
import { TerrainRenderer } from "./TerrainRenderer.js";
import { VfxRenderer } from "./VfxRenderer.js";

interface HostAppStateLike {
  preferredLanguage?: SupportedLanguage;
  room?: {
    language?: SupportedLanguage;
    players?: Array<{ id: string; name: string; color?: string; isReady?: boolean }>;
  } | null;
  game?: {
    phase?: string;
    roundNumber?: number;
    state?: unknown;
  } | null;
  scoreboard?: {
    entries: Array<{ playerId: string; delta: number; total: number }>;
  } | null;
}

interface HostClientLike extends HostGameStateSource<HostAppStateLike> {
  getServerTime?(): number;
}

const hostCopy: Record<
  SupportedLanguage,
  {
    title: string;
    introSubtitle: string;
    countdownTitle: string;
    resultTitle: string;
    winnerLine: (name: string) => string;
    drawLine: string;
    kills: string;
    damage: string;
    points: string;
    nextRoundHint: string;
    overviewHint: string;
    turnLabel: string;
    retreatLabel: string;
    suddenDeath: string;
  }
> = {
  de: {
    title: "Chaos-Kommando",
    introSubtitle: "Mach die Waffen klar — die Insel wird zerlegt!",
    countdownTitle: "Gefecht startet!",
    resultTitle: "Schlacht entschieden",
    winnerLine: (n) => `${n} beherrscht die Insel!`,
    drawLine: "Unentschieden — keine Überlebenden!",
    kills: "Treffer-KOs",
    damage: "Schaden",
    points: "Punkte",
    nextRoundHint: "Alle Spieler auf dem Handy auf BEREIT tippen für die nächste Runde.",
    overviewHint: "M = Übersicht",
    turnLabel: "ZUG",
    retreatLabel: "RÜCKZUG",
    suddenDeath: "FLUT STEIGT"
  },
  en: {
    title: "Chaos Squad",
    introSubtitle: "Lock and load — blast the island to pieces!",
    countdownTitle: "Battle starting!",
    resultTitle: "Battle Decided",
    winnerLine: (n) => `${n} rules the island!`,
    drawLine: "Draw — no survivors left!",
    kills: "KOs",
    damage: "Damage",
    points: "Points",
    nextRoundHint: "Tap READY on every phone to launch the next match.",
    overviewHint: "M = Overview",
    turnLabel: "TURN",
    retreatLabel: "RETREAT",
    suddenDeath: "RISING TIDE"
  },
  es: {
    title: "Escuadrón del Caos",
    introSubtitle: "¡Prepara las armas y haz volar la isla!",
    countdownTitle: "¡Comienza la batalla!",
    resultTitle: "Batalla decidida",
    winnerLine: (n) => `¡${n} domina la isla!`,
    drawLine: "¡Empate sin supervivientes!",
    kills: "Bajas",
    damage: "Daño",
    points: "Puntos",
    nextRoundHint: "Pulsa LISTO en cada móvil para la siguiente ronda.",
    overviewHint: "M = Vista general",
    turnLabel: "TURNO",
    retreatLabel: "RETIRADA",
    suddenDeath: "MAREA ALTA"
  },
  fr: {
    title: "Escouade du chaos",
    introSubtitle: "Armes prêtes — pulvérisez l’île !",
    countdownTitle: "Le combat commence !",
    resultTitle: "Bataille terminée",
    winnerLine: (n) => `${n} règne sur l’île !`,
    drawLine: "Égalité — aucun survivant !",
    kills: "K.O.",
    damage: "Dégâts",
    points: "Points",
    nextRoundHint: "Appuyez sur PRÊT sur chaque téléphone pour relancer.",
    overviewHint: "M = Vue globale",
    turnLabel: "TOUR",
    retreatLabel: "RETRAITE",
    suddenDeath: "MARÉE HAUTE"
  },
  "pt-BR": {
    title: "Esquadrão do Caos",
    introSubtitle: "Prepare o arsenal — exploda a ilha!",
    countdownTitle: "Batalha começando!",
    resultTitle: "Batalha encerrada",
    winnerLine: (n) => `${n} domina a ilha!`,
    drawLine: "Empate — nenhum sobrevivente!",
    kills: "Abates",
    damage: "Dano",
    points: "Pontos",
    nextRoundHint: "Toque em PRONTO em cada celular para a próxima rodada.",
    overviewHint: "M = Visão geral",
    turnLabel: "VEZ",
    retreatLabel: "RECUAR",
    suddenDeath: "MARÉ ALTA"
  }
};

const HOST_CSS = `
.cb-root {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  user-select: none;
  font-family: "Nunito Sans", system-ui, -apple-system, sans-serif;
  background: #0f172a;
}
.cb-root.cb-perf .cb-pill,
.cb-root.cb-perf .cb-overlay {
  backdrop-filter: none;
}
.cb-canvas {
  display: block;
  width: 100%;
  height: 100%;
}
.cb-hud-top {
  position: absolute;
  top: 12px;
  left: 16px;
  right: 16px;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  pointer-events: none;
}
.cb-pill {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.80);
  border: 1.5px solid rgba(255, 255, 255, 0.16);
  color: #f8fafc;
  backdrop-filter: blur(8px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
  font-weight: 800;
  font-size: 14px;
  letter-spacing: 0.03em;
}
.cb-timer {
  min-width: 54px;
  text-align: center;
  font-size: 20px;
  font-weight: 900;
  color: #fde047;
  font-variant-numeric: tabular-nums;
}
.cb-wind-bar {
  width: 72px;
  height: 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  position: relative;
  overflow: hidden;
}
.cb-wind-fill {
  position: absolute;
  top: 0;
  bottom: 0;
  background: linear-gradient(90deg, #38bdf8, #fde047);
  border-radius: 999px;
}
.cb-hud-bottom {
  position: absolute;
  left: 16px;
  right: 16px;
  bottom: 14px;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  pointer-events: none;
}
.cb-teams {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.cb-team-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 14px;
  background: rgba(15, 23, 42, 0.82);
  border: 2px solid rgba(255, 255, 255, 0.15);
  color: #f8fafc;
  font-size: 13px;
  font-weight: 800;
}
.cb-team-chip.active {
  box-shadow: 0 0 0 2px #fde047;
}
.cb-team-chip.eliminated {
  opacity: 0.45;
  text-decoration: line-through;
}
.cb-team-dot {
  width: 11px;
  height: 11px;
  border-radius: 999px;
}
.cb-hp-track {
  width: 58px;
  height: 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  overflow: hidden;
}
.cb-hp-fill {
  height: 100%;
  border-radius: 999px;
}
.cb-banner {
  position: absolute;
  top: 76px;
  left: 50%;
  transform: translateX(-50%);
  padding: 10px 24px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.88);
  border: 2px solid #f59e0b;
  color: #fef3c7;
  font-size: 20px;
  font-weight: 900;
  letter-spacing: 0.04em;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
  pointer-events: none;
  transition: opacity 0.25s ease;
}
.cb-overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--paper, #0f172a) 84%, transparent);
  backdrop-filter: blur(10px);
  z-index: 20;
  padding: 24px;
}
.cb-card {
  width: min(760px, 92vw);
  border-radius: 28px;
  padding: 32px 36px;
  background: var(--surface, #1e293b);
  border: 1.5px solid var(--line-strong, rgba(148, 163, 184, 0.28));
  color: var(--ink, #f8fafc);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.32);
  display: grid;
  gap: 18px;
  text-align: center;
}
.cb-card h1 {
  margin: 0;
  font-size: clamp(2rem, 4.2vw, 3.2rem);
  font-weight: 900;
  letter-spacing: -0.02em;
}
.cb-card p {
  margin: 0;
  color: var(--muted, #94a3b8);
  font-size: 1.08rem;
}
.cb-roster-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
  margin-top: 8px;
}
.cb-roster-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 16px;
  background: var(--surface-raised, rgba(148, 163, 184, 0.12));
  border: 1px solid var(--line, rgba(148, 163, 184, 0.2));
  text-align: left;
}
.cb-roster-item img {
  width: 44px;
  height: 44px;
  border-radius: 12px;
}
.cb-scores {
  display: grid;
  gap: 10px;
  margin-top: 6px;
}
.cb-score-row {
  display: grid;
  grid-template-columns: auto 1fr auto auto auto;
  align-items: center;
  gap: 14px;
  padding: 12px 18px;
  border-radius: 16px;
  background: var(--surface-raised, rgba(148, 163, 184, 0.12));
  border: 1px solid var(--line, rgba(148, 163, 184, 0.2));
  text-align: left;
  font-weight: 700;
}
.cb-score-row.winner {
  border-color: var(--accent, #d97706);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent, #d97706) 30%, transparent);
}
.cb-countdown-num {
  font-size: 4.5rem;
  font-weight: 900;
  color: var(--accent, #d97706);
  line-height: 1;
}
`;

export function mountCraterBrigadeHost(rootValue: unknown, source: HostGameStateSource): () => void {
  if (!(rootValue instanceof HTMLElement)) {
    return () => undefined;
  }

  const client = source as HostClientLike;
  const serverNow = () => client.getServerTime?.() ?? Date.now();

  const styleEl = document.createElement("style");
  styleEl.textContent = HOST_CSS;

  const container = document.createElement("div");
  container.className = "cb-root";

  const canvas = document.createElement("canvas");
  canvas.className = "cb-canvas";
  const ctx = canvas.getContext("2d")!;

  // HUD elements
  const hudTop = document.createElement("div");
  hudTop.className = "cb-hud-top";

  const turnPill = document.createElement("div");
  turnPill.className = "cb-pill";
  const turnTextEl = document.createElement("span");
  const timerEl = document.createElement("span");
  timerEl.className = "cb-timer";
  turnPill.append(turnTextEl, timerEl);

  const windPill = document.createElement("div");
  windPill.className = "cb-pill";
  const windTextEl = document.createElement("span");
  const windBar = document.createElement("div");
  windBar.className = "cb-wind-bar";
  const windFill = document.createElement("div");
  windFill.className = "cb-wind-fill";
  windBar.append(windFill);
  const overviewHintEl = document.createElement("span");
  overviewHintEl.style.opacity = "0.72";
  overviewHintEl.style.fontSize = "12px";
  windPill.append(windTextEl, windBar, overviewHintEl);

  hudTop.append(turnPill, windPill);

  const bannerEl = document.createElement("div");
  bannerEl.className = "cb-banner";
  bannerEl.style.opacity = "0";

  const hudBottom = document.createElement("div");
  hudBottom.className = "cb-hud-bottom";
  const teamsEl = document.createElement("div");
  teamsEl.className = "cb-teams";
  hudBottom.append(teamsEl);

  const overlayEl = document.createElement("div");
  overlayEl.className = "cb-overlay";
  overlayEl.style.display = "none";

  container.append(styleEl, canvas, hudTop, bannerEl, hudBottom, overlayEl);
  rootValue.append(container);

  const terrainRenderer = new TerrainRenderer();
  const critterRenderer = new CritterRenderer();
  const vfxRenderer = new VfxRenderer();
  const audioRig = new CraterAudioRig();

  let latestAppState: HostAppStateLike | null = null;
  let latestGameState: CraterBrigadeState | null = null;
  let overviewMode = false;
  let camX = WORLD_WIDTH / 2;
  let camY = WORLD_HEIGHT / 2;
  let camZoom = 1;
  let lastOverlayKey = "";
  let lastHudMetaSignature = "";
  let lastTeamsSignature = "";
  let performanceMode =
    typeof document !== "undefined" &&
    document.documentElement.getAttribute("data-opl-performance-mode") === "1";

  const applyPerformanceMode = (enabled: boolean): void => {
    performanceMode = enabled;
    container.classList.toggle("cb-perf", enabled);
    terrainRenderer.setPerformanceMode(enabled);
    critterRenderer.setPerformanceMode(enabled);
    vfxRenderer.setPerformanceMode(enabled);
  };
  applyPerformanceMode(performanceMode);

  // Scripted cinematic CameraDirector (overview -> casualty -> crate -> calm turn transition)
  type CameraPhase = "follow" | "overview" | "casualty" | "crate";
  const director = {
    phase: "follow" as CameraPhase,
    phaseEndsAtMs: 0,
    calmUntilMs: 0,
    focusX: WORLD_WIDTH / 2,
    focusY: WORLD_HEIGHT / 2,
    seenCrates: new Set<string>(),
    seenGraves: new Set<string>(),
    seenMajorExplosions: new Set<number>(),
    lastTurnNumber: 0
  };

  function updateDirector(state: CraterBrigadeState, nowMs: number): void {
    // Detect newly spawned gravestones -> frame casualty!
    for (const g of state.gravestones) {
      if (!director.seenGraves.has(g.id)) {
        director.seenGraves.add(g.id);
        director.phase = "casualty";
        director.focusX = g.x;
        director.focusY = g.y - 18;
        director.phaseEndsAtMs = nowMs + 1_050;
        director.calmUntilMs = nowMs + 1_900;
      }
    }

    // Detect newly dropped crates -> frame dramatic parachute descent & touchdown!
    for (const c of state.crates) {
      if (!director.seenCrates.has(c.id)) {
        director.seenCrates.add(c.id);
        if (director.phase === "follow") {
          director.phase = "crate";
          director.focusX = c.x;
          director.focusY = Math.max(160, c.y + 80);
          director.phaseEndsAtMs = nowMs + 1_900;
          director.calmUntilMs = nowMs + 2_400;
        }
      } else if (director.phase === "crate" && !c.grounded) {
        director.focusX = c.x;
        director.focusY = Math.max(150, c.y + 40);
      }
    }

    // Detect major blast (> 90px) -> brief overview beat once projectiles clear
    for (const e of state.explosions) {
      if (e.radius >= 90 && !director.seenMajorExplosions.has(e.id)) {
        director.seenMajorExplosions.add(e.id);
        if (state.projectiles.length === 0 && director.phase === "follow") {
          director.phase = "overview";
          director.phaseEndsAtMs = nowMs + 750;
          director.calmUntilMs = nowMs + 1_500;
        }
      }
    }

    if (state.turn.turnNumber !== director.lastTurnNumber) {
      director.lastTurnNumber = state.turn.turnNumber;
      director.calmUntilMs = Math.max(director.calmUntilMs, nowMs + 1_100);
    }

    if (director.phase !== "follow" && nowMs >= director.phaseEndsAtMs) {
      director.phase = "follow";
    }
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "m" || event.key === "M") {
      overviewMode = !overviewMode;
    }
  };
  window.addEventListener("keydown", handleKeyDown);

  let viewW = Math.max(320, container.clientWidth || window.innerWidth);
  let viewH = Math.max(240, container.clientHeight || window.innerHeight);
  let currentDpr = performanceMode ? 1 : Math.min(1.5, window.devicePixelRatio || 1);

  function resizeCanvas(): void {
    currentDpr = performanceMode ? 1 : Math.min(1.5, window.devicePixelRatio || 1);
    viewW = Math.max(320, container.clientWidth || window.innerWidth);
    viewH = Math.max(240, container.clientHeight || window.innerHeight);
    const targetW = Math.round(viewW * currentDpr);
    const targetH = Math.round(viewH * currentDpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }
  resizeCanvas();
  const resizeObserver =
    typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => resizeCanvas())
      : null;
  resizeObserver?.observe(container);
  window.addEventListener("resize", resizeCanvas);

  const handlePerformanceModeChange = (event: Event) => {
    applyPerformanceMode(Boolean((event as CustomEvent<{ enabled?: boolean }>).detail?.enabled));
    resizeCanvas();
  };
  window.addEventListener("opl:performance-mode-change", handlePerformanceModeChange);

  function renderOverlay(appState: HostAppStateLike, gameState: CraterBrigadeState | null): void {
    const phase = appState.game?.phase;
    const lang: SupportedLanguage = appState.room?.language ?? appState.preferredLanguage ?? "de";
    const copy = hostCopy[lang] ?? hostCopy.de;

    const isIntro = phase === "round_intro" || phase === "countdown";
    const isResult = phase === "result" || phase === "scoreboard" || phase === "finished";

    if (!isIntro && !isResult) {
      if (overlayEl.style.display !== "none") {
        overlayEl.style.display = "none";
        lastOverlayKey = "";
      }
      return;
    }

    const countdownSec =
      phase === "countdown" && gameState?.phaseEndsAt
        ? Math.max(1, Math.ceil((gameState.phaseEndsAt - serverNow()) / 1000))
        : 0;
    const readyCount = appState.room?.players?.filter((p) => p.isReady).length ?? 0;
    const totalPlayers = appState.room?.players?.length ?? 0;
    const overlayKey = `${phase}:${lang}:${countdownSec}:${gameState?.winnerPlayerId ?? ""}:${readyCount}/${totalPlayers}`;

    if (overlayKey === lastOverlayKey) return;
    lastOverlayKey = overlayKey;
    overlayEl.style.display = "grid";

    const card = document.createElement("section");
    card.className = "cb-card";

    if (isIntro) {
      const h1 = document.createElement("h1");
      h1.textContent = phase === "countdown" ? copy.countdownTitle : copy.title;
      const p = document.createElement("p");
      p.textContent = copy.introSubtitle;
      card.append(h1, p);

      if (phase === "countdown") {
        const num = document.createElement("div");
        num.className = "cb-countdown-num";
        num.textContent = `${countdownSec}`;
        card.append(num);
      }

      if (gameState) {
        const grid = document.createElement("div");
        grid.className = "cb-roster-grid";
        for (const player of gameState.players) {
          const item = document.createElement("div");
          item.className = "cb-roster-item";
          const img = document.createElement("img");
          img.src =
            gameState.settings.characterStyle === "critters"
              ? `/chaos-kommando/portraits/${player.species}.svg`
              : `/chaos-kommando/portraits/m_${player.species}.svg`;
          img.alt = "";
          const info = document.createElement("div");
          const strong = document.createElement("div");
          strong.style.fontWeight = "900";
          strong.style.color = player.color;
          strong.textContent = player.name;
          const sub = document.createElement("div");
          sub.style.fontSize = "12px";
          sub.style.color = "var(--muted, #94a3b8)";
          sub.textContent = player.units.map((u) => u.name).join(" · ");
          info.append(strong, sub);
          item.append(img, info);
          grid.append(item);
        }
        card.append(grid);
      }
    } else {
      const h1 = document.createElement("h1");
      h1.textContent = copy.resultTitle;
      const p = document.createElement("p");
      p.textContent = gameState?.winnerName ? copy.winnerLine(gameState.winnerName) : copy.drawLine;
      card.append(h1, p);

      const list = document.createElement("div");
      list.className = "cb-scores";
      const scoreMap = new Map(
        (appState.scoreboard?.entries ?? []).map((e) => [e.playerId, e])
      );
      const players = [...(gameState?.players ?? [])].sort((a, b) => {
        if (a.playerId === gameState?.winnerPlayerId) return -1;
        if (b.playerId === gameState?.winnerPlayerId) return 1;
        return (scoreMap.get(b.playerId)?.total ?? 0) - (scoreMap.get(a.playerId)?.total ?? 0);
      });

      for (const player of players) {
        const row = document.createElement("div");
        row.className = `cb-score-row${player.playerId === gameState?.winnerPlayerId ? " winner" : ""}`;
        const img = document.createElement("img");
        img.src =
          gameState?.settings.characterStyle === "critters"
            ? `/chaos-kommando/portraits/${player.species}.svg`
            : `/chaos-kommando/portraits/m_${player.species}.svg`;
        img.alt = "";
        img.style.width = "38px";
        img.style.height = "38px";
        img.style.borderRadius = "10px";

        const nameEl = document.createElement("span");
        nameEl.textContent = player.name;
        nameEl.style.color = player.color;

        const koEl = document.createElement("span");
        koEl.textContent = `${copy.kills}: ${player.kills}`;

        const dmgEl = document.createElement("span");
        dmgEl.textContent = `${copy.damage}: ${player.totalDamageDealt}`;

        const pts = scoreMap.get(player.playerId);
        const ptsEl = document.createElement("span");
        ptsEl.textContent = `${copy.points}: ${pts?.total ?? 0}${pts?.delta ? ` (+${pts.delta})` : ""}`;

        row.append(img, nameEl, koEl, dmgEl, ptsEl);
        list.append(row);
      }

      const hint = document.createElement("p");
      hint.style.fontSize = "0.94rem";
      hint.textContent = `${copy.nextRoundHint} (${readyCount}/${totalPlayers})`;
      card.append(list, hint);
    }

    overlayEl.replaceChildren(card);
  }

  function syncHud(appState: HostAppStateLike, gameState: CraterBrigadeState | null): void {
    if (!gameState) return;
    const lang: SupportedLanguage = appState.room?.language ?? appState.preferredLanguage ?? "de";
    const copy = hostCopy[lang] ?? hostCopy.de;
    const now = serverNow();

    const activePlayer = gameState.players.find((p) => p.playerId === gameState.turn.currentPlayerId);
    const activeUnit = activePlayer?.units.find((u) => u.id === gameState.turn.activeUnitId);
    const retreating =
      gameState.turn.resolvingShot &&
      gameState.turn.retreatEndsAt !== null &&
      now < gameState.turn.retreatEndsAt;

    const deadline = retreating ? gameState.turn.retreatEndsAt : gameState.turn.resolvingShot ? null : gameState.turn.turnEndsAt;
    const sec = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
    const bannerVisible = Boolean(gameState.lastBanner && now < gameState.lastBanner.expiresAt);
    const bannerText = bannerVisible ? gameState.lastBanner!.text : "";

    const metaSignature = `${lang}|${gameState.turn.turnNumber}|${activePlayer?.name ?? ""}|${activeUnit?.name ?? ""}|${retreating}|${deadline ? sec : "x"}|${gameState.turn.suddenDeathActive}|${gameState.wind.label}|${gameState.wind.strength}|${bannerText}`;
    if (metaSignature !== lastHudMetaSignature) {
      lastHudMetaSignature = metaSignature;
      turnTextEl.textContent = retreating
        ? `${copy.retreatLabel} · ${activeUnit?.name ?? ""}`
        : `${copy.turnLabel} ${gameState.turn.turnNumber} · ${activePlayer?.name ?? ""} (${activeUnit?.name ?? ""})`;

      timerEl.textContent = deadline ? `${sec}s` : "—";
      timerEl.style.color = sec <= 5 && deadline ? "#f87171" : "#fde047";

      windTextEl.textContent = gameState.turn.suddenDeathActive
        ? `${copy.suddenDeath} · ${gameState.wind.label}`
        : gameState.wind.label;
      overviewHintEl.textContent = copy.overviewHint;

      const str = gameState.wind.strength;
      if (str >= 0) {
        windFill.style.left = "50%";
        windFill.style.width = `${Math.round(str * 50)}%`;
      } else {
        const wPct = Math.round(Math.abs(str) * 50);
        windFill.style.left = `${50 - wPct}%`;
        windFill.style.width = `${wPct}%`;
      }

      if (bannerVisible) {
        bannerEl.textContent = bannerText;
        bannerEl.style.opacity = "1";
      } else {
        bannerEl.style.opacity = "0";
      }
    }

    // Team HP chips
    let teamsSignature = `${gameState.turn.currentPlayerId ?? ""}`;
    const playerSummaries = gameState.players.map((player) => {
      const totalHp = Math.round(player.units.reduce((sum, u) => sum + (u.alive ? u.hp : 0), 0));
      const maxHp = Math.max(1, player.units.length * 100);
      teamsSignature += `|${player.playerId}:${player.name}:${player.color}:${player.eliminated ? 1 : 0}:${totalHp}:${maxHp}`;
      return { player, totalHp, maxHp };
    });

    if (teamsSignature !== lastTeamsSignature) {
      lastTeamsSignature = teamsSignature;
      const frag = document.createDocumentFragment();
      for (const { player, totalHp, maxHp } of playerSummaries) {
        const chip = document.createElement("div");
        chip.className = `cb-team-chip${player.playerId === gameState.turn.currentPlayerId ? " active" : ""}${player.eliminated ? " eliminated" : ""}`;
        chip.style.borderColor = player.color;

        const dot = document.createElement("span");
        dot.className = "cb-team-dot";
        dot.style.background = player.color;

        const name = document.createElement("span");
        name.textContent = player.name;

        const track = document.createElement("div");
        track.className = "cb-hp-track";
        const fill = document.createElement("div");
        fill.className = "cb-hp-fill";
        fill.style.width = `${Math.round((totalHp / maxHp) * 100)}%`;
        fill.style.background = player.color;
        track.append(fill);

        const hpVal = document.createElement("span");
        hpVal.textContent = `${totalHp}`;
        hpVal.style.fontVariantNumeric = "tabular-nums";

        chip.append(dot, name, track, hpVal);
        frag.append(chip);
      }
      teamsEl.replaceChildren(frag);
    }
  }

  function drawMinimap(
    ctx2d: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    state: CraterBrigadeState,
    cameraX: number,
    cameraY: number,
    zoom: number
  ): void {
    const mw = 204;
    const mh = 114;
    // Leave clear room for the platform's bottom-right fullscreen & settings buttons
    const mx = Math.max(18, viewW - mw - 94);
    const my = viewH - mh - 18;

    ctx2d.save();
    ctx2d.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx2d.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx2d.lineWidth = 1.5;
    ctx2d.beginPath();
    ctx2d.roundRect(mx - 4, my - 4, mw + 8, mh + 8, 12);
    ctx2d.fill();
    ctx2d.stroke();

    ctx2d.drawImage(terrainRenderer.getMinimapCanvas(), mx, my, mw, mh);

    // Water level line
    const wy = my + (state.terrain.waterLevel / WORLD_HEIGHT) * mh;
    ctx2d.fillStyle = "rgba(56, 189, 248, 0.35)";
    ctx2d.fillRect(mx, wy, mw, Math.max(0, my + mh - wy));

    // Units
    for (const p of state.players) {
      for (const u of p.units) {
        if (!u.alive) continue;
        const ux = mx + (u.x / WORLD_WIDTH) * mw;
        const uy = my + (u.y / WORLD_HEIGHT) * mh;
        ctx2d.fillStyle = u.id === state.turn.activeUnitId ? "#fde047" : p.color;
        ctx2d.beginPath();
        ctx2d.arc(ux, uy, u.id === state.turn.activeUnitId ? 3.8 : 2.6, 0, Math.PI * 2);
        ctx2d.fill();
      }
    }

    // Active projectiles
    ctx2d.fillStyle = "#ffffff";
    for (const pr of state.projectiles) {
      const px = mx + (pr.x / WORLD_WIDTH) * mw;
      const py = my + (pr.y / WORLD_HEIGHT) * mh;
      ctx2d.beginPath();
      ctx2d.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx2d.fill();
    }

    // Current viewport rectangle
    const visibleW = viewW / zoom;
    const visibleH = viewH / zoom;
    const rx = mx + ((cameraX - visibleW / 2) / WORLD_WIDTH) * mw;
    const ry = my + ((cameraY - visibleH / 2) / WORLD_HEIGHT) * mh;
    const rw = (visibleW / WORLD_WIDTH) * mw;
    const rh = (visibleH / WORLD_HEIGHT) * mh;
    ctx2d.strokeStyle = "rgba(254, 240, 138, 0.75)";
    ctx2d.lineWidth = 1.2;
    ctx2d.strokeRect(
      Math.max(mx, rx),
      Math.max(my, ry),
      Math.min(mw, rw),
      Math.min(mh, rh)
    );
    ctx2d.restore();
  }

  let rafId = 0;
  let lastFrameMs = performance.now();

  function frame(nowMs: number): void {
    rafId = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.004, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;
    const timeSec = nowMs / 1000;

    const dpr = currentDpr;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const state = latestGameState;
    if (!state) {
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
      return;
    }

    const sNow = serverNow();
    terrainRenderer.syncTerrain(state.terrain);
    const frozen = vfxRenderer.consumeHitstop(dt);
    const simDt = frozen ? 0 : dt;
    critterRenderer.update(
      state,
      simDt,
      timeSec,
      (x, y, vx) => vfxRenderer.spawnDust(x, y, vx, 3),
      (x, y) => vfxRenderer.spawnDust(x, y, 0, 7)
    );
    vfxRenderer.update(state, simDt);

    // Camera targeting with scripted CameraDirector: overview / activeDeath / casualty / crate / projectiles / active critter
    updateDirector(state, nowMs);
    const fitZoom = Math.min(viewW / WORLD_WIDTH, viewH / WORLD_HEIGHT);
    let targetX = WORLD_WIDTH / 2;
    let targetY = WORLD_HEIGHT / 2;
    let targetZoom = fitZoom;

    if (!overviewMode && latestAppState?.game?.phase === "playing") {
      if (state.activeDeath) {
        const dyingUnit = state.players.flatMap((p) => p.units).find((u) => u.id === state.activeDeath?.unitId);
        if (dyingUnit) {
          targetX = dyingUnit.x;
          targetY = dyingUnit.y - 16;
          targetZoom = Math.max(fitZoom * 1.32, Math.min(1.5, fitZoom * 1.6));
        }
      } else if (state.projectiles.length > 0) {
        const focusProj = state.projectiles[0];
        targetX = focusProj.x;
        targetY = focusProj.y;
        targetZoom = Math.max(fitZoom * 1.15, Math.min(1.25, fitZoom * 1.38));
      } else if (state.airstrike) {
        targetX = state.airstrike.targetX;
        targetY = WORLD_HEIGHT * 0.44;
        targetZoom = fitZoom * 1.08;
      } else if (director.phase === "casualty") {
        targetX = director.focusX;
        targetY = director.focusY;
        targetZoom = Math.max(fitZoom * 1.28, Math.min(1.45, fitZoom * 1.55));
      } else if (director.phase === "crate") {
        targetX = director.focusX;
        targetY = director.focusY;
        targetZoom = Math.max(fitZoom * 1.12, Math.min(1.3, fitZoom * 1.38));
      } else if (director.phase === "overview") {
        targetX = WORLD_WIDTH / 2;
        targetY = WORLD_HEIGHT / 2;
        targetZoom = fitZoom;
      } else if (state.rope) {
        const ropePos = critterRenderer.getVisualPosition(state.rope.unitId);
        if (ropePos) {
          targetX = (ropePos.x + state.rope.anchorX) * 0.5;
          targetY = (ropePos.y - 16 + state.rope.anchorY) * 0.5;
          targetZoom = Math.max(fitZoom * 1.05, Math.min(1.22, fitZoom * 1.28));
        }
      } else if (state.turn.activeUnitId) {
        const pos = critterRenderer.getVisualPosition(state.turn.activeUnitId);
        const activeUnit = state.players.flatMap((p) => p.units).find((u) => u.id === state.turn.activeUnitId);
        if (pos && activeUnit) {
          targetX = pos.x + Math.cos(activeUnit.aimAngle) * 70;
          targetY = pos.y - 30 + Math.sin(activeUnit.aimAngle) * 35;
          targetZoom = Math.max(fitZoom * 1.12, Math.min(1.38, fitZoom * 1.48));
        }
      }
    }

    const camRate = nowMs < director.calmUntilMs || director.phase !== "follow" ? 2.6 : 4.6;
    const camLerp = Math.min(1, dt * camRate);
    camZoom += (targetZoom - camZoom) * camLerp;

    // Clamp camera inside world bounds
    const halfW = viewW / (2 * camZoom);
    const halfH = viewH / (2 * camZoom);
    const clampedTargetX =
      halfW * 2 >= WORLD_WIDTH ? WORLD_WIDTH / 2 : Math.max(halfW, Math.min(WORLD_WIDTH - halfW, targetX));
    const clampedTargetY =
      halfH * 2 >= WORLD_HEIGHT ? WORLD_HEIGHT / 2 : Math.max(halfH, Math.min(WORLD_HEIGHT - halfH, targetY));

    camX += (clampedTargetX - camX) * camLerp;
    camY += (clampedTargetY - camY) * camLerp;

    const shake = vfxRenderer.getCameraShakeOffset(timeSec);

    // 1. Parallax Sky & Distant Hills (screen-space)
    terrainRenderer.drawSkyAndParallax(ctx, viewW, viewH, camX, camY, state.terrain.biome, state.wind.strength, timeSec);

    // 2. World-space rendering
    ctx.save();
    ctx.translate(viewW / 2 + shake.dx, viewH / 2 + shake.dy);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-camX, -camY);

    terrainRenderer.drawWaterBack(ctx, state.terrain.biome, state.terrain.waterLevel, timeSec);
    terrainRenderer.drawTerrainWorld(ctx);
    terrainRenderer.drawDestructibleProps(ctx, state.terrain.biome, state.wind.strength, timeSec);
    terrainRenderer.drawWindMotes(ctx, state.terrain.biome, state.wind.strength, timeSec);
    vfxRenderer.drawWorldProps(ctx, state, sNow, timeSec);
    critterRenderer.drawAll(ctx, state, timeSec);
    terrainRenderer.drawWaterFront(ctx, state.terrain.biome, state.terrain.waterLevel, timeSec, state.turn.suddenDeathActive);
    vfxRenderer.drawParticlesAndPopups(ctx, state, sNow);

    ctx.restore();

    // 3. Tactical Minimap
    if (latestAppState?.game?.phase === "playing") {
      drawMinimap(ctx, viewW, viewH, state, camX, camY, camZoom);
    }

    ctx.restore();

    if (latestAppState) {
      syncHud(latestAppState, state);
      renderOverlay(latestAppState, state);
    }
  }

  const handleState = (state: HostAppStateLike) => {
    latestAppState = state;
    const nextGame = (state.game?.state ?? null) as CraterBrigadeState | null;
    if (nextGame && (!latestGameState || latestGameState.terrain.seed !== nextGame.terrain.seed)) {
      critterRenderer.reset();
      vfxRenderer.reset();
      director.phase = "follow";
      director.seenCrates.clear();
      director.seenGraves.clear();
      director.seenMajorExplosions.clear();
      director.lastTurnNumber = 0;
      camX = WORLD_WIDTH / 2;
      camY = WORLD_HEIGHT / 2;
    }
    latestGameState = nextGame;
    audioRig.syncState(nextGame);
    renderOverlay(state, nextGame);
  };

  const initial = client.getState();
  if (initial) handleState(initial);
  const unsubscribe = client.subscribe(handleState);
  rafId = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(rafId);
    unsubscribe();
    resizeObserver?.disconnect();
    window.removeEventListener("resize", resizeCanvas);
    window.removeEventListener("keydown", handleKeyDown);
    window.removeEventListener("opl:performance-mode-change", handlePerformanceModeChange);
    audioRig.destroy();
    container.remove();
  };
}
