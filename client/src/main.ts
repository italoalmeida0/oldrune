// Main Client Entrypoint for Open OldRune — Authentic 3D Open-Source Classic MMORPG
// Integrates WorldMap, WebAudio MIDI/SFX Engine, Binary WebSocket Net/Store,
// Matte Gouraud 3D Skeletal Engine, and Pixel-Exact 2007 OSRS HUD!

import {
  BuildingMeta,
  C2SMessage,
  FullPlayerSyncPayload,
  PlayerAppearance,
  SkillId,
  TickFrame,
  TileOverlay,
  WORLD_SIZE,
  WorldMapData,
  buildWorldMap,
  getTileIndex,
  getWildernessLevel,
  getZoneAt,
} from '../../shared/index.js';
import {
  bakeMinimapPlanesRgba,
  hydrateWorldMapTransfer,
  type WorldMapWorkerMessage,
} from './workers/worldMap.worker.js';
import {
  audioEngine,
  computeSpatialPan,
  isValidTrackId,
  resolveSfxName,
} from './audio/index.js';
import {
  ActiveUseTarget,
  ContextMenuOption,
  HoverTargetInfo,
  HudManager,
  HudSettings,
} from './hud/index.js';
import { onUiModeChange } from './hud/uiMode.js';
import { GameClient, GameStore } from './net/index.js';
import {
  GameRenderer,
  MakeoverPreviewController,
  PickHit,
  PointerWorldEvent,
} from './render/index.js';

const COMBAT_SKILLS = new Set<SkillId>([
  'attack',
  'strength',
  'defence',
  'hitpoints',
  'ranged',
  'prayer',
  'magic',
]);

function playSafeSfx(sound: string, volume = 1.0, pan = 0): void {
  const canonical = resolveSfxName(sound);
  if (canonical) {
    audioEngine.playSfx(canonical, { volume, pan });
  }
}

