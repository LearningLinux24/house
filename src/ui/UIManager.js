import { WORLD_SCALE } from '../config/constants.js';
import { checkIsTouchDevice } from '../controls/TouchControls.js';

export class UIManager {
  constructor(options = {}) {
    this.options = options;
    this.isTouchDevice = checkIsTouchDevice();

    // DOM Elements
    this.elements = {
      // Screens & Overlays
      blocker: document.getElementById('blocker'),
      loadingScreen: document.getElementById('loading-screen'),
      progressBar: document.getElementById('loading-progress-bar'),
      btnStart: document.getElementById('btn-start'),
      crosshair: document.getElementById('crosshair'),

      // Top-Left Mini HUD
      hudRoom: document.getElementById('hud-room'),
      hudFloor: document.getElementById('hud-floor'),
      modeBadge: document.getElementById('hud-mode-badge'),

      // Interaction Prompt
      interactionPrompt: document.getElementById('interaction-prompt'),
      interactionLabel: document.getElementById('interaction-label'),

      // Top-Right Minimap
      minimapCanvas: document.getElementById('minimap-canvas'),
      minimapTitle: document.querySelector('.minimap-title'),

      // Keybinds Modal & Badge (Desktop)
      keybindsModal: document.getElementById('keybinds-modal'),
      keybindsBadge: document.getElementById('keybinds-badge'),
      btnCloseKeybinds: document.getElementById('btn-close-keybinds'),

      // Layer Controls (referenced for state synchronization)
      btnToggleRoof: document.getElementById('btn-toggle-roof'),
      btnToggleLabels: document.getElementById('btn-toggle-labels'),
      btnTogglePrompts: document.getElementById('btn-toggle-prompts'),
      btnToggleFurniture: document.getElementById('btn-toggle-furniture'),

      // Floor Level Controls
      btnFloorAll: document.getElementById('btn-floor-all'),
      btnFloorGf: document.getElementById('btn-floor-gf'),
      btnFloorFf: document.getElementById('btn-floor-ff'),

      // Navigation Controls
      btnToggleView: document.getElementById('btn-toggle-view'),
      btnReset: document.getElementById('btn-reset'),

      // Teleport buttons container
      teleportButtons: document.getElementById('teleport-buttons'),

      // Bottom Status Bar
      bottomStatusRoom: document.getElementById('status-room'),
      bottomStatusCoords: document.getElementById('status-coords'),
      bottomStatusElev: document.getElementById('status-elev'),
      bottomStatusFps: document.getElementById('status-fps')
    };

    // Minimap context, static layer cache & DOM dirty-check state
    if (this.elements.minimapCanvas) {
      this.minimapCtx = this.elements.minimapCanvas.getContext('2d');
    }
    this.zones = options.zones || [];
    this._minimapBgCache = new Map();
    this._hudCache = {};
    this._promptVisibleState = null;
    this._lastPromptText = '';
    this._lastToastAtMs = 0;

    // State tracking
    this.roofVisible = true;
    this.labelsVisible = false;
    this.furnitureVisible = true;
    this.isOrbitMode = false;
    this.isKeybindsModalOpen = false;

    // Callbacks
    this.onStart = options.onStart || (() => {});
    this.onToggleView = options.onToggleView || (() => {});
    this.onToggleRoof = options.onToggleRoof || (() => {});
    this.onToggleLabels = options.onToggleLabels || (() => {});
    this.onTogglePrompts = options.onTogglePrompts || (() => {});
    this.onToggleFurniture = options.onToggleFurniture || (() => {});
    this.onFloorFilter = options.onFloorFilter || (() => {});
    this.onReset = options.onReset || (() => {});
    this.onTeleport = options.onTeleport || (() => {});
    this.onToggleKeybinds = options.onToggleKeybinds || (() => {});

    if (this.isTouchDevice && this.elements.modeBadge) {
      this.elements.modeBadge.textContent = 'Walk';
    }

    this.initEvents();
    this.initLoadingSequence();
  }

