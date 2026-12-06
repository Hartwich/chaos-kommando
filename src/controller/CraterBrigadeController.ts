import type { SupportedLanguage } from "@open-party-lab/game-core";
import type { CraterBrigadeState, CraterWeaponId } from "../protocol.js";
import { CRATER_WEAPON_MAP } from "../weapons.js";

interface LayoutStat {
  label: string;
  value: string;
  highlighted?: boolean;
}

interface ArtilleryUnitOptionModel {
  id: string;
  label: string;
  subtitle: string;
  hpLabel: string;
  iconPath?: string;
  teamColor?: string;
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

interface ArtilleryWeaponOptionModel {
  id: string;
  label: string;
  subtitle: string;
  ammoLabel: string;
  iconPath?: string;
  accentColor?: string;
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export interface CraterControllerLayoutModel {
  kind: "chaos_kommando_controls";
  title: string;
  subtitle?: string;
  helperText?: string;
  language?: SupportedLanguage;
  disabled: boolean;
  accentColor?: string;
  resetKey: string;
  countdownEndsAtMs?: number;
  stats?: LayoutStat[];
  turnOwnerLabel: string;
  windLabel: string;
  fireLabel: string;
  fireHint?: string;
  fireMode: "charged" | "instant";
  isLocalPlayersTurn: boolean;
  mercenaries: ArtilleryUnitOptionModel[];
  weapons: ArtilleryWeaponOptionModel[];
  onMoveChange: (moveX: number, moveY: number) => void;
  onAimChange: (aimX: number, aimY: number) => void;
  onRopeToggle?: () => void;
  onReelChange?: (direction: -1 | 0 | 1) => void;
  ropeAttached?: boolean;
  ropeReeling?: boolean;
  ropeDisabled?: boolean;
  ropeUsesLabel?: string;
  onBackflip?: () => void;
  onEndTurn?: () => void;
  fuseSeconds?: number;
  onSetFuse?: (seconds: number) => void;
  fireDisabled?: boolean;
  onJump: () => void;
  onFireStart: () => void;
  onFireEnd: () => void;
}

export interface ControllerRenderContext {
  state: {
    preferredLanguage?: SupportedLanguage;
    getServerTime?: () => number;
    room?: {
      code?: string;
      language?: SupportedLanguage;
    } | null;
    player?: {
      id: string;
      color?: string;
    } | null;
    game?: {
      phase?: string;
      roundNumber?: number;
      state?: unknown;
    } | null;
  };
  onInput(input: unknown): void;
}

const copyByLang: Record<
  SupportedLanguage,
  {
    title: string;
    squad: string;
    time: string;
    hp: string;
    ready: string;
    retreat: string;
    resolving: string;
    yourTurn: string;
    watching: string;
    helper: string;
    fireInstant: string;
    fireCharge: string;
    pickWeaponHint: string;
    pickWeaponShort: string;
    noUnit: string;
    calmWind: string;
    alive: string;
    out: string;
  }
> = {
  de: {
    title: "Chaos-Kommando",
    squad: "Brigade",
    time: "Zeit",
    hp: "LP",
    ready: "Bereitmachen",
    retreat: "Rückzug!",
    resolving: "Einschlag abwarten",
    yourTurn: "Dein Zug",
    watching: "Zuschauen",
    helper: "Links laufen/schwingen, rechts zielen. Für den Enterhaken nach oben zielen und HAKEN drücken.",
    fireInstant: "Tippen zum sofortigen Feuern.",
    fireCharge: "Halten zum Aufladen, loslassen zum Feuern.",
    pickWeaponHint: "Wähle unter WAFFEN zuerst deine Waffe.",
    pickWeaponShort: "WAFFE",
    noUnit: "Kein Kämpfer aktiv",
    calmWind: "Windstill",
    alive: "Einsatzbereit",
    out: "Ausgeschieden"
  },
  en: {
    title: "Chaos Squad",
    squad: "Brigade",
    time: "Time",
    hp: "HP",
    ready: "Get ready",
    retreat: "Retreat!",
    resolving: "Resolving impact",
    yourTurn: "Your turn",
    watching: "Watching",
    helper: "Left stick moves & swings, right stick aims. Aim at a ledge or ceiling and press HOOK to grapple.",
    fireInstant: "Tap to fire immediately.",
    fireCharge: "Hold to charge power, release to fire.",
    pickWeaponHint: "Pick a weapon in ARSENAL before firing.",
    pickWeaponShort: "WEAPON",
    noUnit: "No active fighter",
    calmWind: "Calm",
    alive: "Ready",
    out: "Knocked out"
  },
  es: {
    title: "Escuadrón del Caos",
    squad: "Brigada",
    time: "Tiempo",
    hp: "PV",
    ready: "Prepárate",
    retreat: "¡Retirada!",
    resolving: "Resolviendo impacto",
    yourTurn: "Tu turno",
    watching: "Observando",
    helper: "Izquierda mueve y balancea, derecha apunta. Apunta a un techo y pulsa GANCHO.",
    fireInstant: "Pulsa para disparar al instante.",
    fireCharge: "Mantén para cargar fuerza y suelta para disparar.",
    pickWeaponHint: "Elige un arma en ARSENAL antes de disparar.",
    pickWeaponShort: "ARMA",
    noUnit: "Sin combatiente activo",
    calmWind: "Calma",
    alive: "Listo",
    out: "Eliminado"
  },
  fr: {
    title: "Escouade du chaos",
    squad: "Brigade",
    time: "Temps",
    hp: "PV",
    ready: "Prépare-toi",
    retreat: "Retraite !",
    resolving: "Impact en cours",
    yourTurn: "À toi de jouer",
    watching: "Observation",
    helper: "Stick gauche pour marcher/balancer, droit pour viser. Vise un plafond et appuie sur GRAPPIN.",
    fireInstant: "Appuie pour tirer immédiatement.",
    fireCharge: "Maintiens pour charger, relâche pour tirer.",
    pickWeaponHint: "Choisis une arme dans ARSENAL avant de tirer.",
    pickWeaponShort: "ARME",
    noUnit: "Aucun combattant actif",
    calmWind: "Calme",
    alive: "Prêt",
    out: "Éliminé"
  },
  "pt-BR": {
    title: "Esquadrão do Caos",
    squad: "Brigada",
    time: "Tempo",
    hp: "PV",
    ready: "Prepare-se",
    retreat: "Recuar!",
    resolving: "Resolvendo impacto",
    yourTurn: "Sua vez",
    watching: "Assistindo",
    helper: "Esquerda move/balança, direita mira. Mire em um teto e toque em GANCHO.",
    fireInstant: "Toque para atirar imediatamente.",
    fireCharge: "Segure para carregar e solte para atirar.",
    pickWeaponHint: "Escolha uma arma em ARSENAL antes de atirar.",
    pickWeaponShort: "ARMA",
    noUnit: "Sem lutador ativo",
    calmWind: "Calmo",
    alive: "Pronto",
    out: "Nocauteado"
  }
};

function formatSeconds(untilMs: number | null | undefined, now: number): string {
  if (!untilMs) return "—";
  return `${Math.max(0, Math.ceil((untilMs - now) / 1000))}s`;
}

const SHORT_FIRE_LABELS: Record<SupportedLanguage, Record<CraterWeaponId, string>> = {
  de: {
    bazooka: "BAZOOKA",
    rail_rocket: "GLEITER",
    drill_rocket: "BOHRER",
    grenade: "GRANATE",
    cluster: "STREU",
    banana_bomb: "BANANE",
    holy_grenade: "HEILIG",
    bubble_bomb: "BLASE",
    shotgun: "FLINTE",
    minigun: "MINIGUN",
    homing_drone: "DROHNE",
    dynamite: "DYNAMIT",
    airstrike: "ANGRIFF",
    dive_bomb: "STURZ",
    power_bat: "SCHLAG",
    fire_bomb: "GLUT"
  },
  en: {
    bazooka: "BAZOOKA",
    rail_rocket: "GLIDE",
    drill_rocket: "DRILL",
    grenade: "GRENADE",
    cluster: "CLUSTER",
    banana_bomb: "BANANA",
    holy_grenade: "HOLY",
    bubble_bomb: "BUBBLE",
    shotgun: "SHOTGUN",
    minigun: "MINIGUN",
    homing_drone: "DRONE",
    dynamite: "DYNAMITE",
    airstrike: "STRIKE",
    dive_bomb: "BUSTER",
    power_bat: "SMASH",
    fire_bomb: "EMBER"
  },
  es: {
    bazooka: "BAZUCA",
    rail_rocket: "PLANEO",
    drill_rocket: "TALADRO",
    grenade: "GRANADA",
    cluster: "RACIMO",
    banana_bomb: "PLÁTANO",
    holy_grenade: "SAGRADA",
    bubble_bomb: "BURBUJA",
    shotgun: "ESCOPETA",
    minigun: "MINIGUN",
    homing_drone: "DRON",
    dynamite: "DINAMITA",
    airstrike: "ATAQUE",
    dive_bomb: "PICADO",
    power_bat: "GOLPE",
    fire_bomb: "BRASA"
  },
  fr: {
    bazooka: "BAZOOKA",
    rail_rocket: "PLANEUR",
    drill_rocket: "FOREUSE",
    grenade: "GRENADE",
    cluster: "GRAPPE",
    banana_bomb: "BANANE",
    holy_grenade: "SAINTE",
    bubble_bomb: "BULLE",
    shotgun: "FUSIL",
    minigun: "MINIGUN",
    homing_drone: "DRONE",
    dynamite: "DYNAMITE",
    airstrike: "RAID",
    dive_bomb: "PIQUÉ",
    power_bat: "BATTE",
    fire_bomb: "BRAISE"
  },
  "pt-BR": {
    bazooka: "BAZUCA",
    rail_rocket: "PLANAR",
    drill_rocket: "BROCA",
    grenade: "GRANADA",
    cluster: "BOMBA",
    banana_bomb: "BANANA",
    holy_grenade: "SAGRADA",
    bubble_bomb: "BOLHA",
    shotgun: "TIRO",
    minigun: "MINIGUN",
    homing_drone: "DRONE",
    dynamite: "DINAMITE",
    airstrike: "ATAQUE",
    dive_bomb: "PESADA",
    power_bat: "TACO",
    fire_bomb: "BRASA"
  }
};

function shortFireLabel(
  weaponId: CraterWeaponId | null | undefined,
  lang: SupportedLanguage,
  fallbackLabel: string
): string {
  if (!weaponId) return fallbackLabel;
  return (SHORT_FIRE_LABELS[lang] ?? SHORT_FIRE_LABELS.de)[weaponId] ?? fallbackLabel;
}

export function buildCraterBrigadeControllerModel(
  context: ControllerRenderContext
): CraterControllerLayoutModel {
  const playerId = context.state.player?.id ?? "";
  const lang: SupportedLanguage =
    context.state.room?.language ?? context.state.preferredLanguage ?? "de";
  const words = copyByLang[lang] ?? copyByLang.de;
  const gameState = (context.state.game?.state ?? null) as CraterBrigadeState | null;
  const currentPlayer = gameState?.players.find((p) => p.playerId === playerId) ?? null;

  let activeUnit = null;
  if (gameState) {
    for (const p of gameState.players) {
      const found = p.units.find((u) => u.id === gameState.turn.activeUnitId);
      if (found) {
        activeUnit = found;
        break;
      }
    }
  }

  const currentWeapon = gameState?.turn.currentWeaponId
    ? gameState.weapons.find((w) => w.id === gameState.turn.currentWeaponId) ?? null
    : null;
  const isLocalPlayersTurn =
    context.state.game?.phase === "playing" &&
    gameState !== null &&
    gameState.turn.currentPlayerId === playerId &&
    currentPlayer !== null &&
    !currentPlayer.eliminated &&
    !gameState.winnerPlayerId;

  const now = context.state.getServerTime?.() ?? Date.now();
  const preparing = gameState !== null && now < gameState.turn.prepEndsAt;
  const retreating = Boolean(
    gameState?.turn.resolvingShot &&
      gameState.turn.retreatEndsAt !== null &&
      now < gameState.turn.retreatEndsAt
  );
  const expired = Boolean(gameState && !gameState.turn.resolvingShot && now >= gameState.turn.turnEndsAt);
  const resolving = expired || Boolean(gameState?.turn.resolvingShot && !retreating);
  const disabled = !isLocalPlayersTurn || preparing || resolving || !activeUnit?.alive;
  const ropeAttached = Boolean(gameState?.rope && gameState.rope.unitId === activeUnit?.id);
  const fireDisabled =
    disabled ||
    Boolean(gameState?.turn.hasFired) ||
    !currentWeapon ||
    (!activeUnit?.grounded && !gameState?.rope);

  const status = preparing
    ? words.ready
    : retreating
      ? words.retreat
      : resolving
        ? words.resolving
        : isLocalPlayersTurn
          ? words.yourTurn
          : words.watching;

  const fireMode = currentWeapon?.fireMode ?? "charged";
  const fireHint = currentWeapon
    ? currentWeapon.description
    : words.pickWeaponHint;

  const stats: LayoutStat[] = gameState
    ? [
        {
          label: words.time,
          value: gameState.turn.resolvingShot
            ? retreating
              ? formatSeconds(gameState.turn.retreatEndsAt, now)
              : "—"
            : formatSeconds(gameState.turn.turnEndsAt, now),
          highlighted: true
        },
        ...(activeUnit
          ? [{ label: words.hp, value: `${Math.max(0, Math.round(activeUnit.hp))}/${activeUnit.maxHp}` }]
          : [])
      ]
    : [];

  return {
    kind: "chaos_kommando_controls",
    title: currentPlayer?.name ? `${currentPlayer.name} · ${words.squad}` : words.title,
    subtitle: status,
    helperText: words.helper,
    language: lang,
    disabled,
    fireDisabled,
    fuseSeconds: currentWeapon?.supportsFuse ? gameState?.turn.fuseSeconds : undefined,
    onSetFuse: (seconds) =>
      context.onInput({ type: "set-fuse", playerId, seconds, sentAt: Date.now() }),
    onRopeToggle: () =>
      context.onInput({ type: "rope:toggle", playerId, sentAt: Date.now() }),
    onReelChange: (direction) =>
      context.onInput({ type: "rope:reel", playerId, direction, sentAt: Date.now() }),
    ropeAttached,
    ropeReeling: gameState?.rope?.reelInput === -1,
    ropeUsesLabel: activeUnit ? `${Math.max(0, activeUnit.ropeUses)}` : undefined,
    ropeDisabled:
      disabled ||
      gameState?.turn.chargeStartedAt !== null ||
      (!ropeAttached && (Boolean(gameState?.turn.hasFired) || (activeUnit?.ropeUses ?? 0) <= 0)),
    onBackflip: () =>
      context.onInput({ type: "jump", style: "backflip", playerId, sentAt: Date.now() }),
    onEndTurn: gameState?.turn.hasFired
      ? undefined
      : () => context.onInput({ type: "end-turn", playerId, sentAt: Date.now() }),
    accentColor: currentPlayer?.color ?? context.state.player?.color ?? "#d97706",
    resetKey: `${context.state.game?.roundNumber ?? 0}:${context.state.game?.phase ?? "idle"}:${gameState?.turn.activeUnitId ?? "none"}`,
    countdownEndsAtMs: retreating
      ? gameState?.turn.retreatEndsAt ?? undefined
      : resolving || preparing
        ? undefined
        : gameState?.turn.turnEndsAt,
    stats,
    turnOwnerLabel: activeUnit
      ? `${activeUnit.playerName} · ${activeUnit.name}`
      : words.noUnit,
    windLabel: gameState?.wind.label ?? words.calmWind,
    fireLabel: shortFireLabel(gameState?.turn.currentWeaponId, lang, words.pickWeaponShort),
    fireHint,
    fireMode,
    isLocalPlayersTurn,
    mercenaries:
      currentPlayer?.units.map((u) => ({
        id: u.id,
        label: u.name,
        subtitle: u.alive ? words.alive : words.out,
        hpLabel: `${Math.max(0, Math.round(u.hp))}/${u.maxHp}`,
        iconPath: u.portraitPath,
        teamColor: currentPlayer.color,
        selected: u.id === gameState?.turn.activeUnitId,
        disabled: true,
        onSelect: () => undefined
      })) ?? [],
    weapons:
      gameState?.weapons.map((weapon) => {
        const spec = CRATER_WEAPON_MAP[weapon.id as CraterWeaponId];
        const ammo = activeUnit?.ammo[weapon.id as CraterWeaponId] ?? 0;
        const infinite = Boolean(spec?.infinite);
        return {
          id: weapon.id,
          label: weapon.displayName,
          subtitle: weapon.description,
          ammoLabel: infinite ? "∞" : `${Math.max(0, ammo)}`,
          iconPath: weapon.iconPath,
          accentColor: weapon.accentColor,
          selected: weapon.id === gameState.turn.currentWeaponId,
          disabled: (!infinite && ammo <= 0) || !isLocalPlayersTurn || Boolean(gameState.turn.hasFired),
          onSelect: () => {
            if (!playerId) return;
            context.onInput({
              type: "select-weapon",
              playerId,
              weaponId: weapon.id,
              sentAt: Date.now()
            });
          }
        };
      }) ?? [],
    onMoveChange: (moveX, moveY) => {
      if (!playerId) return;
      context.onInput({ type: "move", playerId, moveX, moveY, sentAt: Date.now() });
    },
    onAimChange: (aimX, aimY) => {
      if (!playerId) return;
      context.onInput({ type: "aim", playerId, aimX, aimY, sentAt: Date.now() });
    },
    onJump: () => {
      if (!playerId) return;
      context.onInput({ type: "jump", style: "hop", playerId, sentAt: Date.now() });
    },
    onFireStart: () => {
      if (!playerId) return;
      context.onInput({ type: "fire:start", playerId, sentAt: Date.now() });
    },
    onFireEnd: () => {
      if (!playerId) return;
      context.onInput({ type: "fire:release", playerId, sentAt: Date.now() });
    }
  };
}
