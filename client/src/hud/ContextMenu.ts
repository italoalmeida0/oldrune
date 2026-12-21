// Top-Left OSRS Hover Tooltip & Right-Click "Choose Option" Menu

import {
  ContextMenuOption,
  ContextTargetKind,
  GOLD_CROWN_SVG,
  HoverTargetInfo,
  escapeHtml,
} from './hudTypes.js';
import { getCombatLevelColor } from './spriteAtlas.js';
import { isMobileMode } from './uiMode.js';

function getTargetColor(kind: ContextTargetKind | undefined): string {
  switch (kind) {
    case 'scenery':
      return '#00FFFF';
    case 'npc':
      return '#FFFF00';
    case 'item':
    case 'ground':
      return '#FF9040';
    case 'player':
      return '#FFFFFF';
    default:
      return '#FFFFFF';
  }
}

export class ContextMenu {
  readonly hoverEl: HTMLDivElement;
  readonly menuEl: HTMLDivElement;

  private playerCombatLevel = 3;
  private isOpen = false;
  private menuRect: DOMRect | null = null;
  private lastHoverHtml = '';
  private openedAtMs = 0;
  private onDocMouseMove: (e: MouseEvent) => void;
  private onDocPointerDown: (e: PointerEvent) => void;
  private onDocKeyDown: (e: KeyboardEvent) => void;

  constructor(hostStage: HTMLElement, rootOverlay: HTMLElement) {
    this.hoverEl = document.createElement('div');
    this.hoverEl.className = 'osrs-hover-tooltip osrs-b12 osrs-shadow';
    hostStage.appendChild(this.hoverEl);

    this.menuEl = document.createElement('div');
    this.menuEl.className = 'osrs-context-menu hidden';
    this.menuEl.addEventListener('contextmenu', (e) => e.preventDefault());
    rootOverlay.appendChild(this.menuEl);

    this.onDocMouseMove = (e: MouseEvent) => {
      if (!this.isOpen || !this.menuRect || isMobileMode()) return;
      const pad = 18;
      if (
        e.clientX < this.menuRect.left - pad ||
        e.clientX > this.menuRect.right + pad ||
        e.clientY < this.menuRect.top - pad ||
        e.clientY > this.menuRect.bottom + pad
      ) {
        this.close();
      }
    };

    this.onDocPointerDown = (e: PointerEvent) => {
      if (!this.isOpen) return;
      // Ignore synthetic/same-gesture pointerdown immediately after opening on touch
      if (performance.now() - this.openedAtMs < 80) return;
      if (!this.menuEl.contains(e.target as Node)) {
        this.close();
      }
    };

    this.onDocKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.isOpen) {
        this.close();
      }
    };

    document.addEventListener('mousemove', this.onDocMouseMove);
    document.addEventListener('pointerdown', this.onDocPointerDown);
    document.addEventListener('keydown', this.onDocKeyDown);
  }

  setPlayerCombatLevel(lvl: number): void {
    this.playerCombatLevel = Math.max(3, lvl);
  }

  setHoverTarget(info: HoverTargetInfo | null): void {
    if (!info) {
      if (this.lastHoverHtml !== '') {
        this.lastHoverHtml = '';
        this.hoverEl.innerHTML = '';
      }
      return;
    }
    const verbHtml = `<span style="color:#FFFFFF">${escapeHtml(info.verb)}</span>`;
    const crownHtml = info.isAdmin ? ` ${GOLD_CROWN_SVG}` : '';
    const targetHtml = info.targetName
      ? `${crownHtml} <span style="color:${info.isAdmin ? '#FFD848' : getTargetColor(info.targetKind)}">${escapeHtml(info.targetName)}</span>`
      : '';
    const lvlHtml =
      info.combatLevel && info.combatLevel > 0
        ? ` <span style="color:${getCombatLevelColor(info.combatLevel, this.playerCombatLevel)}">(level-${info.combatLevel})</span>`
        : '';
    const moreHtml =
      info.moreOptionsCount && info.moreOptionsCount > 0
        ? ` <span style="color:#FFFFFF">/ ${info.moreOptionsCount} more option${info.moreOptionsCount === 1 ? '' : 's'}</span>`
        : '';
    const html = `${verbHtml}${targetHtml}${lvlHtml}${moreHtml}`;
    if (html !== this.lastHoverHtml) {
      this.lastHoverHtml = html;
      this.hoverEl.innerHTML = html;
    }
  }

  open(clientX: number, clientY: number, options: ContextMenuOption[]): void {
    this.menuEl.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'osrs-context-header';
    header.textContent = 'Choose Option';
    this.menuEl.appendChild(header);

    const capped = options.length > 24 ? options.slice(0, 24) : options;
    const allOptions: ContextMenuOption[] = [
      ...capped,
      {
        verb: 'Cancel',
        targetKind: 'none',
        onSelect: () => {
          this.close();
        },
      },
    ];

    for (const opt of allOptions) {
      const row = document.createElement('div');
      row.className = 'osrs-context-row';

      const verbSpan = document.createElement('span');
      verbSpan.className = 'ctx-verb';
      verbSpan.style.color = '#FFFFFF';
      verbSpan.textContent = opt.verb;
      row.appendChild(verbSpan);

      if (opt.targetName) {
        const space = document.createTextNode(' ');
        row.appendChild(space);
        if (opt.isAdmin) {
          const crownWrap = document.createElement('span');
          crownWrap.innerHTML = GOLD_CROWN_SVG;
          row.appendChild(crownWrap);
        }
        const targetSpan = document.createElement('span');
        targetSpan.style.color = opt.isAdmin ? '#FFD848' : getTargetColor(opt.targetKind);
        targetSpan.textContent = opt.targetName;
        row.appendChild(targetSpan);
      }

      if (opt.combatLevel && opt.combatLevel > 0) {
        const space = document.createTextNode(' ');
        row.appendChild(space);
        const lvlSpan = document.createElement('span');
        lvlSpan.style.color = getCombatLevelColor(opt.combatLevel, this.playerCombatLevel);
        lvlSpan.textContent = `(level-${opt.combatLevel})`;
        row.appendChild(lvlSpan);
      }

      row.addEventListener('click', (e) => {
        e.stopPropagation();
        this.close();
        opt.onSelect();
      });

      this.menuEl.appendChild(row);
    }

    this.menuEl.classList.remove('hidden');
    this.menuEl.style.left = `${clientX}px`;
    this.menuEl.style.top = `${clientY}px`;

    // Viewport clamp
    const rect = this.menuEl.getBoundingClientRect();
    let x = clientX - Math.min(28, rect.width / 3);
    let y = clientY - 8;
    if (x + rect.width > window.innerWidth - 4) {
      x = window.innerWidth - rect.width - 4;
    }
    if (y + rect.height > window.innerHeight - 4) {
      y = window.innerHeight - rect.height - 4;
    }
    x = Math.max(4, x);
    y = Math.max(4, y);
    this.menuEl.style.left = `${Math.round(x)}px`;
    this.menuEl.style.top = `${Math.round(y)}px`;

    this.menuRect = this.menuEl.getBoundingClientRect();
    this.openedAtMs = performance.now();
    this.isOpen = true;
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.menuRect = null;
    this.menuEl.classList.add('hidden');
  }

  destroy(): void {
    document.removeEventListener('mousemove', this.onDocMouseMove);
    document.removeEventListener('pointerdown', this.onDocPointerDown);
    document.removeEventListener('keydown', this.onDocKeyDown);
    this.hoverEl.remove();
    this.menuEl.remove();
  }
}
