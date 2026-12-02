import * as THREE from 'three';
import { SceneManager } from './SceneManager.js';
import { Lighting } from './Lighting.js';
import { Environment } from '../world/Environment.js';
import { MaterialManager } from '../world/Materials.js';
import { HouseBuilder } from '../world/HouseBuilder.js';
import { FitoutBuilder } from '../world/FitoutBuilder.js';
import { RoomLabelsManager } from '../world/RoomLabels.js';
import { DoorManager } from '../world/DoorManager.js';
import { SinkManager } from '../world/SinkManager.js';
import { FurnitureManager } from '../world/FurnitureManager.js';
import { CurtainManager } from '../world/CurtainManager.js';
import { StorageManager } from '../world/StorageManager.js';
import { TVManager } from '../world/TVManager.js';
import { VehicleManager } from '../world/VehicleManager.js';
import { CollisionSystem } from '../player/CollisionSystem.js';
import { InputManager } from '../player/InputManager.js';
import { Player } from '../player/Player.js';
import { PlayerAvatar } from '../player/PlayerAvatar.js';
import { CameraController } from '../camera/CameraController.js';
import { UIManager } from '../ui/UIManager.js';
import { TouchControls, checkIsTouchDevice } from '../controls/TouchControls.js';
import { WORLD_SCALE } from '../config/constants.js';

import {
  FLOORS,
  ALL_FITOUT,
  ALL_FANS,
  ALL_LIGHTS,
  getAllColliders,
  getAllTeleports,
  getAllZones,
  getAllSlabs,
  getSpawnPoint
} from '../data/index.js';

