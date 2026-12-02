/**
 * TouchControls — Context-Aware Mobile Game UI & Dual-Touch Controller
 *
 * Adapts controls dynamically across five dedicated gameplay modes:
 *  - 'walk'      : Resting/floating analog thumbstick, swipe-to-look, jump, sprint, POV, context action card
 *  - 'drive'     : Dual steering paddles (slide-capable), Brake/Rev + Gas pedals, Handbrake, speedometer/gear, horn/lights/garage/cam/exit
 *  - 'dollhouse' : Full-screen 1-finger orbit & 2-finger zoom/pan, bottom architectural dock (All/GF/1F, Roof, Furniture, Labels, Walk)
 *  - 'seated'    : Free-look camera, Stand Up / Wake Up CTA, dedicated Flush control when on toilet
 *  - 'ladder'    : Holdable Climb Up / Down pads, Reverse toggle, and Climb status pill
 */

export function checkIsTouchDevice() {
  if (typeof window === 'undefined') return false;
  const hasCoarsePointer = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const hasTouchHardware = 'ontouchstart' in window || (navigator.maxTouchPoints && navigator.maxTouchPoints > 0);
  return !!(hasCoarsePointer && hasTouchHardware);
}

const ICONS = {
  orbit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>',
  walk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2.2"/><path d="M9 21l2-6 3 2v4"/><path d="M7 13l4-4 3 2 3-1"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="14" y2="17"/></svg>',
  jump: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><polyline points="6 11 12 5 18 11"/></svg>',
  sprint: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 4 14 12 14 11 22 20 10 12 10 13 2"/></svg>',
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  steerL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
  steerR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
  horn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
  lights: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14"/></svg>',
  garage: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10l9-6 9 6v10H3V10z"/><line x1="7" y1="14" x2="17" y2="14"/><line x1="7" y1="17" x2="17" y2="17"/></svg>',
  exit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
  brake: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="12" height="16" rx="2"/><line x1="9" y1="9" x2="15" y2="9"/><line x1="9" y1="13" x2="15" y2="13"/></svg>',
  gas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="7 11 12 6 17 11"/><polyline points="7 17 12 12 17 17"/></svg>',
  roof: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 3 2 11 22 11 12 3"/><line x1="4" y1="15" x2="20" y2="15"/></svg>',
  sofa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M2 11h20v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5z"/><line x1="5" y1="18" x2="5" y2="20"/><line x1="19" y1="18" x2="19" y2="20"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7" cy="7" r="1.5"/></svg>',
  door: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17"/><path d="M2 21h20"/><circle cx="15.5" cy="12" r="1"/></svg>',
  water: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>',
  tv: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="13" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="18" x2="12" y2="21"/></svg>',
  car: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17H3v-5l2.5-5h13L21 12v5h-2"/><circle cx="7.5" cy="17.5" r="2"/><circle cx="16.5" cy="17.5" r="2"/></svg>',
  ladder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="7" y1="3" x2="7" y2="21"/><line x1="17" y1="3" x2="17" y2="21"/><line x1="7" y1="7" x2="17" y2="7"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="7" y1="17" x2="17" y2="17"/></svg>',
  storage: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><line x1="12" y1="3" x2="12" y2="21"/><line x1="9" y1="11" x2="9" y2="13"/><line x1="15" y1="11" x2="15" y2="13"/></svg>',
  curtain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="4" x2="21" y2="4"/><path d="M5 4c0 6 1 11 3 16H4V4"/><path d="M19 4c0 6-1 11-3 16h4V4"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><polyline points="6 13 12 19 18 13"/></svg>',
  swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
  interact: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-4 0v5"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.5 0-4.5-1-6.2-2.8L3 16"/></svg>'
};

const SYSTEM_ICON_KEY = {
  door: 'door',
  sink: 'water',
  tv: 'tv',
  vehicle: 'car',
  ladder: 'ladder',
  storage: 'storage',
  curtain: 'curtain',
  furniture: 'sofa'
};

export class TouchControls {
  constructor(engine) {
    this.engine = engine;
    this.isTouchDevice = checkIsTouchDevice();

    // Virtual Thumbstick state
    this.joystickTouchId = null;
    this.joystickOrigin = { x: 0, y: 0 };
    this.joystickRadius = 48;
    this.joystickVector = { x: 0, y: 0 };

    // Camera Look Swipe state
    this.lookTouchId = null;
    this.lastLookX = 0;
    this.lastLookY = 0;
    this.lookSensitivity = 0.0072;
    this.touchStartTime = 0;
    this.touchStartPos = { x: 0, y: 0 };

    // Continuous hold-pad finger mapping (touch.identifier -> actionName)
    this._padTouches = new Map();
    this._heldCounts = { forward: 0, backward: 0, left: 0, right: 0, jump: 0 };

    // Mode & UI dirty-check cache
    this.sprintActive = false;
    this.mapVisible = true;
    this.drawerOpen = false;
    this._currentMode = '';
    this._lastWinnerKey = '';
    this._lastDirectHit = null;
    this._lastSpeedKmh = -1;
    this._lastGear = '';
    this._lastSteerPct = 0;
    this._lastSeatState = '';
    this._lastStateSig = '';
    this._teleports = [];
    this._boundListeners = [];

    // Cached DOM refs
    this.dom = {};

    if (this.isTouchDevice) {
      this.init();
    }
  }

  _addManagedListener(target, type, fn, options) {
    if (!target) return;
    target.addEventListener(type, fn, options);
    this._boundListeners.push({ target, type, fn, options });
  }

  init() {
    this.buildDOM();
    this.bindEvents();
    this.checkOrientation();
    const onOrientCheck = () => this.checkOrientation();
    this._addManagedListener(window, 'resize', onOrientCheck);
    this._addManagedListener(window, 'orientationchange', onOrientCheck);
    this._addManagedListener(window, 'blur', () => this.releaseAllTouches());
    if (typeof document !== 'undefined') {
      this._addManagedListener(document, 'visibilitychange', () => {
        if (document.hidden) this.releaseAllTouches();
      });
    }
  }

