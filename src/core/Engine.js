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

import {
  FLOORS,
  ALL_FITOUT,
  ALL_FANS,
  ALL_LIGHTS,
  getAllColliders,
  getAllTeleports,
  getAllZones,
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

    // 3. Lighting & Atmospheric Environment
    this.lighting = new Lighting(this.sceneManager.scene);
    this.environment = new Environment(this.sceneManager.scene, this.materials);

    // 4. House Structure Builder
    this.houseBuilder = new HouseBuilder(this.materials);
    FLOORS.forEach(floor => {
      this.houseBuilder.buildFloor(floor);
    });
    this.sceneManager.scene.add(this.houseBuilder.getRoot());

    // 5. Fitout & Interior Builder
    this.fitoutBuilder = new FitoutBuilder(this.materials);
    this.fitoutBuilder.buildFitout(ALL_FITOUT, ALL_FANS, ALL_LIGHTS);
    this.sceneManager.scene.add(this.fitoutBuilder.getRoot());

    // 6. Floating Room Labels
    this.labels = new RoomLabelsManager();
    FLOORS.forEach(floor => {
      if (floor.labels) {
        this.labels.addLabels(floor.labels, floor.id);
      }
    });
    this.labels.setVisibility(false);
    this.sceneManager.scene.add(this.labels.getRoot());

    // 7. Physics & Wall Collisions
    const allZones = getAllZones();
    const allColliders = getAllColliders();
    this.collision = new CollisionSystem(allZones, allColliders);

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
    this.isTouchDevice = checkIsTouchDevice();
    this.touchControls = new TouchControls(this);

    // 11. UI State
    this.roofVisible = true;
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
      if (isOrbit) {
        this.houseBuilder.setRoofVisibility(false);
      } else {
        // When returning to First-Person, restore full house view
        this.setFloorFilter('all', false);
        this.houseBuilder.setRoofVisibility(this.roofVisible);
      }
    });

    // Wire hotkeys
    this.input.on('toggleView', () => this.toggleView());
    this.input.on('togglePOV', () => {
      if (this.vehicleManager && this.vehicleManager.isDriving) {
        this.vehicleManager.toggleCameraPOV(this.ui);
        return;
      }
      const label = this.cameraCtrl.cyclePOV();
      this.ui.showToast(`Perspective: ${label}`);
    });
    this.input.on('toggleRoof', () => {
      if (this.vehicleManager && this.vehicleManager.isDriving) {
        this.vehicleManager.toggleCameraPOV(this.ui);
        return;
      }
      this.toggleRoof();
    });
    this.input.on('toggleLabels', () => {
      if (this.vehicleManager && this.vehicleManager.isDriving) {
        this.vehicleManager.toggleHeadlights(this.ui);
        return;
      }
      this.toggleLabels();
    });
    this.input.on('togglePrompts', () => {
      if (this.vehicleManager && this.vehicleManager.isDriving) {
        this.vehicleManager.playHorn();
        return;
      }
      this.togglePrompts();
    });
    this.input.on('toggleGarage', () => {
      if (this.vehicleManager) {
        this.vehicleManager.toggleGarageDoor(this.doorManager, this.ui);
      }
    });
    this.input.on('toggleFurniture', () => this.toggleFurniture());
    this.input.on('interact', () => this.handleInteraction());
    this.input.on('resetPlayer', () => this.resetPlayer());
    this.input.on('filterFloor', (filter) => this.setFloorFilter(filter));
    this.input.on('cycleLighting', () => this.cycleLightingMood());
    this.input.on('togglePostFX', () => {
      const enabled = this.sceneManager.togglePostFX();
      this.ui.showToast(`Cinema Glow (Bloom): ${enabled ? 'ON' : 'OFF (Ultra-Smooth 60 FPS)'}`);
    });
    this.input.on('toggleKeybinds', () => this.ui.toggleKeybinds());
    this.input.on('closeKeybinds', () => {
      if (this.ui.isKeybindsModalOpen) {
        this.ui.closeKeybinds();
      }
    });

    // Mouse click interaction (FP click + Orbit raycast click)
    let pointerDownPos = { x: 0, y: 0 };
    window.addEventListener('pointerdown', (e) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('click', (e) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 5) return; // Ignore drag operations (e.g. orbit rotation)

      if (this.cameraCtrl.fpControls.isLocked) {
        this.handleInteraction();
      } else if (this.cameraCtrl.isOrbitMode) {
        this.doorManager.handleOrbitClick(e, this.sceneManager.camera);
        this.sinkManager.handleOrbitClick(e, this.sceneManager.camera);
        this.furnitureManager.handleOrbitClick(e, this.sceneManager.camera);
        this.curtainManager.handleOrbitClick(e, this.sceneManager.camera);
        this.storageManager.handleOrbitClick(e, this.sceneManager.camera);
        this.tvManager.handleOrbitClick(e, this.sceneManager.camera, this.ui);
        this.vehicleManager.handleOrbitClick(e, this.sceneManager.camera, this.player, this.avatar, this.cameraCtrl, this.ui);
      }
    });

    // Position initial camera & apply default Golden Morning atmosphere + outdoor IBL
    this.sceneManager.camera.position.copy(this.player.position);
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
    if (showToast && this.ui) {
      this.ui.showToast(`☀️ Lighting Mood: ${preset.label} ([T] to cycle)`);
    }
  }

  cycleLightingMood() {
    const preset = this.lighting.cyclePreset();
    this.applyLightingMood(preset.id, true);
  }

  toggleView() {
    this.cameraCtrl.toggleMode(this.player);
  }

  toggleRoof() {
    this.roofVisible = !this.roofVisible;
    this.houseBuilder.setRoofVisibility(this.roofVisible);
    this.ui.setRoofButtonState(this.roofVisible);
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
  }

  resetPlayer() {
    this.teleport(this.spawnPoint.x, this.spawnPoint.y_spec, this.spawnPoint.elev);
  }

  teleport(x, y_spec, elev) {
    this.player.teleport(x, y_spec, elev);
    if (this.cameraCtrl.isOrbitMode) {
      this.cameraCtrl.setMode(false, this.player);
    } else {
      this.sceneManager.camera.position.copy(this.player.position);
      this.cameraCtrl.fpControls.lock();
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

    // Unified Target Arbitration:
    const candidates = [];

    // If currently sitting or sleeping on furniture, furniture ALWAYS owns the interaction
    if (this.furnitureManager && this.furnitureManager.activeState !== 'none') {
      candidates.push({
        system: 'furniture',
        isDirectHit: true,
        distance: 0,
        prompt: this.furnitureManager.promptLabel
      });
    } else {
      if (this.doorManager && this.doorManager.targetedDoor) {
        candidates.push({
          system: 'door',
          isDirectHit: !!this.doorManager.isDirectHit,
          distance: this.doorManager.targetedDistance || 999,
          prompt: this.doorManager.promptLabel
        });
      }
      if (this.sinkManager && this.sinkManager.targetedSink) {
        candidates.push({
          system: 'sink',
          isDirectHit: !!this.sinkManager.isDirectHit,
          distance: this.sinkManager.targetedDistance || 999,
          prompt: this.sinkManager.promptLabel
        });
      }
      if (this.furnitureManager && this.furnitureManager.targetedItem) {
        candidates.push({
          system: 'furniture',
          isDirectHit: !!this.furnitureManager.isDirectHit,
          distance: this.furnitureManager.targetedDistance || 999,
          prompt: this.furnitureManager.promptLabel
        });
      }
      if (this.curtainManager && this.curtainManager.targetedCurtain) {
        candidates.push({
          system: 'curtain',
          isDirectHit: !!this.curtainManager.isDirectHit,
          distance: this.curtainManager.targetedDistance || 999,
          prompt: this.curtainManager.promptLabel
        });
      }
      if (this.storageManager && this.storageManager.targetedItem) {
        candidates.push({
          system: 'storage',
          isDirectHit: !!this.storageManager.isDirectHit,
          distance: this.storageManager.targetedDistance || 999,
          prompt: this.storageManager.promptLabel
        });
      }
      if (this.tvManager && this.tvManager.targetedTV) {
        candidates.push({
          system: 'tv',
          isDirectHit: !!this.tvManager.isDirectHit,
          distance: this.tvManager.targetedDistance || 999,
          prompt: this.tvManager.promptLabel
        });
      }
      if (this.vehicleManager && this.vehicleManager.targetedCar && !this.vehicleManager.isDriving) {
        candidates.push({
          system: 'vehicle',
          isDirectHit: !!this.vehicleManager.isDirectHit,
          distance: this.vehicleManager.targetedDistance || 999,
          prompt: this.vehicleManager.promptLabel
        });
      }
      if (this.player && this.player.ladderPrompt) {
        candidates.push({
          system: 'ladder',
          isDirectHit: true,
          distance: 1.0,
          prompt: this.player.ladderPrompt
        });
      }
    }

    // Direct raycast hit beats fallback; between direct hits (or between fallbacks), closest distance wins
    candidates.sort((a, b) => {
      if (a.isDirectHit !== b.isDirectHit) {
        return a.isDirectHit ? -1 : 1;
      }
      return a.distance - b.distance;
    });

    const winner = candidates.length > 0 ? candidates[0] : null;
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
    const cameraYaw = this.cameraCtrl.getYaw();
    const isMoving = this.input.keys.forward || this.input.keys.backward || this.input.keys.left || this.input.keys.right;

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

    // Render 3D Scene
    this.sceneManager.render();
  }
}
