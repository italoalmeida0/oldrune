/**
 * Procedural Zone Ambience Layer ("Area Sounds") for Open OldRune (All 8 Kingdoms).
 * Generates coastal Tutorial Island surf & seabirds, Lumbridge meadow breeze & birds,
 * whispering woods canopy, flowing River Lum, rushing waterfall, crackling forge/campfires,
 * Al Kharid / Kharidian desert sand wind, eerie Draynor / Morytania / Wilderness gothic wind & owl,
 * Varrock / Falador / Kandarin / Grand Exchange plaza murmur & chimes, Barbarian hillside wind,
 * Lumbridge Chapel hall air, misty swamp bogs, howling arctic Snowlands wind ('snow'),
 * and lush tropical Karamja / Ape Atoll / Tirannwn rainforest birds & cicadas ('jungle').
 * Connects to its own dedicated ambienceMasterGain so Music, SFX, and Ambience volumes are
 * 100% independent — matching the classic retro 2007 fantasy Audio Settings panel!
 */

import {
  clamp,
  createVoiceOutput,
  getPinkNoiseBuffer,
  getWhiteNoiseBuffer,
  noteToFreq,
  playCelestaNote,
  playChimeNote,
} from './synthUtils';

export type AmbiencePreset =
  | 'none'
  | 'tutorial_island'
  | 'courtyard'
  | 'woods'
  | 'river'
  | 'market'
  | 'fire'
  | 'swamp'
  | 'desert'
  | 'haunted'
  | 'city'
  | 'chapel'
  | 'barbarian'
  | 'waterfall'
  | 'snow'
  | 'jungle'
  | 'cave'
  | 'volcano'
  | 'pasture'
  | 'tavern'
  | 'fairy';

const INDOOR_PRESETS: ReadonlySet<AmbiencePreset> = new Set<AmbiencePreset>([
  'chapel',
  'tavern',
  'cave',
  'volcano',
]);

interface RunningBed {
  readonly preset: Exclude<AmbiencePreset, 'none'>;
  readonly gainNode: GainNode;
  readonly sources: AudioScheduledSourceNode[];
  readonly nodes: AudioNode[];
  cleanupTimer: ReturnType<typeof setTimeout> | null;
  stopped: boolean;
}

/**
 * Resolve any world zone ID or biome name across all 8 Kingdoms of Open OldRune
 * to its procedural ambience preset.
 */
