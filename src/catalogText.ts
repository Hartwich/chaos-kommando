import type { LocalizedGameTextMap } from "@open-party-lab/game-core";

export const craterBrigadeText = {
  de: {
    displayName: "Chaos-Kommando",
    description:
      "Marshmallow-Runden-Artillerie im Worms-Stil: federnde Soft-Body-Marshmallows (plus wählbare Steampunk-Tiere), 16 Waffen, Enterhaken, Kisten, Minen, Grabsteine und zerstörbare Inseln.",
    visual: {
      eyebrow: "Artillerie"
    },
    lobbySetup: {
      title: "Schlachtfeld-Einstellungen",
      description: "Wähle Insel-Biom, Truppgröße, Zugzeit und steigendes Wasser.",
      fields: {
        arena: {
          label: "Insel-Biom",
          description: "Jedes Biom formt eigene Klippen, Brücken, Höhlen und Atmosphäre.",
          options: {
            random: { label: "Zufälliges Biom", description: "Überraschung bei jeder Runde." },
            emerald_isles: { label: "Smaragd-Inseln", description: "Sonnige Grasklippen und türkises Meer." },
            amber_canyon: { label: "Bernstein-Schlucht", description: "Goldene Tafelberge und tiefe Brücken." },
            frost_fjord: { label: "Frost-Fjord", description: "Polarlichter, Eisspitzen und arktische See." }
          }
        },
        characterStyle: {
          label: "Figuren-Stil",
          description: "Soft-Body-Marshmallows (rösten bei Schaden!) oder Steampunk-Tiere.",
          options: {
            marshmallows: { label: "Marshmallows", description: "Weiche, federnde Marshmallows mit dynamischer Röstung." },
            critters: { label: "Steampunk-Tiere", description: "Fuchs, Bär, Frosch, Waschbär, Eule & Dachs." }
          }
        },
        squadSize: {
          label: "Brigade-Größe",
          description: "Kämpfer pro Spieler."
        },
        turnSeconds: {
          label: "Zugzeit (Sek.)",
          description: "Zeit pro Zug zum Bewegen, Schwingen und Feuern."
        },
        suddenDeath: {
          label: "Steigende Flut",
          description: "Ab Zug 12 steigt das Wasser jede Runde an."
        }
      }
    },
    playerSetup: {
      title: "Wähle deine Brigade",
      description: "Jede Sorte bringt eigene Silhouette, Kopfbedeckung und Animationen mit.",
      options: {
        fox: { name: "Vanille-Kommando", title: "Flink & listig", archetype: "Späher", description: "Flatterndes Stirnband, Messingbrille und weicher Feder-Schritt." },
        bear: { name: "Schoko-Kanonier", title: "Standhaft", archetype: "Schwer", description: "Schoko-Glasur-Guss, wuchtige Statur und stabiler Tritt." },
        frog: { name: "Erdbeer-Springer", title: "Federleicht", archetype: "Akrobat", description: "Rosa Swirl, Blatt-Barett und besonders elastische Sprünge." },
        raccoon: { name: "Karamell-Bastler", title: "Sprengkopf", archetype: "Pionier", description: "Goldgeröstet mit Schweißerbrille und Werkzeuggurt." },
        owl: { name: "Minz-Schütze", title: "Scharfblick", archetype: "Scharfschütze", description: "Kühles Minz-Design mit Ziel-Monokel und Kakao-Schal." },
        badger: { name: "Blaubeer-Mineur", title: "Tunnelgräber", archetype: "Mineur", description: "Grubenlampe am Helm und kompakte Spreng-Statur." }
      }
    }
  },
  en: {
    displayName: "Chaos Squad",
    description:
      "Turn-based Worms-style artillery with bouncy soft-body marshmallows (plus selectable steampunk critters), 16 weapons, grappling hooks, crates, mines, gravestones, and destructible islands.",
    visual: {
      eyebrow: "Artillery"
    },
    lobbySetup: {
      title: "Battlefield Settings",
      description: "Choose island biome, squad size, turn timer, and rising tide.",
      fields: {
        arena: {
          label: "Island Biome",
          description: "Each biome carves distinct cliffs, arches, caves, and mood.",
          options: {
            random: { label: "Random Biome", description: "A fresh island biome every match." },
            emerald_isles: { label: "Emerald Isles", description: "Sunlit grassy cliffs and turquoise sea." },
            amber_canyon: { label: "Amber Canyon", description: "Golden sunset mesas and canyon bridges." },
            frost_fjord: { label: "Frost Fjord", description: "Aurora night sky, snowy peaks, arctic sea." }
          }
        },
        characterStyle: {
          label: "Character Style",
          description: "Soft-body marshmallows (toast as HP drops!) or steampunk critters.",
          options: {
            marshmallows: { label: "Marshmallows", description: "Squishy volumetric marshmallows with dynamic toasting." },
            critters: { label: "Steampunk Critters", description: "Fox, Bear, Frog, Raccoon, Owl & Badger." }
          }
        },
        squadSize: {
          label: "Squad Size",
          description: "Critters per player."
        },
        turnSeconds: {
          label: "Turn Time (sec)",
          description: "Seconds per turn to walk, swing, and fire."
        },
        suddenDeath: {
          label: "Rising Tide",
          description: "Water rises every turn starting from turn 12."
        }
      }
    },
    playerSetup: {
      title: "Choose Your Brigade",
      description: "Each flavor brings its own silhouette, gear, and bouncy soft-body flair.",
      options: {
        fox: { name: "Vanilla Commando", title: "Swift & sly", archetype: "Scout", description: "Flowing headband, brass goggles, and springy stride." },
        bear: { name: "S'more Gunner", title: "Steadfast", archetype: "Heavy", description: "Glossy chocolate-dipped top and mighty stance." },
        frog: { name: "Berry Hopper", title: "Springy", archetype: "Acrobat", description: "Pink swirl, berry-leaf beret, and snappy leaps." },
        raccoon: { name: "Caramel Sapper", title: "Tinkerer", archetype: "Engineer", description: "Toasted caramel coat with brass welding goggles." },
        owl: { name: "Mint Marksman", title: "Keen eye", archetype: "Sniper", description: "Cool mint look with brass monocle and cocoa scarf." },
        badger: { name: "Blueberry Blaster", title: "Tunneler", archetype: "Demolition", description: "Glowing miner lamp helmet and sturdy frame." }
      }
    }
  },
  es: {
    displayName: "Escuadrón del Caos",
    description:
      "Artillería táctica 2D estilo Worms con malvaviscos elásticos (o animales steampunk), 16 armas, gancho, cajas, minas, lápidas e islas destructibles.",
    visual: {
      eyebrow: "Artillería"
    },
    lobbySetup: {
      title: "Ajustes del Campo",
      description: "Elige el bioma, tamaño de escuadrón, tiempo de turno y marea creciente.",
      fields: {
        arena: {
          label: "Bioma de Isla",
          description: "Cada bioma genera acantilados, arcos y atmósfera propios.",
          options: {
            random: { label: "Bioma Aleatorio", description: "Sorpresa en cada partida." },
            emerald_isles: { label: "Islas Esmeralda", description: "Acantilados soleados y mar turquesa." },
            amber_canyon: { label: "Cañón Ámbar", description: "Mesetas doradas y puentes de roca." },
            frost_fjord: { label: "Fiordo Helado", description: "Auroras boreales, picos nevados y mar ártico." }
          }
        },
        characterStyle: {
          label: "Estilo de Figuras",
          description: "Malvaviscos elásticos (¡se tuestan al recibir daño!) o animales.",
          options: {
            marshmallows: { label: "Malvaviscos", description: "Malvaviscos blanditos con física de rebote y tostado." },
            critters: { label: "Animales Steampunk", description: "Zorro, Oso, Rana, Mapache, Búho y Tejón." }
          }
        },
        squadSize: {
          label: "Tamaño de Brigada",
          description: "Combatientes por jugador."
        },
        turnSeconds: {
          label: "Tiempo de Turno (s)",
          description: "Segundos por turno para moverse y disparar."
        },
        suddenDeath: {
          label: "Marea Creciente",
          description: "Desde el turno 12 el agua sube cada turno."
        }
      }
    },
    playerSetup: {
      title: "Elige tu Brigada",
      description: "Cada sabor tiene su propia silueta, equipo y animaciones elásticas.",
      options: {
        fox: { name: "Comando Vainilla", title: "Veloz", archetype: "Explorador", description: "Cinta al viento, gafas de latón y paso ágil." },
        bear: { name: "Artillero Choco", title: "Firme", archetype: "Pesado", description: "Baño de chocolate fundido y porte imponente." },
        frog: { name: "Saltador Fresa", title: "Ágil", archetype: "Acróbata", description: "Boina de hoja verde y saltos elásticos." },
        raccoon: { name: "Zapador Caramelo", title: "Ingenioso", archetype: "Ingeniero", description: "Dorado al fuego con gafas de soldador." },
        owl: { name: "Tirador Menta", title: "Preciso", archetype: "Francotirador", description: "Monóculo de mira y bufanda de cacao." },
        badger: { name: "Minero Arándano", title: "Minero", archetype: "Demolición", description: "Casco con lámpara encendida y figura robusta." }
      }
    }
  },
  fr: {
    displayName: "Escouade du chaos",
    description:
      "Artillerie tactique 2D façon Worms avec chamallows moelleux (ou animaux steampunk), 16 armes, grappin, caisses, mines, stèles et îles destructibles.",
    visual: {
      eyebrow: "Artillerie"
    },
    lobbySetup: {
      title: "Paramètres du Terrain",
      description: "Choisis le biome, la taille d’escouade, la durée du tour et la marée.",
      fields: {
        arena: {
          label: "Biome de l’Île",
          description: "Chaque biome sculpte ses propres falaises, arches et ambiance.",
          options: {
            random: { label: "Biome Aléatoire", description: "Une surprise à chaque manche." },
            emerald_isles: { label: "Îles Émeraude", description: "Falaises verdoyantes et mer turquoise." },
            amber_canyon: { label: "Canyon Ambre", description: "Plateaux dorés au couchant et ponts." },
            frost_fjord: { label: "Fjord Polaire", description: "Aurores boréales, pics enneigés et mer glacée." }
          }
        },
        characterStyle: {
          label: "Style des Figures",
          description: "Chamallows rebondissants (qui grillent en perdant des PV !) ou animaux.",
          options: {
            marshmallows: { label: "Chamallows", description: "Chamallows moelleux à physique élastique et rôtissage." },
            critters: { label: "Animaux Steampunk", description: "Renard, Ours, Grenouille, Raton, Hibou et Blaireau." }
          }
        },
        squadSize: {
          label: "Taille de Brigade",
          description: "Combattants par joueur."
        },
        turnSeconds: {
          label: "Durée du Tour (s)",
          description: "Secondes par tour pour bouger et tirer."
        },
        suddenDeath: {
          label: "Marée Montante",
          description: "À partir du tour 12, l’eau monte à chaque tour."
        }
      }
    },
    playerSetup: {
      title: "Choisis ta Brigade",
      description: "Chaque parfum dispose de sa propre silhouette, tenue et animation.",
      options: {
        fox: { name: "Commando Vanille", title: "Vif et rusé", archetype: "Éclaireur", description: "Bandeau au vent, lunettes en laiton et pas souple." },
        bear: { name: "Artilleur Choco", title: "Inébranlable", archetype: "Lourd", description: "Nappage chocolat fondant et carrure solide." },
        frog: { name: "Bondisseur Fraise", title: "Aérien", archetype: "Acrobate", description: "Béret feuille verte et bonds énergiques." },
        raccoon: { name: "Sapeur Caramel", title: "Bricoleur", archetype: "Ingénieur", description: "Doré au caramel avec lunettes de soudeur." },
        owl: { name: "Tireur Menthe", title: "Œil vif", archetype: "Sniper", description: "Monocle de visée et écharpe cacao." },
        badger: { name: "Mineur Myrtille", title: "Mineur", archetype: "Démolition", description: "Lampe frontale brillante et stature robuste." }
      }
    }
  },
  "pt-BR": {
    displayName: "Esquadrão do Caos",
    description:
      "Artilharia tática 2D estilo Worms com marshmallows fofinhos (ou bichos steampunk), 16 armas, gancho, caixas, minas, lápides e ilhas destrutíveis.",
    visual: {
      eyebrow: "Artilharia"
    },
    lobbySetup: {
      title: "Ajustes do Campo",
      description: "Escolha o bioma, tamanho do esquadrão, tempo de turno e maré alta.",
      fields: {
        arena: {
          label: "Bioma da Ilha",
          description: "Cada bioma cria falésias, arcos e clima distintos.",
          options: {
            random: { label: "Bioma Aleatório", description: "Uma surpresa a cada rodada." },
            emerald_isles: { label: "Ilhas Esmeralda", description: "Penhascos verdes e mar turquesa." },
            amber_canyon: { label: "Cânion Âmbar", description: "Platôs dourados e pontes de pedra." },
            frost_fjord: { label: "Fiorde Gelado", description: "Auroras boreais, picos nevados e mar ártico." }
          }
        },
        characterStyle: {
          label: "Estilo das Figuras",
          description: "Marshmallows elásticos (tostam ao levar dano!) ou bichos steampunk.",
          options: {
            marshmallows: { label: "Marshmallows", description: "Marshmallows fofinhos com física de gelatina e tostado." },
            critters: { label: "Bichos Steampunk", description: "Raposa, Urso, Sapo, Guaxinim, Coruja e Texugo." }
          }
        },
        squadSize: {
          label: "Tamanho da Brigada",
          description: "Lutadores por jogador."
        },
        turnSeconds: {
          label: "Tempo de Turno (s)",
          description: "Segundos por turno para mover e atirar."
        },
        suddenDeath: {
          label: "Maré Crescente",
          description: "A partir do turno 12 a água sobe a cada turno."
        }
      }
    },
    playerSetup: {
      title: "Escolha sua Brigada",
      description: "Cada sabor traz silhueta, equipamento e animações elásticas únicas.",
      options: {
        fox: { name: "Comando Baunilha", title: "Ágil e astuto", archetype: "Batedor", description: "Faixa esvoaçante, óculos de latão e passo leve." },
        bear: { name: "Artilheiro Choco", title: "Firme", archetype: "Pesado", description: "Cobertura de chocolate derretido e postura forte." },
        frog: { name: "Saltador Morango", title: "Elástico", archetype: "Acrobata", description: "Boina de folha verde e saltos dinâmicos." },
        raccoon: { name: "Sapador Caramelo", title: "Inventor", archetype: "Engenheiro", description: "Tostado de caramelo com óculos de soldador." },
        owl: { name: "Atirador Menta", title: "Olho aguçado", archetype: "Sniper", description: "Monóculo de mira e cachecol de cacau." },
        badger: { name: "Mineiro Mirtilo", title: "Escavador", archetype: "Demolição", description: "Capacete com lanterna acesa e porte robusto." }
      }
    }
  }
} satisfies LocalizedGameTextMap;
