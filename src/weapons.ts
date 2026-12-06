import type { SupportedLanguage } from "@open-party-lab/game-core";
import type { CraterWeaponFireMode, CraterWeaponId, CraterWeaponSummary } from "./protocol.js";

export interface CraterWeaponSpec {
  id: CraterWeaponId;
  fireMode: CraterWeaponFireMode;
  iconPath: string;
  accentColor: string;
  supportsFuse: boolean;
  defaultAmmo: number; // 99 = infinite
  infinite: boolean;
  shotsPerTurn: number;
  retreatMs: number;
  damage: number;
  blastRadius: number;
  carveRadius: number;
  knockback: number;
  minSpeed: number;
  maxSpeed: number;
  windFactor: number;
  gravityFactor: number;
}

export const CRATER_WEAPON_SPECS: readonly CraterWeaponSpec[] = [
  {
    id: "bazooka",
    fireMode: "charged",
    iconPath: "/chaos-kommando/weapons/bazooka.svg",
    accentColor: "#e67e22",
    supportsFuse: false,
    defaultAmmo: 99,
    infinite: true,
    shotsPerTurn: 1,
    retreatMs: 3_500,
    damage: 45,
    blastRadius: 68,
    carveRadius: 52,
    knockback: 420,
    minSpeed: 280,
    maxSpeed: 980,
    windFactor: 1.0,
    gravityFactor: 1.0
  },
  {
    id: "rail_rocket",
    fireMode: "charged",
    iconPath: "/chaos-kommando/weapons/rail_rocket.svg",
    accentColor: "#ec4899",
    supportsFuse: false,
    defaultAmmo: 2,
    infinite: false,
    shotsPerTurn: 1,
    retreatMs: 3_500,
    damage: 46,
    blastRadius: 72,
    carveRadius: 54,
    knockback: 430,
    minSpeed: 380,
    maxSpeed: 1080,
    windFactor: 0.45,
    gravityFactor: 0.48
  },
  {
    id: "drill_rocket",
    fireMode: "charged",
    iconPath: "/chaos-kommando/weapons/drill_rocket.svg",
    accentColor: "#f59e0b",
    supportsFuse: false,
    defaultAmmo: 2,
    infinite: false,
    shotsPerTurn: 1,
    retreatMs: 3_500,
    damage: 46,
    blastRadius: 70,
    carveRadius: 56,
    knockback: 400,
    minSpeed: 300,
    maxSpeed: 940,
    windFactor: 0.4,
    gravityFactor: 0.65
  },
  {
    id: "grenade",
    fireMode: "charged",
    iconPath: "/chaos-kommando/weapons/grenade.svg",
    accentColor: "#2ecc71",
    supportsFuse: true,
    defaultAmmo: 99,
    infinite: true,
    shotsPerTurn: 1,
    retreatMs: 3_500,
    damage: 48,
    blastRadius: 72,
    carveRadius: 50,
    knockback: 440,
    minSpeed: 230,
    maxSpeed: 840,
    windFactor: 0,
    gravityFactor: 1.05
  },
  {
    id: "cluster",
    fireMode: "charged",
    iconPath: "/chaos-kommando/weapons/cluster.svg",
    accentColor: "#f1c40f",
    supportsFuse: true,
    defaultAmmo: 3,
    infinite: false,
    shotsPerTurn: 1,
    retreatMs: 3_500,
    damage: 26,
    blastRadius: 50,
    carveRadius: 38,
    knockback: 310,
    minSpeed: 240,
    maxSpeed: 860,
    windFactor: 0.15,
    gravityFactor: 1.05
  },
  {
    id: "banana_bomb",
    fireMode: "charged",
    iconPath: "/chaos-kommando/weapons/banana_bomb.svg",
    accentColor: "#fde047",
    supportsFuse: true,
    defaultAmmo: 1,
    infinite: false,
    shotsPerTurn: 1,
    retreatMs: 3_500,
    damage: 34,
    blastRadius: 62,
    carveRadius: 44,
    knockback: 390,
    minSpeed: 240,
    maxSpeed: 860,
    windFactor: 0,
    gravityFactor: 1.0
  },
  {
    id: "holy_grenade",
    fireMode: "charged",
    iconPath: "/chaos-kommando/weapons/holy_grenade.svg",
    accentColor: "#fef08a",
    supportsFuse: true,
    defaultAmmo: 1,
    infinite: false,
    shotsPerTurn: 1,
    retreatMs: 3_500,
    damage: 66,
    blastRadius: 136,
    carveRadius: 96,
    knockback: 620,
    minSpeed: 220,
    maxSpeed: 820,
    windFactor: 0,
    gravityFactor: 1.0
  },
  {
    id: "bubble_bomb",
    fireMode: "charged",
    iconPath: "/chaos-kommando/weapons/bubble_bomb.svg",
    accentColor: "#67e8f9",
    supportsFuse: true,
    defaultAmmo: 2,
    infinite: false,
    shotsPerTurn: 1,
    retreatMs: 3_500,
    damage: 30,
    blastRadius: 112,
    carveRadius: 36,
    knockback: 520,
    minSpeed: 200,
    maxSpeed: 760,
    windFactor: 1.65,
    gravityFactor: 0.34
  },
  {
    id: "shotgun",
    fireMode: "instant",
    iconPath: "/chaos-kommando/weapons/shotgun.svg",
    accentColor: "#e74c3c",
    supportsFuse: false,
    defaultAmmo: 5,
    infinite: false,
    shotsPerTurn: 2,
    retreatMs: 3_000,
    damage: 26,
    blastRadius: 34,
    carveRadius: 24,
    knockback: 430,
    minSpeed: 1200,
    maxSpeed: 1200,
    windFactor: 0,
    gravityFactor: 0
  },
  {
    id: "minigun",
    fireMode: "instant",
    iconPath: "/chaos-kommando/weapons/minigun.svg",
    accentColor: "#38bdf8",
    supportsFuse: false,
    defaultAmmo: 2,
    infinite: false,
    shotsPerTurn: 1,
    retreatMs: 3_000,
    damage: 11,
    blastRadius: 24,
    carveRadius: 14,
    knockback: 185,
    minSpeed: 1600,
    maxSpeed: 1600,
    windFactor: 0,
    gravityFactor: 0
  },
  {
    id: "homing_drone",
    fireMode: "charged",
    iconPath: "/chaos-kommando/weapons/homing_drone.svg",
    accentColor: "#0ea5e9",
    supportsFuse: false,
    defaultAmmo: 2,
    infinite: false,
    shotsPerTurn: 1,
    retreatMs: 3_500,
    damage: 44,
    blastRadius: 64,
    carveRadius: 46,
    knockback: 390,
    minSpeed: 310,
    maxSpeed: 760,
    windFactor: 0.25,
    gravityFactor: 0.55
  },
  {
    id: "dynamite",
    fireMode: "instant",
    iconPath: "/chaos-kommando/weapons/dynamite.svg",
    accentColor: "#dc2626",
    supportsFuse: false,
    defaultAmmo: 2,
    infinite: false,
    shotsPerTurn: 1,
    retreatMs: 5_000,
    damage: 72,
    blastRadius: 108,
    carveRadius: 80,
    knockback: 560,
    minSpeed: 0,
    maxSpeed: 0,
    windFactor: 0,
    gravityFactor: 1.0
  },
  {
    id: "airstrike",
    fireMode: "instant",
    iconPath: "/chaos-kommando/weapons/airstrike.svg",
    accentColor: "#a855f7",
    supportsFuse: false,
    defaultAmmo: 1,
    infinite: false,
    shotsPerTurn: 1,
    retreatMs: 2_500,
    damage: 32,
    blastRadius: 56,
    carveRadius: 42,
    knockback: 340,
    minSpeed: 0,
    maxSpeed: 0,
    windFactor: 0.6,
    gravityFactor: 1.0
  },
  {
    id: "dive_bomb",
    fireMode: "instant",
    iconPath: "/chaos-kommando/weapons/dive_bomb.svg",
    accentColor: "#94a3b8",
    supportsFuse: false,
    defaultAmmo: 1,
    infinite: false,
    shotsPerTurn: 1,
    retreatMs: 2_500,
    damage: 58,
    blastRadius: 96,
    carveRadius: 74,
    knockback: 520,
    minSpeed: 0,
    maxSpeed: 0,
    windFactor: 0.1,
    gravityFactor: 1.25
  },
  {
    id: "power_bat",
    fireMode: "instant",
    iconPath: "/chaos-kommando/weapons/power_bat.svg",
    accentColor: "#f59e0b",
    supportsFuse: false,
    defaultAmmo: 3,
    infinite: false,
    shotsPerTurn: 1,
    retreatMs: 3_500,
    damage: 30,
    blastRadius: 64,
    carveRadius: 0,
    knockback: 740,
    minSpeed: 0,
    maxSpeed: 0,
    windFactor: 0,
    gravityFactor: 0
  },
  {
    id: "fire_bomb",
    fireMode: "charged",
    iconPath: "/chaos-kommando/weapons/fire_bomb.svg",
    accentColor: "#fb7185",
    supportsFuse: false,
    defaultAmmo: 2,
    infinite: false,
    shotsPerTurn: 1,
    retreatMs: 3_500,
    damage: 18,
    blastRadius: 36,
    carveRadius: 24,
    knockback: 220,
    minSpeed: 240,
    maxSpeed: 820,
    windFactor: 0.25,
    gravityFactor: 1.0
  }
] as const;