export function resolveAmbienceForZone(zone: string): AmbiencePreset {
  const normalized = zone.trim().toLowerCase().replace(/[\s'-]+/g, '_');

  if (normalized === 'none' || normalized === 'silent') {
    return 'none';
  }
  if (normalized.includes('waterfall')) {
    return 'waterfall';
  }
  // Moonlit Zanaris Fairy Glade (check before Swamp/Cave!)
  if (normalized.includes('zanaris') || normalized.includes('fairy')) {
    return 'fairy';
  }
  // Arctic Snowlands & Frozen God Wars Fortress: God Wars Dungeon, Trollheim, Ice Mountain, Asgarnian Ice, Daemonheim
  if (
    normalized.includes('god_wars') ||
    normalized.includes('godwars') ||
    normalized.includes('graardor') ||
    normalized.includes('bandos') ||
    normalized.includes('snow') ||
    normalized.includes('frozen_waste') ||
    normalized.includes('daemonheim') ||
    normalized.includes('trollheim') ||
    normalized.includes('white_wolf') ||
    normalized.includes('ice_plateau') ||
    normalized.includes('ice_mountain') ||
    normalized.includes('asgarnian_ice') ||
    normalized.includes('fremennik') ||
    normalized.includes('rellekka') ||
    normalized.includes('waterbirth') ||
    normalized.includes('lunar_isle') ||
    normalized.includes('miscellania')
  ) {
    return 'snow';
  }
  // Volcanic / Molten Lava Zones: TzHaar Fight Cave, KBD Lair, Karamja Volcano Dungeon, Crandor, Lava Maze, Fire Altar
  if (
    normalized.includes('tzhaar') ||
    normalized.includes('fight_cave') ||
    normalized.includes('tztok') ||
    normalized === 'jad' ||
    normalized.includes('kbd') ||
    normalized.includes('king_black_dragon') ||
    normalized.includes('lava_maze') ||
    normalized.includes('lava_dragon') ||
    normalized.includes('red_dragon') ||
    normalized.includes('crandor') ||
    normalized.includes('karamja_dungeon') ||
    normalized.includes('fire_altar') ||
    normalized.includes('volcano')
  ) {
    return 'volcano';
  }
  // Barrows Crypt & Morytania Slayer Tower (check before generic cave/dungeon!)
  if (normalized.includes('barrows') || normalized.includes('slayer_tower')) {
    return 'haunted';
  }
  // Cozy Inns, Taverns & Pubs (check before City / Port Sarim / Karamja!)
  if (
    normalized.includes('tavern') ||
    normalized.includes('inn') ||
    normalized.includes('pub') ||
    normalized.includes('blue_moon') ||
    normalized.includes('rising_sun') ||
    normalized.includes('jolly_boar') ||
    normalized.includes('rusty_anchor') ||
    normalized.includes('sheared_ram') ||
    normalized.includes('dead_man')
  ) {
    return 'tavern';
  }
  // Subterranean Caves, Sewers, Mines & Dungeons (authentic dripping cave — NO woodland owls!)
  if (
    normalized === 'caverns_and_altar' ||
    normalized === 'cavern_tutorial' ||
    normalized.includes('tutorial_cavern') ||
    normalized.includes('dwarven_mine') ||
    normalized.includes('mining_guild') ||
    normalized.includes('stronghold_of_security') ||
    normalized === 'stronghold' ||
    normalized.includes('wizards_basement') ||
    normalized.includes('camdozaal') ||
    normalized.includes('lumbridge_cellar') ||
    normalized.includes('giant_mole') ||
    normalized.includes('mole_lair') ||
    normalized.includes('taverley_dungeon') ||
    normalized.includes('melzar') ||
    normalized.includes('rune_essence') ||
    normalized.includes('dungeon') ||
    normalized.includes('sewer') ||
    normalized.includes('cavern') ||
    normalized.includes('cave')
  ) {
    return 'cave';
  }
  // Lush Tropical Jungle & Elven/Gnome Rainforests: Karamja, Musa Point, Ape Atoll, Tirannwn
  if (
    normalized.includes('jungle') ||
    normalized.includes('karamja') ||
    normalized.includes('brimhaven') ||
    normalized.includes('musa_point') ||
    normalized.includes('tai_bwo') ||
    normalized.includes('shilo') ||
    normalized.includes('kharazi') ||
    normalized.includes('ape_atoll') ||
    normalized.includes('tirannwn') ||
    normalized.includes('isafdar') ||
    normalized.includes('gnome_stronghold') ||
    normalized.includes('tree_gnome') ||
    normalized.includes('feldip')
  ) {
    return 'jungle';
  }
  // Coastal Islands & Beaches
  if (
    normalized.includes('tutorial') ||
    normalized.includes('newbie') ||
    normalized.includes('beach') ||
    normalized.includes('coast') ||
    normalized.includes('port_sarim') ||
    normalized.includes('corsair') ||
    normalized.includes('catherby') ||
    normalized.includes('entrana') ||
    normalized.includes('mos_le_harmless') ||
    normalized.includes('void_knight') ||
    normalized.includes('mudskipper') ||
    normalized.includes('port_khazard')
  ) {
    return 'tutorial_island';
  }
  // Swamps (Lumbridge Swamp & Mort Myre Swamp — check before generic Morytania!)
  if (
    normalized === 'lumbridge_swamp' ||
    normalized.includes('mort_myre') ||
    normalized.includes('swamp') ||
    normalized.includes('marsh') ||
    normalized.includes('bog') ||
    normalized.includes('urhney')
  ) {
    return 'swamp';
  }
  // Chapel, Church, Monastery, Wizards' Tower & Runecrafting Altars
  if (
    normalized.includes('chapel') ||
    normalized.includes('church') ||
    normalized.includes('monastery') ||
    normalized.includes('abbey') ||
    normalized.includes('wizards_tower') ||
    normalized.includes('wizard_tower') ||
    normalized.includes('altar')
  ) {
    return 'chapel';
  }
  // Full Kharidian Desert (check before River Lum so River Elid gets desert gusts!)
  if (
    normalized === 'al_kharid' ||
    normalized.startsWith('al_kharid_') ||
    normalized.includes('al_kharid') ||
    normalized.includes('kharid') ||
    normalized.includes('desert') ||
    normalized.includes('oasis') ||
    normalized.includes('bazaar') ||
    normalized.includes('shantay') ||
    normalized.includes('duel_arena') ||
    normalized.includes('pollnivneach') ||
    normalized.includes('agility_pyramid') ||
    normalized.includes('nardah') ||
    normalized.includes('sophanem') ||
    normalized.includes('menaphos') ||
    normalized.includes('river_elid') ||
    normalized.includes('citharede') ||
    normalized.includes('mage_training')
  ) {
    return 'desert';
  }
  // Pastoral Farmlands, Meadows, Mill Lane Mill & Rimmington Countryside
  if (
    normalized.includes('pasture') ||
    normalized.includes('lumbridge_mill') ||
    normalized.includes('lumbridge_road') ||
    normalized.includes('falador_farm') ||
    normalized.includes('rimmington') ||
    normalized.includes('crafting_guild') ||
    normalized.includes('windmill') ||
    normalized.includes('farm') ||
    normalized.includes('cow') ||
    normalized.includes('sheep') ||
    normalized.includes('wheat') ||
    normalized.includes('cabbage')
  ) {
    return 'pasture';
  }
  if (
    normalized === 'draynor_village' ||
    normalized.includes('woods') ||
    normalized.includes('forest') ||
    normalized.includes('grove') ||
    normalized.includes('willow') ||
    normalized.includes('lumber_yard') ||
    normalized.includes('taverley')
  ) {
    return 'woods';
  }
  // Haunted: Draynor Manor, Crypt, Graveyard, Morytania & Deep Wilderness
  if (
    normalized === 'draynor' ||
    normalized.startsWith('draynor_') ||
    normalized.includes('draynor') ||
    normalized.includes('manor') ||
    normalized.includes('graveyard') ||
    normalized.includes('haunted') ||
    normalized.includes('crypt') ||
    normalized.includes('morytania') ||
    normalized.includes('canifis') ||
    normalized.includes('phasmatys') ||
    normalized.includes('ectofuntus') ||
    normalized.includes('barrows') ||
    normalized.includes('darkmeyer') ||
    normalized.includes('meiyerditch') ||
    normalized.includes('slayer_tower') ||
    normalized.includes('paterdomus') ||
    normalized.includes('wilderness') ||
    normalized.includes('wildy') ||
    normalized.includes('chaos_temple') ||
    normalized.includes('bone_yard') ||
    normalized.includes('boneyard') ||
    normalized.includes('forgotten_cemetery') ||
    normalized.includes('demonic_ruins') ||
    normalized.includes('deserted_keep') ||
    normalized.includes('dark_warrior') ||
    normalized.includes('rogues_castle') ||
    normalized.includes('mage_arena') ||
    normalized.includes('black_knight')
  ) {
    return 'haunted';
  }
  if (
    normalized.includes('barbarian') ||
    normalized.includes('gunnar') ||
    normalized.includes('longhall') ||
    normalized.includes('goblin_village') ||
    normalized.includes('goblin_camp')
  ) {
    return 'barbarian';
  }
  // Bustling Kingdom Cities & Grand Plazas
  if (
    normalized === 'grand_exchange' ||
    normalized === 'ge' ||
    normalized === 'varrock' ||
    normalized.startsWith('varrock_') ||
    normalized.includes('varrock') ||
    normalized.includes('exchange') ||
    normalized.includes('kings_road') ||
    normalized.includes('falador') ||
    normalized.includes('party_room') ||
    normalized.includes('edgeville') ||
    normalized.includes('burthorpe') ||
    normalized.includes('warriors_guild') ||
    normalized.includes('camelot') ||
    normalized.includes('ardougne') ||
    normalized.includes('yanille') ||
    normalized.includes('prifddinas')
  ) {
    return 'city';
  }
  if (
    normalized === 'river_lum' ||
    normalized.includes('river') ||
    normalized.includes('fish') ||
    normalized.includes('pier') ||
    normalized.includes('dock') ||
    /(^|_)bridge($|_)/.test(normalized)
  ) {
    return 'river';
  }
  if (
    normalized.includes('market') ||
    normalized.includes('smith') ||
    normalized.includes('forge') ||
    normalized.includes('anvil') ||
    normalized.includes('furnace') ||
    normalized.includes('shop')
  ) {
    return 'market';
  }
  if (
    normalized === 'title' ||
    normalized === 'login' ||
    normalized === 'menu' ||
    normalized.includes('campfire') ||
    normalized === 'fire'
  ) {
    return 'fire';
  }
  return 'courtyard';
}

/**
 * Procedural Zone Ambience Controller with smooth crossfading continuous beds,
 * organic probabilistic wildlife/crackle/wave details, and an additive fire proximity layer.
 */
export class AmbienceController {
  private readonly ctx: AudioContext;
  private readonly ambienceBus: GainNode;
  private readonly indoorFilter: BiquadFilterNode;
  private readonly indoorGain: GainNode;
  private readonly reverbSend: AudioNode | null;

  private activeBed: RunningBed | null = null;
  private readonly retiringBeds = new Set<RunningBed>();
  private fireProximityBed: RunningBed | null = null;
  private waterProximityBed: RunningBed | null = null;
  private windmillProximityBed: RunningBed | null = null;

  private _preset: AmbiencePreset = 'none';
  private _enabled = true;
  private _volume = 0.65;
  private _fireProximity = 0;
  private _waterProximity = 0;
  private _windmillProximity = 0;
  private _indoor = false;

  private detailTimer: ReturnType<typeof setInterval> | null = null;
  private nextBirdMs = 0;
  private nextGullMs = 0;
  private nextDuckMs = 0;
  private nextSwampCallMs = 0;
  private nextOwlMs = 0;
  private nextCityChimeMs = 0;
  private nextSnowGustMs = 0;
  private nextJungleCallMs = 0;
  private nextCaveDripMs = 0;
  private nextLavaPopMs = 0;
  private nextPastureCallMs = 0;
  private nextTavernClinkMs = 0;
  private nextChapelBellMs = 0;
  private nextFairySparkleMs = 0;
  private disposed = false;

  constructor(
    ctx: AudioContext,
    ambienceDestination: AudioNode,
    ambienceReverbInput: AudioNode | null,
    enabled = true,
    volume = 0.65,
  ) {
    this.ctx = ctx;
    this.reverbSend = ambienceReverbInput;
    this._enabled = enabled;
    this._volume = clamp(volume, 0, 1);

    this.ambienceBus = ctx.createGain();
    this.ambienceBus.gain.setValueAtTime(this.targetBusGain(), ctx.currentTime);

    this.indoorFilter = ctx.createBiquadFilter();
    this.indoorFilter.type = 'lowpass';
    this.indoorFilter.frequency.setValueAtTime(18000, ctx.currentTime);
    this.indoorFilter.Q.setValueAtTime(0.7, ctx.currentTime);

    this.indoorGain = ctx.createGain();
    this.indoorGain.gain.setValueAtTime(1.0, ctx.currentTime);

    this.ambienceBus.connect(this.indoorFilter);
    this.indoorFilter.connect(this.indoorGain);
    this.indoorGain.connect(ambienceDestination);

    this.detailTimer = setInterval(() => this.tickDetails(), 620);
  }

  get preset(): AmbiencePreset {
    return this._preset;
  }

  get enabled(): boolean {
    return this._enabled;
  }

  get volume(): number {
    return this._volume;
  }

  get fireProximity(): number {
    return this._fireProximity;
  }

  setEnabled(enabled: boolean): void {
    const next = Boolean(enabled);
    if (next === this._enabled) return;
    this._enabled = next;
    this.applyBusGain(0.25);
  }

  setVolume(volume: number): void {
    const next = clamp(volume, 0, 1);
    if (Math.abs(next - this._volume) < 0.001) return;
    this._volume = next;
    this.applyBusGain(0.08);
  }

  /** Smoothly crossfade the continuous zone ambience preset. */
  setPreset(preset: AmbiencePreset, crossfadeSec = 1.3): void {
    if (this.disposed) return;
    if (preset === this._preset && (preset === 'none' || this.activeBed !== null)) {
      return;
    }
    this._preset = preset;
    const fade = clamp(crossfadeSec, 0.1, 4.0);

    if (this.activeBed) {
      const old = this.activeBed;
      this.activeBed = null;
      this.fadeOutBed(old, fade);
    }

    if (preset !== 'none') {
      const bed = this.createBed(preset);
      this.activeBed = bed;
      this.fadeInBed(bed, fade, 1.0);
    }
    this.applyIndoorAttenuation(0.35);
  }

  /** Gently dampen & warm outdoor wind/rain ambience when stepping inside a roofed building. */
  setIndoorAttenuation(indoor: boolean): void {
    if (this.disposed) return;
    const next = Boolean(indoor);
    if (next === this._indoor) return;
    this._indoor = next;
    this.applyIndoorAttenuation(0.35);
  }

  /** Blend an additive sparkling fountain / river shore water bed (0..1). */
  setWaterProximity(intensity: number): void {
    if (this.disposed) return;
    const next = clamp(intensity, 0, 1);
    if (Math.abs(next - this._waterProximity) < 0.02) return;
    this._waterProximity = next;

    if (next <= 0.02 || this._preset === 'river' || this._preset === 'waterfall') {
      if (this.waterProximityBed) {
        const old = this.waterProximityBed;
        this.waterProximityBed = null;
        this.fadeOutBed(old, 0.5);
      }
      return;
    }

    if (!this.waterProximityBed) {
      this.waterProximityBed = this.createBed('river');
      this.fadeInBed(this.waterProximityBed, 0.45, next * 0.72);
    } else {
      const now = this.ctx.currentTime;
      const g = this.waterProximityBed.gainNode.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(next * 0.72, now + 0.25);
    }
  }

  /** Blend subtle rhythmic wooden Mill Lane Mill sail whoosh & millstone hum (0..1). */
  setWindmillProximity(intensity: number): void {
    if (this.disposed) return;
    const next = clamp(intensity, 0, 1);
    if (Math.abs(next - this._windmillProximity) < 0.02) return;
    this._windmillProximity = next;

    if (next <= 0.02) {
      if (this.windmillProximityBed) {
        const old = this.windmillProximityBed;
        this.windmillProximityBed = null;
        this.fadeOutBed(old, 0.55);
      }
      return;
    }

    if (!this.windmillProximityBed) {
      this.windmillProximityBed = this.createWindmillBed();
      this.fadeInBed(this.windmillProximityBed, 0.5, next * 0.68);
    } else {
      const now = this.ctx.currentTime;
      const g = this.windmillProximityBed.gainNode.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(next * 0.68, now + 0.25);
    }
  }

  /** Blend an additive crackling fire bed (0..1) when standing near a campfire, furnace, or cooking range. */
  setFireProximity(intensity: number): void {
    if (this.disposed) return;
    const next = clamp(intensity, 0, 1);
    if (Math.abs(next - this._fireProximity) < 0.02) return;
    this._fireProximity = next;

    if (next <= 0.02) {
      if (this.fireProximityBed) {
        const old = this.fireProximityBed;
        this.fireProximityBed = null;
        this.fadeOutBed(old, 0.5);
      }
      return;
    }

    if (!this.fireProximityBed) {
      this.fireProximityBed = this.createBed('fire');
      this.fadeInBed(this.fireProximityBed, 0.45, next);
    } else {
      const now = this.ctx.currentTime;
      const g = this.fireProximityBed.gainNode.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(next, now + 0.25);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.detailTimer !== null) {
      clearInterval(this.detailTimer);
      this.detailTimer = null;
    }

    if (this.activeBed) {
      this.destroyBedImmediate(this.activeBed);
      this.activeBed = null;
    }
    if (this.fireProximityBed) {
      this.destroyBedImmediate(this.fireProximityBed);
      this.fireProximityBed = null;
    }
    if (this.waterProximityBed) {
      this.destroyBedImmediate(this.waterProximityBed);
      this.waterProximityBed = null;
    }
    if (this.windmillProximityBed) {
      this.destroyBedImmediate(this.windmillProximityBed);
      this.windmillProximityBed = null;
    }
    for (const bed of this.retiringBeds) {
      this.destroyBedImmediate(bed);
    }
    this.retiringBeds.clear();

    try {
      this.ambienceBus.disconnect();
      this.indoorFilter.disconnect();
      this.indoorGain.disconnect();
    } catch {
      // Already disconnected
    }
  }

  private applyIndoorAttenuation(rampSec: number): void {
    const now = this.ctx.currentTime;
    const dampen = this._indoor && !INDOOR_PRESETS.has(this._preset);
    const targetFreq = dampen ? 1350 : 18000;
    const targetGain = dampen ? 0.55 : 1.0;

    this.indoorFilter.frequency.cancelScheduledValues(now);
    this.indoorFilter.frequency.setValueAtTime(Math.max(120, this.indoorFilter.frequency.value), now);
    this.indoorFilter.frequency.exponentialRampToValueAtTime(targetFreq, now + rampSec);

    this.indoorGain.gain.cancelScheduledValues(now);
    this.indoorGain.gain.setValueAtTime(this.indoorGain.gain.value, now);
    this.indoorGain.gain.linearRampToValueAtTime(targetGain, now + rampSec);
  }

  private createWindmillBed(): RunningBed {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.connect(this.ambienceBus);

    const src = ctx.createBufferSource();
    src.buffer = getPinkNoiseBuffer(ctx);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(240, now);
    filter.Q.setValueAtTime(1.5, now);

    const layerGain = ctx.createGain();
    layerGain.gain.setValueAtTime(0.32, now);

    // Periodic rotating wooden sail swoosh (~0.38 Hz = 1 sail blade every 2.6s!)
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.38, now);
    const fDepth = ctx.createGain();
    fDepth.gain.setValueAtTime(95, now);
    const gDepth = ctx.createGain();
    gDepth.gain.setValueAtTime(0.14, now);

    lfo.connect(fDepth);
    fDepth.connect(filter.frequency);
    lfo.connect(gDepth);
    gDepth.connect(layerGain.gain);

    src.connect(filter);
    filter.connect(layerGain);
    layerGain.connect(gainNode);

    src.start(now);
    lfo.start(now);

    return {
      preset: 'pasture',
      gainNode,
      sources: [src, lfo],
      nodes: [gainNode, src, filter, layerGain, lfo, fDepth, gDepth],
      cleanupTimer: null,
      stopped: false,
    };
  }

  // -------------------------------------------------------------------------
  // Continuous Ambient Bed Synthesis
  // -------------------------------------------------------------------------

  private targetBusGain(): number {
    if (!this._enabled || this._volume <= 0.001) return 0;
    // Calibrated gently (~30% bus ceiling) so ambience sits warmly beneath music & SFX
    return Math.pow(this._volume, 1.35) * 0.3;
  }

  private applyBusGain(rampSec: number): void {
    const now = this.ctx.currentTime;
    const target = this.targetBusGain();
    const g = this.ambienceBus.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(target, now + Math.max(0.02, rampSec));
  }

  private createBed(preset: Exclude<AmbiencePreset, 'none'>): RunningBed {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.connect(this.ambienceBus);

    const sources: AudioScheduledSourceNode[] = [];
    const nodes: AudioNode[] = [gainNode];

    const addLoopNoise = (
      pink: boolean,
      filterType: BiquadFilterType,
      freq: number,
      q: number,
      level: number,
      pan: number,
      lfoRateHz?: number,
      lfoFreqDepth?: number,
      lfoGainDepth?: number,
    ): void => {
      const src = ctx.createBufferSource();
      src.buffer = pink ? getPinkNoiseBuffer(ctx) : getWhiteNoiseBuffer(ctx);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freq, now);
      filter.Q.setValueAtTime(q, now);

      const layerGain = ctx.createGain();
      layerGain.gain.setValueAtTime(level, now);

      src.connect(filter);
      filter.connect(layerGain);

      let outNode: AudioNode = layerGain;
      if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = clamp(pan, -1, 1);
        layerGain.connect(panner);
        outNode = panner;
        nodes.push(panner);
      }
      outNode.connect(gainNode);

      if (lfoRateHz && (lfoFreqDepth || lfoGainDepth)) {
        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(lfoRateHz, now);
        if (lfoFreqDepth) {
          const depth = ctx.createGain();
          depth.gain.setValueAtTime(lfoFreqDepth, now);
          lfo.connect(depth);
          depth.connect(filter.frequency);
          nodes.push(depth);
        }
        if (lfoGainDepth) {
          const gDepth = ctx.createGain();
          gDepth.gain.setValueAtTime(lfoGainDepth, now);
          lfo.connect(gDepth);
          gDepth.connect(layerGain.gain);
          nodes.push(gDepth);
        }
        lfo.start(now);
        sources.push(lfo);
        nodes.push(lfo);
      }

      const startOffset = Math.random() * Math.max(0.1, src.buffer.duration - 0.2);
      src.start(now, startOffset);
      sources.push(src);
      nodes.push(src, filter, layerGain);
    };

    switch (preset) {
      case 'tutorial_island':
        // Gentle slow lapping Tutorial Island ocean surf + warm coastal sea breeze
        addLoopNoise(true, 'lowpass', 360, 0.8, 0.38, -0.18, 0.14, 150, 0.12);
        addLoopNoise(false, 'bandpass', 1450, 1.1, 0.08, 0.22, 0.14, 380, 0.035);
        break;

      case 'river':
        addLoopNoise(true, 'bandpass', 480, 0.85, 0.42, -0.22, 0.19, 130, 0.06);
        addLoopNoise(false, 'bandpass', 1550, 1.35, 0.14, 0.24, 0.31, 320, 0.03);
        break;

      case 'courtyard':
        addLoopNoise(true, 'bandpass', 540, 0.7, 0.18, 0, 0.13, 180, 0.04);
        break;

      case 'woods':
        // Rustling sunlit Lumbridge/Draynor woodland canopy leaves
        addLoopNoise(true, 'bandpass', 720, 0.9, 0.24, -0.2, 0.17, 240, 0.05);
        addLoopNoise(false, 'bandpass', 2400, 1.4, 0.06, 0.22, 0.23, 520, 0.02);
        break;

      case 'market':
        addLoopNoise(true, 'bandpass', 480, 0.75, 0.14, -0.15, 0.15, 110, 0.03);
        addLoopNoise(true, 'lowpass', 240, 0.9, 0.26, 0.18, 0.42, 65, 0.05);
        break;

      case 'fire':
        addLoopNoise(true, 'lowpass', 210, 1.0, 0.38, 0, 0.55, 70, 0.08);
        addLoopNoise(false, 'bandpass', 2400, 1.2, 0.055, 0, 0.37, 450, 0.015);
        break;

      case 'swamp':
        addLoopNoise(true, 'bandpass', 360, 2.6, 0.3, -0.2, 0.11, 145, 0.07);
        addLoopNoise(true, 'bandpass', 690, 3.2, 0.13, 0.26, 0.075, 190, 0.04);
        break;

      case 'desert':
        addLoopNoise(true, 'bandpass', 760, 1.5, 0.26, -0.22, 0.12, 260, 0.06);
        addLoopNoise(false, 'bandpass', 2250, 1.9, 0.065, 0.24, 0.17, 520, 0.02);
        break;

      case 'haunted':
        addLoopNoise(true, 'bandpass', 260, 3.4, 0.32, -0.18, 0.085, 115, 0.07);
        addLoopNoise(true, 'bandpass', 540, 3.8, 0.14, 0.24, 0.062, 160, 0.04);
        break;

      case 'city':
        addLoopNoise(true, 'bandpass', 620, 0.9, 0.2, -0.14, 0.16, 140, 0.035);
        addLoopNoise(true, 'bandpass', 1180, 1.2, 0.11, 0.18, 0.22, 220, 0.02);
        break;

      case 'chapel':
        // Serene resonant cathedral stone hall silence/air
        addLoopNoise(true, 'bandpass', 310, 2.2, 0.14, 0, 0.06, 60, 0.025);
        break;

      case 'barbarian':
        // Crisp northern Gunnarsgrunn hillside wind + subtle distant longhall hearth
        addLoopNoise(true, 'bandpass', 640, 1.6, 0.28, -0.16, 0.15, 220, 0.06);
        addLoopNoise(true, 'lowpass', 220, 0.9, 0.2, 0.2, 0.45, 50, 0.04);
        break;

      case 'waterfall':
        addLoopNoise(true, 'lowpass', 380, 0.75, 0.48, -0.18, 0.23, 95, 0.07);
        addLoopNoise(false, 'bandpass', 1950, 0.95, 0.19, 0.2, 0.34, 420, 0.04);
        break;

      case 'snow':
        // Howling crisp arctic wind for Trollheim, White Wolf Mountain, Ice Plateau & Fremennik
        addLoopNoise(true, 'bandpass', 340, 2.4, 0.34, -0.22, 0.09, 165, 0.09);
        addLoopNoise(false, 'bandpass', 1850, 4.4, 0.11, 0.24, 0.13, 620, 0.035);
        addLoopNoise(false, 'highpass', 4200, 0.8, 0.035, 0, 0.21, 500, 0.012);
        break;

      case 'jungle':
        // Lush tropical rainforest breeze + pulsing cicada chorus for Karamja, Ape Atoll & Tirannwn
        addLoopNoise(true, 'bandpass', 680, 0.85, 0.24, -0.2, 0.16, 210, 0.05);
        addLoopNoise(false, 'bandpass', 5400, 3.6, 0.068, 0.24, 1.55, 280, 0.028);
        break;

      case 'cave':
        // Hollow subterranean cavern resonance + low stone draft (NO woodland owls!)
        addLoopNoise(true, 'lowpass', 180, 1.4, 0.32, -0.15, 0.07, 45, 0.05);
        addLoopNoise(true, 'bandpass', 420, 3.6, 0.1, 0.2, 0.05, 85, 0.025);
        break;

      case 'volcano':
        // Deep tectonic magma rumble + heated geothermal steam vents
        addLoopNoise(true, 'lowpass', 140, 1.2, 0.44, -0.12, 0.11, 40, 0.08);
        addLoopNoise(false, 'bandpass', 1650, 1.8, 0.08, 0.18, 0.24, 380, 0.03);
        break;

      case 'pasture':
        // Warm sunlit Lumbridge/Falador farm meadow breeze + subtle summer meadow insect hum
        addLoopNoise(true, 'bandpass', 580, 0.75, 0.19, -0.18, 0.14, 175, 0.045);
        addLoopNoise(false, 'bandpass', 3600, 3.8, 0.026, 0.22, 0.8, 220, 0.01);
        break;

      case 'tavern':
        // Cozy indoor hearth glow + warm muffled medieval inn chatter murmur
        addLoopNoise(true, 'lowpass', 230, 0.95, 0.34, -0.18, 0.48, 60, 0.06);
        addLoopNoise(true, 'bandpass', 560, 1.5, 0.16, 0.2, 0.32, 130, 0.04);
        break;

      case 'fairy':
        // Shimmering moonlit Zanaris crystal wind + ethereal cosmic hum
        addLoopNoise(true, 'bandpass', 780, 2.2, 0.18, -0.2, 0.11, 220, 0.045);
        addLoopNoise(false, 'bandpass', 3400, 4.2, 0.042, 0.24, 0.27, 680, 0.015);
        break;
    }

    return {
      preset,
      gainNode,
      sources,
      nodes,
      cleanupTimer: null,
      stopped: false,
    };
  }

  private fadeInBed(bed: RunningBed, fadeSec: number, targetGain: number): void {
    const now = this.ctx.currentTime;
    const g = bed.gainNode.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(0.0001, now);
    g.linearRampToValueAtTime(clamp(targetGain, 0.0001, 1), now + fadeSec);
  }

  private fadeOutBed(bed: RunningBed, fadeSec: number): void {
    if (bed.stopped) return;
    bed.stopped = true;
    this.retiringBeds.add(bed);

    const now = this.ctx.currentTime;
    const g = bed.gainNode.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0.0001, now + fadeSec);

    bed.cleanupTimer = setTimeout(() => {
      this.retiringBeds.delete(bed);
      this.destroyBedImmediate(bed);
    }, Math.ceil((fadeSec + 0.18) * 1000));
  }

  private destroyBedImmediate(bed: RunningBed): void {
    bed.stopped = true;
    if (bed.cleanupTimer !== null) {
      clearTimeout(bed.cleanupTimer);
      bed.cleanupTimer = null;
    }
    for (const src of bed.sources) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
    }
    for (const node of bed.nodes) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected
      }
    }
  }

  // -------------------------------------------------------------------------
  // Organic Intermittent Wildlife, Hearth & City Details
  // -------------------------------------------------------------------------

  private tickDetails(): void {
    if (this.disposed || !this._enabled || this._volume <= 0.001) return;
    if (this.ctx.state !== 'running') return;

    const nowMs = Date.now();
    const audioNow = this.ctx.currentTime + 0.02;

    // 1. Woodland & countryside songbirds
    if (
      this._preset === 'courtyard' ||
      this._preset === 'woods' ||
      this._preset === 'pasture' ||
      this._preset === 'river' ||
      this._preset === 'tutorial_island'
    ) {
      const birdInterval =
        this._preset === 'woods' ? 2800 : this._preset === 'courtyard' || this._preset === 'pasture' ? 4200 : 7600;
      if (nowMs >= this.nextBirdMs) {
        if (this.nextBirdMs !== 0 && Math.random() < 0.75) {
          const intensity =
            this._preset === 'woods' ? 0.78 : this._preset === 'courtyard' || this._preset === 'pasture' ? 0.65 : 0.45;
          this.triggerForestBird(audioNow, intensity);
        }
        this.nextBirdMs = nowMs + birdInterval + Math.random() * 4400;
      }
    }

    // 2. Distant Tutorial Island / Port Sarim coastal seagull cry
    if (this._preset === 'tutorial_island' && nowMs >= this.nextGullMs) {
      if (this.nextGullMs !== 0 && Math.random() < 0.62) {
        this.triggerSeagull(audioNow);
      }
      this.nextGullMs = nowMs + 7500 + Math.random() * 8200;
    }

    // 2b. Iconic River Lum & Pond Duck Quacks!
    if ((this._preset === 'river' || this._waterProximity > 0.35) && nowMs >= this.nextDuckMs) {
      if (this.nextDuckMs !== 0 && Math.random() < 0.62) {
        this.triggerDuckQuack(audioNow);
      }
      this.nextDuckMs = nowMs + 6800 + Math.random() * 7200;
    }

    // 3. Soft wood & ember crackles (fire / tavern / market forge / barbarian hearth / fire proximity)
    const crackleIntensity = Math.max(
      this._preset === 'fire'
        ? 0.8
        : this._preset === 'tavern'
          ? 0.52
          : this._preset === 'market'
            ? 0.45
            : this._preset === 'barbarian'
              ? 0.35
              : 0,
      this._fireProximity,
    );
    if (crackleIntensity > 0.05 && Math.random() < 0.55 * crackleIntensity) {
      this.triggerFireCrackle(audioNow + Math.random() * 0.35, crackleIntensity);
    }

    // 4. Distant swamp bog frog / cricket / bog bubble
    if (this._preset === 'swamp' && nowMs >= this.nextSwampCallMs) {
      if (this.nextSwampCallMs !== 0 && Math.random() < 0.68) {
        this.triggerSwampDetail(audioNow);
      }
      this.nextSwampCallMs = nowMs + 4800 + Math.random() * 5200;
    }

    // 5. Distant haunted woodland owl & subtle gothic thunder in Draynor Manor / Wilderness
    if (this._preset === 'haunted' && nowMs >= this.nextOwlMs) {
      if (this.nextOwlMs !== 0 && Math.random() < 0.72) {
        if (Math.random() < 0.72) this.triggerDistantOwl(audioNow);
        else this.triggerDistantThunder(audioNow);
      }
      this.nextOwlMs = nowMs + 6400 + Math.random() * 6800;
    }

    // 6. Gentle Varrock / Grand Exchange / Falador distant plaza wind-chimes
    if (this._preset === 'city' && nowMs >= this.nextCityChimeMs) {
      if (this.nextCityChimeMs !== 0 && Math.random() < 0.65) {
        this.triggerCityChime(audioNow);
      }
      this.nextCityChimeMs = nowMs + 5000 + Math.random() * 5200;
    }

    // 7. Howling arctic wind gusts in Snowlands
    if (this._preset === 'snow' && nowMs >= this.nextSnowGustMs) {
      if (this.nextSnowGustMs !== 0 && Math.random() < 0.72) {
        this.triggerArcticGust(audioNow);
      }
      this.nextSnowGustMs = nowMs + 4600 + Math.random() * 5600;
    }

    // 8. Exotic tropical rainforest birds & cicada trills in Karamja
    if (this._preset === 'jungle' && nowMs >= this.nextJungleCallMs) {
      if (this.nextJungleCallMs !== 0 && Math.random() < 0.8) {
        this.triggerJungleDetail(audioNow);
      }
      this.nextJungleCallMs = nowMs + 2400 + Math.random() * 3400;
    }

    // 9. Echoing crystalline water droplets in Caves, Mines & Sewers
    if (this._preset === 'cave' && nowMs >= this.nextCaveDripMs) {
      if (this.nextCaveDripMs !== 0 && Math.random() < 0.78) {
        this.triggerCaveDrip(audioNow);
      }
      this.nextCaveDripMs = nowMs + 2600 + Math.random() * 3600;
    }

    // 10. Molten lava bubble pops in Volcanoes, Crandor & Lava Maze
    if (this._preset === 'volcano' && nowMs >= this.nextLavaPopMs) {
      if (this.nextLavaPopMs !== 0 && Math.random() < 0.75) {
        this.triggerLavaBubble(audioNow);
      }
      this.nextLavaPopMs = nowMs + 2200 + Math.random() * 3200;
    }

    // 11. Distant pastoral livestock calls in Lumbridge / Falador Farms & Mill Lane
    if (this._preset === 'pasture' && nowMs >= this.nextPastureCallMs) {
      if (this.nextPastureCallMs !== 0 && Math.random() < 0.62) {
        this.triggerPastureDetail(audioNow);
      }
      this.nextPastureCallMs = nowMs + 7200 + Math.random() * 7800;
    }

    // 12. Cozy tavern tankard clink in Inns & Pubs
    if (this._preset === 'tavern' && nowMs >= this.nextTavernClinkMs) {
      if (this.nextTavernClinkMs !== 0 && Math.random() < 0.6) {
        this.triggerTavernDetail(audioNow);
      }
      this.nextTavernClinkMs = nowMs + 5600 + Math.random() * 6400;
    }

    // 13. Reverent distant belfry bell in Lumbridge Church & Edgeville Monastery
    if (this._preset === 'chapel' && nowMs >= this.nextChapelBellMs) {
      if (this.nextChapelBellMs !== 0 && Math.random() < 0.55) {
        this.triggerChapelBell(audioNow);
      }
      this.nextChapelBellMs = nowMs + 12000 + Math.random() * 11000;
    }

    // 14. Twinkling fairy-dust sparkles in Moonlit Zanaris Glade
    if (this._preset === 'fairy' && nowMs >= this.nextFairySparkleMs) {
      if (this.nextFairySparkleMs !== 0 && Math.random() < 0.78) {
        this.triggerFairySparkle(audioNow);
      }
      this.nextFairySparkleMs = nowMs + 2800 + Math.random() * 3400;
    }
  }

  private triggerForestBird(time: number, intensity: number): void {
    const ctx = this.ctx;
    const pan = (Math.random() * 2 - 1) * 0.65;
    const { input, cleanup } = createVoiceOutput(ctx, this.ambienceBus, pan, this.reverbSend, 0.32);

    const baseHz = 2350 + Math.random() * 1150;
    const notes = Math.random() < 0.55 ? 2 : 3;
    let lastOsc: OscillatorNode | null = null;

    for (let i = 0; i < notes; i++) {
      const t = time + i * (0.11 + Math.random() * 0.04);
      const dur = 0.065 + Math.random() * 0.04;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const startHz = baseHz * (i % 2 === 0 ? 1.0 : 1.18);
      const endHz = startHz * (i % 2 === 0 ? 1.24 : 0.88);
      osc.frequency.setValueAtTime(startHz, t);
      osc.frequency.exponentialRampToValueAtTime(endHz, t + dur);

      const env = ctx.createGain();
      const peak = 0.14 * intensity;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(peak, t + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(env);
      env.connect(input);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      lastOsc = osc;
    }

    if (lastOsc) lastOsc.onended = cleanup;
    else cleanup();
  }

  private triggerSeagull(time: number): void {
    const ctx = this.ctx;
    const pan = (Math.random() * 2 - 1) * 0.72;
    const { input, cleanup } = createVoiceOutput(ctx, this.ambienceBus, pan, this.reverbSend, 0.45);

    const base = 1380 + Math.random() * 280;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(base * 0.92, time);
    osc.frequency.exponentialRampToValueAtTime(base * 1.28, time + 0.12);
    osc.frequency.exponentialRampToValueAtTime(base * 0.78, time + 0.46);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(base * 1.1, time);
    bp.Q.setValueAtTime(3.0, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.11, time + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.48);

    osc.connect(bp);
    bp.connect(env);
    env.connect(input);
    osc.start(time);
    osc.stop(time + 0.5);
    osc.onended = cleanup;
  }

  private triggerFireCrackle(time: number, intensity: number): void {
    const ctx = this.ctx;
    const pan = (Math.random() * 2 - 1) * 0.35;
    const { input, cleanup } = createVoiceOutput(ctx, this.ambienceBus, pan);

    const pops = Math.random() < 0.45 ? 2 : 1;
    let lastSrc: AudioBufferSourceNode | null = null;

    for (let i = 0; i < pops; i++) {
      const t = time + i * (0.045 + Math.random() * 0.06);
      const dur = 0.016 + Math.random() * 0.014;
      const src = ctx.createBufferSource();
      src.buffer = getWhiteNoiseBuffer(ctx);
      const offset = Math.random() * Math.max(0.05, src.buffer.duration - 0.1);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3200 + Math.random() * 2400, t);
      bp.Q.setValueAtTime(2.6, t);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.32 * intensity, t + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      src.connect(bp);
      bp.connect(env);
      env.connect(input);
      src.start(t, offset);
      src.stop(t + dur + 0.015);
      lastSrc = src;
    }

    if (lastSrc) lastSrc.onended = cleanup;
    else cleanup();
  }

  private triggerSwampDetail(time: number): void {
    const ctx = this.ctx;
    const pan = (Math.random() * 2 - 1) * 0.65;
    const { input, cleanup } = createVoiceOutput(ctx, this.ambienceBus, pan, this.reverbSend, 0.4);

    const r = Math.random();
    if (r < 0.45) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(195, time + 0.09);
      osc.frequency.exponentialRampToValueAtTime(128, time + 0.19);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, time);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(0.16, time + 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.21);

      osc.connect(lp);
      lp.connect(env);
      env.connect(input);
      osc.start(time);
      osc.stop(time + 0.23);
      osc.onended = cleanup;
    } else if (r < 0.75) {
      // Resonant rising swamp gas bog bubble bloop!
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(180 + Math.random() * 70, time);
      osc.frequency.exponentialRampToValueAtTime(520 + Math.random() * 140, time + 0.13);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(0.14, time + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
      osc.connect(env);
      env.connect(input);
      osc.start(time);
      osc.stop(time + 0.16);
      osc.onended = cleanup;
    } else {
      let lastOsc: OscillatorNode | null = null;
      for (let i = 0; i < 3; i++) {
        const t = time + i * 0.06;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(4150, t);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.045, t + 0.008);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);
        osc.connect(env);
        env.connect(input);
        osc.start(t);
        osc.stop(t + 0.05);
        lastOsc = osc;
      }
      if (lastOsc) lastOsc.onended = cleanup;
      else cleanup();
    }
  }

  private triggerDistantOwl(time: number): void {
    const ctx = this.ctx;
    const pan = (Math.random() * 2 - 1) * 0.7;
    const { input, cleanup } = createVoiceOutput(ctx, this.ambienceBus, pan, this.reverbSend, 0.52);

    const baseHz = 365 + Math.random() * 45;
    const calls: ReadonlyArray<readonly [number, number, number]> = [
      [0.0, 0.34, 1.0],
      [0.52, 0.18, 0.94],
      [0.76, 0.42, 0.88],
    ];
    let lastOsc: OscillatorNode | null = null;

    for (const [offset, dur, pitchMult] of calls) {
      const t = time + offset;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const hz = baseHz * pitchMult;
      osc.frequency.setValueAtTime(hz * 0.94, t);
      osc.frequency.linearRampToValueAtTime(hz, t + dur * 0.25);
      osc.frequency.exponentialRampToValueAtTime(hz * 0.86, t + dur);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.15, t + 0.045);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(env);
      env.connect(input);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      lastOsc = osc;
    }

    if (lastOsc) lastOsc.onended = cleanup;
    else cleanup();
  }

  private triggerCityChime(time: number): void {
    const ctx = this.ctx;
    const pan = (Math.random() * 2 - 1) * 0.55;
    const { input, cleanup } = createVoiceOutput(ctx, this.ambienceBus, pan, this.reverbSend, 0.48);

    const bellPool = ['Bb5', 'Eb6', 'G6', 'F6', 'C6'] as const;
    const first = bellPool[Math.floor(Math.random() * bellPool.length)];
    const second = bellPool[Math.floor(Math.random() * bellPool.length)];

    playChimeNote({
      ctx,
      destination: input,
      reverbSend: this.reverbSend,
      time,
      freq: noteToFreq(first),
      durationSec: 0.75,
      velocity: 0.22,
    });
    if (Math.random() < 0.6) {
      playChimeNote({
        ctx,
        destination: input,
        reverbSend: this.reverbSend,
        time: time + 0.18 + Math.random() * 0.1,
        freq: noteToFreq(second),
        durationSec: 0.8,
        velocity: 0.16,
      });
    }

    const sentinel = ctx.createOscillator();
    sentinel.type = 'sine';
    sentinel.frequency.setValueAtTime(440, time + 1.15);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, time + 1.15);
    sentinel.connect(sg);
    sg.connect(input);
    sentinel.start(time + 1.15);
    sentinel.stop(time + 1.18);
    sentinel.onended = cleanup;
  }

  /** Howling crisp arctic mountain wind gust with icy resonant whistle. */
  private triggerArcticGust(time: number): void {
    const ctx = this.ctx;
    const pan = (Math.random() * 2 - 1) * 0.7;
    const { input, cleanup } = createVoiceOutput(ctx, this.ambienceBus, pan, this.reverbSend, 0.44);

    const dur = 1.45 + Math.random() * 0.9;
    const src = ctx.createBufferSource();
    src.buffer = getPinkNoiseBuffer(ctx);
    const offset = Math.random() * Math.max(0.05, src.buffer.duration - 0.15);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const startHz = 520 + Math.random() * 260;
    const peakHz = startHz * (1.7 + Math.random() * 0.6);
    bp.frequency.setValueAtTime(startHz, time);
    bp.frequency.exponentialRampToValueAtTime(peakHz, time + dur * 0.42);
    bp.frequency.exponentialRampToValueAtTime(startHz * 0.85, time + dur);
    bp.Q.setValueAtTime(5.2, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.24, time + dur * 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    src.connect(bp);
    bp.connect(env);
    env.connect(input);
    src.start(time, offset);
    src.stop(time + dur + 0.04);
    src.onended = cleanup;
  }

  /** Lush tropical rainforest exotic bird calls & vibrant cicada trills. */
  private triggerJungleDetail(time: number): void {
    const ctx = this.ctx;
    const pan = (Math.random() * 2 - 1) * 0.74;
    const { input, cleanup } = createVoiceOutput(ctx, this.ambienceBus, pan, this.reverbSend, 0.38);

    if (Math.random() < 0.65) {
      // Exotic tropical rainforest bird call (gliding multi-syllable parakeet / toucan whistle)
      const baseHz = 1680 + Math.random() * 1450;
      const syllables = Math.random() < 0.5 ? 2 : 3;
      let lastOsc: OscillatorNode | null = null;

      for (let i = 0; i < syllables; i++) {
        const t = time + i * (0.14 + Math.random() * 0.05);
        const dur = 0.095 + Math.random() * 0.06;
        const osc = ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        const f0 = baseHz * (1 + i * 0.12);
        const fPeak = f0 * (1.35 + Math.random() * 0.25);
        const fEnd = f0 * 0.78;
        osc.frequency.setValueAtTime(f0, t);
        osc.frequency.exponentialRampToValueAtTime(fPeak, t + dur * 0.38);
        osc.frequency.exponentialRampToValueAtTime(fEnd, t + dur);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.15, t + 0.018);
        env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        osc.connect(env);
        env.connect(input);
        osc.start(t);
        osc.stop(t + dur + 0.02);
        lastOsc = osc;
      }

      if (lastOsc) lastOsc.onended = cleanup;
      else cleanup();
    } else {
      // Tropical cicada burst trill (rapid shimmering 5.2–6.4 kHz buzz pulses)
      const pulses = 5;
      const baseHz = 5200 + Math.random() * 1100;
      let lastOsc: OscillatorNode | null = null;

      for (let i = 0; i < pulses; i++) {
        const t = time + i * 0.048;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseHz, t);
        osc.frequency.exponentialRampToValueAtTime(baseHz * 0.94, t + 0.036);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.045, t + 0.008);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.038);

        osc.connect(env);
        env.connect(input);
        osc.start(t);
        osc.stop(t + 0.045);
        lastOsc = osc;
      }

      if (lastOsc) lastOsc.onended = cleanup;
      else cleanup();
    }
  }

  /** Iconic River Lum & Falador Pond distant duck quacks. */
  private triggerDuckQuack(time: number): void {
    const ctx = this.ctx;
    const pan = (Math.random() * 2 - 1) * 0.72;
    const { input, cleanup } = createVoiceOutput(ctx, this.ambienceBus, pan, this.reverbSend, 0.34);

    const pitch = 0.9 + Math.random() * 0.22;
    const quacks = Math.random() < 0.65 ? [0, 0.16] : [0];
    let lastOsc: OscillatorNode | null = null;
    for (const off of quacks) {
      const t = time + off;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(325 * pitch, t);
      osc.frequency.exponentialRampToValueAtTime(240 * pitch, t + 0.11);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1120 * pitch, t);
      bp.Q.setValueAtTime(3.6, t);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.16, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      osc.connect(bp);
      bp.connect(env);
      env.connect(input);
      osc.start(t);
      osc.stop(t + 0.14);
      lastOsc = osc;
    }
    if (lastOsc) lastOsc.onended = cleanup;
    else cleanup();
  }

  /** Echoing crystalline cavern water droplet plink for dungeons, mines & sewers. */
  private triggerCaveDrip(time: number): void {
    const ctx = this.ctx;
    const pan = (Math.random() * 2 - 1) * 0.78;
    const { input, cleanup } = createVoiceOutput(ctx, this.ambienceBus, pan, this.reverbSend, 0.62);

    const baseHz = 950 + Math.random() * 900;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseHz, time);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 1.65, time + 0.055);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.18, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.075);
    osc.connect(env);
    env.connect(input);
    osc.start(time);
    osc.stop(time + 0.09);
    osc.onended = cleanup;
  }

  /** Molten magma bubble bloop-pop for Karamja Volcano, Crandor & Wilderness Lava Maze. */
  private triggerLavaBubble(time: number): void {
    const ctx = this.ctx;
    const pan = (Math.random() * 2 - 1) * 0.68;
    const { input, cleanup } = createVoiceOutput(ctx, this.ambienceBus, pan, this.reverbSend, 0.42);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const startHz = 95 + Math.random() * 45;
    osc.frequency.setValueAtTime(startHz, time);
    osc.frequency.exponentialRampToValueAtTime(startHz * 3.1, time + 0.14);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.22, time + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);
    osc.connect(env);
    env.connect(input);
    osc.start(time);
    osc.stop(time + 0.18);
    osc.onended = cleanup;
  }

  /** Subtle distant Lumbridge/Falador pasture cow moo or sheep baa. */
  private triggerPastureDetail(time: number): void {
    const ctx = this.ctx;
    const pan = (Math.random() * 2 - 1) * 0.72;
    const { input, cleanup } = createVoiceOutput(ctx, this.ambienceBus, pan, this.reverbSend, 0.36);

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const isCow = Math.random() < 0.55;
    const dur = isCow ? 0.62 : 0.34;
    osc.frequency.setValueAtTime(isCow ? 128 : 265, time);
    osc.frequency.exponentialRampToValueAtTime(isCow ? 102 : 230, time + dur);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isCow ? 380 : 880, time);
    bp.Q.setValueAtTime(3.0, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.11, time + 0.08);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(bp);
    bp.connect(env);
    env.connect(input);
    osc.start(time);
    osc.stop(time + dur + 0.02);
    osc.onended = cleanup;
  }

  /** Warm distant glass/pewter tankard clink in cozy F2P Inns & Pubs. */
  private triggerTavernDetail(time: number): void {
    const ctx = this.ctx;
    const pan = (Math.random() * 2 - 1) * 0.65;
    const { input, cleanup } = createVoiceOutput(ctx, this.ambienceBus, pan, this.reverbSend, 0.35);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const hz = 2250 + Math.random() * 650;
    osc.frequency.setValueAtTime(hz, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.09, time + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
    osc.connect(env);
    env.connect(input);
    osc.start(time);
    osc.stop(time + 0.16);
    osc.onended = cleanup;
  }

  /** Subtle distant gothic thunder rumble in Draynor Manor & Deep Wilderness. */
  private triggerDistantThunder(time: number): void {
    const ctx = this.ctx;
    const pan = (Math.random() * 2 - 1) * 0.6;
    const { input, cleanup } = createVoiceOutput(ctx, this.ambienceBus, pan, this.reverbSend, 0.55);

    const src = ctx.createBufferSource();
    src.buffer = getPinkNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(160, time);
    lp.frequency.exponentialRampToValueAtTime(65, time + 1.6);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.24, time + 0.22);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 1.7);
    src.connect(lp);
    lp.connect(env);
    env.connect(input);
    src.start(time);
    src.stop(time + 1.75);
    src.onended = cleanup;
  }

  /** Reverent distant church belfry bell toll for Lumbridge Church & Edgeville Monastery. */
  private triggerChapelBell(time: number): void {
    const ctx = this.ctx;
    const { input, cleanup } = createVoiceOutput(ctx, this.ambienceBus, 0, this.reverbSend, 0.6);

    playChimeNote({
      ctx,
      destination: input,
      reverbSend: this.reverbSend,
      time,
      freq: noteToFreq('D4'),
      durationSec: 1.4,
      velocity: 0.22,
    });
    const sentinel = ctx.createOscillator();
    sentinel.type = 'sine';
    sentinel.frequency.setValueAtTime(220, time + 1.5);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, time + 1.5);
    sentinel.connect(sg);
    sg.connect(input);
    sentinel.start(time + 1.5);
    sentinel.stop(time + 1.54);
    sentinel.onended = cleanup;
  }

  /** Shimmering crystalline celesta fairy dust twinkles for Moonlit Zanaris Glade. */
  private triggerFairySparkle(time: number): void {
    const ctx = this.ctx;
    const pan = (Math.random() * 2 - 1) * 0.72;
    const { input, cleanup } = createVoiceOutput(ctx, this.ambienceBus, pan, this.reverbSend, 0.56);

    const pool = ['A5', 'C#6', 'D#6', 'E6', 'F#6', 'A6'] as const;
    const count = Math.random() < 0.55 ? 2 : 3;
    for (let i = 0; i < count; i++) {
      const note = pool[Math.floor(Math.random() * pool.length)];
      playCelestaNote({
        ctx,
        destination: input,
        reverbSend: this.reverbSend,
        time: time + i * 0.14,
        freq: noteToFreq(note),
        durationSec: 0.45,
        velocity: 0.18,
      });
    }
    const sentinel = ctx.createOscillator();
    sentinel.type = 'sine';
    sentinel.frequency.setValueAtTime(440, time + 0.95);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, time + 0.95);
    sentinel.connect(sg);
    sg.connect(input);
    sentinel.start(time + 0.95);
    sentinel.stop(time + 0.98);
    sentinel.onended = cleanup;
  }
}