  buildDOM() {
    this.container = document.createElement('div');
    this.container.id = 'mobile-touch-root';
    this.container.className = 'mobile-touch-root';
    this.container.dataset.mode = 'walk';

    this.container.innerHTML = `
      <!-- Top Utility Strip -->
      <div id="mobile-top-bar" class="m-top-bar">
        <button id="m-top-view" class="m-chip-btn" type="button" aria-label="Switch View">
          <span class="m-ico" data-slot="view-ico">${ICONS.orbit}</span>
          <span class="m-lbl" data-slot="view-lbl">Dollhouse</span>
        </button>
        <button id="m-top-sun" class="m-chip-btn" type="button" aria-label="Cycle Time of Day">
          <span class="m-ico">${ICONS.sun}</span>
          <span class="m-lbl" data-slot="sun-lbl">Morning</span>
        </button>
        <button id="m-top-map" class="m-chip-btn active" type="button" aria-label="Toggle Floor Plan">
          <span class="m-ico">${ICONS.map}</span>
          <span class="m-lbl">Map</span>
        </button>
        <button id="m-top-menu" class="m-chip-btn m-chip-accent" type="button" aria-label="Rooms and Controls Menu">
          <span class="m-ico">${ICONS.menu}</span>
          <span class="m-lbl">Menu</span>
        </button>
      </div>

      <!-- Walk Mode Touch Surface (Left Analog + Right Look) -->
      <div id="touch-joystick-zone" class="touch-joystick-zone" aria-label="Walk Thumbstick Zone">
        <div id="m-joy-dock-hint" class="m-joy-dock-hint">
          <span class="m-joy-dock-dot"></span>
        </div>
        <div id="touch-joystick-base" class="touch-joystick-base">
          <div class="joystick-ring"></div>
          <div id="m-joy-dir-arc" class="m-joy-dir-arc"></div>
          <div id="touch-joystick-knob" class="touch-joystick-knob">
            <div class="knob-dot"></div>
          </div>
        </div>
      </div>

      <div id="touch-look-zone" class="touch-look-zone" aria-label="Swipe to Look"></div>

      <!-- Contextual Floating Interactive Action Card (Only shown when targeting an object) -->
      <div id="m-context-wrap" class="m-context-wrap">
        <button id="btn-touch-interact" class="m-context-btn" type="button" aria-label="Interact">
          <span class="m-context-ico" id="m-context-ico">${ICONS.interact}</span>
          <span class="m-context-copy">
            <span class="m-context-kicker" id="m-context-kicker">TAP TO INTERACT</span>
            <span class="m-context-label" id="btn-interact-label">Interact</span>
          </span>
        </button>
      </div>

      <!-- MODE: WALK Right-Thumb Arc -->
      <div id="m-walk-actions" class="m-mode-layer m-walk-actions">
        <button id="m-btn-pov" class="m-act-btn m-act-sm m-walk-pov" type="button" aria-label="Cycle Camera POV">
          <span class="m-ico">${ICONS.cam}</span>
          <span class="m-micro" id="m-pov-lbl">1ST</span>
        </button>
        <button id="btn-touch-sprint" class="m-act-btn m-act-sm m-walk-sprint" type="button" aria-label="Toggle Sprint">
          <span class="m-ico">${ICONS.sprint}</span>
          <span class="m-micro">RUN</span>
        </button>
        <button id="btn-touch-jump" class="m-act-btn m-act-lg m-walk-jump" data-hold="jump" type="button" aria-label="Jump">
          <span class="m-ico">${ICONS.jump}</span>
          <span class="m-micro">JUMP</span>
        </button>
      </div>

      <!-- MODE: DRIVE (GTA / Racing Paddles & Pedals + Telemetry) -->
      <div id="m-drive-layer" class="m-mode-layer m-drive-layer">
        <div class="m-drive-cluster">
          <div class="m-drive-cluster-main">
            <span class="m-gear-badge" id="m-drive-gear">P</span>
            <span class="m-speed-val" id="m-drive-speed">0</span>
            <span class="m-speed-unit">KM/H</span>
          </div>
          <div class="m-drive-quick">
            <button id="m-drive-horn" class="m-mini-round" type="button" title="Horn">${ICONS.horn}</button>
            <button id="m-drive-lights" class="m-mini-round" type="button" title="Headlights">${ICONS.lights}</button>
            <button id="m-drive-garage" class="m-mini-round" type="button" title="Garage Shutter">${ICONS.garage}</button>
            <button id="m-drive-cam" class="m-mini-pill" type="button">${ICONS.cam}<span id="m-drive-cam-lbl">HOOD</span></button>
            <button id="m-drive-exit" class="m-mini-pill m-exit-pill" type="button">${ICONS.exit}<span>EXIT</span></button>
          </div>
        </div>

        <div class="m-steer-group">
          <div class="m-steer-track"><div class="m-steer-fill" id="m-steer-fill"></div></div>
          <div class="m-steer-row">
            <button id="m-steer-left" class="m-paddle" data-hold="left" type="button" aria-label="Steer Left">${ICONS.steerL}</button>
            <button id="m-steer-right" class="m-paddle" data-hold="right" type="button" aria-label="Steer Right">${ICONS.steerR}</button>
          </div>
        </div>

        <div class="m-pedal-group">
          <button id="m-pedal-handbrake" class="m-handbrake" data-hold="jump" type="button" aria-label="Handbrake"><span>P</span></button>
          <button id="m-pedal-brake" class="m-pedal m-pedal-brake" data-hold="backward" type="button" aria-label="Brake or Reverse">
            <span class="m-ico">${ICONS.brake}</span>
            <span class="m-pedal-lbl">REV</span>
          </button>
          <button id="m-pedal-gas" class="m-pedal m-pedal-gas" data-hold="forward" type="button" aria-label="Accelerate">
            <span class="m-ico">${ICONS.gas}</span>
            <span class="m-pedal-lbl">GAS</span>
          </button>
        </div>
      </div>

      <!-- MODE: DOLLHOUSE ORBIT (Architectural Bottom Dock) -->
      <div id="m-dollhouse-layer" class="m-mode-layer m-dollhouse-layer">
        <div class="m-orbit-hint">Drag to Rotate • Pinch to Zoom • Tap Doors, Car or TV</div>
        <div class="m-orbit-dock">
          <div class="m-seg-group" role="group" aria-label="Floor Filter">
            <button id="m-floor-all" class="m-seg-btn active" type="button">All</button>
            <button id="m-floor-gf" class="m-seg-btn" type="button">GF</button>
            <button id="m-floor-1f" class="m-seg-btn" type="button">1F</button>
          </div>
          <div class="m-dock-divider"></div>
          <button id="m-orbit-roof" class="m-dock-chip" type="button">${ICONS.roof}<span>Roof</span></button>
          <button id="m-orbit-furn" class="m-dock-chip active" type="button">${ICONS.sofa}<span>Fitout</span></button>
          <button id="m-orbit-labels" class="m-dock-chip" type="button">${ICONS.tag}<span>Labels</span></button>
          <button id="m-orbit-walk" class="m-dock-cta" type="button">${ICONS.walk}<span>Walk</span></button>
        </div>
      </div>

      <!-- MODE: SEATED / BED / TOILET -->
      <div id="m-seated-layer" class="m-mode-layer m-seated-layer">
        <div class="m-seat-pill">
          <span class="m-seat-tag" id="m-seat-tag">Seated</span>
          <button id="m-seat-flush" class="m-seat-action" type="button" style="display:none;">
            <span class="m-ico">${ICONS.water}</span><span>Flush</span>
          </button>
          <button id="m-seat-leave" class="m-seat-primary" type="button">
            <span class="m-ico">${ICONS.exit}</span><span id="m-seat-leave-lbl">Stand Up</span>
          </button>
        </div>
      </div>

      <!-- MODE: LADDER CLIMB -->
      <div id="m-ladder-layer" class="m-mode-layer m-ladder-layer">
        <div class="m-ladder-pad">
          <span class="m-ladder-title" id="m-ladder-status">Water Tank Ladder</span>
          <div class="m-ladder-btns">
            <button id="m-ladder-down" class="m-ladder-btn" data-hold="backward" type="button">
              <span class="m-ico">${ICONS.down}</span><span>DOWN</span>
            </button>
            <button id="m-ladder-rev" class="m-ladder-btn m-ladder-mid" type="button">
              <span class="m-ico">${ICONS.swap}</span><span>AUTO</span>
            </button>
            <button id="m-ladder-up" class="m-ladder-btn m-ladder-up" data-hold="forward" type="button">
              <span class="m-ico">${ICONS.jump}</span><span>UP</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Slide-Over Quick Explorer & Room Teleport Drawer -->
      <div id="m-drawer-backdrop" class="m-drawer-backdrop">
        <aside id="m-drawer" class="m-drawer" aria-label="Explorer Menu">
          <div class="m-drawer-head">
            <div>
              <div class="m-drawer-kicker">EXPLORER</div>
              <div class="m-drawer-title">Quick Controls & Rooms</div>
            </div>
            <button id="m-drawer-close" class="m-drawer-close" type="button" aria-label="Close Menu">✕</button>
          </div>
          <div class="m-drawer-scroll">
            <div class="m-drawer-section">
              <div class="m-section-lbl">ATMOSPHERE</div>
              <div class="m-seg-grid-3">
                <button class="m-drawer-pill" data-light="golden" type="button">🌅 Morning</button>
                <button class="m-drawer-pill" data-light="daylight" type="button">☀️ Noon</button>
                <button class="m-drawer-pill" data-light="evening" type="button">🌇 Sunset</button>
              </div>
            </div>
            <div class="m-drawer-section">
              <div class="m-section-lbl">SCENE & HELPERS</div>
              <div class="m-seg-grid-2">
                <button id="m-drw-roof" class="m-drawer-toggle active" type="button">🏠 Roof: ON</button>
                <button id="m-drw-ext" class="m-drawer-toggle active" type="button">🏘️ Exterior: ON</button>
                <button id="m-drw-furn" class="m-drawer-toggle active" type="button">🛋️ Furniture: ON</button>
                <button id="m-drw-labels" class="m-drawer-toggle" type="button">🏷️ Labels: OFF</button>
                <button id="m-drw-bloom" class="m-drawer-toggle" type="button">✨ Glow: OFF</button>
                <button id="m-drw-garage" class="m-drawer-toggle" type="button">🚗 Garage Door</button>
                <button id="m-drw-reset" class="m-drawer-toggle m-drawer-warn" type="button">📍 Reset to Gate</button>
              </div>
            </div>
            <div class="m-drawer-section">
              <div class="m-section-lbl">TELEPORT TO ROOM</div>
              <div id="m-teleport-grid" class="m-teleport-grid"></div>
            </div>
          </div>
        </aside>
      </div>

      <!-- Portrait Orientation Guard -->
      <div id="landscape-enforce-overlay" class="landscape-enforce-overlay" style="display: none;">
        <div class="rotate-phone-anim">
          <div class="phone-icon-device"></div>
        </div>
        <h2 class="rotate-title">Rotate to Landscape</h2>
        <p class="rotate-desc">Turn your phone sideways for full-screen <strong>Dual-Thumb Game Controls</strong>.</p>
        <div class="rotate-sub">Tap anywhere after rotating to enter fullscreen</div>
      </div>
    `;

    document.body.appendChild(this.container);
    this._cacheElements();
    this._adaptStartOverlay();
    this._renderTeleports();
  }

