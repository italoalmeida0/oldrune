export interface GalleryScreenshot {
  id: string;
  src: string;
  title: string;
  region: string;
  caption: string;
  featured?: boolean;
}

export const GAMEPLAY_VIDEO_SRC = '/media/gameplay-showcase.mp4';
export const HERO_POSTER_SRC = '/media/hero-lumbridge.jpg';

export const GALLERY_SCREENSHOTS: readonly GalleryScreenshot[] = [
  {
    id: 'hero-lumbridge',
    src: '/media/hero-lumbridge.jpg',
    title: 'Lumbridge Castle & River Lum Valley',
    region: 'Misthalin',
    caption:
      'Elevated +3.4m castle keep, weathered stone gatehouse arch, rooftop bank & cannons, winding River Lum, and sunlit 115m Al Kharid horizon.',
    featured: true,
  },
  {
    id: 'varrock-palace',
    src: '/media/varrock-palace.jpg',
    title: 'Varrock Palace & Upper Battlements',
    region: 'Misthalin',
    caption:
      'Multi-story P0–P2 palace courtyards, Captain Rovin’s tower room, rooftop combat training dummies, and the walled Grand Exchange plateau.',
  },
  {
    id: 'mage-arena',
    src: '/media/mage-arena.jpg',
    title: 'Wilderness Mage Arena Volcanic Mesa',
    region: 'Deep Wilderness',
    caption:
      'Volcanic +5.2m mesa surrounded by a glowing molten lava moat, charred Mage Bank roof, and hidden subterranean Three Gods chamber below.',
  },
  {
    id: 'karamja-volcano',
    src: '/media/karamja-volcano.jpg',
    title: 'Karamja Volcano & Crandor Horizon',
    region: 'Southern Seas',
    caption:
      'Towering +8.8m volcanic caldera pouring magma channels toward the coast, with Crandor Island visible across the open sea.',
  },
  {
    id: 'wizards-tower',
    src: '/media/wizards-tower.jpg',
    title: 'Wizards’ Tower Top Floor & Caged Lesser Demon',
    region: 'Draynor Coast',
    caption:
      'Ascend to Plane 2 overlooking the island causeway to visit Wizard Mizgog’s arcane study and the animated Lesser Demon behind iron bars.',
  },
  {
    id: 'dwarven-mine',
    src: '/media/dwarven-mine.jpg',
    title: 'Sculpted Underground Realms — Dwarven Mine',
    region: '36 Dungeons & Caves',
    caption:
      'Organic sculpted cavern walls, flickering lantern tunnels, minecart tracks, and rich ore veins across 36 interconnected subterranean realms.',
  },
  {
    id: 'dark-fortresses',
    src: '/media/dark-fortresses.jpg',
    title: 'Wilderness & Asgarnia Dark Fortresses',
    region: 'Fortress Keeps',
    caption:
      'Weathered charcoal-stone battlements, fortified drawbridge moats, rooftop cannons, and dramatic 3D elevation across every keep.',
  },
] as const;