export class Engine {
  constructor(containerElement) {
    this.container = containerElement;
    this._lastTimeMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

    // FPS calculation tracking
    this.frameCount = 0;
    this.fpsTimer = 0;
    this.currentFps = 60;

    // 1. Scene, Camera & WebGL Renderer
    this.sceneManager = new SceneManager(this.container);

    // 2. Materials Manager (initializes cached Indian PBR canvas textures before builders)
    const maxAniso = this.sceneManager.renderer.capabilities.getMaxAnisotropy();
    this.materials = new MaterialManager(maxAniso);

    // Bind warm interior studio IBL to indoor mirrors, chrome taps, ceramics & granite
    const interiorEnv = this.sceneManager.initInteriorEnvironment();
    this.materials.setInteriorEnvMap(interiorEnv);

    // 3. Detect touch capability early so Exterior & Controls can tailor budget cleanly
    this.isTouchDevice = checkIsTouchDevice();
    if (this.isTouchDevice && typeof document !== 'undefined') {
      document.body.classList.add('is-touch-device');
    }

    // 4. Lighting & Atmospheric Environment (Banaras Pakka Mahal Exterior)
    this.lighting = new Lighting(this.sceneManager.scene);
    this.environment = new Environment(this.sceneManager.scene, this.materials, {
      isTouchDevice: this.isTouchDevice
    });

    // 5. House Structure Builder
    this.houseBuilder = new HouseBuilder(this.materials);
    FLOORS.forEach(floor => {
      this.houseBuilder.buildFloor(floor);
    });
    this.sceneManager.scene.add(this.houseBuilder.getRoot());

    // 6. Fitout & Interior Builder
    this.fitoutBuilder = new FitoutBuilder(this.materials);
    this.fitoutBuilder.buildFitout(ALL_FITOUT, ALL_FANS, ALL_LIGHTS);
    this.sceneManager.scene.add(this.fitoutBuilder.getRoot());

    // 7. Floating Room Labels
    this.labels = new RoomLabelsManager();
    FLOORS.forEach(floor => {
      if (floor.labels) {
        this.labels.addLabels(floor.labels, floor.id);
      }
    });
    this.labels.setVisibility(false);
    this.sceneManager.scene.add(this.labels.getRoot());

    // 8. Physics & Wall Collisions (Hero House + Exterior Neighborhood Structures/Bollards)
    const allZones = getAllZones();
    const exteriorColliders = this.environment.getExteriorColliders ? this.environment.getExteriorColliders() : [];
    const allColliders = [...getAllColliders(), ...exteriorColliders];
    this.collision = new CollisionSystem(allZones, allColliders, WORLD_SCALE, getAllSlabs());

    // 7b. Interactive Doors Manager (12 Residential Doors with Dynamic Colliders)
    this.doorManager = new DoorManager(this.materials, this.collision);
    this.doorManager.buildDoors(this.sceneManager.scene);

    // 7c. Interactive Sinks Manager (8 Sinks & Basins with Water Streams & Audio)
    this.sinkManager = new SinkManager(this.materials);
    this.sinkManager.buildSinks(this.sceneManager.scene);

    // 7d. Interactive Furniture Manager (Beds, Seating, Toilets & Audio)
    this.furnitureManager = new FurnitureManager(this.materials, this.collision);
    this.furnitureManager.buildFurniture(this.sceneManager.scene);

    // 7e. Interactive Curtains Manager (Window Drapes & Audio)
    this.curtainManager = new CurtainManager(this.materials);
    this.curtainManager.buildCurtains(this.sceneManager.scene);

    // 7f. Interactive Storage Manager (Wardrobes, Cupboards, Drawers & Audio)
    this.storageManager = new StorageManager(this.materials);
    this.storageManager.buildStorage(this.sceneManager.scene);

    // 7g. Interactive Television Manager (Dedicated GF & 1F Folders, .MP4 Playback, Standby Screen & 3D Spatial Audio)
    this.tvManager = new TVManager(this.materials);
    this.tvManager.init(
      this.fitoutBuilder.getTelevisions(),
      this.sceneManager.camera,
      this.sceneManager.scene
    );

    // 7h. Interactive Vehicle Manager (Modern 3D Luxury SUV, Drivable Mechanics, Audio & Controls)
    this.vehicleManager = new VehicleManager(this.materials, this.collision);
    this.vehicleManager.buildCar(this.sceneManager.scene);

    // 8. FPS Player
    this.spawnPoint = getSpawnPoint();
    this.player = new Player(this.spawnPoint, this.collision);

    // 8b. Player Avatar
    this.avatar = new PlayerAvatar(this.sceneManager.scene);

    // 9. Camera Controller (FP + Third-Person + Orbit Dollhouse)
    this.cameraCtrl = new CameraController(
      this.sceneManager.camera,
      this.sceneManager.renderer.domElement
    );

    // 10. Input Manager
    this.input = new InputManager();

    // 10b. Mobile & Tablet Touch Controls
    this.touchControls = new TouchControls(this);
    if (this.isTouchDevice && this.touchControls.setTeleports) {
      this.touchControls.setTeleports(getAllTeleports());
    }

    // 11. UI State
    this.roofVisible = true;
    this.exteriorVisible = true;
    this.labelsVisible = false;
    this.promptsVisible = false;
    this.furnitureVisible = true;

    // 12. UI Manager
    this.ui = new UIManager({
      zones: allZones,
      onStart: () => {
        if (!this.cameraCtrl.isOrbitMode && !this.isTouchDevice) {
          this.cameraCtrl.fpControls.lock();
        }
      },
      onToggleView: () => {
        this.toggleView();
      },
      onToggleRoof: () => {
        this.toggleRoof();
      },
      onToggleLabels: () => {
        this.toggleLabels();
      },
      onTogglePrompts: () => {
        this.togglePrompts();
      },
      onToggleFurniture: () => {
        this.toggleFurniture();
      },
      onFloorFilter: (filter) => {
        this.setFloorFilter(filter);
      },
      onReset: () => {
        this.resetPlayer();
      },
      onTeleport: (x, y_spec, elev) => {
        this.teleport(x, y_spec, elev);
      },
      onToggleKeybinds: (isOpen) => {
        if (isOpen) {
          if (!this.cameraCtrl.isOrbitMode) {
            this.cameraCtrl.fpControls.unlock();
          }
        } else {
          if (!this.cameraCtrl.isOrbitMode && !this.isTouchDevice) {
            this.cameraCtrl.fpControls.lock();
          }
        }
      }
    });

    this.ui.populateTeleports(getAllTeleports());

    // Camera lock/unlock UI handlers
    this.cameraCtrl.fpControls.addEventListener('lock', () => {
      this.ui.hideBlocker();
    });

    this.cameraCtrl.fpControls.addEventListener('unlock', () => {
      if (!this.cameraCtrl.isOrbitMode && !this.isTouchDevice && !this.ui.isKeybindsModalOpen) {
        this.ui.showBlocker();
      }
    });

    this.cameraCtrl.onModeChange((isOrbit) => {
      this.ui.setMode(isOrbit);
      if (this.touchControls && this.touchControls.setOrbitMode) {
        this.touchControls.setOrbitMode(isOrbit);
      }
      if (isOrbit) {
        this.houseBuilder.setRoofVisibility(false);
        this.applyExteriorVisibility(false);
      } else {
        // When returning to First-Person, restore full house & user exterior preference
        this.setFloorFilter('all', false);
        this.houseBuilder.setRoofVisibility(this.roofVisible);
        this.applyExteriorVisibility(this.exteriorVisible);
      }
      this.sceneManager.requestShadowUpdate();
    });

    // Wire hotkeys (ignore simulation hotkeys while keybinds help modal is open)
    const isModalOpen = () => !!(this.ui && this.ui.isKeybindsModalOpen);
    this.input.on('toggleView', () => { if (!isModalOpen()) this.toggleView(); });
    this.input.on('togglePOV', () => {
      if (isModalOpen()) return;
      if (this.vehicleManager && this.vehicleManager.isDriving) {
        this.vehicleManager.toggleCameraPOV(this.ui);
        return;
      }
      const label = this.cameraCtrl.cyclePOV();
      this.ui.showToast(`Perspective: ${label}`);
    });
    this.input.on('toggleRoof', () => {
      if (isModalOpen()) return;
      if (this.vehicleManager && this.vehicleManager.isDriving) {
        this.vehicleManager.toggleCameraPOV(this.ui);
        return;
      }
      this.toggleRoof();
    });
    this.input.on('toggleLabels', () => {
      if (isModalOpen()) return;
      if (this.vehicleManager && this.vehicleManager.isDriving) {
        this.vehicleManager.toggleHeadlights(this.ui);
        return;
      }
      this.toggleLabels();
    });
    this.input.on('togglePrompts', () => {
      if (isModalOpen()) return;
      if (this.vehicleManager && this.vehicleManager.isDriving) {
        this.vehicleManager.playHorn();
        return;
      }
      this.togglePrompts();
    });
    this.input.on('toggleGarage', () => {
      if (isModalOpen()) return;
      if (this.vehicleManager) {
        this.vehicleManager.toggleGarageDoor(this.doorManager, this.ui);
      }
    });
    this.input.on('toggleFurniture', () => { if (!isModalOpen()) this.toggleFurniture(); });
    this.input.on('interact', () => { if (!isModalOpen()) this.handleInteraction(); });
    this.input.on('resetPlayer', () => { if (!isModalOpen()) this.resetPlayer(); });
    this.input.on('filterFloor', (filter) => { if (!isModalOpen()) this.setFloorFilter(filter); });
    this.input.on('cycleLighting', () => { if (!isModalOpen()) this.cycleLightingMood(); });
    this.input.on('togglePostFX', () => {
      if (isModalOpen()) return;
      const enabled = this.sceneManager.togglePostFX();
      this.ui.showToast(`Cinema Glow (Bloom): ${enabled ? 'ON' : 'OFF (Ultra-Smooth 60 FPS)'}`);
    });
    this.input.on('toggleExterior', () => { if (!isModalOpen()) this.toggleExterior(); });
    this.input.on('toggleKeybinds', () => this.ui.toggleKeybinds());
    this.input.on('closeKeybinds', () => {
      if (this.ui.isKeybindsModalOpen) {
        this.ui.closeKeybinds();
      }
    });

    // Mouse click interaction (FP click + Orbit single depth-sorted raycast click)
    this._orbitRaycaster = new THREE.Raycaster();
    this._orbitMouse = new THREE.Vector2();
    this._orbitMeshes = [];
    this._bestCandidate = { system: null, isDirectHit: false, distance: Infinity, prompt: null };
    this._warmupShadowFrames = 0;
    this._wasAvatarVisible = false;
    this._lastAvatarX = 0;
    this._lastAvatarY = 0;
    this._lastAvatarZ = 0;
    this._lastAvatarYaw = 0;

    let pointerDownPos = { x: 0, y: 0, time: 0, type: 'mouse', id: null };
    this._lastTouchOrbitTapMs = 0;
    const isUiOverlay = (t) => !!(t && t.closest && t.closest('#ui-layer, #keybinds-modal, #blocker, #mobile-touch-root, #minimap-widget'));

    window.addEventListener('pointerdown', (e) => {
      if (e.isPrimary === false) return;
      pointerDownPos = {
        x: e.clientX,
        y: e.clientY,
        time: performance.now(),
        type: e.pointerType || 'mouse',
        id: e.pointerId
      };
    });

    window.addEventListener('pointerup', (e) => {
      if (e.isPrimary === false || e.pointerId !== pointerDownPos.id) return;
      if (e.pointerType !== 'touch' || !this.cameraCtrl.isOrbitMode || isUiOverlay(e.target)) return;
      const elapsed = performance.now() - pointerDownPos.time;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (elapsed <= 340 && dist <= 14) {
        this._lastTouchOrbitTapMs = performance.now();
        this._handleOrbitClick(e);
      }
    });

    window.addEventListener('click', (e) => {
      if (isUiOverlay(e.target)) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      const maxSlop = pointerDownPos.type === 'touch' ? 14 : 6;
      if (dist > maxSlop) return; // Ignore drag operations (e.g. orbit rotation)

      if (this.cameraCtrl.fpControls.isLocked) {
        this.handleInteraction();
      } else if (this.cameraCtrl.isOrbitMode) {
        if (performance.now() - this._lastTouchOrbitTapMs < 420) return;
        this._handleOrbitClick(e);
      }
    });

    // Position initial camera, heading & apply default Golden Morning atmosphere + outdoor IBL
    this.sceneManager.camera.position.copy(this.player.position);
    this.sceneManager.camera.rotation.set(0, this.spawnPoint.yaw ?? 0, 0, 'YXZ');
    this.applyLightingMood('golden', false);
    this.sceneManager.warmupShaders();

    // Start Animation Loop
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  applyLightingMood(presetId, showToast = true) {
    const preset = this.lighting.applyPreset(presetId);
    if (this.environment && this.environment.applyLightingPreset) {
      this.environment.applyLightingPreset(preset, this.lighting.sunDirection);
      const skyCfg = this.environment.getSkyForPMREM();
      this.sceneManager.updateOutdoorEnvironment(
        skyCfg,
        preset.hemiGround,
        preset.envIntensity
      );
    }
    this.sceneManager.setExposure(preset.exposure);
    if (this.fitoutBuilder && this.fitoutBuilder.setInteriorLightMultiplier) {
      this.fitoutBuilder.setInteriorLightMultiplier(preset.interiorMultiplier);
    }
    this.sceneManager.requestShadowUpdate();
    if (showToast && this.ui) {
      this.ui.showToast(
        this.isTouchDevice
          ? `☀️ Lighting: ${preset.label}`
          : `☀️ Lighting Mood: ${preset.label} ([T] to cycle)`
      );
    }
  }

  cycleLightingMood() {
    const preset = this.lighting.cyclePreset();
    this.applyLightingMood(preset.id, true);
  }

  toggleView() {
    if (!this.cameraCtrl.isOrbitMode && this.vehicleManager && this.vehicleManager.isDriving) {
      this.vehicleManager.exitCar(this.player, this.avatar, this.cameraCtrl, this.ui);
    }
    this.cameraCtrl.toggleMode(this.player);
  }

  toggleRoof() {
    this.roofVisible = !this.roofVisible;
    this.houseBuilder.setRoofVisibility(this.roofVisible);
    this.ui.setRoofButtonState(this.roofVisible);
    this.sceneManager.requestShadowUpdate();
  }

  applyExteriorVisibility(visible) {
    if (this.environment && this.environment.setExteriorVisible) {
      this.environment.setExteriorVisible(visible);
    }
    if (this.collision) {
      this.collision.exteriorEnabled = !!visible;
      if (this.collision.colliders) {
        for (let i = 0; i < this.collision.colliders.length; i++) {
          const c = this.collision.colliders[i];
          if (c && c.isExterior) c.disabled = !visible;
        }
      }
    }
    this.sceneManager.requestShadowUpdate();
  }

  toggleExterior() {
    const currentlyShown = this.environment?.isExteriorVisible ? this.environment.isExteriorVisible() : this.exteriorVisible;
    const next = this.cameraCtrl.isOrbitMode ? !currentlyShown : !this.exteriorVisible;
    this.exteriorVisible = next;
    this.applyExteriorVisibility(next);
    this.ui.showToast(next ? '🏘️ Banaras Exterior: Visible ([X] to hide)' : '🏠 Exterior: Hidden ([X] to show)');
  }

  toggleLabels() {
    this.labelsVisible = this.labels.toggle();
    // Synchronize prompt visibility with labels
    this.promptsVisible = this.labelsVisible;
    this.ui.setLabelsButtonState(this.labelsVisible);
    this.ui.setPromptsButtonState(this.promptsVisible);
    if (!this.promptsVisible) {
      this.ui.hideInteractionPrompt();
    }
  }

  togglePrompts() {
    this.promptsVisible = !this.promptsVisible;
    this.ui.setPromptsButtonState(this.promptsVisible);
    if (!this.promptsVisible) {
      this.ui.hideInteractionPrompt();
    }
  }

  toggleFurniture() {
    this.furnitureVisible = this.fitoutBuilder.toggleFurniture();
    this.ui.setFurnitureButtonState(this.furnitureVisible);
    this.sceneManager.requestShadowUpdate();
  }

  handleInteraction() {
    // If currently driving the car, pressing [E] exits the vehicle
    if (this.vehicleManager && this.vehicleManager.isDriving) {
      this.vehicleManager.exitCar(this.player, this.avatar, this.cameraCtrl, this.ui);
      return;
    }

    // If player is currently sitting or sleeping, delegate to furnitureManager (flush or get up)
    if (this.furnitureManager && this.furnitureManager.activeState !== 'none') {
      this.furnitureManager.interact(this.player, this.avatar, this.cameraCtrl, this.ui, this.promptsVisible);
      return;
    }

    // Deliver interaction key to the arbitrated winner
    if (this.activeInteractSystem === 'vehicle' && this.vehicleManager) {
      this.vehicleManager.enterCar(this.player, this.avatar, this.cameraCtrl, this.ui);
    } else if (this.activeInteractSystem === 'ladder' && this.player) {
      this.player.triggerLadderInteract(this.ui);
    } else if (this.activeInteractSystem === 'furniture' && this.furnitureManager) {
      this.furnitureManager.interact(this.player, this.avatar, this.cameraCtrl, this.ui, this.promptsVisible);
    } else if (this.activeInteractSystem === 'curtain' && this.curtainManager) {
      this.curtainManager.interact(this.ui, this.promptsVisible);
    } else if (this.activeInteractSystem === 'storage' && this.storageManager) {
      this.storageManager.interact(this.ui, this.promptsVisible);
    } else if (this.activeInteractSystem === 'tv' && this.tvManager) {
      this.tvManager.interact(this.ui, this.promptsVisible);
    } else if (this.activeInteractSystem === 'sink' && this.sinkManager) {
      this.sinkManager.interact(this.ui, this.promptsVisible);
    } else if (this.activeInteractSystem === 'door' && this.doorManager) {
      this.doorManager.interact(this.ui, this.promptsVisible);
    }
  }

  setFloorFilter(filter, autoSwitchToOrbit = true) {
    if ((autoSwitchToOrbit || filter === 'first_floor') && this.vehicleManager && this.vehicleManager.isDriving) {
      this.vehicleManager.exitCar(this.player, this.avatar, this.cameraCtrl, this.ui);
    }
    this.currentFloorFilter = filter;
    this.houseBuilder.setFloorFilter(filter);
    this.fitoutBuilder.setFloorFilter(filter);
    this.labels.setFloorFilter(filter);
    if (this.doorManager) {
      this.doorManager.setFloorFilter(filter);
    }
    if (this.sinkManager) {
      this.sinkManager.setFloorFilter(filter);
    }
    if (this.furnitureManager) {
      this.furnitureManager.setFloorFilter(filter);
    }
    if (this.curtainManager) {
      this.curtainManager.setFloorFilter(filter);
    }
    if (this.storageManager) {
      this.storageManager.setFloorFilter(filter);
    }
    if (this.tvManager) {
      this.tvManager.setFloorFilter(filter);
    }
    if (this.vehicleManager) {
      this.vehicleManager.setFloorFilter(filter);
    }
    this.ui.setFloorButtonState(filter);

    if (autoSwitchToOrbit && !this.cameraCtrl.isOrbitMode) {
      this.cameraCtrl.setMode(true, this.player);
    }
    this.sceneManager.requestShadowUpdate();
  }

  resetPlayer() {
    this.teleport(this.spawnPoint.x, this.spawnPoint.y_spec, this.spawnPoint.elev);
    this.sceneManager.camera.rotation.set(0, this.spawnPoint.yaw ?? 0, 0, 'YXZ');
  }

  teleport(x, y_spec, elev) {
    if (this.vehicleManager && this.vehicleManager.isDriving) {
      this.vehicleManager.exitCar(this.player, this.avatar, this.cameraCtrl, this.ui);
    }
    if (this.furnitureManager && this.furnitureManager.activeState !== 'none') {
      this.furnitureManager.leaveItem(this.player, this.avatar, this.cameraCtrl, this.ui);
    }
    this.player.teleport(x, y_spec, elev);
    if (this.cameraCtrl.isOrbitMode) {
      this.cameraCtrl.setMode(false, this.player);
    } else {
      this.sceneManager.camera.position.copy(this.player.position);
      if (!this.isTouchDevice) {
        this.cameraCtrl.fpControls.lock();
      }
    }
    this.sceneManager.requestShadowUpdate();
  }

  _appendVisibleMeshes(list, checkVisFn, out) {
    if (!list || list.length === 0) return;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (m && (!checkVisFn || checkVisFn(m))) {
        out.push(m);
      }
    }
  }