  _cacheElements() {
    const q = (sel) => this.container.querySelector(sel);
    this.joystickZone = q('#touch-joystick-zone');
    this.joystickBase = q('#touch-joystick-base');
    this.joystickKnob = q('#touch-joystick-knob');
    this.lookZone = q('#touch-look-zone');
    this.btnInteract = q('#btn-touch-interact');
    this.btnInteractLabel = q('#btn-interact-label');
    this.landscapeOverlay = q('#landscape-enforce-overlay');

    this.dom = {
      joyHint: q('#m-joy-dock-hint'),
      joyArc: q('#m-joy-dir-arc'),
      ctxWrap: q('#m-context-wrap'),
      ctxIco: q('#m-context-ico'),
      ctxKicker: q('#m-context-kicker'),
      topView: q('#m-top-view'),
      topViewIco: q('[data-slot="view-ico"]'),
      topViewLbl: q('[data-slot="view-lbl"]'),
      topSun: q('#m-top-sun'),
      topSunLbl: q('[data-slot="sun-lbl"]'),
      topMap: q('#m-top-map'),
      topMenu: q('#m-top-menu'),
      btnPov: q('#m-btn-pov'),
      povLbl: q('#m-pov-lbl'),
      btnSprint: q('#btn-touch-sprint'),
      btnJump: q('#btn-touch-jump'),
      driveGear: q('#m-drive-gear'),
      driveSpeed: q('#m-drive-speed'),
      steerFill: q('#m-steer-fill'),
      driveHorn: q('#m-drive-horn'),
      driveLights: q('#m-drive-lights'),
      driveGarage: q('#m-drive-garage'),
      driveCam: q('#m-drive-cam'),
      driveCamLbl: q('#m-drive-cam-lbl'),
      driveExit: q('#m-drive-exit'),
      floorAll: q('#m-floor-all'),
      floorGf: q('#m-floor-gf'),
      floor1f: q('#m-floor-1f'),
      orbitRoof: q('#m-orbit-roof'),
      orbitFurn: q('#m-orbit-furn'),
      orbitLabels: q('#m-orbit-labels'),
      orbitWalk: q('#m-orbit-walk'),
      seatTag: q('#m-seat-tag'),
      seatFlush: q('#m-seat-flush'),
      seatLeave: q('#m-seat-leave'),
      seatLeaveLbl: q('#m-seat-leave-lbl'),
      ladderRev: q('#m-ladder-rev'),
      ladderStatus: q('#m-ladder-status'),
      drawerBackdrop: q('#m-drawer-backdrop'),
      drawerClose: q('#m-drawer-close'),
      drwRoof: q('#m-drw-roof'),
      drwExt: q('#m-drw-ext'),
      drwFurn: q('#m-drw-furn'),
      drwLabels: q('#m-drw-labels'),
      drwBloom: q('#m-drw-bloom'),
      drwGarage: q('#m-drw-garage'),
      drwReset: q('#m-drw-reset'),
      teleportGrid: q('#m-teleport-grid')
    };
  }

