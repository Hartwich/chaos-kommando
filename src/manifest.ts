import type { GameManifest } from "@open-party-lab/game-core";
import { craterBrigadeText } from "./catalogText.js";

export const craterBrigadeManifest = {
  id: "chaos-kommando",
  translations: craterBrigadeText,
  displayName: "Chaos-Kommando",
  description:
    "Marshmallow-Runden-Artillerie im Worms-Stil: federnde Soft-Body-Marshmallows (plus wählbare Steampunk-Tiere), 16 Waffen, Enterhaken, Kisten, Minen, Grabsteine und zerstörbare Inseln.",
  minPlayers: 2,
  maxPlayers: 6,
  hostView: "ChaosKommandoHostDom",
  controllerView: "chaos-kommando",
  controllerLayout: "chaos_kommando_controls",
  supportsTeams: false,
  estimatedRoundDurationMs: 480_000,
  roundCompletionMode: "wait_for_ready",
  phaseDurations: {
    roundIntroMs: 2_000,
    countdownMs: 2_400,
    lockedMs: 1_200,
    resultMs: 5_000,
    scoreboardMs: 5_000
  },
  ownsScreens: ["round_intro", "result"],
  visual: {
    accent: "#d97706",
    icon: "cannon",
    iconPath: "/chaos-kommando/icon.svg",
    eyebrow: "Artillerie"
  },
  audio: {
    track: {
      profile: "battle",
      bpm: 118,
      rootMidi: 48,
      masterGain: 0.14
    },
    trackBySetting: {
      settingKey: "arena",
      values: {
        emerald_isles: { profile: "battle", bpm: 118, rootMidi: 50, masterGain: 0.14 },
        amber_canyon: { profile: "chase", bpm: 122, rootMidi: 46, masterGain: 0.14 },
        frost_fjord: { profile: "frostfire", bpm: 112, rootMidi: 45, masterGain: 0.14 }
      }
    }
  },
  controllerChrome: {
    minimal: true
  },
  broadcast: {
    hostStateIntervalMs: 33,
    controllerStateIntervalMs: 90,
    deferInputBroadcastToTick: false
  },
  lobbySetup: {
    title: "Schlachtfeld-Einstellungen",
    description: "Wähle Insel-Biom, Truppgröße, Zugzeit und steigendes Wasser.",
    fields: [
      {
        id: "arena",
        settingKey: "arena",
        actionKey: "arena",
        kind: "select",
        label: "Insel-Biom",
        description: "Jedes Biom formt eigene Klippen, Brücken, Höhlen und Atmosphäre.",
        defaultValue: "emerald_isles",
        options: [
          { id: "random", label: "Zufälliges Biom", description: "Überraschung bei jeder Runde." },
          { id: "emerald_isles", label: "Smaragd-Inseln", description: "Sonnige Grasklippen und türkises Meer." },
          { id: "amber_canyon", label: "Bernstein-Schlucht", description: "Goldene Tafelberge und tiefe Brücken." },
          { id: "frost_fjord", label: "Frost-Fjord", description: "Polarlichter, Eisspitzen und arktische See." }
        ]
      },
      {
        id: "characterStyle",
        settingKey: "characterStyle",
        actionKey: "characterStyle",
        kind: "select",
        label: "Figuren-Stil",
        description: "Soft-Body-Marshmallows (rösten bei Schaden!) oder Steampunk-Tiere.",
        defaultValue: "marshmallows",
        options: [
          { id: "marshmallows", label: "Marshmallows", description: "Weiche, federnde Marshmallows mit dynamischer Röstung." },
          { id: "critters", label: "Steampunk-Tiere", description: "Fuchs, Bär, Frosch, Waschbär, Eule & Dachs." }
        ]
      },
      {
        id: "squadSize",
        settingKey: "squadSize",
        actionKey: "squadSize",
        kind: "number",
        label: "Brigade-Größe",
        description: "Kämpfer pro Spieler.",
        min: 2,
        max: 4,
        step: 1,
        defaultValue: 3
      },
      {
        id: "turnSeconds",
        settingKey: "turnSeconds",
        actionKey: "turnSeconds",
        kind: "number",
        label: "Zugzeit (Sek.)",
        description: "Zeit pro Zug zum Bewegen, Schwingen und Feuern.",
        min: 20,
        max: 50,
        step: 5,
        defaultValue: 35
      },
      {
        id: "suddenDeath",
        settingKey: "suddenDeath",
        actionKey: "suddenDeath",
        kind: "toggle",
        label: "Steigende Flut",
        description: "Ab Zug 12 steigt das Wasser jede Runde an.",
        onValue: "on",
        offValue: "off",
        defaultValue: "on"
      }
    ]
  },
  playerSetup: {
    kind: "choice",
    selectionKey: "species",
    required: false,
    assignment: "balanced-random",
    title: "Wähle deine Brigade",
    description: "Jede Sorte bringt eigene Silhouette, Kopfbedeckung und Animationen mit.",
    options: [
      {
        id: "fox",
        name: "Vanille-Kommando",
        title: "Flink & listig",
        archetype: "Späher",
        description: "Flatterndes Stirnband, Messingbrille und weicher Feder-Schritt.",
        portraitPath: "/chaos-kommando/portraits/m_fox.svg",
        portraitPathBySetting: {
          settingKey: "characterStyle",
          values: {
            marshmallows: "/chaos-kommando/portraits/m_fox.svg",
            critters: "/chaos-kommando/portraits/fox.svg"
          }
        },
        visual: { primaryColor: "#ea580c", secondaryColor: "#fed7aa", accentColor: "#c2410c" }
      },
      {
        id: "bear",
        name: "Schoko-Kanonier",
        title: "Standhaft",
        archetype: "Schwer",
        description: "Schoko-Glasur-Guss, wuchtige Statur und stabiler Tritt.",
        portraitPath: "/chaos-kommando/portraits/m_bear.svg",
        portraitPathBySetting: {
          settingKey: "characterStyle",
          values: {
            marshmallows: "/chaos-kommando/portraits/m_bear.svg",
            critters: "/chaos-kommando/portraits/bear.svg"
          }
        },
        visual: { primaryColor: "#78350f", secondaryColor: "#d6b892", accentColor: "#92400e" }
      },
      {
        id: "frog",
        name: "Erdbeer-Springer",
        title: "Federleicht",
        archetype: "Akrobat",
        description: "Rosa Swirl, Blatt-Barett und besonders elastische Sprünge.",
        portraitPath: "/chaos-kommando/portraits/m_frog.svg",
        portraitPathBySetting: {
          settingKey: "characterStyle",
          values: {
            marshmallows: "/chaos-kommando/portraits/m_frog.svg",
            critters: "/chaos-kommando/portraits/frog.svg"
          }
        },
        visual: { primaryColor: "#db2777", secondaryColor: "#fbcfe8", accentColor: "#be185d" }
      },
      {
        id: "raccoon",
        name: "Karamell-Bastler",
        title: "Sprengkopf",
        archetype: "Pionier",
        description: "Goldgeröstet mit Schweißerbrille und Werkzeuggurt.",
        portraitPath: "/chaos-kommando/portraits/m_raccoon.svg",
        portraitPathBySetting: {
          settingKey: "characterStyle",
          values: {
            marshmallows: "/chaos-kommando/portraits/m_raccoon.svg",
            critters: "/chaos-kommando/portraits/raccoon.svg"
          }
        },
        visual: { primaryColor: "#b45309", secondaryColor: "#fde68a", accentColor: "#92400e" }
      },
      {
        id: "owl",
        name: "Minz-Schütze",
        title: "Scharfblick",
        archetype: "Scharfschütze",
        description: "Kühles Minz-Design mit Ziel-Monokel und Kakao-Schal.",
        portraitPath: "/chaos-kommando/portraits/m_owl.svg",
        portraitPathBySetting: {
          settingKey: "characterStyle",
          values: {
            marshmallows: "/chaos-kommando/portraits/m_owl.svg",
            critters: "/chaos-kommando/portraits/owl.svg"
          }
        },
        visual: { primaryColor: "#0f766e", secondaryColor: "#a7f3d0", accentColor: "#115e59" }
      },
      {
        id: "badger",
        name: "Blaubeer-Mineur",
        title: "Tunnelgräber",
        archetype: "Mineur",
        description: "Grubenlampe am Helm und kompakte Spreng-Statur.",
        portraitPath: "/chaos-kommando/portraits/m_badger.svg",
        portraitPathBySetting: {
          settingKey: "characterStyle",
          values: {
            marshmallows: "/chaos-kommando/portraits/m_badger.svg",
            critters: "/chaos-kommando/portraits/badger.svg"
          }
        },
        visual: { primaryColor: "#3730a3", secondaryColor: "#c7d2fe", accentColor: "#312e81" }
      }
    ]
  }
} as const satisfies GameManifest;

export const chaosKommandoManifest = craterBrigadeManifest;
export const manifest = craterBrigadeManifest;