export const CRATER_WEAPON_MAP: Readonly<Record<CraterWeaponId, CraterWeaponSpec>> = Object.fromEntries(
  CRATER_WEAPON_SPECS.map((spec) => [spec.id, spec])
) as Record<CraterWeaponId, CraterWeaponSpec>;

type WeaponCopy = Record<CraterWeaponId, { name: string; description: string }>;

const weaponCopy: Record<SupportedLanguage, WeaponCopy> = {
  de: {
    bazooka: { name: "Messing-Bazooka", description: "Klassische Wind-Rakete mit starkem Rückstoß und tiefem Krater." },
    rail_rocket: { name: "Gleit-Rakete", description: "Flache Flugbahn, wenig Wind – präzise über weite Distanzen." },
    drill_rocket: { name: "Bohrer-Rakete", description: "Fräst einen 150-px-Tunnel durch Felsen und detoniert dahinter!" },
    grenade: { name: "Splittergranate", description: "Prallt an Wänden ab, immun gegen Wind. Zünder 1–5 s einstellbar." },
    cluster: { name: "Streubombe", description: "Zerfällt beim Knall in 5 Mini-Bomben für breiten Flächenschaden." },
    banana_bomb: { name: "Bananen-Bombe", description: "Platzt in 5 wild hüpfende Mini-Bananen mit gewaltiger Sprengkraft!" },
    holy_grenade: { name: "Heilige Granate", description: "Halleluja! Der gewaltigste Explosionsradius im gesamten Arsenal." },
    bubble_bomb: { name: "Wind-Blasenbombe", description: "Treibt leicht wie eine Wolke im Wind – enorme Druckwelle!" },
    shotgun: { name: "Doppellauf-Flinte", description: "2 Sofortschüsse pro Zug! Ideal um Gegner von Klippen zu fegen." },
    minigun: { name: "Messing-Minigun", description: "6 schnelle Kugeln in Salve – durchsiebt Deckung und Gegner!" },
    homing_drone: { name: "Such-Drohne", description: "Steigt auf und jagt automatisch den nächsten feindlichen Kämpfer." },
    dynamite: { name: "Dynamit-Bündel", description: "Vor die Füße legen und 5 Sekunden rennen! Riesige Druckwelle." },
    airstrike: { name: "Doppeldecker-Schlag", description: "Ruft 5 Pfeifbomben vom Himmel entlang deiner Zielrichtung." },
    dive_bomb: { name: "Sturzflug-Bombe", description: "Eine überschwere Bunker-Bombe senkrecht aus der Luft!" },
    power_bat: { name: "Dampf-Schläger", description: "Brachialer Nahkampf-Schwung – schleudert Gegner direkt ins Meer!" },
    fire_bomb: { name: "Glut-Flasche", description: "Zerspringt in 8 brennende Glut-Tropfen, die Krater schmelzen." }
  },
  en: {
    bazooka: { name: "Brass Bazooka", description: "Classic wind-affected rocket with punchy knockback and deep crater." },
    rail_rocket: { name: "Glide Rocket", description: "Flat low-gravity arc with minimal wind drift for long-range snipes." },
    drill_rocket: { name: "Drill Rocket", description: "Bores a 150px tunnel straight through rock before detonating!" },
    grenade: { name: "Frag Grenade", description: "Bounces off tunnels and walls, ignores wind. 1–5s selectable fuse." },
    cluster: { name: "Cluster Bomb", description: "Splits on detonation into 5 mini-bomblets covering a wide zone." },
    banana_bomb: { name: "Banana Bomb", description: "Splits into 5 super-bouncy mini bananas that wreak total havoc!" },
    holy_grenade: { name: "Holy Grenade", description: "Hallelujah! The largest blast radius in the entire arsenal." },
    bubble_bomb: { name: "Bubble Bomb", description: "Floats lightly on the wind with a massive knockback cloud!" },
    shotgun: { name: "Double Shotgun", description: "2 instant blasts per turn! Perfect for knocking foes off ledges." },
    minigun: { name: "Brass Minigun", description: "6 rapid-fire rounds in a fierce burst with brass casings!" },
    homing_drone: { name: "Seeker Drone", description: "Launches skyward then locks onto the nearest enemy critter." },
    dynamite: { name: "Dynamite Bundle", description: "Drop at your feet and run for 5 seconds! Massive blast radius." },
    airstrike: { name: "Biplane Strike", description: "Calls a whistling 5-bomb carpet barrage from the sky." },
    dive_bomb: { name: "Bunker Buster", description: "Drops one ultra-heavy piercing bomb straight down from above!" },
    power_bat: { name: "Steam Bat", description: "Home-run melee smash that launches nearby foes into the sea!" },
    fire_bomb: { name: "Ember Bottle", description: "Shatters into 8 burning droplets that scorch slopes and ledges." }
  },
  es: {
    bazooka: { name: "Bazuca de Latón", description: "Cohete clásico afectado por el viento con gran retroceso y cráter." },
    rail_rocket: { name: "Cohete Planeador", description: "Trayectoria plana y poco viento para disparos a larga distancia." },
    drill_rocket: { name: "Cohete Taladro", description: "¡Perfora un túnel de 150 px a través de la roca antes de estallar!" },
    grenade: { name: "Granada", description: "Rebota en muros, ignora el viento. Mecha ajustable de 1 a 5 s." },
    cluster: { name: "Bomba de Racimo", description: "Se divide al explotar en 5 minibombas de daño en área." },
    banana_bomb: { name: "Bomba Plátano", description: "¡Se divide en 5 miniplátanos muy rebotadores y destructivos!" },
    holy_grenade: { name: "Granada Sagrada", description: "¡Aleluya! El radio explosivo más gigantesco de todo el arsenal." },
    bubble_bomb: { name: "Bomba Burbuja", description: "Flota suavemente con el viento y empuja con enorme onda." },
    shotgun: { name: "Escopeta Doble", description: "¡2 disparos al instante por turno! Ideal para empujar al agua." },
    minigun: { name: "Minigun de Latón", description: "¡Ráfaga rápida de 6 balas que atraviesa cobertura y rivales!" },
    homing_drone: { name: "Dron Buscador", description: "Se eleva y persigue automáticamente al enemigo más cercano." },
    dynamite: { name: "Dinamita", description: "¡Déjala a tus pies y corre 5 segundos! Explosión gigantesca." },
    airstrike: { name: "Ataque Biplano", description: "Lanza 5 bombas en línea desde el cielo sobre la zona apuntada." },
    dive_bomb: { name: "Bomba en Picado", description: "¡Una sola bomba superpesada en caída vertical desde el cielo!" },
    power_bat: { name: "Bate de Vapor", description: "¡Golpe cuerpo a cuerpo que manda enemigos volando al mar!" },
    fire_bomb: { name: "Frasco Ígneo", description: "Estalla en 8 brasas ardientes que queman laderas y bordes." }
  },
  fr: {
    bazooka: { name: "Bazooka Laiton", description: "Roquette classique sensible au vent avec fort recul et cratère." },
    rail_rocket: { name: "Roquette Planante", description: "Trajectoire tendue et peu sensible au vent à longue portée." },
    drill_rocket: { name: "Roquette Foreuse", description: "Creuse un tunnel de 150 px dans la roche avant d’exploser !" },
    grenade: { name: "Grenade", description: "Rebondit sur les parois, ignore le vent. Mèche réglable 1–5 s." },
    cluster: { name: "Bombe à Grappe", description: "Se fragmente en 5 mini-bombes pour couvrir une large zone." },
    banana_bomb: { name: "Bombe Banane", description: "Éclate en 5 mini-bananes ultra-rebondissantes et dévastatrices !" },
    holy_grenade: { name: "Sainte Grenade", description: "Alléluia ! Le plus grand rayon d’explosion de tout l’arsenal." },
    bubble_bomb: { name: "Bombe Bulle", description: "Flotte au gré du vent et libère une énorme onde de choc !" },
    shotgun: { name: "Fusil Double", description: "2 tirs instantanés par tour ! Parfait pour pousser à l’eau." },
    minigun: { name: "Minigun Laiton", description: "Rafale de 6 balles rapides pour cribler les cibles !" },
    homing_drone: { name: "Drone Chercheur", description: "S’élève puis verrouille automatiquement l’ennemi le plus proche." },
    dynamite: { name: "Dynamite", description: "Posez-la et fuyez pendant 5 secondes ! Souffle colossal." },
    airstrike: { name: "Raid Biplan", description: "Largage aérien de 5 bombes sifflantes en tapis sur la zone." },
    dive_bomb: { name: "Bombe en Piqué", description: "Une bombe surpuissante larguée à la verticale du ciel !" },
    power_bat: { name: "Batte Vapeur", description: "Coup de mêlée surpuissant qui projette les rivaux dans la mer !" },
    fire_bomb: { name: "Fiole Ardente", description: "Éclate en 8 braises brûlantes qui rongent le terrain." }
  },
  "pt-BR": {
    bazooka: { name: "Bazuca de Latão", description: "Foguete clássico afetado pelo vento com forte impacto e cratera." },
    rail_rocket: { name: "Foguete Planador", description: "Arco raso e pouco vento para acertos a longa distância." },
    drill_rocket: { name: "Foguete Broca", description: "Perfura um túnel de 150 px na rocha antes de detonar!" },
    grenade: { name: "Granada", description: "Quica nas paredes, ignora o vento. Pavio ajustável de 1 a 5 s." },
    cluster: { name: "Bomba de Fragmento", description: "Divide-se em 5 minibombas ao detonar, cobrindo grande área." },
    banana_bomb: { name: "Bomba Banana", description: "Explode em 5 mini-bananas saltitantes de alto poder!" },
    holy_grenade: { name: "Granada Sagrada", description: "Aleluia! O maior raio de explosão de todo o arsenal." },
    bubble_bomb: { name: "Bomba Bolha", description: "Flutua no vento e explode numa onda de choque gigante!" },
    shotgun: { name: "Espingarda Dupla", description: "2 tiros imediatos por turno! Ótima para jogar rivais no mar." },
    minigun: { name: "Minigun de Latão", description: "Rajada rápida de 6 disparos seguidos com cápsulas voando!" },
    homing_drone: { name: "Drone Teleguiado", description: "Sobe e persegue automaticamente o inimigo mais próximo." },
    dynamite: { name: "Dinamite", description: "Solte aos seus pés e corra por 5 segundos! Explosão colossal." },
    airstrike: { name: "Ataque Biplano", description: "Chama 5 bombas assobiantes em linha vindas do céu." },
    dive_bomb: { name: "Bomba Pesada", description: "Larga uma única bomba superpesada na vertical!" },
    power_bat: { name: "Taco a Vapor", description: "Golpe corpo a corpo que lança rivais direto para a água!" },
    fire_bomb: { name: "Frasco de Brasa", description: "Estilhaça em 8 brasas ardentes que queimam encostas." }
  }
};

export function buildWeaponSummaries(language: SupportedLanguage): CraterWeaponSummary[] {
  const localized = weaponCopy[language] ?? weaponCopy.de;

  return CRATER_WEAPON_SPECS.map((spec) => ({
    id: spec.id,
    displayName: localized[spec.id].name,
    description: localized[spec.id].description,
    fireMode: spec.fireMode,
    iconPath: spec.iconPath,
    accentColor: spec.accentColor,
    supportsFuse: spec.supportsFuse,
    maxCharges: spec.infinite ? null : spec.defaultAmmo
  }));
}

export function createInitialAmmo(): Record<CraterWeaponId, number> {
  return Object.fromEntries(
    CRATER_WEAPON_SPECS.map((spec) => [spec.id, spec.defaultAmmo])
  ) as Record<CraterWeaponId, number>;
}