  _adaptStartOverlay() {
    const startBtn = document.getElementById('btn-start');
    if (startBtn) {
      const textSpan = startBtn.querySelector('.btn-text');
      if (textSpan) textSpan.textContent = 'TAP TO EXPLORE';
      startBtn.addEventListener('click', () => this.requestFullscreenMode());
      startBtn.addEventListener('touchend', () => this.requestFullscreenMode());
    }
    const controlsHint = document.querySelector('.controls-hint');
    if (controlsHint) {
      controlsHint.innerHTML = '<span>Left thumb <strong>Walk / Steer</strong> &bull; Right thumb <strong>Look / Pedals</strong> &bull; Top bar <strong>Dollhouse &amp; Rooms</strong></span>';
    }
  }

  setTeleports(teleports = []) {
    this._teleports = Array.isArray(teleports) ? teleports : [];
    this._renderTeleports();
  }

  _renderTeleports() {
    const grid = this.dom?.teleportGrid;
    if (!grid) return;
    grid.innerHTML = '';
    for (let i = 0; i < this._teleports.length; i++) {
      const item = this._teleports[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'm-tp-btn';
      btn.textContent = item.label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setDrawerOpen(false);
        this.engine.teleport(item.x, item.y_spec, item.elev);
      });
      grid.appendChild(btn);
    }
  }

  bindEvents() {
    // 1. Virtual Thumbstick (Left Walk Half)
    this.joystickZone.addEventListener('touchstart', (e) => {
      if (this._currentMode !== 'walk') return;
      e.preventDefault();
      if (this.joystickTouchId !== null) return;

      const touch = e.changedTouches[0];
      this.joystickTouchId = touch.identifier;
      this.joystickOrigin = { x: touch.clientX, y: touch.clientY };

      this.joystickBase.style.left = `${touch.clientX}px`;
      this.joystickBase.style.top = `${touch.clientY}px`;
      this.joystickBase.classList.add('active');
      if (this.dom.joyHint) this.dom.joyHint.classList.add('hidden');
      this.joystickKnob.style.transform = 'translate(-50%, -50%)';
      this.updateJoystick(touch.clientX, touch.clientY);
    }, { passive: false });

    // 2. Look Swipe Zone (Right Half in walk/seated/ladder/cockpit)
    this.lookZone.addEventListener('touchstart', (e) => {
      if (e.target.closest('.m-mode-layer, .m-context-wrap, .m-top-bar, .m-drawer-backdrop')) return;
      if (this._currentMode === 'dollhouse') return;
      e.preventDefault();

      if (this.lookTouchId !== null) return;
      const touch = e.changedTouches[0];
      this.lookTouchId = touch.identifier;
      this.lastLookX = touch.clientX;
      this.lastLookY = touch.clientY;
      this.touchStartTime = Date.now();
      this.touchStartPos = { x: touch.clientX, y: touch.clientY };
    }, { passive: false });

    // 3. Multi-touch Hold Pads (Steer Left/Right, Gas/Brake/Handbrake, Jump, Ladder Up/Down)
    // Supports smooth thumb sliding across steering paddles or pedals!
    const syncHoldInputs = () => {
      const counts = this._heldCounts;
      counts.forward = 0;
      counts.backward = 0;
      counts.left = 0;
      counts.right = 0;
      counts.jump = 0;

      for (const btn of this.container.querySelectorAll('[data-hold]')) {
        btn.classList.remove('pressed');
      }
      for (const btn of this._padTouches.values()) {
        if (!btn) continue;
        const key = btn.dataset.hold;
        if (key && key in counts) {
          counts[key]++;
          btn.classList.add('pressed');
        }
      }
      if (this.engine.input) {
        if (this.joystickTouchId === null) {
          this.engine.input.keys.forward = counts.forward > 0;
          this.engine.input.keys.backward = counts.backward > 0;
          this.engine.input.keys.left = counts.left > 0;
          this.engine.input.keys.right = counts.right > 0;
        }
        this.engine.input.keys.jump = counts.jump > 0;
      }
    };

    const resolveHoldTarget = (clientX, clientY, fallbackEl) => {
      const el = document.elementFromPoint(clientX, clientY);
      const pad = el?.closest ? el.closest('[data-hold]') : null;
      if (pad && this.container.contains(pad)) return pad;
      if (fallbackEl?.dataset?.hold) return fallbackEl;
      return null;
    };

    this.container.addEventListener('touchstart', (e) => {
      const holdBtn = e.target.closest('[data-hold]');
      if (!holdBtn) return;
      e.preventDefault();
      e.stopPropagation();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        this._padTouches.set(t.identifier, holdBtn);
      }
      syncHoldInputs();
    }, { passive: false });

    // Mouse fallback for desktop testing
    this.container.addEventListener('mousedown', (e) => {
      const holdBtn = e.target.closest('[data-hold]');
      if (!holdBtn) return;
      e.preventDefault();
      this._padTouches.set('mouse', holdBtn);
      syncHoldInputs();
    });
    this._addManagedListener(window, 'mouseup', () => {
      if (this._padTouches.has('mouse')) {
        this._padTouches.delete('mouse');
        syncHoldInputs();
      }
    });

    this._addManagedListener(window, 'touchmove', (e) => {
      let padsDirty = false;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === this.joystickTouchId) {
          e.preventDefault();
          this.updateJoystick(t.clientX, t.clientY);
        } else if (t.identifier === this.lookTouchId) {
          e.preventDefault();
          this.updateLook(t.clientX, t.clientY);
        } else if (this._padTouches.has(t.identifier)) {
          e.preventDefault();
          const prev = this._padTouches.get(t.identifier);
          const next = resolveHoldTarget(t.clientX, t.clientY, prev);
          if (next !== prev) {
            this._padTouches.set(t.identifier, next);
            padsDirty = true;
          }
        }
      }
      if (padsDirty) syncHoldInputs();
    }, { passive: false });

    const handleTouchFinish = (e) => {
      let padsDirty = false;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === this.joystickTouchId) {
          this.releaseJoystick();
        } else if (t.identifier === this.lookTouchId) {
          if (this._currentMode === 'walk') {
            const elapsed = Date.now() - this.touchStartTime;
            const dist = Math.hypot(t.clientX - this.touchStartPos.x, t.clientY - this.touchStartPos.y);
            if (elapsed < 260 && dist < 12) {
              this.engine.handleInteraction();
            }
          }
          this.lookTouchId = null;
        } else if (this._padTouches.has(t.identifier)) {
          this._padTouches.delete(t.identifier);
          padsDirty = true;
        }
      }
      if (padsDirty) syncHoldInputs();
    };

    this._addManagedListener(window, 'touchend', handleTouchFinish, { passive: false });
    this._addManagedListener(window, 'touchcancel', handleTouchFinish, { passive: false });

    // 4. Discrete Action Buttons
    const bindTap = (el, handler) => {
      if (!el) return;
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        handler(e);
      });
    };

    // Context Interact Button (Walk mode)
    bindTap(this.btnInteract, () => this.engine.handleInteraction());

    // Top Strip Controls
    bindTap(this.dom.topView, () => this.engine.toggleView());
    bindTap(this.dom.topSun, () => this.engine.cycleLightingMood());
    bindTap(this.dom.topMap, () => {
      this.mapVisible = !this.mapVisible;
      const mapWidget = document.getElementById('minimap-widget');
      if (mapWidget) mapWidget.classList.toggle('mobile-hidden', !this.mapVisible);
      this.dom.topMap.classList.toggle('active', this.mapVisible);
    });
    bindTap(this.dom.topMenu, () => this.setDrawerOpen(!this.drawerOpen));

    // Tap Minimap widget itself on mobile to collapse/restore cleanly
    const mapWidget = document.getElementById('minimap-widget');
    if (mapWidget) {
      mapWidget.addEventListener('click', (e) => {
        e.stopPropagation();
        this.mapVisible = false;
        mapWidget.classList.add('mobile-hidden');
        if (this.dom.topMap) this.dom.topMap.classList.remove('active');
      });
    }

    // Walk Secondary Actions
    bindTap(this.dom.btnPov, () => {
      const label = this.engine.cameraCtrl.cyclePOV();
      this.engine.ui.showToast(`Perspective: ${label}`);
    });
    bindTap(this.dom.btnSprint, () => {
      this.sprintActive = !this.sprintActive;
      if (this.engine.input) this.engine.input.keys.sprint = this.sprintActive;
      this.dom.btnSprint.classList.toggle('active', this.sprintActive);
      this.engine.ui.showToast(this.sprintActive ? '⚡ Run Mode: ON' : '🚶 Walk Mode: ON');
    });

    // Vehicle Actions
    bindTap(this.dom.driveHorn, () => this.engine.vehicleManager?.playHorn());
    bindTap(this.dom.driveLights, () => this.engine.vehicleManager?.toggleHeadlights(this.engine.ui));
    bindTap(this.dom.driveGarage, () => this.engine.vehicleManager?.toggleGarageDoor(this.engine.doorManager, this.engine.ui));
    bindTap(this.dom.driveCam, () => this.engine.vehicleManager?.toggleCameraPOV(this.engine.ui));
    bindTap(this.dom.driveExit, () => {
      this.releaseAllTouches();
      this.engine.vehicleManager?.exitCar(this.engine.player, this.engine.avatar, this.engine.cameraCtrl, this.engine.ui);
    });

    // Dollhouse Architectural Dock
    bindTap(this.dom.floorAll, () => this.engine.setFloorFilter('all', false));
    bindTap(this.dom.floorGf, () => this.engine.setFloorFilter('ground_floor', false));
    bindTap(this.dom.floor1f, () => this.engine.setFloorFilter('first_floor', false));
    bindTap(this.dom.orbitRoof, () => this.engine.toggleRoof());
    bindTap(this.dom.orbitFurn, () => this.engine.toggleFurniture());
    bindTap(this.dom.orbitLabels, () => this.engine.toggleLabels());
    bindTap(this.dom.orbitWalk, () => this.engine.toggleView());

    // Seated Mode Actions
    bindTap(this.dom.seatFlush, () => {
      const fm = this.engine.furnitureManager;
      if (fm?.activeItem?.type === 'toilet') {
        fm.flushToilet(fm.activeItem);
      }
    });
    bindTap(this.dom.seatLeave, () => {
      this.engine.furnitureManager?.leaveItem(this.engine.player, this.engine.avatar, this.engine.cameraCtrl, this.engine.ui);
    });

    // Ladder Reverse Direction
    bindTap(this.dom.ladderRev, () => this.engine.player?.triggerLadderInteract(this.engine.ui));

    // Drawer Backdrop & Controls
    bindTap(this.dom.drawerClose, () => this.setDrawerOpen(false));
    if (this.dom.drawerBackdrop) {
      this.dom.drawerBackdrop.addEventListener('click', (e) => {
        if (e.target === this.dom.drawerBackdrop) this.setDrawerOpen(false);
      });
    }
    for (const btn of this.container.querySelectorAll('[data-light]')) {
      bindTap(btn, () => {
        this.engine.applyLightingMood(btn.dataset.light, true);
      });
    }
    bindTap(this.dom.drwRoof, () => this.engine.toggleRoof());
    bindTap(this.dom.drwExt, () => this.engine.toggleExterior());
    bindTap(this.dom.drwFurn, () => this.engine.toggleFurniture());
    bindTap(this.dom.drwLabels, () => this.engine.toggleLabels());
    bindTap(this.dom.drwBloom, () => {
      const on = this.engine.sceneManager.togglePostFX();
      this.engine.ui.showToast(`Cinema Glow (Bloom): ${on ? 'ON' : 'OFF'}`);
    });
    bindTap(this.dom.drwGarage, () => this.engine.vehicleManager?.toggleGarageDoor(this.engine.doorManager, this.engine.ui));
    bindTap(this.dom.drwReset, () => {
      this.setDrawerOpen(false);
      this.engine.resetPlayer();
    });

    // Portrait Overlay Fullscreen Entry
    if (this.landscapeOverlay) {
      this.landscapeOverlay.addEventListener('click', () => this.requestFullscreenMode());
      this.landscapeOverlay.addEventListener('touchend', () => this.requestFullscreenMode());
    }
  }

  setDrawerOpen(open) {
    this.drawerOpen = !!open;
    this.container.classList.toggle('is-drawer-open', this.drawerOpen);
    if (this.dom.drawerBackdrop) {
      this.dom.drawerBackdrop.classList.toggle('open', this.drawerOpen);
    }
    if (this.dom.topMenu) {
      this.dom.topMenu.classList.toggle('active', this.drawerOpen);
    }
    if (this.drawerOpen) {
      this.releaseAllTouches();
    }
  }

  releaseJoystick() {
    this.joystickTouchId = null;
    this.joystickVector.x = 0;
    this.joystickVector.y = 0;
    if (this.joystickBase) this.joystickBase.classList.remove('active');
    if (this.dom.joyHint) this.dom.joyHint.classList.remove('hidden');
    if (this.joystickKnob) this.joystickKnob.style.transform = 'translate(-50%, -50%)';
    if (this.engine.input) {
      this.engine.input.moveVector.x = 0;
      this.engine.input.moveVector.y = 0;
      this.engine.input.keys.forward = false;
      this.engine.input.keys.backward = false;
      this.engine.input.keys.left = false;
      this.engine.input.keys.right = false;
    }
  }

  releaseAllTouches() {
    this.releaseJoystick();
    this.lookTouchId = null;
    if (this._padTouches.size > 0) {
      this._padTouches.clear();
      for (const btn of this.container.querySelectorAll('[data-hold]')) {
        btn.classList.remove('pressed');
      }
    }
    if (this.engine.input) {
      this.engine.input.keys.jump = false;
      this.engine.input.keys.forward = false;
      this.engine.input.keys.backward = false;
      this.engine.input.keys.left = false;
      this.engine.input.keys.right = false;
    }
  }

  setOrbitMode(isOrbit) {
    if (!this.isTouchDevice) return;
    if (isOrbit) {
      this.releaseAllTouches();
    }
    this._syncTouchZones();
  }

  _syncTouchZones() {
    const mode = this._currentMode;
    const isDrivingChase = mode === 'drive' && this.engine.vehicleManager?.cameraMode !== 'cockpit';
    const allowJoystick = mode === 'walk';
    const allowLook = mode === 'walk' || mode === 'seated' || mode === 'ladder' || (mode === 'drive' && !isDrivingChase);

    if (this.joystickZone) {
      this.joystickZone.style.pointerEvents = allowJoystick ? 'auto' : 'none';
      this.joystickZone.style.visibility = allowJoystick ? 'visible' : 'hidden';
    }
    if (this.lookZone) {
      this.lookZone.style.pointerEvents = allowLook ? 'auto' : 'none';
      this.lookZone.style.width = (mode === 'seated' || mode === 'ladder' || mode === 'drive') ? '100%' : '54%';
    }
  }

  updateJoystick(clientX, clientY) {
    const dx = clientX - this.joystickOrigin.x;
    const dy = clientY - this.joystickOrigin.y;
    const dist = Math.hypot(dx, dy);

    const clampedDist = Math.min(dist, this.joystickRadius);
    const angle = Math.atan2(dy, dx);

    const knobX = Math.cos(angle) * clampedDist;
    const knobY = Math.sin(angle) * clampedDist;

    this.joystickKnob.style.transform = `translate(calc(-50% + ${knobX}px), calc(-50% + ${knobY}px))`;
    if (this.dom.joyArc) {
      if (dist > 8) {
        const deg = (angle * 180) / Math.PI + 90;
        this.dom.joyArc.style.opacity = String(Math.min(1, clampedDist / this.joystickRadius));
        this.dom.joyArc.style.transform = `rotate(${deg}deg)`;
      } else {
        this.dom.joyArc.style.opacity = '0';
      }
    }

    const normX = knobX / this.joystickRadius;
    const normY = knobY / this.joystickRadius;
    this.joystickVector.x = normX;
    this.joystickVector.y = normY;

    if (this.engine.input) {
      this.engine.input.moveVector.x = normX;
      this.engine.input.moveVector.y = normY;
      this.engine.input.keys.forward = normY < -0.25;
      this.engine.input.keys.backward = normY > 0.25;
      this.engine.input.keys.left = normX < -0.25;
      this.engine.input.keys.right = normX > 0.25;
    }
  }

  updateLook(clientX, clientY) {
    if (!this.engine.cameraCtrl || this.engine.cameraCtrl.isOrbitMode) return;
    if (this._currentMode === 'drive' && this.engine.vehicleManager?.cameraMode !== 'cockpit') return;

    const deltaX = clientX - this.lastLookX;
    const deltaY = clientY - this.lastLookY;
    this.lastLookX = clientX;
    this.lastLookY = clientY;

    this.engine.cameraCtrl.rotate(
      deltaX * this.lookSensitivity,
      deltaY * this.lookSensitivity
    );
  }

  _resolveMode() {
    if (this.engine.cameraCtrl?.isOrbitMode) return 'dollhouse';
    if (this.engine.vehicleManager?.isDriving) return 'drive';
    if (this.engine.player?.isClimbingLadder) return 'ladder';
    if (this.engine.furnitureManager && this.engine.furnitureManager.activeState !== 'none') return 'seated';
    return 'walk';
  }

  update(delta, activeInteractCandidate) {
    if (!this.isTouchDevice) return;

    const nextMode = this._resolveMode();
    if (nextMode !== this._currentMode) {
      this._currentMode = nextMode;
      this.container.dataset.mode = nextMode;
      this.releaseAllTouches();
      this._syncTouchZones();
    } else if (nextMode === 'drive') {
      // Cockpit vs Chase cam changes whether windshield swipe-to-look is active
      this._syncTouchZones();
    }

    // Update Reticle (center precision dot with target feedback)
    const crosshair = this.engine.ui?.elements?.crosshair;
    if (crosshair) {
      const hideCrosshair = nextMode === 'dollhouse' || nextMode === 'drive' ||
        (nextMode === 'seated' && this.engine.furnitureManager?.activeState === 'sleeping');
      crosshair.classList.toggle('m-hidden', hideCrosshair);
      const hasHit = !!(activeInteractCandidate && activeInteractCandidate.isDirectHit && nextMode === 'walk');
      if (hasHit !== this._lastDirectHit) {
        this._lastDirectHit = hasHit;
        crosshair.classList.toggle('has-target', hasHit);
      }
    }

    // 1. Contextual Walk Interaction Pill
    if (nextMode === 'walk' && activeInteractCandidate && activeInteractCandidate.prompt) {
      const cleanPrompt = activeInteractCandidate.prompt.replace(/\[[^\]]*\]/g, '').trim();
      const key = `${activeInteractCandidate.system}|${cleanPrompt}`;
      if (key !== this._lastWinnerKey) {
        this._lastWinnerKey = key;
        const iconKey = SYSTEM_ICON_KEY[activeInteractCandidate.system] || 'interact';
        if (this.dom.ctxIco) this.dom.ctxIco.innerHTML = ICONS[iconKey] || ICONS.interact;
        if (this.dom.ctxKicker) {
          this.dom.ctxKicker.textContent = activeInteractCandidate.system === 'vehicle'
            ? 'VEHICLE'
            : activeInteractCandidate.system === 'ladder'
              ? 'ROOF ACCESS'
              : 'TAP TO INTERACT';
        }
        if (this.btnInteractLabel) this.btnInteractLabel.textContent = cleanPrompt;
        if (this.dom.ctxWrap) this.dom.ctxWrap.classList.add('visible');
      }
    } else if (this._lastWinnerKey !== '') {
      this._lastWinnerKey = '';
      if (this.dom.ctxWrap) this.dom.ctxWrap.classList.remove('visible');
    }

    // 2. Drive Instrument Cluster (Speedometer, Gear, Steer bar, Garage & Lights state)
    if (nextMode === 'drive' && this.engine.vehicleManager) {
      const vm = this.engine.vehicleManager;
      const kmh = Math.round(Math.abs(vm.velocity) * 0.92);
      if (kmh !== this._lastSpeedKmh) {
        this._lastSpeedKmh = kmh;
        if (this.dom.driveSpeed) this.dom.driveSpeed.textContent = String(kmh);
      }
      const gear = Math.abs(vm.velocity) < 0.3 ? 'P' : (vm.velocity > 0 ? 'D' : 'R');
      if (gear !== this._lastGear) {
        this._lastGear = gear;
        if (this.dom.driveGear) {
          this.dom.driveGear.textContent = gear;
          this.dom.driveGear.dataset.gear = gear;
        }
      }
      const steerPct = Math.round((vm.steerAngle / Math.max(vm.maxSteerAngle || 0.56, 0.01)) * -42);
      if (steerPct !== this._lastSteerPct) {
        this._lastSteerPct = steerPct;
        if (this.dom.steerFill) this.dom.steerFill.style.transform = `translateX(calc(-50% + ${steerPct}px))`;
      }
    }

    // 3. Seated / Sleeping Dock
    if (nextMode === 'seated' && this.engine.furnitureManager) {
      const fm = this.engine.furnitureManager;
      const isSleeping = fm.activeState === 'sleeping';
      const isToilet = fm.activeItem?.type === 'toilet';
      const seatKey = `${fm.activeState}|${fm.activeItem?.name || ''}|${isToilet ? 1 : 0}`;
      if (seatKey !== this._lastSeatState) {
        this._lastSeatState = seatKey;
        if (this.dom.seatTag) this.dom.seatTag.textContent = fm.activeItem?.name || (isSleeping ? 'Bed' : 'Seated');
        if (this.dom.seatLeaveLbl) this.dom.seatLeaveLbl.textContent = isSleeping ? 'Wake Up' : 'Stand Up';
        if (this.dom.seatFlush) this.dom.seatFlush.style.display = isToilet ? 'inline-flex' : 'none';
      }
    }

    // 4. Ladder Climb Status
    if (nextMode === 'ladder' && this.engine.player && this.dom.ladderStatus) {
      const ls = this.engine.player.ladderState;
      const txt = (ls === 'auto_up' || ls === 'mounting_top') ? 'Climbing Up...'
        : (ls === 'auto_down' || ls === 'dismounting_top') ? 'Climbing Down...'
        : 'On Ladder Rungs';
      if (this.dom.ladderStatus.textContent !== txt) this.dom.ladderStatus.textContent = txt;
    }

    // 5. Dirty-checked Engine Global UI States (View, Sun, Floors, Roof, Furn, Labels, Bloom, POV, Car HUD buttons)
    const cam = this.engine.cameraCtrl;
    const g2 = this.engine.doorManager?.doors?.find(d => d.id === 'G2');
    const vm = this.engine.vehicleManager;
    const presetId = this.engine.lighting?.currentPresetId || 'golden';
    const pov = cam ? cam.getPOVMode() : 'first_person';
    const extOn = this.engine.environment?.isExteriorVisible ? (this.engine.environment.isExteriorVisible() ? 1 : 0) : 1;
    const stateSig = [
      nextMode,
      this.engine.furnitureManager?.activeState || 'none',
      this.engine.currentFloorFilter || 'all',
      this.engine.roofVisible ? 1 : 0,
      extOn,
      this.engine.furnitureVisible ? 1 : 0,
      this.engine.labelsVisible ? 1 : 0,
      this.engine.sceneManager?.postFXEnabled ? 1 : 0,
      presetId,
      pov,
      vm?.headlightsOn ? 1 : 0,
      vm?.cameraMode || 'cockpit',
      g2?.isOpen ? 1 : 0
    ].join('|');

    if (stateSig !== this._lastStateSig) {
      this._lastStateSig = stateSig;
      this._syncStateDom(nextMode, presetId, pov, g2, vm);
    }
  }

  _syncStateDom(mode, presetId, pov, g2, vm) {
    const isOrbit = mode === 'dollhouse';
    const floor = this.engine.currentFloorFilter || 'all';
    const roofOn = !!this.engine.roofVisible;
    const furnOn = !!this.engine.furnitureVisible;
    const labelsOn = !!this.engine.labelsVisible;
    const bloomOn = !!this.engine.sceneManager?.postFXEnabled;

    // Top-left HUD Mode Badge (reflects all 5 mobile gameplay modes)
    const modeBadge = this.engine.ui?.elements?.modeBadge;
    if (modeBadge) {
      const seatLabel = this.engine.furnitureManager?.activeState === 'sleeping' ? 'Resting' : 'Seated';
      const badgeMap = {
        walk: ['Walk', 'fps'],
        drive: ['Drive', 'drive'],
        dollhouse: ['Dollhouse', 'orbit'],
        seated: [seatLabel, 'seated'],
        ladder: ['Ladder', 'ladder']
      };
      const [label, cls] = badgeMap[mode] || ['Walk', 'fps'];
      modeBadge.textContent = label;
      modeBadge.className = `hud-badge ${cls}`;
    }

    // Top Strip
    if (this.dom.topView) {
      this.dom.topView.classList.toggle('active-orbit', isOrbit);
      if (this.dom.topViewIco) this.dom.topViewIco.innerHTML = isOrbit ? ICONS.walk : ICONS.orbit;
      if (this.dom.topViewLbl) this.dom.topViewLbl.textContent = isOrbit ? 'Walk' : 'Dollhouse';
    }
    if (this.dom.topSunLbl) {
      this.dom.topSunLbl.textContent = presetId === 'daylight' ? 'Noon' : presetId === 'evening' ? 'Sunset' : 'Morning';
    }

    // Walk POV badge
    if (this.dom.povLbl) {
      this.dom.povLbl.textContent = pov === 'third_person_back' ? '3RD' : pov === 'third_person_front' ? 'SELFIE' : '1ST';
    }

    // Drive Buttons
    if (vm) {
      if (this.dom.driveLights) this.dom.driveLights.classList.toggle('active', !!vm.headlightsOn);
      if (this.dom.driveCamLbl) this.dom.driveCamLbl.textContent = vm.cameraMode === 'chase' ? 'CHASE' : 'HOOD';
    }
    if (this.dom.driveGarage) this.dom.driveGarage.classList.toggle('active', !!g2?.isOpen);

    // Dollhouse Dock
    if (this.dom.floorAll) this.dom.floorAll.classList.toggle('active', floor === 'all');
    if (this.dom.floorGf) this.dom.floorGf.classList.toggle('active', floor === 'ground_floor');
    if (this.dom.floor1f) this.dom.floor1f.classList.toggle('active', floor === 'first_floor');
    if (this.dom.orbitRoof) this.dom.orbitRoof.classList.toggle('active', roofOn);
    if (this.dom.orbitFurn) this.dom.orbitFurn.classList.toggle('active', furnOn);
    if (this.dom.orbitLabels) this.dom.orbitLabels.classList.toggle('active', labelsOn);

    // Drawer States
    const extOn = this.engine.environment?.isExteriorVisible ? !!this.engine.environment.isExteriorVisible() : true;
    if (this.dom.drwRoof) {
      this.dom.drwRoof.classList.toggle('active', roofOn);
      this.dom.drwRoof.textContent = `🏠 Roof: ${roofOn ? 'ON' : 'OFF'}`;
    }
    if (this.dom.drwExt) {
      this.dom.drwExt.classList.toggle('active', extOn);
      this.dom.drwExt.textContent = `🏘️ Exterior: ${extOn ? 'ON' : 'OFF'}`;
    }
    if (this.dom.drwFurn) {
      this.dom.drwFurn.classList.toggle('active', furnOn);
      this.dom.drwFurn.textContent = `🛋️ Furniture: ${furnOn ? 'ON' : 'OFF'}`;
    }
    if (this.dom.drwLabels) {
      this.dom.drwLabels.classList.toggle('active', labelsOn);
      this.dom.drwLabels.textContent = `🏷️ Labels: ${labelsOn ? 'ON' : 'OFF'}`;
    }
    if (this.dom.drwBloom) {
      this.dom.drwBloom.classList.toggle('active', bloomOn);
      this.dom.drwBloom.textContent = `✨ Glow: ${bloomOn ? 'ON' : 'OFF'}`;
    }
    if (this.dom.drwGarage) {
      this.dom.drwGarage.classList.toggle('active', !!g2?.isOpen);
      this.dom.drwGarage.textContent = `🚗 Garage: ${g2?.isOpen ? 'OPEN' : 'CLOSED'}`;
    }
    for (const btn of this.container.querySelectorAll('[data-light]')) {
      btn.classList.toggle('active', btn.dataset.light === presetId);
    }
  }

  checkOrientation() {
    if (!this.isTouchDevice) return;
    const isPortrait = window.innerHeight > window.innerWidth;
    if (this.landscapeOverlay) {
      this.landscapeOverlay.style.display = isPortrait ? 'flex' : 'none';
    }
    this.container.classList.toggle('is-portrait', isPortrait);
    if (isPortrait) {
      this.releaseAllTouches();
    }
  }

  requestFullscreenMode() {
    if (!this.isTouchDevice) return;
    const docEl = document.documentElement;
    const isFullscreen = !!(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement
    );
    if (!isFullscreen) {
      const enter = docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.mozRequestFullScreen || docEl.msRequestFullscreen;
      if (enter) {
        try {
          const promise = enter.call(docEl);
          if (promise && promise.catch) promise.catch(() => {});
        } catch (_) {}
      }
    }
    if (screen.orientation && screen.orientation.lock) {
      try {
        screen.orientation.lock('landscape').catch(() => {});
      } catch (_) {}
    }
  }

  destroy() {
    this.releaseAllTouches();
    if (this._boundListeners) {
      for (let i = 0; i < this._boundListeners.length; i++) {
        const { target, type, fn, options } = this._boundListeners[i];
        target.removeEventListener(type, fn, options);
      }
      this._boundListeners.length = 0;
    }
    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
  }
}