  initEvents() {
    // Start button
    if (this.elements.btnStart) {
      const handleStart = (e) => {
        if (e) e.preventDefault();
        this.hideBlocker();
        this.onStart();
      };
      this.elements.btnStart.addEventListener('click', handleStart);
      this.elements.btnStart.addEventListener('touchend', handleStart);
    }

    // Keybinds Badge click
    if (this.elements.keybindsBadge) {
      this.elements.keybindsBadge.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleKeybinds();
      });
    }

    // Keybinds Close button
    if (this.elements.btnCloseKeybinds) {
      this.elements.btnCloseKeybinds.addEventListener('click', (e) => {
        e.stopPropagation();
        this.closeKeybinds();
      });
    }

    // Click backdrop to close Keybinds
    if (this.elements.keybindsModal) {
      this.elements.keybindsModal.addEventListener('click', (e) => {
        if (e.target === this.elements.keybindsModal) {
          this.closeKeybinds();
        }
      });
    }

    // Layer toggles
    if (this.elements.btnToggleRoof) {
      this.elements.btnToggleRoof.addEventListener('click', () => {
        this.onToggleRoof();
      });
    }

    if (this.elements.btnToggleLabels) {
      this.elements.btnToggleLabels.addEventListener('click', () => {
        this.onToggleLabels();
      });
    }

    if (this.elements.btnTogglePrompts) {
      this.elements.btnTogglePrompts.addEventListener('click', () => {
        this.onTogglePrompts();
      });
    }

    if (this.elements.btnToggleFurniture) {
      this.elements.btnToggleFurniture.addEventListener('click', () => {
        this.onToggleFurniture();
      });
    }

    // Floor filter toggles
    const setupFloorBtn = (btn, filterName) => {
      if (!btn) return;
      btn.addEventListener('click', () => {
        ['btnFloorAll', 'btnFloorGf', 'btnFloorFf'].forEach(k => {
          if (this.elements[k]) this.elements[k].classList.remove('active');
        });
        btn.classList.add('active');
        this.onFloorFilter(filterName);
      });
    };
    setupFloorBtn(this.elements.btnFloorAll, 'all');
    setupFloorBtn(this.elements.btnFloorGf, 'ground_floor');
    setupFloorBtn(this.elements.btnFloorFf, 'first_floor');

    // Navigation toggles
    if (this.elements.btnToggleView) {
      this.elements.btnToggleView.addEventListener('click', () => {
        this.onToggleView();
      });
    }

    if (this.elements.btnReset) {
      this.elements.btnReset.addEventListener('click', () => {
        this.onReset();
      });
    }
  }

  initLoadingSequence() {
    let progress = 0;
    const interval = setInterval(() => {
      progress += 15;
      if (this.elements.progressBar) {
        this.elements.progressBar.style.width = `${Math.min(progress, 100)}%`;
      }
      if (progress >= 100) {
        clearInterval(interval);
        setTimeout(() => {
          if (this.elements.loadingScreen) {
            this.elements.loadingScreen.classList.add('fade-out');
            setTimeout(() => {
              this.elements.loadingScreen.style.display = 'none';
            }, 500);
          }
        }, 300);
      }
    }, 40);
  }

  populateTeleports(teleportList) {
    if (!this.elements.teleportButtons) return;
    this.elements.teleportButtons.innerHTML = '';

    teleportList.forEach(item => {
      const btn = document.createElement('button');
      btn.className = 'teleport-btn';
      btn.innerHTML = item.label;
      btn.addEventListener('click', () => {
        this.onTeleport(item.x, item.y_spec, item.elev);
      });
      this.elements.teleportButtons.appendChild(btn);
    });
  }

  toggleKeybinds() {
    if (this.isKeybindsModalOpen) {
      this.closeKeybinds();
    } else {
      this.openKeybinds();
    }
  }

  openKeybinds() {
    if (!this.elements.keybindsModal) return;
    this.isKeybindsModalOpen = true;
    this.elements.keybindsModal.style.display = 'flex';
    this.onToggleKeybinds(true);
  }

  closeKeybinds() {
    if (!this.elements.keybindsModal) return;
    this.isKeybindsModalOpen = false;
    this.elements.keybindsModal.style.display = 'none';
    this.onToggleKeybinds(false);
  }

  _setTextIfChanged(key, el, text) {
    if (!el || this._hudCache[key] === text) return;
    this._hudCache[key] = text;
    el.textContent = text;
  }

  updateHUD(roomName, x, y_spec, elev, fps = 60, cameraYaw = 0) {
    const s = WORLD_SCALE;
    this._setTextIfChanged('hudRoom', this.elements.hudRoom, roomName);
    let floorText = 'Ground Floor';
    if (elev >= 18.0 * s) {
      floorText = 'Terrace Level';
    } else if (elev >= 6.5 * s) {
      floorText = 'First Floor';
    }
    this._setTextIfChanged('hudFloor', this.elements.hudFloor, floorText);

    // Normalise to architectural plan coordinates (feet)
    const normX = x / s;
    const normY = y_spec / s;
    const normElev = elev / s;

    // Calculate cardinal direction for East-Facing House:
    // yaw = -PI/2 -> N (0°), yaw = PI -> E (90°), yaw = +PI/2 -> S (180°), yaw = 0 -> W (270°)
    const rawDeg = (-cameraYaw - Math.PI / 2) * 180 / Math.PI;
    const deg = ((rawDeg % 360) + 360) % 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const cardinal = dirs[Math.round(deg / 45) % 8];

    this._setTextIfChanged('statusRoom', this.elements.bottomStatusRoom, `📍 ${roomName}`);
    this._setTextIfChanged('statusCoords', this.elements.bottomStatusCoords, `X: ${normX.toFixed(1)}' | Y: ${normY.toFixed(1)}' | Facing: ${cardinal} (${Math.round(deg)}°)`);
    this._setTextIfChanged('statusElev', this.elements.bottomStatusElev, `Elev: ${normElev.toFixed(1)}'`);
    this._setTextIfChanged('statusFps', this.elements.bottomStatusFps, `${Math.round(fps)} FPS`);
  }

  _getMinimapBackground(floorKey, width, height) {
    if (this._minimapBgCache.has(floorKey)) {
      return this._minimapBgCache.get(floorKey);
    }

    const bg = document.createElement('canvas');
    bg.width = width;
    bg.height = height;
    const ctx = bg.getContext('2d');
    const s = WORLD_SCALE;

    // Plot: X: -0.75*s to 50.0*s (span 50.75*s), Y: -0.75*s to 24.0*s (span 24.75*s)
    const scaleX = width / (50.75 * s);
    const scaleY = height / (24.75 * s);

    // Dark sleek background
    ctx.fillStyle = '#0a0d14';
    ctx.fillRect(0, 0, width, height);

    // Grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 0.5;
    for (let gx = 0; gx < width; gx += 25) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, height);
      ctx.stroke();
    }

    if (floorKey === 'ter') {
      // Open Terrace Deck footprint (14.5'..49.25' x 0'..23.25')
      const tx = (14.5 * s + 0.75 * s) * scaleX;
      const ty = (24.0 * s - 23.25 * s) * scaleY;
      const tw = (49.25 - 14.5) * s * scaleX;
      const th = 23.25 * s * scaleY;
      ctx.fillStyle = 'rgba(79, 122, 50, 0.28)';
      ctx.fillRect(tx, ty, tw, th);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(tx, ty, tw, th);

      // Draw F15 Terrace Gym & Yoga Studio
      const gym = this.zones.find(r => r.id === 'F15');
      if (gym && gym.bounds) {
        const [xmin, xmax, ymin, ymax] = gym.bounds;
        const rx = (xmin + 0.75 * s) * scaleX;
        const ry = (24.0 * s - ymax) * scaleY;
        const rw = (xmax - xmin) * scaleX;
        const rh = (ymax - ymin) * scaleY;
        ctx.fillStyle = 'rgba(51, 65, 85, 0.55)';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      }
    } else {
      // Draw architectural rooms for active floor only ('gf' or '1f')
      this.zones.forEach(r => {
        if (!r.bounds) return;
        const isZoneF1 = r.id.startsWith('F') && r.id !== 'F15';
        const wantF1 = floorKey === '1f';
        if (wantF1 !== isZoneF1) return;

        const [xmin, xmax, ymin, ymax] = r.bounds;
        const rx = (xmin + 0.75 * s) * scaleX;
        const ry = (24.0 * s - ymax) * scaleY;
        const rw = (xmax - xmin) * scaleX;
        const rh = (ymax - ymin) * scaleY;

        if (r.id === 'Z2' || r.id === 'F1' || r.id === 'F2') {
          ctx.fillStyle = 'rgba(79, 122, 50, 0.35)';
        } else {
          ctx.fillStyle = 'rgba(51, 65, 85, 0.45)';
        }
        ctx.fillRect(rx, ry, rw, rh);

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(rx, ry, rw, rh);
      });
    }

    // Outer plot perimeter
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0, 0, width, height);

    // Architectural Compass Rose
    const ccx = 18;
    const ccy = 18;
    const cr = 8;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.arc(ccx, ccy, cr + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
    ctx.beginPath();
    ctx.moveTo(ccx - cr, ccy);
    ctx.lineTo(ccx + cr, ccy);
    ctx.moveTo(ccx, ccy - cr);
    ctx.lineTo(ccx, ccy + cr);
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(ccx, ccy - 2);
    ctx.lineTo(ccx + cr + 1, ccy);
    ctx.lineTo(ccx, ccy + 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(ccx - 2, ccy);
    ctx.lineTo(ccx, ccy + cr + 1);
    ctx.lineTo(ccx + 2, ccy);
    ctx.closePath();
    ctx.fill();

    ctx.font = 'bold 7px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('N', ccx + cr + 5, ccy);
    ctx.fillStyle = '#f59e0b';
    ctx.fillText('E', ccx, ccy + cr + 5);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('W', ccx, ccy - cr - 4);
    ctx.fillText('S', ccx - cr - 4, ccy);
    ctx.restore();

    this._minimapBgCache.set(floorKey, bg);
    return bg;
  }

  updateMinimap(playerX, playerY_spec, cameraYaw = 0, playerElev = 0) {
    if (!this.minimapCtx) return;
    const ctx = this.minimapCtx;
    const width = 150;
    const height = 120;
    const s = WORLD_SCALE;

    const floorKey = playerElev >= 18.0 * s ? 'ter' : (playerElev >= 6.5 * s ? '1f' : 'gf');
    const titleLabel = floorKey === 'ter' ? 'TERRACE' : (floorKey === '1f' ? '1F PLAN' : 'GF PLAN');
    this._setTextIfChanged('minimapTitle', this.elements.minimapTitle, titleLabel);

    const bg = this._getMinimapBackground(floorKey, width, height);
    ctx.drawImage(bg, 0, 0);

    const scaleX = width / (50.75 * s);
    const scaleY = height / (24.75 * s);

    // Player position
    const px = (playerX + 0.75 * s) * scaleX;
    const py = (24.0 * s - playerY_spec) * scaleY;

    // Viewing direction indicator cone
    ctx.save();
    ctx.translate(px, py);
    const mapAngle = -cameraYaw - Math.PI / 2;
    ctx.rotate(mapAngle);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.3)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 14, -Math.PI / 4, Math.PI / 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Player center halo + dot (no shadowBlur for crisp 60 FPS canvas compositing)
    ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
    ctx.beginPath();
    ctx.arc(px, py, 6.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(px, py, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  setMode(isOrbitMode) {
    this.isOrbitMode = isOrbitMode;
    if (isOrbitMode) {
      if (this.elements.crosshair) this.elements.crosshair.style.display = 'none';
      if (this.elements.modeBadge) {
        this.elements.modeBadge.textContent = this.isTouchDevice ? 'Dollhouse' : 'Dollhouse Overview';
        this.elements.modeBadge.className = 'hud-badge orbit';
      }
      if (this.elements.btnToggleView) {
        this.elements.btnToggleView.innerHTML = '🚶 First-Person View (V)';
      }
    } else {
      if (this.elements.crosshair) this.elements.crosshair.style.display = 'flex';
      if (this.elements.modeBadge) {
        this.elements.modeBadge.textContent = this.isTouchDevice ? 'Walk' : 'First-Person Walk';
        this.elements.modeBadge.className = 'hud-badge fps';
      }
      if (this.elements.btnToggleView) {
        this.elements.btnToggleView.innerHTML = '🔄 Dollhouse Orbit (V)';
      }
    }
  }

  setRoofButtonState(roofVisible) {
    this.roofVisible = roofVisible;
    if (this.elements.btnToggleRoof) {
      this.elements.btnToggleRoof.innerHTML = roofVisible ? '🏠 Roof: Visible (C)' : '🏠 Roof: Hidden (C)';
      this.elements.btnToggleRoof.classList.toggle('active', roofVisible);
    }
  }

  setLabelsButtonState(labelsVisible) {
    this.labelsVisible = labelsVisible;
    if (this.elements.btnToggleLabels) {
      this.elements.btnToggleLabels.innerHTML = labelsVisible ? '🏷️ Labels: ON (L)' : '🏷️ Labels: OFF (L)';
      this.elements.btnToggleLabels.classList.toggle('active', labelsVisible);
    }
  }

  setPromptsButtonState(promptsVisible) {
    if (this.elements.btnTogglePrompts) {
      this.elements.btnTogglePrompts.innerHTML = promptsVisible ? '💬 Prompts: ON (H)' : '💬 Prompts: OFF (H)';
      this.elements.btnTogglePrompts.classList.toggle('active', promptsVisible);
    }
  }

  setFurnitureButtonState(furnitureVisible) {
    this.furnitureVisible = furnitureVisible;
    if (this.elements.btnToggleFurniture) {
      this.elements.btnToggleFurniture.innerHTML = furnitureVisible ? '🛋️ Furniture: ON (F)' : '🛋️ Furniture: OFF (F)';
      this.elements.btnToggleFurniture.classList.toggle('active', furnitureVisible);
    }
  }

  setFloorButtonState(filter) {
    if (this.elements.btnFloorAll) this.elements.btnFloorAll.classList.toggle('active', filter === 'all');
    if (this.elements.btnFloorGf) this.elements.btnFloorGf.classList.toggle('active', filter === 'ground_floor');
    if (this.elements.btnFloorFf) this.elements.btnFloorFf.classList.toggle('active', filter === 'first_floor');
  }

  showInteractionPrompt(text) {
    if (this.isTouchDevice) return;
    if (this.elements.interactionPrompt && this.elements.interactionLabel) {
      if (this._lastPromptText !== text) {
        this._lastPromptText = text;
        this.elements.interactionLabel.textContent = text;
      }
      if (this._promptVisibleState !== true) {
        this._promptVisibleState = true;
        this.elements.interactionPrompt.style.display = 'flex';
      }
    }
  }

  hideInteractionPrompt() {
    if (this.elements.interactionPrompt && this._promptVisibleState !== false) {
      this._promptVisibleState = false;
      this.elements.interactionPrompt.style.display = 'none';
    }
  }

  hideBlocker() {
    if (this.elements.blocker) {
      this.elements.blocker.style.display = 'none';
    }
  }

  showBlocker() {
    if (this.elements.blocker && !this.isOrbitMode && !this.isTouchDevice) {
      this.elements.blocker.style.display = 'flex';
    }
  }

  showToast(text, duration = 1600) {
    if (!this.toastEl) {
      this.toastEl = document.createElement('div');
      this.toastEl.className = 'hud-toast';
      document.body.appendChild(this.toastEl);
    }
    this.toastEl.textContent = text;
    this.toastEl.classList.remove('visible');
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this._lastToastAtMs > 120) {
      void this.toastEl.offsetWidth; // Rate-limited DOM reflow to restart CSS animation
    }
    this._lastToastAtMs = now;
    this.toastEl.classList.add('visible');

    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      if (this.toastEl) {
        this.toastEl.classList.remove('visible');
      }
    }, duration);
  }
}
