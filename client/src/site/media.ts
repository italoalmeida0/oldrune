import type { SupportedLang } from '../i18n/index.js';

export interface GalleryScreenshot {
  id: string;
  src: string;
  title: string;
  region: string;
  caption: string;
  featured?: boolean;
}

interface LocalizedShotText {
  title: string;
  region: string;
  caption: string;
}

interface GalleryScreenshotRecord {
  id: string;
  src: string;
  featured?: boolean;
  i18n: Record<SupportedLang, LocalizedShotText>;
}

export const GAMEPLAY_VIDEO_SRC = '/media/gameplay-showcase.mp4';
export const HERO_POSTER_SRC = '/media/hero-lumbridge.jpg';

const GALLERY_RECORDS: readonly GalleryScreenshotRecord[] = [
  {
    id: 'hero-lumbridge',
    src: '/media/hero-lumbridge.jpg',
    featured: true,
    i18n: {
      en: {
        title: 'Lumbridge Castle & River Lum Valley',
        region: 'Misthalin',
        caption:
          'Elevated +3.4m castle keep, weathered stone gatehouse arch, rooftop bank & cannons, winding River Lum, and sunlit 115m Al Kharid horizon.',
      },
      'pt-BR': {
        title: 'Castelo de Lumbridge e Vale do Rio Lum',
        region: 'Misthalin',
        caption:
          'Torre elevada de +3,4m, portal de pedra, banco no terraço com canhões, Rio Lum sinuoso e horizonte ensolarado até Al Kharid.',
      },
      es: {
        title: 'Castillo de Lumbridge y Valle del Río Lum',
        region: 'Misthalin',
        caption:
          'Torreón elevado de +3,4m, arco de piedra, banco en la azotea con cañones, sinuoso Río Lum y horizonte soleado hacia Al Kharid.',
      },
    },
  },
  {
    id: 'varrock-palace',
    src: '/media/varrock-palace.jpg',
    i18n: {
      en: {
        title: 'Varrock Palace & Upper Battlements',
        region: 'Misthalin',
        caption:
          'Multi-story P0–P2 palace courtyards, Captain Rovin’s tower room, rooftop combat training dummies, and the walled Grand Exchange plateau.',
      },
      'pt-BR': {
        title: 'Palácio de Varrock e Muralhas Superiores',
        region: 'Misthalin',
        caption:
          'Pátios multinível P0–P2, torre de Captain Rovin, bonecos de treino no telhado e o platô murado do Grand Exchange.',
      },
      es: {
        title: 'Palacio de Varrock y Almenas Superiores',
        region: 'Misthalin',
        caption:
          'Patios multinivel P0–P2, torre de Captain Rovin, muñecos de entrenamiento en la azotea y la meseta amurallada del Grand Exchange.',
      },
    },
  },
  {
    id: 'mage-arena',
    src: '/media/mage-arena.jpg',
    i18n: {
      en: {
        title: 'Wilderness Mage Arena Volcanic Mesa',
        region: 'Deep Wilderness',
        caption:
          'Volcanic +5.2m mesa surrounded by a glowing molten lava moat, charred Mage Bank roof, and hidden subterranean Three Gods chamber below.',
      },
      'pt-BR': {
        title: 'Mesa Vulcânica da Mage Arena',
        region: 'Wilderness Profunda',
        caption:
          'Platô vulcânico de +5,2m cercado por fosso de lava incandescente, Mage Bank e câmara subterrânea secreta dos Três Deuses.',
      },
      es: {
        title: 'Meseta Volcánica de Mage Arena',
        region: 'Wilderness Profunda',
        caption:
          'Meseta volcánica de +5,2m rodeada por foso de lava ardiente, Mage Bank y cámara subterránea oculta de los Tres Dioses.',
      },
    },
  },
  {
    id: 'karamja-volcano',
    src: '/media/karamja-volcano.jpg',
    i18n: {
      en: {
        title: 'Karamja Volcano & Crandor Horizon',
        region: 'Southern Seas',
        caption:
          'Towering +8.8m volcanic caldera pouring magma channels toward the coast, with Crandor Island visible across the open sea.',
      },
      'pt-BR': {
        title: 'Vulcão de Karamja e Horizonte de Crandor',
        region: 'Mares do Sul',
        caption:
          'Caldeira vulcânica de +8,8m derramando rios de magma em direção à costa, com Crandor Island visível no horizonte.',
      },
      es: {
        title: 'Volcán de Karamja y Horizonte de Crandor',
        region: 'Mares del Sur',
        caption:
          'Imponente caldera volcánica de +8,8m vertiendo canales de magma hacia la costa, con Crandor Island visible sobre el mar.',
      },
    },
  },
  {
    id: 'wizards-tower',
    src: '/media/wizards-tower.jpg',
    i18n: {
      en: {
        title: 'Wizards’ Tower Top Floor & Caged Lesser Demon',
        region: 'Draynor Coast',
        caption:
          'Ascend to Plane 2 overlooking the island causeway to visit Wizard Mizgog’s arcane study and the animated Lesser Demon behind iron bars.',
      },
      'pt-BR': {
        title: 'Topo da Wizards’ Tower e Lesser Demon',
        region: 'Costa de Draynor',
        caption:
          'Suba até o Andar 2 acima da ponte costeira para visitar o estudo de Wizard Mizgog e o Lesser Demon enjaulado.',
      },
      es: {
        title: 'Último Piso de Wizards’ Tower y Lesser Demon',
        region: 'Costa de Draynor',
        caption:
          'Sube al Piso 2 sobre la calzada isleña para visitar el estudio de Wizard Mizgog y al Lesser Demon tras las rejas.',
      },
    },
  },
  {
    id: 'dwarven-mine',
    src: '/media/dwarven-mine.jpg',
    i18n: {
      en: {
        title: 'Sculpted Underground Realms — Dwarven Mine',
        region: '36 Dungeons',
        caption:
          'Organic sculpted cavern walls, flickering lantern tunnels, minecart tracks, and rich ore veins across 36 interconnected subterranean realms.',
      },
      'pt-BR': {
        title: 'Subterrâneos Esculpidos — Dwarven Mine',
        region: '36 Masmorras',
        caption:
          'Paredes de cavernas orgânicas, túneis iluminados por lanternas, trilhos de vagonetas e veios de minério em 36 reinos subterrâneos.',
      },
      es: {
        title: 'Subterráneos Esculpidos — Dwarven Mine',
        region: '36 Mazmorras',
        caption:
          'Paredes cavernosas orgánicas, túneles con faroles, vías mineras y vetas de mineral en 36 reinos subterráneos interconectados.',
      },
    },
  },
  {
    id: 'dark-fortresses',
    src: '/media/dark-fortresses.jpg',
    i18n: {
      en: {
        title: 'Wilderness & Asgarnia Dark Fortresses',
        region: 'Fortress Keeps',
        caption:
          'Weathered charcoal-stone battlements, fortified drawbridge moats, rooftop cannons, and dramatic 3D elevation across every keep.',
      },
      'pt-BR': {
        title: 'Fortalezas Sombrias de Wilderness e Asgarnia',
        region: 'Fortalezas',
        caption:
          'Muralhas de pedra escura, fossos com pontes levadiças, canhões no terraço e relevo 3D dramático em cada fortaleza.',
      },
      es: {
        title: 'Fortalezas Oscuras de Wilderness y Asgarnia',
        region: 'Fortalezas',
        caption:
          'Almenas de piedra carbón, fosos con puentes levadizos, cañones en la azotea y dramática elevación 3D en cada bastión.',
      },
    },
  },
] as const;

export function getGalleryScreenshots(lang: SupportedLang): GalleryScreenshot[] {
  return GALLERY_RECORDS.map((r) => {
    const loc = r.i18n[lang] ?? r.i18n.en;
    return {
      id: r.id,
      src: r.src,
      featured: r.featured,
      title: loc.title,
      region: loc.region,
      caption: loc.caption,
    };
  });
}

export const GALLERY_SCREENSHOTS: readonly GalleryScreenshot[] = getGalleryScreenshots('en');