  _handleOrbitClick(event) {
    this._orbitMouse.set(
      (event.clientX / window.innerWidth) * 2 - 1,
      -(event.clientY / window.innerHeight) * 2 + 1
    );
    this._orbitRaycaster.far = Infinity;
    this._orbitRaycaster.setFromCamera(this._orbitMouse, this.sceneManager.camera);

    const meshes = this._orbitMeshes;
    meshes.length = 0;
    this._appendVisibleMeshes(this.doorManager?.interactiveMeshes, m => this.doorManager._isVisibleInHierarchy(m), meshes);
    this._appendVisibleMeshes(this.sinkManager?.interactiveMeshes, m => this.sinkManager._isVisibleInHierarchy(m), meshes);
    this._appendVisibleMeshes(this.furnitureManager?.interactiveMeshes, m => this.furnitureManager._isVisibleInHierarchy(m), meshes);
    this._appendVisibleMeshes(this.curtainManager?.interactiveMeshes, m => this.curtainManager._isVisibleInHierarchy(m), meshes);
    this._appendVisibleMeshes(this.storageManager?.interactiveMeshes, m => this.storageManager._isVisibleInHierarchy(m), meshes);
    this._appendVisibleMeshes(this.tvManager?.interactiveMeshes, m => this.tvManager._isVisibleInHierarchy(m), meshes);
    if (this.vehicleManager?.rootGroup?.visible && this.vehicleManager.interactiveHitMesh) {
      meshes.push(this.vehicleManager.interactiveHitMesh);
    }

    if (meshes.length === 0) return;
    const intersects = this._orbitRaycaster.intersectObjects(meshes, true);
    if (intersects.length === 0) return;

    let cur = intersects[0].object;
    if (this.vehicleManager && cur === this.vehicleManager.interactiveHitMesh) {
      if (!this.vehicleManager.isDriving) {
        this.vehicleManager.enterCar(this.player, this.avatar, this.cameraCtrl, this.ui);
      } else {
        this.vehicleManager.exitCar(this.player, this.avatar, this.cameraCtrl, this.ui);
      }
      return;
    }

    while (cur) {
      const ud = cur.userData;
      if (ud) {
        if (ud.door) { ud.door.toggle(); return; }
        if (ud.sink) { ud.sink.toggle(); return; }
        if (ud.furniture) {
          if (ud.furniture.type === 'toilet') {
            this.furnitureManager.toggleToiletLid(ud.furniture);
          }
          return;
        }
        if (ud.curtain) { this.curtainManager.toggleCurtain(ud.curtain); return; }
        if (ud.storage) { this.storageManager.toggleStorage(ud.storage); return; }
        if (ud.tv) { this.tvManager.toggleTV(ud.tv, this.ui); return; }
      }
      cur = cur.parent;
    }
  }

