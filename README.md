# Chaos-Kommando

Turn-based 2D artillery game for Open Party Lab with bouncy Soft-Body Marshmallows (plus selectable steampunk critters), 16 weapons, grappling hooks, parachute supply crates, proximity mines, physical gravestones, and pixel-destructible island arenas.

![In-game screenshot](docs/screenshots/host.png)

## Features

- **Characters:** Volumetric soft-body Marshmallows (`marshmallows` default, 6 flavors with dynamic campfire toasting, confetti/angel farewell death sequence, headband physics, and weapon-drawn poses) plus selectable steampunk critters (`critters`).
- **Arenas:** Three deterministic pixel-destructible island biomes (`emerald_isles`, `amber_canyon`, `frost_fjord`) with parallax skies, water, and wind-swaying destructible surface props.
- **Arsenal (16 Weapons + Grappling Hook):** Brass Bazooka, Glide Rocket, Drill Rocket, Frag Grenade, Cluster Bomb, Banana Bomb, Holy Grenade, Bubble Bomb, Double Shotgun, Brass Minigun, Seeker Drone, Dynamite, Biplane Strike, Bunker Buster, Steam Bat, Ember Bottle, plus 620px pendulum Grappling Hook (`chaos_kommando_controls` phone layout).
- **Localization:** Full 5-language support (`de`, `en`, `es`, `fr`, `pt-BR`).

## Run Through Open Party Lab

This repo is not a standalone app. Run it through the Open Party Lab platform:

```text
Open-Party-Lab/
  local-games/
    chaos-kommando/
```

From the platform root:

```bash
npm install
npm run games:sync-local
npm run dev:all
```

## Package Entrypoints

- `@open-party-lab/game-chaos-kommando/manifest`
- `@open-party-lab/game-chaos-kommando/protocol`
- `@open-party-lab/game-chaos-kommando/server`
- `@open-party-lab/game-chaos-kommando/host`
- `@open-party-lab/game-chaos-kommando/controller`

## Development Checks

```bash
npm install
npm run typecheck
npm run test
npm run build
npm run pack:dry-run
```

## License

Code is licensed under the Apache License 2.0. See [LICENSE](LICENSE).