function bootstrap(): void {
  const viewportEl = document.getElementById('game-viewport');
  const canvasEl = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const hudRootEl = document.getElementById('hud-root');

  if (!viewportEl || !canvasEl || !hudRootEl) {
    throw new Error('Missing #game-viewport, #game-canvas, or #hud-root in index.html');
  }

  const viewport: HTMLElement = viewportEl;
  const canvas: HTMLCanvasElement = canvasEl;
  const hudRoot: HTMLElement = hudRootEl;

  const bootStartMs = performance.now();
  let loginVisibleMs = 0;
  let worldReadyMs = 0;
  let workerBuildMs = 0;
  let workerBakeMs = 0;
  let worldLoadedViaWorker = false;

  // 1. Reactive Client Store & Network Client (WorldMap builds off-thread in dedicated Web Worker #1!)
  const store = new GameStore();
  const client = new GameClient(store);

  let worldMap: WorldMapData | null = null;
  let renderer: GameRenderer | null = null;
  let pendingRenderer: GameRenderer | null = null;
  let worldWorker: Worker | null = null;
  let pageTornDown = false;
  let hud!: HudManager;
  let makeoverPreview: MakeoverPreviewController | null = null;
  let pendingAuthState: FullPlayerSyncPayload | null = null;
  let pendingTickFrame: TickFrame | null = null;
  let lastZoneMusicKey = '';
  let lastTutorialStep = -1;
  let lastHintArrowKey = '';
  let suppressTrackUnlockChat = false;
  let healthPollTimer: ReturnType<typeof setInterval> | null = null;
  let smoothSyncRafId = 0;

  // Lightweight one-time spatial audio index populated when WorldMap worker completes
  const buildingById = new Map<number, BuildingMeta>();
  const staticMillPoints: Array<{ x: number; z: number }> = [];
  const varrockPalacePoints: Array<{ x: number; z: number }> = [];
  const staticFirePoints: Array<{ x: number; z: number; plane: number }> = [];
  const staticWaterPoints: Array<{ x: number; z: number; plane: number }> = [];

  function indexWorldAudioPoints(map: WorldMapData): void {
    buildingById.clear();
    staticMillPoints.length = 0;
    varrockPalacePoints.length = 0;
    staticFirePoints.length = 0;
    staticWaterPoints.length = 0;

    for (const b of map.buildings) {
      buildingById.set(b.id, b);
      const cx = (b.minX + b.maxX) * 0.5;
      const cz = (b.minZ + b.maxZ) * 0.5;
      if (/mill|windmill/i.test(b.name)) {
        staticMillPoints.push({ x: cx, z: cz });
      }
      if (/varrock palace|palace|museum|champions'? guild/i.test(b.name)) {
        varrockPalacePoints.push({ x: cx, z: cz });
      }
    }
    for (const obj of map.objects) {
      const label = `${obj.category} ${obj.name} ${obj.modelId ?? ''}`.toLowerCase();
      if (
        obj.category === 'furnace' ||
        obj.category === 'range' ||
        /campfire|fire|brazier|hearth|forge|kiln|furnace|range/.test(label)
      ) {
        staticFirePoints.push({ x: obj.x + 0.5, z: obj.z + 0.5, plane: obj.plane });
      } else if (/fountain|waterfall|well/.test(label)) {
        staticWaterPoints.push({ x: obj.x + 0.5, z: obj.z + 0.5, plane: obj.plane });
      }
    }
  }

  function loadWorldMapOffThread(): Promise<{
    map: WorldMapData;
    minimapRgba: [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray];
    buildMs: number;
    bakeMs: number;
    usedWorker: boolean;
  }> {
    return new Promise((resolve) => {
      const runSyncFallback = () => {
        const t0 = performance.now();
        const map = buildWorldMap();
        const t1 = performance.now();
        const minimapRgba = bakeMinimapPlanesRgba(map);
        const t2 = performance.now();
        resolve({
          map,
          minimapRgba,
          buildMs: Math.round(t1 - t0),
          bakeMs: Math.round(t2 - t1),
          usedWorker: false,
        });
      };

      if (typeof Worker === 'undefined') {
        setTimeout(runSyncFallback, 0);
        return;
      }

      try {
        const worker = new Worker(
          new URL('./workers/worldMap.worker.ts', import.meta.url),
          { type: 'module' }
        );
        worldWorker = worker;
        let settled = false;

        worker.onmessage = (ev: MessageEvent<WorldMapWorkerMessage>) => {
          if (settled) return;
          settled = true;
          worker.terminate();
          if (worldWorker === worker) worldWorker = null;
          const msg = ev.data;
          if (msg && msg.ok) {
            resolve({
              map: hydrateWorldMapTransfer(msg.map),
              minimapRgba: msg.minimapRgba,
              buildMs: msg.buildMs,
              bakeMs: msg.bakeMs,
              usedWorker: true,
            });
          } else {
            console.warn(
              '[Open OldRune] WorldMap worker returned an error; falling back to sync build:',
              msg && !msg.ok ? msg.error : 'unknown'
            );
            runSyncFallback();
          }
        };

        worker.onerror = (err) => {
          if (settled) return;
          settled = true;
          worker.terminate();
          if (worldWorker === worker) worldWorker = null;
          console.warn('[Open OldRune] WorldMap worker failed; falling back to sync build:', err);
          runSyncFallback();
        };

        worker.postMessage({ type: 'build' });
      } catch (err) {
        console.warn('[Open OldRune] Unable to launch WorldMap worker; falling back:', err);
        setTimeout(runSyncFallback, 0);
      }
    });
  }

  // Launch dedicated Web Worker #1 immediately so WorldMap + 3-plane Minimap RGBA build in parallel
  // while the Login Screen renders on the main thread with ZERO freeze!
  const worldLoadPromise = loadWorldMapOffThread();

  // =========================================================================
  // MAKEOVER LIVE 3D BLENDER CHARACTER PREVIEW LIFECYCLE
  // =========================================================================
  function ensureMakeover3dPreview(appearance: PlayerAppearance): void {
    if (!renderer) return;
    if (makeoverPreview) {
      makeoverPreview.updateAppearance(appearance);
      return;
    }
    hud.setMakeoverExternal3dPreview(true);
    try {
      const previewCanvas = hud.getMakeoverPreviewCanvas();
      makeoverPreview = renderer.createMakeoverPreview(previewCanvas, appearance);
      makeoverPreview.setAutoRotate(false);
    } catch {
      // Graceful fallback only if WebGL2 creation fails on an untouched canvas
      hud.setMakeoverExternal3dPreview(false);
    }
  }

  function disposeMakeover3dPreview(): void {
    if (makeoverPreview) {
      makeoverPreview.dispose();
      makeoverPreview = null;
    }
    // Keep external3dPreview=true so the preview canvas is never tainted with a 2d context across re-logins
  }

  // =========================================================================
  // FIXED MODE & RESIZABLE CANVAS + OVERLAY ALIGNMENT
  // =========================================================================
  function syncViewportCanvasAlignment(): void {
    if (!renderer) return;
    const rect = canvas.getBoundingClientRect();
    const vpRect = viewport.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));

    // Align OverlayCanvas identically over #game-canvas in both Fixed (512x334) and Resizable modes!
    const overlayCanvas = renderer.overlay.canvas;
    overlayCanvas.style.position = 'absolute';
    overlayCanvas.style.left = `${Math.round(rect.left - vpRect.left)}px`;
    overlayCanvas.style.top = `${Math.round(rect.top - vpRect.top)}px`;
    overlayCanvas.style.width = `${w}px`;
    overlayCanvas.style.height = `${h}px`;

    renderer.resize(w, h);
  }

  // =========================================================================
  // AUTHENTIC 2007 OSRS MULTI-TARGET INTERACTION BUILDER
  // =========================================================================
  function pushExamine(text: string): void {
    hud.pushChatMessage({
      channel: 'game',
      text,
      ts: Date.now(),
    });
  }

  function sendAndClearUse(msg: C2SMessage, walkTarget?: { x: number; z: number; plane: 0 | 1 | 2 }): void {
    client.send(msg);
    if (walkTarget) {
      hud.setWalkFlag(walkTarget.x, walkTarget.z, walkTarget.plane);
    }
    hud.clearActiveUse();
  }

  function buildContextOptions(
    hits: PickHit[],
    activeUse: ActiveUseTarget | null
  ): ContextMenuOption[] {
    const options: ContextMenuOption[] = [];
    const selfId = store.playerId;

    // --- A. ACTIVE "USE <ITEM> ->" OR "CAST <SPELL> ->" MODE ---
    if (activeUse) {
      if (activeUse.kind === 'item') {
        const useVerb = `Use ${activeUse.itemName} ->`;
        for (const hit of hits) {
          if (hit.kind === 'npc') {
            options.push({
              verb: useVerb,
              targetName: hit.name,
              targetKind: 'npc',
              combatLevel: hit.combatLevel > 0 ? hit.combatLevel : undefined,
              onSelect: () => {
                sendAndClearUse(
                  { t: 'item_on_npc', slot: activeUse.invSlot, npcId: hit.npcId },
                  { x: hit.tileX, z: hit.tileZ, plane: hit.plane }
                );
              },
            });
          } else if (hit.kind === 'object') {
            options.push({
              verb: useVerb,
              targetName: hit.name,
              targetKind: 'scenery',
              onSelect: () => {
                sendAndClearUse(
                  { t: 'item_on_object', slot: activeUse.invSlot, objectId: hit.objectId },
                  { x: hit.tileX, z: hit.tileZ, plane: hit.plane }
                );
              },
            });
          } else if (hit.kind === 'fire') {
            options.push({
              verb: useVerb,
              targetName: hit.name,
              targetKind: 'scenery',
              onSelect: () => {
                sendAndClearUse(
                  { t: 'item_on_object', slot: activeUse.invSlot, objectId: hit.fireId },
                  { x: hit.tileX, z: hit.tileZ, plane: hit.plane }
                );
              },
            });
          }
        }
      } else if (activeUse.kind === 'spell') {
        const castVerb = `Cast ${activeUse.spellName} ->`;
        for (const hit of hits) {
          if (hit.kind === 'npc' && hit.combatLevel > 0) {
            options.push({
              verb: castVerb,
              targetName: hit.name,
              targetKind: 'npc',
              combatLevel: hit.combatLevel,
              onSelect: () => {
                sendAndClearUse(
                  { t: 'cast_spell_npc', spellId: activeUse.spellId, npcId: hit.npcId }
                );
              },
            });
          }
        }
      }

      // Always offer Walk here (cancels active Use/Cast cleanly)
      const terrain = hits.find((h) => h.kind === 'terrain');
      if (terrain && terrain.kind === 'terrain') {
        options.push({
          verb: 'Walk here',
          targetKind: 'none',
          onSelect: () => {
            hud.clearActiveUse();
            hud.setWalkFlag(terrain.tileX, terrain.tileZ, terrain.plane);
            renderer?.notifyLocalWalkClick(terrain.tileX, terrain.tileZ, store.runEnabled);
            client.send({ t: 'walk', x: terrain.tileX, z: terrain.tileZ });
          },
        });
      }
      return options;
    }

    // --- B. STANDARD OSRS ENTITY / OBJECT / TERRAIN INTERACTIONS ---
    let walkAdded = false;
    let firstPlayerHit: { tileX: number; tileZ: number; plane: 0 | 1 | 2 } | null = null;
    const playerSocialQueue: ContextMenuOption[] = [];
    const examineQueue: ContextMenuOption[] = [];

    for (const hit of hits) {
      if (hit.kind === 'npc') {
        for (const action of hit.actions) {
          if (action === 'Examine') {
            examineQueue.push({
              verb: 'Examine',
              targetName: hit.name,
              targetKind: 'npc',
              onSelect: () => pushExamine(hit.examine),
            });
          } else {
            options.push({
              verb: action,
              targetName: hit.name,
              targetKind: 'npc',
              combatLevel: hit.combatLevel > 0 ? hit.combatLevel : undefined,
              onSelect: () => {
                hud.setWalkFlag(hit.tileX, hit.tileZ, hit.plane);
                client.send({ t: 'interact_npc', npcId: hit.npcId, action });
              },
            });
          }
        }
      } else if (hit.kind === 'player') {
        if (hit.playerId === selfId) continue;
        const targetIsAdmin = Boolean(hit.isAdmin ?? store.players.get(hit.playerId)?.isAdmin);
        if (!firstPlayerHit) {
          firstPlayerHit = { tileX: hit.tileX, tileZ: hit.tileZ, plane: hit.plane };
        }
        if (store.wildernessLevel > 0) {
          options.push({
            verb: 'Attack',
            targetName: hit.name,
            targetKind: 'player',
            combatLevel: hit.combatLevel,
            isAdmin: targetIsAdmin,
            onSelect: () => {
              client.send({ t: 'interact_player', playerId: hit.playerId, action: 'Attack' });
            },
          });
        }
        // In safe zones (wildernessLevel === 0), Follow & Trade with sit strictly BELOW Walk here
        // so left-clicking through Lumbridge / GE crowds walks cleanly instead of spamming trade offers!
        playerSocialQueue.push({
          verb: 'Follow',
          targetName: hit.name,
          targetKind: 'player',
          combatLevel: hit.combatLevel,
          isAdmin: targetIsAdmin,
          onSelect: () => {
            client.send({ t: 'interact_player', playerId: hit.playerId, action: 'Follow' });
          },
        });
        playerSocialQueue.push({
          verb: 'Trade with',
          targetName: hit.name,
          targetKind: 'player',
          combatLevel: hit.combatLevel,
          isAdmin: targetIsAdmin,
          onSelect: () => {
            client.send({ t: 'trade_request', targetPlayerId: hit.playerId });
          },
        });
        examineQueue.push({
          verb: 'Examine',
          targetName: hit.name,
          targetKind: 'player',
          isAdmin: targetIsAdmin,
          onSelect: () =>
            pushExamine(
              `${targetIsAdmin ? '[Admin] ' : ''}${hit.name} (level-${hit.combatLevel}).`
            ),
        });
      } else if (hit.kind === 'ground_item') {
        const displayName = hit.qty > 1 ? `${hit.name} (${hit.qty})` : hit.name;
        options.push({
          verb: 'Take',
          targetName: displayName,
          targetKind: 'item',
          onSelect: () => {
            hud.setWalkFlag(hit.tileX, hit.tileZ, hit.plane);
            client.send({ t: 'interact_ground', groundId: hit.groundId, action: 'Take' });
          },
        });
        examineQueue.push({
          verb: 'Examine',
          targetName: hit.name,
          targetKind: 'item',
          onSelect: () => pushExamine(hit.examine),
        });
      } else if (hit.kind === 'door') {
        if (hit.tollCostGp && !hit.isOpen) {
          options.push({
            verb: `Pay-toll(${hit.tollCostGp}gp)`,
            targetName: hit.name,
            targetKind: 'scenery',
            onSelect: () => {
              hud.setWalkFlag(hit.tileX, hit.tileZ, hit.plane);
              client.send({ t: 'interact_wall', wallId: hit.wallId, action: 'Pay-toll' });
            },
          });
        }
        const doorAction = hit.isOpen ? 'Close' : 'Open';
        options.push({
          verb: doorAction,
          targetName: hit.name,
          targetKind: 'scenery',
          onSelect: () => {
            hud.setWalkFlag(hit.tileX, hit.tileZ, hit.plane);
            client.send({ t: 'interact_wall', wallId: hit.wallId, action: doorAction });
          },
        });
        examineQueue.push({
          verb: 'Examine',
          targetName: hit.name,
          targetKind: 'scenery',
          onSelect: () => pushExamine(hit.examine),
        });
      } else if (hit.kind === 'object') {
        for (const action of hit.actions) {
          if (action === 'Examine') {
            examineQueue.push({
              verb: 'Examine',
              targetName: hit.name,
              targetKind: 'scenery',
              onSelect: () => pushExamine(hit.examine),
            });
          } else {
            options.push({
              verb: action,
              targetName: hit.name,
              targetKind: 'scenery',
              onSelect: () => {
                hud.setWalkFlag(hit.tileX, hit.tileZ, hit.plane);
                client.send({ t: 'interact_object', objectId: hit.objectId, action });
              },
            });
          }
        }
      } else if (hit.kind === 'fire') {
        examineQueue.push({
          verb: 'Examine',
          targetName: hit.name,
          targetKind: 'scenery',
          onSelect: () => pushExamine(hit.examine),
        });
      } else if (hit.kind === 'terrain' && !walkAdded) {
        walkAdded = true;
        options.push({
          verb: 'Walk here',
          targetKind: 'none',
          onSelect: () => {
            hud.setWalkFlag(hit.tileX, hit.tileZ, hit.plane);
            renderer?.notifyLocalWalkClick(hit.tileX, hit.tileZ, store.runEnabled);
            client.send({ t: 'walk', x: hit.tileX, z: hit.tileZ });
          },
        });
      }
    }

    // Ensure clicking any part of a player's torso/head in a safe zone still defaults to Walk here
    if (!walkAdded && firstPlayerHit) {
      walkAdded = true;
      const target = firstPlayerHit;
      options.push({
        verb: 'Walk here',
        targetKind: 'none',
        onSelect: () => {
          hud.setWalkFlag(target.tileX, target.tileZ, target.plane);
          renderer?.notifyLocalWalkClick(target.tileX, target.tileZ, store.runEnabled);
          client.send({ t: 'walk', x: target.tileX, z: target.tileZ });
        },
      });
    }

    // Authentic OSRS ordering: primary actions (NPC/Object/Wilderness PvP Attack) -> Walk here -> Safe-zone player Follow/Trade -> Examine
    const walkIdx = options.findIndex((o) => o.verb === 'Walk here');
    if (walkIdx > 0 && walkIdx < options.length - 1) {
      const [walkOpt] = options.splice(walkIdx, 1);
      options.push(walkOpt);
    }
    options.push(...playerSocialQueue);
    options.push(...examineQueue);

    return options;
  }

  function updateHoverFromHits(hits: PickHit[]): void {
    if (!store.inWorld || hud.isBlockingWorldInput()) {
      hud.setHoverTarget(null);
      return;
    }
    const activeUse = hud.getActiveUseTarget();
    const options = buildContextOptions(hits, activeUse);
    if (options.length === 0) {
      hud.setHoverTarget(null);
      return;
    }
    const top = options[0];
    const info: HoverTargetInfo = {
      verb: top.verb,
      targetName: top.targetName,
      targetKind: top.targetKind,
      combatLevel: top.combatLevel,
      isAdmin: top.isAdmin,
      moreOptionsCount: Math.max(0, options.length - 1),
    };
    // Avoid double-prefixing when activeUse already formatted top.verb
    if (activeUse) {
      hud.contextMenu.setHoverTarget(info);
    } else {
      hud.setHoverTarget(info);
    }
  }

  function handlePrimaryWorldClick(ev: PointerWorldEvent): void {
    void audioEngine.unlock();
    if (!store.inWorld || hud.isBlockingWorldInput()) return;
    hud.closeContextMenu();

    const activeUse = hud.getActiveUseTarget();
    const options = buildContextOptions(ev.hits, activeUse);
    if (options.length === 0) return;

    const top = options[0];
    const isWalk = top.verb === 'Walk here';
    renderer?.triggerClickMarker(ev.clientX, ev.clientY, isWalk ? 'yellow' : 'red');
    top.onSelect();
  }

  function handleContextWorldClick(ev: PointerWorldEvent): void {
    void audioEngine.unlock();
    if (!store.inWorld || hud.isBlockingWorldInput()) return;

    const activeUse = hud.getActiveUseTarget();
    const options = buildContextOptions(ev.hits, activeUse);
    if (options.length === 0) return;

    hud.openContextMenu(ev.clientX, ev.clientY, options);
  }

  // =========================================================================
  // ZONE MUSIC, INDOOR AMBIENCE & PROXIMITY AREA AUDIO (100% F2P GIELINOR)
  // =========================================================================
  function isNearRiverTile(tx: number, tz: number, plane: number, radius: number): boolean {
    if (plane !== 0 || !worldMap) return false;
    const minX = Math.max(0, tx - radius);
    const maxX = Math.min(WORLD_SIZE - 1, tx + radius);
    const minZ = Math.max(0, tz - radius);
    const maxZ = Math.min(WORLD_SIZE - 1, tz + radius);
    for (let z = minZ; z <= maxZ; z += 2) {
      for (let x = minX; x <= maxX; x += 2) {
        if (worldMap.overlays[getTileIndex(0, x, z)] === TileOverlay.WATER_RIVER) {
          return true;
        }
      }
    }
    return false;
  }

  function syncZoneAudio(x: number, z: number, plane = store.plane): void {
    if (!worldMap) return;
    const tx = Math.max(0, Math.min(WORLD_SIZE - 1, Math.floor(x)));
    const tz = Math.max(0, Math.min(WORLD_SIZE - 1, Math.floor(z)));
    const p = Math.max(0, Math.min(worldMap.planes - 1, plane));

    // Indoor roofed-building attenuation & Chapel/Tavern ambience detection
    const bldId = worldMap.buildingIds[getTileIndex(p, tx, tz)];
    const building = bldId > 0 ? buildingById.get(bldId) : undefined;
    audioEngine.setIndoorAttenuation(bldId > 0);
    if (building && /church|chapel|monastery|abbey|cathedral/i.test(building.name)) {
      audioEngine.setAmbienceOverride('chapel');
    } else if (
      building &&
      /inn|tavern|pub|rising sun|blue moon|jolly boar|rusty anchor|sheared ram|dead man/i.test(
        building.name,
      )
    ) {
      audioEngine.setAmbienceOverride('tavern');
    } else {
      audioEngine.setAmbienceOverride(null);
    }

    const zone = getZoneAt(x, z);
    let audioZoneKey: string = zone.id;

    // Coordinate-independent sub-zone & Wave-4 bonus landmark refinement
    if (building && /warriors'? guild/i.test(building.name)) {
      audioZoneKey = 'warriors_guild';
    } else if (zone.id === 'lumbridge') {
      const nearMill = staticMillPoints.some(
        (m) => (m.x - x) * (m.x - x) + (m.z - z) * (m.z - z) <= 22 * 22,
      );
      if (nearMill) {
        audioZoneKey = 'lumbridge_mill';
      } else if (isNearRiverTile(tx, tz, p, 4)) {
        audioZoneKey = 'river_lum';
      } else if (x < zone.minX + (zone.maxX - zone.minX) * 0.26) {
        audioZoneKey = 'book_of_spells';
      } else if (
        x > zone.minX + (zone.maxX - zone.minX) * 0.68 &&
        z < zone.minZ + (zone.maxZ - zone.minZ) * 0.6
      ) {
        audioZoneKey = 'lumbridge_road';
      }
    } else if (zone.id === 'varrock') {
      const nearPalace = varrockPalacePoints.some(
        (pt) => (pt.x - x) * (pt.x - x) + (pt.z - z) * (pt.z - z) <= 18 * 18,
      );
      if (nearPalace) {
        audioZoneKey = 'varrock_palace';
      } else if (x > zone.minX + (zone.maxX - zone.minX) * 0.64) {
        audioZoneKey = 'varrock_east';
      } else {
        audioZoneKey = 'varrock_square';
      }
    } else if (zone.id === 'al_kharid') {
      if (
        z < zone.minZ + (zone.maxZ - zone.minZ) * 0.42 ||
        z > zone.maxZ - 26
      ) {
        audioZoneKey = 'al_kharid_mine';
      }
    } else if (zone.id === 'falador') {
      if (z > zone.maxZ - 34) {
        audioZoneKey = 'falador_farm';
      }
    }

    if (audioZoneKey !== lastZoneMusicKey) {
      lastZoneMusicKey = audioZoneKey;
      audioEngine.setZone(audioZoneKey);
    }
  }

  function syncFireProximityAudio(px: number, pz: number, plane: number): void {
    // 1. Dynamic player campfires + static world campfires, furnaces & cooking ranges
    let minFireDistSq = Infinity;
    for (const fire of store.dynamicFires.values()) {
      if (fire.plane !== plane) continue;
      const dx = fire.x + 0.5 - px;
      const dz = fire.z + 0.5 - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < minFireDistSq) minFireDistSq = d2;
    }
    for (const fire of staticFirePoints) {
      if (fire.plane !== plane) continue;
      const dx = fire.x - px;
      const dz = fire.z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < minFireDistSq) minFireDistSq = d2;
    }
    if (minFireDistSq < 64) {
      const dist = Math.sqrt(minFireDistSq);
      audioEngine.setFireProximity(Math.max(0, Math.min(1, 1 - dist / 8)));
    } else {
      audioEngine.setFireProximity(0);
    }

    // 2. Static fountains, wells & nearby river shores
    let minWaterDistSq = Infinity;
    for (const wp of staticWaterPoints) {
      if (wp.plane !== plane) continue;
      const dx = wp.x - px;
      const dz = wp.z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < minWaterDistSq) minWaterDistSq = d2;
    }
    if (minWaterDistSq < 49) {
      const dist = Math.sqrt(minWaterDistSq);
      audioEngine.setWaterProximity(Math.max(0, Math.min(1, 1 - dist / 7)));
    } else if (plane === 0 && isNearRiverTile(Math.floor(px), Math.floor(pz), 0, 5)) {
      audioEngine.setWaterProximity(0.42);
    } else {
      audioEngine.setWaterProximity(0);
    }

    // 3. Mill Lane Mill rotating sails & grinding stones proximity
    let minMillDistSq = Infinity;
    for (const mp of staticMillPoints) {
      const dx = mp.x - px;
      const dz = mp.z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < minMillDistSq) minMillDistSq = d2;
    }
    if (minMillDistSq < 196) {
      const dist = Math.sqrt(minMillDistSq);
      audioEngine.setWindmillProximity(Math.max(0, Math.min(1, 1 - dist / 14)));
    } else {
      audioEngine.setWindmillProximity(0);
    }
  }

  let rendererReadyPromise!: Promise<void>;

  // =========================================================================
  // 2. INITIALIZE HUD MANAGER IMMEDIATELY (< 250ms TO INTERACTIVE LOGIN!)
  // =========================================================================
  hud = new HudManager(hudRoot, {
    onSend: (msg) => {
      void audioEngine.unlock();
      if (msg.t === 'walk') {
        renderer?.notifyLocalWalkClick(msg.x, msg.z, store.runEnabled);
      }
      client.send(msg);
    },
    onLogin: async (username, password, opts) => {
      void audioEngine.unlock();
      const res = opts?.challengeToken
        ? await client.verifyLogin2FA(opts.challengeToken, opts.totpCode ?? '')
        : await client.loginAccount(username, password, opts?.totpCode);
      if (res.ok && res.token) {
        if (!renderer) {
          hud.setWorldPrepStatus('Finishing 3D world...');
          await rendererReadyPromise;
        }
        client.connectWithToken(res.token);
      }
      return {
        ok: res.ok,
        error: res.error,
        message: res.message,
        token: res.token,
        apiToken: res.apiToken,
        username: res.username,
        email: res.email,
        totpEnabled: res.totpEnabled,
        isAdmin: res.isAdmin,
        requires2FA: res.requires2FA,
        challengeToken: res.challengeToken,
      };
    },
    onRegister: async (username, password, skipTutorial?: boolean, email?: string) => {
      void audioEngine.unlock();
      const res = await client.registerAccount(username, password, skipTutorial, email);
      if (res.ok && res.token) {
        if (!renderer) {
          hud.setWorldPrepStatus('Finishing 3D world...');
          await rendererReadyPromise;
        }
        client.connectWithToken(res.token);
      }
      return {
        ok: res.ok,
        error: res.error,
        message: res.message,
        token: res.token,
        apiToken: res.apiToken,
        username: res.username,
        email: res.email,
        totpEnabled: res.totpEnabled,
        isAdmin: res.isAdmin,
      };
    },
    onEnterWorld: () => {
      void audioEngine.unlock();
      store.enterWorld();
      stopHealthPolling();
      syncViewportCanvasAlignment();
      renderer?.setActivePlane(store.plane);
      renderer?.setHintArrow(store.hintArrow.type !== 'none' ? store.hintArrow : null);
      syncZoneAudio(store.x, store.z);
      playSafeSfx('ui_click');

      if (store.needsMakeover || store.tutorialStep === 0) {
        ensureMakeover3dPreview(store.appearance);
      }
    },
    onLogout: () => {
      disposeMakeover3dPreview();
      renderer?.setHintArrow(null);
      client.disconnect();
      hud.showLoginScreen('landing', 'You have safely logged out.');
      lastZoneMusicKey = '';
      lastTutorialStep = -1;
      lastHintArrowKey = '';
      audioEngine.setAmbienceOverride(null);
      audioEngine.setIndoorAttenuation(false);
      audioEngine.setFireProximity(0);
      audioEngine.setWaterProximity(0);
      audioEngine.setWindmillProximity(0);
      audioEngine.setZone('login', { forceAuto: true });
      startHealthPolling();
    },
    onCompassReset: () => {
      renderer?.resetCameraNorth();
    },
    onSetCameraYaw: (yawRad: number) => {
      renderer?.setCameraYaw(yawRad);
    },
    onSettingsChange: (nextSettings: HudSettings) => {
      renderer?.setSettings({
        graphicsQuality: nextSettings.graphicsQuality,
        hideRoofs: nextSettings.hideRoofs,
        classicBlackSkybox: nextSettings.classicBlackSkybox,
        cameraSpeed: nextSettings.cameraSpeed,
      });
      store.updateSettings({
        fixedMode: nextSettings.screenMode === 'fixed',
        graphicsQuality: nextSettings.graphicsQuality,
        hideRoofs: nextSettings.hideRoofs,
        classicBlackSky: nextSettings.classicBlackSkybox,
        cameraSpeed: nextSettings.cameraSpeed,
        uiScale: nextSettings.uiScale,
        chatTransparent: nextSettings.translucentChatbox,
      });
      requestAnimationFrame(() => syncViewportCanvasAlignment());
    },
    onAudioVolumeChange: (bus, value) => {
      if (bus === 'music') audioEngine.setMusicVolume(value);
      else if (bus === 'sfx') audioEngine.setSfxVolume(value);
      else audioEngine.setAmbienceVolume(value);
    },
    onAudioMuteToggle: (muted) => {
      audioEngine.setMuted(muted);
    },
    onMusicTrackSelect: (trackId) => {
      void audioEngine.unlock();
      if (isValidTrackId(trackId)) {
        if (!audioEngine.isTrackUnlocked(trackId)) {
          hud.pushChatMessage({
            channel: 'game',
            text: 'You have not unlocked this piece of music yet!',
            ts: Date.now(),
          });
        }
        audioEngine.playTrack(trackId, { manual: true, requireUnlocked: true });
      }
    },
    onMusicAutoToggle: (auto) => {
      audioEngine.setAutoMode(auto);
      if (auto && store.inWorld) {
        lastZoneMusicKey = '';
        syncZoneAudio(store.x, store.z);
      }
    },
    onStressBots: (count) => {
      client.send({ t: 'command', text: `::bots ${count}` });
    },
    onMakeoverPreviewChange: (appearance, yawDeg) => {
      if (makeoverPreview) {
        makeoverPreview.updateAppearance(appearance);
        makeoverPreview.setYaw((yawDeg * Math.PI) / 180);
      }
    },
    onSfx: (sound) => {
      playSafeSfx(sound);
    },
  });

  // Reserve the Makeover preview canvas strictly for WebGL2 BEFORE makeoverModal.open() can ever touch getContext('2d')!
  hud.setMakeoverExternal3dPreview(true);

  // =========================================================================
  // 3. MOUNT 3D RENDERER & MINIMAP ASYNCHRONOUSLY WHEN WORLD WORKER COMPLETES
  // =========================================================================
  const initHudSettings = hud.getSettings();
  const scheduleCanvasSync = () => {
    requestAnimationFrame(() => syncViewportCanvasAlignment());
  };
  window.addEventListener('resize', scheduleCanvasSync);
  window.addEventListener('orientationchange', () => {
    scheduleCanvasSync();
    setTimeout(scheduleCanvasSync, 140);
  });
  window.visualViewport?.addEventListener('resize', scheduleCanvasSync);
  onUiModeChange(() => {
    scheduleCanvasSync();
    setTimeout(scheduleCanvasSync, 60);
  });

  // Yield a single animation frame (with background-tab timer guard) so heavy post-worker boot steps
  // run in short <180ms slices instead of one monolithic Long Task.
  function yieldAnimationFrame(): Promise<void> {
    if (typeof document !== 'undefined' && document.hidden) {
      return new Promise((resolve) => setTimeout(resolve, 0));
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(fallbackTimer);
        resolve();
      };
      const fallbackTimer = setTimeout(done, 50);
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(done);
      } else {
        done();
      }
    });
  }

  rendererReadyPromise = worldLoadPromise.then(async ({ map, minimapRgba, buildMs, bakeMs, usedWorker }) => {
    // Slice boundary #1: break after hydrateWorldMapTransfer() in worker.onmessage
    await yieldAnimationFrame();
    if (pageTornDown) return;

    // Slice #2: audio point indexing + zero-stall Minimap putImageData upload (<2ms)
    worldMap = map;
    workerBuildMs = buildMs;
    workerBakeMs = bakeMs;
    worldLoadedViaWorker = usedWorker;
    indexWorldAudioPoints(map);
    hud.setWorldMap(map, minimapRgba);

    // Slice boundary #2: break before constructing GameRenderer / WebGL2 subsystems
    await yieldAnimationFrame();
    if (pageTornDown) return;

    // Slice #3: construct 3D GameRenderer
    const liveSettings = hud.getSettings();
    const liveRenderer = new GameRenderer({
      canvas,
      worldMap: map,
      overlayParent: viewport,
      settings: {
        graphicsQuality: liveSettings.graphicsQuality,
        hideRoofs: liveSettings.hideRoofs,
        classicBlackSkybox: liveSettings.classicBlackSkybox,
        cameraSpeed: liveSettings.cameraSpeed,
        autoClickCrosshair: false, // Handled cleanly per-click in main.ts (yellow=walk, red=interact)
      },
      onPrimaryClick: handlePrimaryWorldClick,
      onContextMenu: handleContextWorldClick,
      onHoverChange: updateHoverFromHits,
    });
    pendingRenderer = liveRenderer;

    // Slice boundary #3: break before starting the render loop & first draw
    await yieldAnimationFrame();
    if (pageTornDown) {
      liveRenderer.dispose();
      if (pendingRenderer === liveRenderer) pendingRenderer = null;
      return;
    }

    // Slice #4: activate renderer, sync viewport, replay any queued auth/tick state
    renderer = liveRenderer;
    pendingRenderer = null;
    liveRenderer.start();
    syncViewportCanvasAlignment();

    worldReadyMs = Math.round(performance.now() - bootStartMs);
    hud.setWorldPrepStatus(null);

    // Replay any early auth/tick/inWorld state if a session opened right as the worker resolved
    if (pendingAuthState) {
      liveRenderer.setActivePlane(pendingAuthState.plane);
      liveRenderer.sceneManager.setFocusTarget(
        map,
        pendingAuthState.x + 0.5,
        pendingAuthState.z + 0.5,
        pendingAuthState.plane,
        true
      );
      liveRenderer.setHintArrow(
        pendingAuthState.hintArrow.type !== 'none' ? pendingAuthState.hintArrow : null
      );
      pendingAuthState = null;
    }
    if (pendingTickFrame) {
      liveRenderer.applyTickFrame(pendingTickFrame);
      pendingTickFrame = null;
    }
    if (store.inWorld) {
      liveRenderer.setActivePlane(store.plane);
      liveRenderer.setHintArrow(store.hintArrow.type !== 'none' ? store.hintArrow : null);
      syncZoneAudio(store.x, store.z, store.plane);
      if (store.needsMakeover || store.tutorialStep === 0) {
        ensureMakeover3dPreview(store.appearance);
      }
    }

    // Defer asset preload kickoff by 1 frame so it never extends Slice #4
    void yieldAnimationFrame().then(() => {
      if (pageTornDown || renderer !== liveRenderer) return;
      void liveRenderer.preloadAssets().then(() => {
        // Refresh Makeover 3D preview if player is already inside Character Design when human_base.glb finishes!
        if (makeoverPreview && store.needsMakeover) {
          makeoverPreview.updateAppearance(store.appearance);
        }
      });
    });
  });

  // =========================================================================
  // 4. INITIALIZE AUDIO ENGINE (SYNC PERSISTED VOLUMES + LOGIN MUSIC)
  // =========================================================================
  audioEngine.setMusicVolume(initHudSettings.musicVolume);
  audioEngine.setSfxVolume(initHudSettings.sfxVolume);
  audioEngine.setAmbienceVolume(initHudSettings.ambienceVolume);
  audioEngine.setMuted(initHudSettings.muted);
  audioEngine.setZone('login', { forceAuto: true });
  hud.setAudioSnapshot(audioEngine.getState());

  audioEngine.subscribe((snap) => {
    hud.setAudioSnapshot(snap);
  });

  audioEngine.onTrackUnlock((track) => {
    if (suppressTrackUnlockChat || !store.inWorld) return;
    client.send({ t: 'music_unlock', trackId: track.id });
    hud.pushChatMessage({
      channel: 'milestone',
      text: `You have unlocked a new music track: ${track.name}.`,
      ts: Date.now(),
    });
  });

  const unlockGesture = () => {
    void audioEngine.unlock();
  };
  window.addEventListener('pointerdown', unlockGesture, { passive: true });
  window.addEventListener('keydown', unlockGesture, { passive: true });

  // =========================================================================
  // 5. WIRE SERVER EVENTS (BINARY TICKS, S2C MESSAGES, SFX, MILESTONES)
  // =========================================================================
  client.onTick((frame: TickFrame) => {
    if (renderer) {
      renderer.applyTickFrame(frame);
      hud.applyTickFrame(frame, renderer.getCameraYaw(), renderer.getFps());
    } else {
      pendingTickFrame = frame;
      hud.applyTickFrame(frame, 0, 60);
    }
    const wildyLevel =
      frame.self.wildernessLevel !== undefined
        ? frame.self.wildernessLevel
        : getWildernessLevel(store.x, store.z, store.plane);
    hud.minimap.setWildernessLevel(wildyLevel);
    hud.setTelemetry({
      onlineCount: frame.onlineCount,
      fps: renderer?.getFps() ?? 60,
      tickMs: frame.tickDurationMs,
      pingMs: store.rttMs,
    });

    if (store.inWorld) {
      syncZoneAudio(store.x, store.z, store.plane);
      syncFireProximityAudio(store.x, store.z, store.plane);
    }
  });

  client.onMessage((msg) => {
    // Sync previously unlocked music tracks silently on login before HUD updates
    if (msg.t === 'auth_ok') {
      suppressTrackUnlockChat = true;
      for (const rawTrackId of msg.state.unlockedTracks) {
        const trackId = rawTrackId === 'sea_shanty_2' ? 'sea_shanty' : rawTrackId;
        if (isValidTrackId(trackId)) audioEngine.unlockTrack(trackId);
      }
      suppressTrackUnlockChat = false;
      hud.setAudioSnapshot(audioEngine.getState());

      // Pre-focus camera cleanly on player's starting tile (or queue until worker resolves)
      if (renderer && worldMap) {
        renderer.setActivePlane(msg.state.plane);
        renderer.sceneManager.setFocusTarget(
          worldMap,
          msg.state.x + 0.5,
          msg.state.z + 0.5,
          msg.state.plane,
          true
        );
        renderer.setHintArrow(
          msg.state.hintArrow.type !== 'none' ? msg.state.hintArrow : null
        );
      } else {
        pendingAuthState = msg.state;
      }
    }

    hud.handleS2CMessage(msg);

    if (msg.t === 'tutorial_sync') {
      renderer?.setHintArrow(msg.hintArrow.type !== 'none' ? msg.hintArrow : null);
      if (store.inWorld) {
        if (lastTutorialStep >= 0 && msg.step > lastTutorialStep) {
          playSafeSfx('tutorial_step', 0.9);
        }
        const arrowKey = `${msg.hintArrow.type}:${msg.hintArrow.x ?? ''}:${msg.hintArrow.z ?? ''}:${msg.hintArrow.npcId ?? ''}`;
        if (msg.hintArrow.type !== 'none' && arrowKey !== lastHintArrowKey && lastHintArrowKey !== '') {
          playSafeSfx('hint_arrow', 0.65);
        }
        lastHintArrowKey = arrowKey;
      }
      lastTutorialStep = msg.step;
      if (msg.step > 0 || msg.needsMakeover === false) {
        disposeMakeover3dPreview();
      } else if (store.inWorld && store.needsMakeover) {
        ensureMakeover3dPreview(store.appearance);
      }
    } else if (msg.t === 'state_sync') {
      if (msg.state.hintArrow) {
        renderer?.setHintArrow(msg.state.hintArrow.type !== 'none' ? msg.state.hintArrow : null);
      }
      if (msg.state.tutorialStep !== undefined) {
        lastTutorialStep = msg.state.tutorialStep;
      }
      if (msg.state.needsMakeover === false || (msg.state.tutorialStep !== undefined && msg.state.tutorialStep > 0)) {
        disposeMakeover3dPreview();
      }
      if (store.inWorld && msg.state.x !== undefined && msg.state.z !== undefined) {
        const targetPlane = msg.state.plane ?? store.plane;
        if (renderer && worldMap) {
          renderer.setActivePlane(targetPlane);
          renderer.sceneManager.setFocusTarget(
            worldMap,
            msg.state.x + 0.5,
            msg.state.z + 0.5,
            targetPlane,
            true
          );
        }
        syncZoneAudio(msg.state.x, msg.state.z);
      }
    } else if (msg.t === 'logout_ok') {
      disposeMakeover3dPreview();
      renderer?.setHintArrow(null);
      lastZoneMusicKey = '';
      lastTutorialStep = -1;
      lastHintArrowKey = '';
      audioEngine.setAmbienceOverride(null);
      audioEngine.setIndoorAttenuation(false);
      audioEngine.setFireProximity(0);
      audioEngine.setWaterProximity(0);
      audioEngine.setWindmillProximity(0);
      audioEngine.setZone('login', { forceAuto: true });
      startHealthPolling();
    }
  });

  client.onSfx((sound, sx, sz) => {
    // Prevent duplicate milestone cacophony (client.onLevelUp & client.onQuestComplete own those!)
    if (sound === 'level_up' || sound === 'quest_complete') {
      return;
    }
    let vol = 1.0;
    let pan = 0;
    if (sx !== undefined && sz !== undefined) {
      const spatial = computeSpatialPan(
        sx,
        sz,
        store.x,
        store.z,
        renderer?.getCameraYaw() ?? 0,
        18,
      );
      if (!spatial.inRange) return;
      vol = spatial.volume;
      pan = spatial.pan;
    }
    playSafeSfx(sound, vol, pan);
  });

  client.onLevelUp((ev) => {
    const jingle =
      ev.newLevel >= 99
        ? 'level_up_99'
        : ev.skill === 'magic'
          ? 'level_up_magic'
          : ev.skill === 'prayer'
            ? 'level_up_prayer'
            : COMBAT_SKILLS.has(ev.skill)
              ? 'level_up_combat'
              : 'level_up';
    playSafeSfx(jingle, 1.0);
    playSafeSfx('fireworks_burst', 0.72);
    renderer?.triggerLevelUpFireworks(store.playerId);
  });

  client.onQuestComplete(() => {
    playSafeSfx('quest_complete', 1.0);
    playSafeSfx('fireworks_burst', 0.75);
    renderer?.triggerLevelUpFireworks(store.playerId);
  });

  // =========================================================================
  // 6. SMOOTH 60 FPS MINIMAP / COMPASS SYNC LOOP & LOGIN HEALTH POLLER
  // =========================================================================
  const syncSmoothFrame = () => {
    smoothSyncRafId = requestAnimationFrame(syncSmoothFrame);
    if (store.inWorld && renderer) {
      const pos = renderer.getSelfWorldPosition();
      hud.updateSmoothCamera(pos.x, pos.z, pos.plane, renderer.getCameraYaw(), renderer.getFps());
    }
  };
  smoothSyncRafId = requestAnimationFrame(syncSmoothFrame);

  async function pollServerHealth(): Promise<void> {
    const h = await client.fetchHealth();
    if (h) {
      hud.setLoginWorldStatus(h.onlineCount, h.avgTickMs);
    }
  }

  function startHealthPolling(): void {
    stopHealthPolling();
    void pollServerHealth();
    healthPollTimer = setInterval(() => {
      if (!store.inWorld) void pollServerHealth();
    }, 5000);
  }

  function stopHealthPolling(): void {
    if (healthPollTimer) {
      clearInterval(healthPollTimer);
      healthPollTimer = null;
    }
  }

  startHealthPolling();
  hud.showLoginScreen('landing');
  if (!renderer) {
    hud.setWorldPrepStatus('Preparing 3D world...');
  }
  loginVisibleMs = Math.round(performance.now() - bootStartMs);

  // =========================================================================
  // 7. READ-ONLY QA TELEMETRY DEBUG HANDLE (window.__OLDRUNE_DEBUG__)
  // =========================================================================
  const debugHandle = {
    isInWorld: () => store.inWorld,
    isLoggedIn: () => store.loggedIn,
    isWorldReady: () => renderer !== null,
    waitForWorldReady: () => rendererReadyPromise,
    getBootMetrics: () => ({
      loginVisibleMs,
      worldReadyMs,
      workerBuildMs,
      workerBakeMs,
      worldLoadedViaWorker,
    }),
    getStats: () => ({
      ...(renderer
        ? renderer.getStats()
        : {
            fps: 0,
            drawCalls: 0,
            triangles: 0,
            activePlayers: 0,
            activeNpcs: 0,
            activePlane: 0,
          }),
      onlineCount: store.onlineCount,
      serverTickMs: store.serverTickDurationMs,
      rttMs: store.rttMs,
      currentTick: store.currentTick,
    }),
    getPlayer: () => ({
      id: store.playerId,
      username: store.username,
      displayName: store.displayName,
      isAdmin: store.isAdmin,
      x: store.x,
      z: store.z,
      plane: store.plane,
      hp: store.hp,
      maxHp: store.maxHp,
      prayer: store.prayer,
      maxPrayer: store.maxPrayer,
      runEnergy: store.runEnergy,
      runEnabled: store.runEnabled,
      specialEnergy: store.specialEnergy,
      combatLevel: store.combatLevel,
      totalLevel: store.totalLevel,
      weightKg: store.weightKg,
      wildernessLevel: store.wildernessLevel,
      inventoryCount: store.inventory.filter(Boolean).length,
      equippedSlots: Object.keys(store.equipment),
    }),
    getZone: () => getZoneAt(store.x, store.z),
    getTutorial: () => ({
      step: store.tutorialStep,
      needsMakeover: store.needsMakeover,
      hintArrow: store.hintArrow,
    }),
    getQuests: () => ({
      questPoints: store.questPoints,
      stages: { ...store.quests },
    }),
    getEntityCounts: () => ({
      players: store.players.size,
      npcs: store.npcs.size,
      groundItems: store.groundItems.size,
      dynamicFires: store.dynamicFires.size,
      buildings: worldMap?.buildings.length ?? 0,
      walls: worldMap?.walls.length ?? 0,
      objects: worldMap?.objects.length ?? 0,
    }),
    getAudio: () => audioEngine.getState(),
    getSettings: () => hud.getSettings(),
  };

  (
    window as unknown as {
      __OLDRUNE_DEBUG__?: typeof debugHandle;
      __GIELINOR_DEBUG__?: typeof debugHandle;
    }
  ).__OLDRUNE_DEBUG__ = debugHandle;
  (window as unknown as { __GIELINOR_DEBUG__?: typeof debugHandle }).__GIELINOR_DEBUG__ =
    debugHandle;

  // =========================================================================
  // 8. INSTANT TAB-CLOSE LOGOUT & CLEAN RESOURCE TEARDOWN (pagehide + beforeunload)
  // =========================================================================
  const handlePageUnload = (ev?: Event) => {
    client.logoutOnUnload();
    if (pageTornDown) return;
    // Preserve DOM/GPU state if browser is merely placing page in bfcache
    if (ev && 'persisted' in ev && (ev as PageTransitionEvent).persisted) return;
    pageTornDown = true;
    cancelAnimationFrame(smoothSyncRafId);
    stopHealthPolling();
    disposeMakeover3dPreview();
    if (worldWorker) {
      worldWorker.terminate();
      worldWorker = null;
    }
    if (pendingRenderer && pendingRenderer !== renderer) {
      pendingRenderer.dispose();
      pendingRenderer = null;
    }
    renderer?.dispose();
    hud.destroy();
    audioEngine.dispose();
  };
  window.addEventListener('pagehide', handlePageUnload);
  window.addEventListener('beforeunload', handlePageUnload);
}

bootstrap();