  animate() {
    requestAnimationFrame(this.animate);

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const delta = Math.min((nowMs - this._lastTimeMs) / 1000, 0.1);
    this._lastTimeMs = nowMs;

    // Track FPS
    this.frameCount++;
    this.fpsTimer += delta;
    if (this.fpsTimer >= 0.5) {
      this.currentFps = this.frameCount / this.fpsTimer;
      this.frameCount = 0;
      this.fpsTimer = 0;
    }

    // Animate sky clouds, ceiling fans & pooled interior/TV lights
    if (this.environment && this.environment.update) {
      this.environment.update(delta);
    }
    const tvGlow = this.tvManager ? this.tvManager.getActiveGlowLight(this.sceneManager.camera.position) : null;
    this.fitoutBuilder.update(delta, this.sceneManager.camera.position, tvGlow);

    // Update interactive doors (hinge swing lerping + reticle proximity targeting)
    const isFPActive = !this.cameraCtrl.isOrbitMode && (this.cameraCtrl.fpControls.isLocked || this.isTouchDevice);
    // Update interactive subsystems (pass showPrompt = false so Engine arbitrates the single winning prompt)
    if (this.doorManager) {
      this.doorManager.update(delta, this.sceneManager.camera, this.player.position, isFPActive, this.ui, false);
    }
    if (this.sinkManager) {
      this.sinkManager.update(delta, this.sceneManager.camera, this.player.position, isFPActive, this.ui, false, false);
    }
    if (this.furnitureManager) {
      this.furnitureManager.update(delta, this.sceneManager.camera, this.player.position, isFPActive, this.player, this.avatar, this.cameraCtrl, this.ui, false, false);
    }
    if (this.curtainManager) {
      this.curtainManager.update(delta, this.sceneManager.camera, this.player.position, isFPActive, this.ui, false);
    }
    if (this.storageManager) {
      this.storageManager.update(delta, this.sceneManager.camera, this.player.position, isFPActive, this.ui, false);
    }
    if (this.tvManager) {
      this.tvManager.update(delta, this.sceneManager.camera, this.player.position, isFPActive, this.ui, false);
    }
    if (this.vehicleManager) {
      this.vehicleManager.update(
        delta,
        this.input,
        this.cameraCtrl,
        this.player,
        this.avatar,
        this.ui,
        this.doorManager
      );
    }

    // Unified Target Arbitration (zero per-frame heap allocations)
    const best = this._bestCandidate;
    best.system = null;
    best.isDirectHit = false;
    best.distance = Infinity;
    best.prompt = null;

    const considerCandidate = (system, isDirectHit, distance, prompt) => {
      if (!prompt && !best.prompt) {
        // Still allow system selection even if prompts are toggled off visually
      }
      if (isDirectHit !== best.isDirectHit) {
        if (isDirectHit) {
          best.system = system;
          best.isDirectHit = true;
          best.distance = distance;
          best.prompt = prompt;
        }
        return;
      }
      if (distance < best.distance) {
        best.system = system;
        best.isDirectHit = isDirectHit;
        best.distance = distance;
        best.prompt = prompt;
      }
    };

    // If currently sitting or sleeping on furniture, furniture ALWAYS owns the interaction
    if (this.furnitureManager && this.furnitureManager.activeState !== 'none') {
      best.system = 'furniture';
      best.isDirectHit = true;
      best.distance = 0;
      best.prompt = this.furnitureManager.promptLabel;
    } else {
      if (this.doorManager && this.doorManager.targetedDoor) {
        considerCandidate('door', !!this.doorManager.isDirectHit, this.doorManager.targetedDistance || 999, this.doorManager.promptLabel);
      }
      if (this.sinkManager && this.sinkManager.targetedSink) {
        considerCandidate('sink', !!this.sinkManager.isDirectHit, this.sinkManager.targetedDistance || 999, this.sinkManager.promptLabel);
      }
      if (this.furnitureManager && this.furnitureManager.targetedItem) {
        considerCandidate('furniture', !!this.furnitureManager.isDirectHit, this.furnitureManager.targetedDistance || 999, this.furnitureManager.promptLabel);
      }
      if (this.curtainManager && this.curtainManager.targetedCurtain) {
        considerCandidate('curtain', !!this.curtainManager.isDirectHit, this.curtainManager.targetedDistance || 999, this.curtainManager.promptLabel);
      }
      if (this.storageManager && this.storageManager.targetedItem) {
        considerCandidate('storage', !!this.storageManager.isDirectHit, this.storageManager.targetedDistance || 999, this.storageManager.promptLabel);
      }
      if (this.tvManager && this.tvManager.targetedTV) {
        considerCandidate('tv', !!this.tvManager.isDirectHit, this.tvManager.targetedDistance || 999, this.tvManager.promptLabel);
      }
      if (this.vehicleManager && this.vehicleManager.targetedCar && !this.vehicleManager.isDriving) {
        considerCandidate('vehicle', !!this.vehicleManager.isDirectHit, this.vehicleManager.targetedDistance || 999, this.vehicleManager.promptLabel);
      }
      if (this.player && this.player.ladderPrompt) {
        considerCandidate('ladder', true, 1.0, this.player.ladderPrompt);
      }
    }

    const winner = best.system ? best : null;
    this.activeInteractSystem = winner ? winner.system : null;

    if (this.touchControls) {
      this.touchControls.update(delta, winner);
    }

    if (this.ui) {
      if (winner && winner.prompt && this.promptsVisible) {
        this.ui.showInteractionPrompt(winner.prompt);
      } else {
        this.ui.hideInteractionPrompt();
      }
    }

    // Extract current camera yaw (from actual camera, not a proxy)
    const hasAnalogMove = !!(this.input.moveVector && (Math.abs(this.input.moveVector.x) > 0.05 || Math.abs(this.input.moveVector.y) > 0.05));
    const isMoving = this.input.keys.forward || this.input.keys.backward || this.input.keys.left || this.input.keys.right || hasAnalogMove;

    // If currently sitting or sleeping, any movement or jump input stands up
    if (this.furnitureManager && this.furnitureManager.activeState !== 'none') {
      if (this.input.keys.jump || isMoving) {
        this.furnitureManager.leaveItem(this.player, this.avatar, this.cameraCtrl, this.ui);
      }
    }

    if (!this.cameraCtrl.isOrbitMode && (this.cameraCtrl.fpControls.isLocked || this.isTouchDevice)) {
      if (!this.vehicleManager || !this.vehicleManager.isDriving) {
        // Player movement — use unwrapped camera heading so 3rd-person front walks naturally
        this.player.update(delta, this.input, this.sceneManager.camera, this.cameraCtrl.getYaw());

        // Camera follows player (handles all 3 POV modes)
        this.cameraCtrl.update(this.player, delta, this.collision);
      }
    } else {
      // Orbit camera damping or idle camera update — only when NOT driving vehicle
      if (!this.vehicleManager || !this.vehicleManager.isDriving) {
        if (this.player.isClimbingLadder && !this.cameraCtrl.isOrbitMode) {
          this.player.update(delta, this.input, this.sceneManager.camera, this.cameraCtrl.getYaw());
        }
        this.cameraCtrl.update(this.player, delta, this.collision);
      }
    }

    // Unified HUD & Minimap status update
    const zone = this.collision.getZoneAt(this.player.position.x, this.player.position.z, this.player.feetElevation);
    const updatedYaw = this.cameraCtrl.getYaw();
    this.ui.updateHUD(
      zone.name,
      this.player.position.x,
      -this.player.position.z,
      this.player.feetElevation,
      this.currentFps,
      updatedYaw
    );

    this.ui.updateMinimap(
      this.player.position.x,
      -this.player.position.z,
      updatedYaw,
      this.player.feetElevation
    );

    // Update Avatar model (position, walk cycle, visibility based on POV mode)
    const isDrivingCockpit = this.vehicleManager && this.vehicleManager.isDriving && this.vehicleManager.cameraMode === 'cockpit';
    this.avatar.update(
      delta,
      this.player.position,
      this.player.feetElevation,
      updatedYaw,
      isMoving,
      isDrivingCockpit ? 'first_person' : this.cameraCtrl.getPOVMode(),
      this.cameraCtrl.isOrbitMode,
      this.player.isClimbingLadder
    );
    if (isDrivingCockpit) {
      this.avatar.rootGroup.visible = false;
    }

    // On-demand shadow map refresh (only during startup warmup or when dynamic casters move)
    let needsShadow = false;
    if (this._warmupShadowFrames < 3) {
      this._warmupShadowFrames++;
      needsShadow = true;
    }
    if (!needsShadow && this.doorManager) {
      const doors = this.doorManager.doors;
      for (let i = 0; i < doors.length; i++) {
        if (doors[i].isAnimating) { needsShadow = true; break; }
      }
    }
    if (!needsShadow && this.curtainManager) {
      const curtains = this.curtainManager.curtains;
      for (let i = 0; i < curtains.length; i++) {
        if (Math.abs(curtains[i].openRatio - curtains[i].targetOpenRatio) > 0.001) { needsShadow = true; break; }
      }
    }
    if (!needsShadow && this.storageManager) {
      const items = this.storageManager.items;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.type === 'drawer') {
          if (Math.abs(it.slideDist - it.targetSlide) > 0.001) { needsShadow = true; break; }
        } else if (Math.abs(it.openAngle - it.targetAngle) > 0.001) {
          needsShadow = true; break;
        }
      }
    }
    if (!needsShadow && this.furnitureManager) {
      const items = this.furnitureManager.items;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.type === 'toilet' && Math.abs(it.currentAngle - it.targetAngle) > 0.001) { needsShadow = true; break; }
      }
    }
    if (!needsShadow && this.vehicleManager && this.vehicleManager.isDriving) {
      needsShadow = true;
    }
    const avatarVisible = !!(this.avatar && this.avatar.rootGroup.visible);
    const ax = avatarVisible ? this.avatar.rootGroup.position.x : 0;
    const ay = avatarVisible ? this.avatar.rootGroup.position.y : 0;
    const az = avatarVisible ? this.avatar.rootGroup.position.z : 0;
    const ayaw = avatarVisible ? this.avatar.rootGroup.rotation.y : 0;
    if (!needsShadow) {
      if (avatarVisible !== this._wasAvatarVisible) {
        needsShadow = true;
      } else if (avatarVisible && (
        isMoving ||
        !this.player.isGrounded ||
        this.player.isClimbingLadder ||
        Math.abs(ax - this._lastAvatarX) > 1e-4 ||
        Math.abs(ay - this._lastAvatarY) > 1e-4 ||
        Math.abs(az - this._lastAvatarZ) > 1e-4 ||
        Math.abs(ayaw - this._lastAvatarYaw) > 1e-4
      )) {
        needsShadow = true;
      }
    }
    this._wasAvatarVisible = avatarVisible;
    this._lastAvatarX = ax;
    this._lastAvatarY = ay;
    this._lastAvatarZ = az;
    this._lastAvatarYaw = ayaw;
    if (needsShadow) {
      this.sceneManager.requestShadowUpdate();
    }

    // Render 3D Scene
    this.sceneManager.render();
  }
}
