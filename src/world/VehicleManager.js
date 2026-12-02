import * as THREE from 'three';
import { WORLD_SCALE } from '../config/constants.js';
import { mergeGroupByMaterial } from './GeometryBatcher.js';

export class VehicleManager {
  constructor(materials, collision) {
    this.materials = materials;
    this.collision = collision;

    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'VehicleManager_Root';

    // Interactive targeting state
    this.targetedCar = null;
    this.targetedDistance = Infinity;
    this.isDirectHit = false;
    this.promptLabel = null;
    this.raycaster = new THREE.Raycaster();

    // Driving state
    this.isDriving = false;
    this.cameraMode = 'cockpit'; // 'cockpit' | 'chase'
    this.headlightsOn = false;

    // Kinematic vehicle dynamics
    this.posX = 42.875 * WORLD_SCALE;
    this.posY = 0.25 * WORLD_SCALE;
    this.posZ = -7.25 * WORLD_SCALE;
    this.yaw = 0; // facing +Z (South toward garage door)

    this.velocity = 0;
    this.steerAngle = 0;
    this.wheelSpinAngle = 0;

    // Tuning constants
    this.maxForwardSpeed = 24.0 * WORLD_SCALE; // ~16 mph (responsive for yard/street)
    this.maxReverseSpeed = 10.0 * WORLD_SCALE;
    this.accelRate = 18.0 * WORLD_SCALE;
    this.brakeRate = 28.0 * WORLD_SCALE;
    this.reverseAccelRate = 12.0 * WORLD_SCALE;
    this.dragRate = 4.5;
    this.steerSpeed = 2.4;
    this.maxSteerAngle = 0.52; // ~30 degrees
    this.wheelbase = 8.2 * WORLD_SCALE;

    // Audio nodes
    this.audioCtx = null;
    this.engineGain = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineOscGain2 = null;
    this.engineFilter = null;
    this.isEngineRunning = false;
    this._engineStopTimer = null;

    // Reusable scratch vectors & caches
    this._mouse = new THREE.Vector2();
    this._camDir = new THREE.Vector3();
    this._tmpVec = new THREE.Vector3();
    this._seatPos = new THREE.Vector3();
    this._eyePos = new THREE.Vector3();
    this._chasePos = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
    this._nearestWorld = new THREE.Vector3();
    this._upAxis = new THREE.Vector3(0, 1, 0);
    this._groundObstacles = null;
    this._groundObsColliderCount = -1;
    this._activePlayer = null;
    this._activeAvatar = null;
    this._activeCameraCtrl = null;
    this._activeUi = null;

    // Mesh references
    this.carGroup = null;
    this.steeringGroupFL = null;
    this.steeringGroupFR = null;
    this.spinGroupFL = null;
    this.spinGroupFR = null;
    this.spinGroupRL = null;
    this.spinGroupRR = null;
    this.interiorSteeringWheel = null;

    // Lighting meshes & sources
    this.spotLightLeft = null;
    this.spotLightRight = null;
    this.headlightMatOff = null;
    this.headlightMatOn = null;
    this.taillightMatOff = null;
    this.taillightMatOn = null;
    this.headlightMeshes = [];
    this.taillightMeshes = [];

    // Associated collision item & full 4-corner footprint bounds (in scaled units)
    this.carCollider = null;
    const s = WORLD_SCALE;
    this.carFootprint = {
      halfW: 3.00 * s,      // Left/right fenders & mirrors (±3.00s)
      minLocalZ: -7.15 * s, // Rear bumper & mounted spare wheel (-7.15s)
      maxLocalZ: 6.90 * s,  // Front bumper & license plate (+6.90s)
      height: 4.80 * s      // Roof rails height
    };
    this.exteriorGroundObstructions = [
      // D7 black granite exterior steps extending south to Z = +3.0s
      { id: 'VEH-EXT-ST-D7', box: [27.25 * s, 33.00 * s, -3.00 * s, -0.75 * s, 0.00, 1.50 * s] },
      // Entrance porch plinth P2/P3 & West entrance steps S1-S3 (walkable on foot, blocked for SUV)
      { id: 'VEH-EXT-PORCH-STEPS', box: [3.75 * s, 34.25 * s, 0.00, 7.50 * s, 0.00, 1.50 * s] },
      // Main Gate G1 South & North flanking stone piers
      { id: 'VEH-EXT-GATE-PIER-S', box: [-1.08 * s, 0.02 * s, -0.94 * s, 0.02 * s, 0.00, 8.50 * s] },
      { id: 'VEH-EXT-GATE-PIER-N', box: [-1.08 * s, 0.02 * s, 7.48 * s, 8.44 * s, 0.00, 8.50 * s] }
    ];
  }

  ensureAudioContext() {
    if (!this.audioCtx) {
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (AudioCtxClass) {
        this.audioCtx = new AudioCtxClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  _teardownEngineAudioNodes() {
    if (this._engineStopTimer) {
      clearTimeout(this._engineStopTimer);
      this._engineStopTimer = null;
    }
    try { if (this.engineOsc1) { this.engineOsc1.stop(); this.engineOsc1.disconnect(); } } catch {}
    try { if (this.engineOsc2) { this.engineOsc2.stop(); this.engineOsc2.disconnect(); } } catch {}
    try { if (this.engineOscGain2) this.engineOscGain2.disconnect(); } catch {}
    try { if (this.engineFilter) this.engineFilter.disconnect(); } catch {}
    try { if (this.engineGain) this.engineGain.disconnect(); } catch {}
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineOscGain2 = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.isEngineRunning = false;
  }

  startEngineAudio() {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    if (this._engineStopTimer) {
      this._teardownEngineAudioNodes();
    }
    if (this.isEngineRunning) return;

    try {
      this.engineGain = ctx.createGain();
      this.engineGain.gain.setValueAtTime(0.001, ctx.currentTime);
      this.engineGain.gain.exponentialRampToValueAtTime(0.20, ctx.currentTime + 0.35);

      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.setValueAtTime(260, ctx.currentTime);

      // Low rumble triangle wave (engine firing pulse)
      this.engineOsc1 = ctx.createOscillator();
      this.engineOsc1.type = 'triangle';
      this.engineOsc1.frequency.setValueAtTime(36, ctx.currentTime);

      // Higher harmonic sawtooth wave (mechanical hum)
      this.engineOsc2 = ctx.createOscillator();
      this.engineOsc2.type = 'sawtooth';
      this.engineOsc2.frequency.setValueAtTime(72, ctx.currentTime);

      this.engineOscGain2 = ctx.createGain();
      this.engineOscGain2.gain.setValueAtTime(0.35, ctx.currentTime);

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineOscGain2);
      this.engineOscGain2.connect(this.engineFilter);

      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(ctx.destination);

      this.engineOsc1.start();
      this.engineOsc2.start();
      this.isEngineRunning = true;
    } catch (e) {
      console.warn('[VehicleManager] Engine audio start exception:', e.message);
    }
  }

  updateEngineAudio() {
    if (!this.isEngineRunning || !this.audioCtx || !this.engineOsc1) return;
    try {
      const now = this.audioCtx.currentTime;
      const speedRatio = Math.min(1.0, Math.abs(this.velocity) / this.maxForwardSpeed);
      const targetFreq1 = 36 + speedRatio * 82; // 36 Hz idle to 118 Hz high-rev
      const targetFreq2 = targetFreq1 * 2;
      const filterFreq = 260 + speedRatio * 650;
      const targetVol = 0.16 + speedRatio * 0.14;

      this.engineOsc1.frequency.setTargetAtTime(targetFreq1, now, 0.08);
      this.engineOsc2.frequency.setTargetAtTime(targetFreq2, now, 0.08);
      this.engineFilter.frequency.setTargetAtTime(filterFreq, now, 0.08);
      this.engineGain.gain.setTargetAtTime(targetVol, now, 0.08);
    } catch {}
  }

  stopEngineAudio() {
    if (!this.isEngineRunning || !this.audioCtx) return;
    this.isEngineRunning = false;
    try {
      const now = this.audioCtx.currentTime;
      if (this.engineGain) {
        this.engineGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      }
      if (this._engineStopTimer) clearTimeout(this._engineStopTimer);
      this._engineStopTimer = setTimeout(() => {
        this._teardownEngineAudioNodes();
      }, 260);
    } catch {
      this._teardownEngineAudioNodes();
    }
  }

  playHorn() {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0, now);
      masterGain.gain.linearRampToValueAtTime(0.28, now + 0.03);
      masterGain.gain.setValueAtTime(0.28, now + 0.32);
      masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      masterGain.connect(ctx.destination);

      // Authentic automotive dual-tone interval: A4 (440 Hz) + C#5 (554 Hz)
      [440, 554.37].forEach(freq => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(freq, now);
        filter.Q.setValueAtTime(4.0, now);

        osc.connect(filter);
        filter.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.45);
      });
    } catch {}
  }

  playDoorAudio() {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.12);

      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } catch {}
  }

  buildCar(scene) {
    const s = WORLD_SCALE;

    // Main physical car coordinate origin sits at center of wheelbase on the ground
    this.carGroup = new THREE.Group();
    this.carGroup.name = 'Luxury_SUV_Car';
    this.carGroup.position.set(this.posX, this.posY, this.posZ);
    this.carGroup.rotation.y = this.yaw;

    const texGen = this.materials?.getTextureGenerator ? this.materials.getTextureGenerator() : null;
    const treadTriplet = texGen ? texGen.getTriplet('carTread') : null;

    // ── Material Palette (Watertight, Premium PBR Materials) ───────────────────
    const bodyPaintMat = new THREE.MeshPhysicalMaterial({
      color: 0x162238, // Midnight Obsidian / Sapphire Metallic
      metalness: 0.85,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.35
    });

    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: 0x1c1e22, // Architectural matte composite
      roughness: 0.82,
      metalness: 0.12,
      envMapIntensity: 0.65
    });

    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      metalness: 0.96,
      roughness: 0.08,
      envMapIntensity: 1.35
    });

    const silverTrimMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.78,
      roughness: 0.22,
      envMapIntensity: 1.1
    });

    const tireRubberMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.88,
      metalness: 0.05,
      bumpMap: treadTriplet?.bumpMap || null,
      bumpScale: 0.025
    });

    const alloyRimMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.92,
      roughness: 0.14,
      envMapIntensity: 1.25
    });

    const brakeRotorMat = new THREE.MeshStandardMaterial({
      color: 0x71717a,
      metalness: 0.85,
      roughness: 0.35
    });

    const brakeCaliperMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626, // Red performance brake caliper
      metalness: 0.40,
      roughness: 0.30
    });

    const interiorLeatherMat = new THREE.MeshStandardMaterial({
      color: 0x22262e, // Charcoal premium stitched leather
      roughness: 0.70,
      metalness: 0.10
    });

    this.headlightMatOff = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.6,
      roughness: 0.2
    });
    this.headlightMatOn = new THREE.MeshBasicMaterial({
      color: 0xf8fafc // Bright cool-white LED
    });

    this.taillightMatOff = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      roughness: 0.3
    });
    this.taillightMatOn = new THREE.MeshBasicMaterial({
      color: 0xff1e1e // Vibrant red LED
    });

    // ── 1. Heavy-Duty Ladder Chassis & Side Steps ─────────────────────────────
    const chassisGeo = new THREE.BoxGeometry(4.8 * s, 0.25 * s, 12.6 * s);
    const chassisMesh = new THREE.Mesh(chassisGeo, darkTrimMat);
    chassisMesh.position.set(0, 0.85 * s, 0);
    this.carGroup.add(chassisMesh);

    // Tubular side step running boards with black grip pads
    [-2.85 * s, 2.85 * s].forEach(sx => {
      const stepTubeGeo = new THREE.BoxGeometry(0.35 * s, 0.08 * s, 5.6 * s);
      const stepTube = new THREE.Mesh(stepTubeGeo, chromeMat);
      stepTube.position.set(sx, 0.92 * s, 0);
      this.carGroup.add(stepTube);

      const gripGeo = new THREE.BoxGeometry(0.28 * s, 0.02 * s, 5.2 * s);
      const gripMesh = new THREE.Mesh(gripGeo, darkTrimMat);
      gripMesh.position.set(sx, 0.97 * s, 0);
      this.carGroup.add(gripMesh);
    });

    // ── 2. Hollow Lower Body Shell (leaves cabin open so full SUV interior is unobstructed) ──
    const lowerY = 1.62 * s;
    const lowerH = 1.35 * s;

    // Front engine bay block (Z = +1.85 to +6.40)
    const frontNoseMesh = new THREE.Mesh(new THREE.BoxGeometry(5.4 * s, lowerH, 4.55 * s), bodyPaintMat);
    frontNoseMesh.position.set(0, lowerY, 4.125 * s);
    frontNoseMesh.castShadow = true;
    frontNoseMesh.receiveShadow = true;
    this.carGroup.add(frontNoseMesh);

    // Rear luggage trunk bulkhead behind rear bench (Z = -6.40 to -3.30)
    const rearBootMesh = new THREE.Mesh(new THREE.BoxGeometry(5.4 * s, lowerH, 3.10 * s), bodyPaintMat);
    rearBootMesh.position.set(0, lowerY, -4.85 * s);
    rearBootMesh.castShadow = true;
    rearBootMesh.receiveShadow = true;
    this.carGroup.add(rearBootMesh);

    // Left & Right outer door skins flanking the hollow passenger cabin (Z = -3.30 to +1.85)
    [-2.56 * s, 2.56 * s].forEach(sx => {
      const sideDoorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28 * s, lowerH, 5.15 * s), bodyPaintMat);
      sideDoorMesh.position.set(sx, lowerY, -0.725 * s);
      sideDoorMesh.castShadow = true;
      sideDoorMesh.receiveShadow = true;
      this.carGroup.add(sideDoorMesh);
    });

    // Under-cabin steel floorpan sitting cleanly below cabin carpet & seats (Y = 0.89..1.03)
    const floorPanMesh = new THREE.Mesh(new THREE.BoxGeometry(5.2 * s, 0.14 * s, 5.20 * s), darkTrimMat);
    floorPanMesh.position.set(0, 0.96 * s, -0.725 * s);
    this.carGroup.add(floorPanMesh);

    // Continuous horizontal protective waist rub-strip with chrome insert
    [-2.73 * s, 2.73 * s].forEach(wx => {
      const rubStripGeo = new THREE.BoxGeometry(0.08 * s, 0.12 * s, 12.4 * s);
      const rubStrip = new THREE.Mesh(rubStripGeo, darkTrimMat);
      rubStrip.position.set(wx, 2.30 * s, 0);
      this.carGroup.add(rubStrip);

      const chromeInsertGeo = new THREE.BoxGeometry(0.09 * s, 0.03 * s, 12.2 * s);
      const chromeInsert = new THREE.Mesh(chromeInsertGeo, chromeMat);
      chromeInsert.position.set(wx, 2.30 * s, 0);
      this.carGroup.add(chromeInsert);
    });

    // ── 3. Four Muscular Box Fender Flares ─────────────────────────────────────
    const fenderCoords = [
      [-2.82 * s, 3.8 * s],
      [2.82 * s, 3.8 * s],
      [-2.82 * s, -3.8 * s],
      [2.82 * s, -3.8 * s]
    ];
    fenderCoords.forEach(([fx, fz]) => {
      const flareGeo = new THREE.BoxGeometry(0.28 * s, 1.25 * s, 2.8 * s);
      const flareMesh = new THREE.Mesh(flareGeo, bodyPaintMat);
      flareMesh.position.set(fx, 1.62 * s, fz);
      this.carGroup.add(flareMesh);

      // Black protective wheel arch liner
      const linerGeo = new THREE.BoxGeometry(0.30 * s, 0.15 * s, 2.84 * s);
      const linerMesh = new THREE.Mesh(linerGeo, darkTrimMat);
      linerMesh.position.set(fx, 1.05 * s, fz);
      this.carGroup.add(linerMesh);
    });

    // ── 4. Muscular Flat Hood with Power Bulge & Fender Indicators ────────────
    const hoodGeo = new THREE.BoxGeometry(5.2 * s, 0.16 * s, 4.6 * s);
    const hoodMesh = new THREE.Mesh(hoodGeo, bodyPaintMat);
    hoodMesh.position.set(0, 2.38 * s, 4.1 * s);
    hoodMesh.castShadow = true;
    this.carGroup.add(hoodMesh);

    // Raised center power bulge
    const bulgeGeo = new THREE.BoxGeometry(2.4 * s, 0.10 * s, 4.2 * s);
    const bulgeMesh = new THREE.Mesh(bulgeGeo, bodyPaintMat);
    bulgeMesh.position.set(0, 2.48 * s, 4.1 * s);
    this.carGroup.add(bulgeMesh);

    // Iconic Fender Top Turn Indicators (Amber crystals on front hood corners)
    [-2.42 * s, 2.42 * s].forEach(ix => {
      const indHousingGeo = new THREE.BoxGeometry(0.25 * s, 0.12 * s, 0.48 * s);
      const indHousing = new THREE.Mesh(indHousingGeo, darkTrimMat);
      indHousing.position.set(ix, 2.46 * s, 5.6 * s);
      this.carGroup.add(indHousing);

      const indLensGeo = new THREE.BoxGeometry(0.21 * s, 0.10 * s, 0.44 * s);
      const indLens = new THREE.Mesh(indLensGeo, new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
      indLens.position.set(ix, 2.52 * s, 5.6 * s);
      this.carGroup.add(indLens);
    });

    // ── 5. Upright Radiator Grille & Dual Round LED Headlights ─────────────────
    const grilleBoxGeo = new THREE.BoxGeometry(4.8 * s, 0.95 * s, 0.15 * s);
    const grilleBox = new THREE.Mesh(grilleBoxGeo, darkTrimMat);
    grilleBox.position.set(0, 1.85 * s, 6.42 * s);
    this.carGroup.add(grilleBox);

    // Horizontal Chrome Slats
    [-0.25 * s, 0, 0.25 * s].forEach(sy => {
      const slatGeo = new THREE.BoxGeometry(2.8 * s, 0.05 * s, 0.18 * s);
      const slatMesh = new THREE.Mesh(slatGeo, chromeMat);
      slatMesh.position.set(0, 1.85 * s + sy, 6.44 * s);
      this.carGroup.add(slatMesh);
    });

    // Center Chrome Luxury Emblem
    const emblemGeo = new THREE.CylinderGeometry(0.22 * s, 0.22 * s, 0.08 * s, 20);
    emblemGeo.rotateX(Math.PI / 2);
    const emblemMesh = new THREE.Mesh(emblemGeo, chromeMat);
    emblemMesh.position.set(0, 1.85 * s, 6.52 * s);
    this.carGroup.add(emblemMesh);

    // Dual Round Projector LED Headlights with Glowing Halo DRL Rings
    [-2.15 * s, 2.15 * s].forEach(hx => {
      // Chrome headlight bezel ring
      const bezelGeo = new THREE.TorusGeometry(0.38 * s, 0.05 * s, 12, 24);
      const bezelMesh = new THREE.Mesh(bezelGeo, chromeMat);
      bezelMesh.position.set(hx, 1.85 * s, 6.46 * s);
      this.carGroup.add(bezelMesh);

      // Glowing circular Halo DRL ring
      const haloGeo = new THREE.TorusGeometry(0.32 * s, 0.03 * s, 12, 24);
      const haloMesh = new THREE.Mesh(haloGeo, this.headlightMatOn);
      haloMesh.position.set(hx, 1.85 * s, 6.48 * s);
      this.carGroup.add(haloMesh);

      // Inner Projector LED lens
      const lensGeo = new THREE.CylinderGeometry(0.24 * s, 0.24 * s, 0.08 * s, 20);
      lensGeo.rotateX(Math.PI / 2);
      const lensMesh = new THREE.Mesh(lensGeo, this.headlightMatOff);
      lensMesh.position.set(hx, 1.85 * s, 6.47 * s);
      this.carGroup.add(lensMesh);
      this.headlightMeshes.push(lensMesh);
    });

    // Real dynamic Three.js SpotLights pointing forward from headlights
    this.spotLightLeft = new THREE.SpotLight(0xfff7ed, 0, 80 * s, Math.PI / 6.5, 0.45, 1.4);
    this.spotLightLeft.position.set(-2.15 * s, 1.85 * s, 6.55 * s);
    const targetL = new THREE.Object3D();
    targetL.position.set(-2.2 * s, 0.5 * s, 35.0 * s);
    this.carGroup.add(targetL);
    this.spotLightLeft.target = targetL;
    this.carGroup.add(this.spotLightLeft);

    this.spotLightRight = new THREE.SpotLight(0xfff7ed, 0, 80 * s, Math.PI / 6.5, 0.45, 1.4);
    this.spotLightRight.position.set(2.15 * s, 1.85 * s, 6.55 * s);
    const targetR = new THREE.Object3D();
    targetR.position.set(2.2 * s, 0.5 * s, 35.0 * s);
    this.carGroup.add(targetR);
    this.spotLightRight.target = targetR;
    this.carGroup.add(this.spotLightRight);

    // Front Bumper Bar & Skid Plate
    const frontBumperGeo = new THREE.BoxGeometry(5.4 * s, 0.65 * s, 0.45 * s);
    const frontBumperMesh = new THREE.Mesh(frontBumperGeo, darkTrimMat);
    frontBumperMesh.position.set(0, 1.15 * s, 6.62 * s);
    this.carGroup.add(frontBumperMesh);

    const skidPlateGeo = new THREE.BoxGeometry(3.6 * s, 0.22 * s, 0.48 * s);
    const skidPlate = new THREE.Mesh(skidPlateGeo, silverTrimMat);
    skidPlate.position.set(0, 0.78 * s, 6.65 * s);
    this.carGroup.add(skidPlate);

    // Front License Plate (Embossed UP 65 Varanasi HSRP plate)
    const plateGeo = new THREE.BoxGeometry(1.6 * s, 0.45 * s, 0.04 * s);
    const plateMat = new THREE.MeshStandardMaterial({ color: 0x1f242b, roughness: 0.35, metalness: 0.4 });
    const plateTex = texGen ? texGen.getLicensePlateTexture('UP 65 HG 2026') : null;
    const plateFaceMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.1
    });
    const frontPlate = new THREE.Mesh(plateGeo, plateMat);
    frontPlate.position.set(0, 1.05 * s, 6.86 * s);
    const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(1.54 * s, 0.40 * s), plateFaceMat);
    frontFace.position.z = 0.023 * s;
    frontPlate.add(frontFace);
    this.carGroup.add(frontPlate);

    // ── 6. Completely Hollow Cabin Structure with Open Window Apertures ───────
    // NO opaque solid boxes inside the cabin!
    // NO dark glasses! The window openings are completely open and crystal clear!

    // A. Front Windshield Opening Frame
    // Front A-Pillars on Left (+X) and Right (-X)
    [-2.55 * s, 2.55 * s].forEach(ax => {
      const aPillarGeo = new THREE.BoxGeometry(0.25 * s, 2.15 * s, 0.25 * s);
      const aPillar = new THREE.Mesh(aPillarGeo, bodyPaintMat);
      aPillar.position.set(ax, 3.45 * s, 1.75 * s);
      this.carGroup.add(aPillar);
    });

    // Front lower cowl bar (below open windshield)
    const frontCowlGeo = new THREE.BoxGeometry(5.2 * s, 0.20 * s, 0.25 * s);
    const frontCowl = new THREE.Mesh(frontCowlGeo, bodyPaintMat);
    frontCowl.position.set(0, 2.45 * s, 1.75 * s);
    this.carGroup.add(frontCowl);

    // Front top windshield header bar
    const frontHeaderGeo = new THREE.BoxGeometry(5.2 * s, 0.20 * s, 0.25 * s);
    const frontHeader = new THREE.Mesh(frontHeaderGeo, bodyPaintMat);
    frontHeader.position.set(0, 4.45 * s, 1.75 * s);
    this.carGroup.add(frontHeader);

    // Dual front wipers parked cleanly near cowl base
    [-1.05 * s, 0.95 * s].forEach(wx => {
      const wiperArmGeo = new THREE.BoxGeometry(0.035 * s, 0.72 * s, 0.035 * s);
      wiperArmGeo.rotateZ(1.42);
      const wiperArm = new THREE.Mesh(wiperArmGeo, darkTrimMat);
      wiperArm.position.set(wx, 2.52 * s, 1.88 * s);
      this.carGroup.add(wiperArm);
    });

    // B. Side Pillars (B, C, D pillars) creating completely OPEN side windows
    [-2.55 * s, 2.55 * s].forEach(sx => {
      // B-Pillar (between front & rear seats)
      const bPillarGeo = new THREE.BoxGeometry(0.25 * s, 2.15 * s, 0.28 * s);
      const bPillar = new THREE.Mesh(bPillarGeo, bodyPaintMat);
      bPillar.position.set(sx, 3.45 * s, -0.40 * s);
      this.carGroup.add(bPillar);

      // C-Pillar (behind rear seats)
      const cPillarGeo = new THREE.BoxGeometry(0.25 * s, 2.15 * s, 0.35 * s);
      const cPillar = new THREE.Mesh(cPillarGeo, bodyPaintMat);
      cPillar.position.set(sx, 3.45 * s, -3.20 * s);
      this.carGroup.add(cPillar);

      // D-Pillar (rear corner pillar)
      const dPillarGeo = new THREE.BoxGeometry(0.25 * s, 2.15 * s, 0.28 * s);
      const dPillar = new THREE.Mesh(dPillarGeo, bodyPaintMat);
      dPillar.position.set(sx, 3.45 * s, -6.35 * s);
      this.carGroup.add(dPillar);

      // Side lower sills and upper roof cantrail beams
      const cantrailGeo = new THREE.BoxGeometry(0.25 * s, 0.18 * s, 8.2 * s);
      const cantrail = new THREE.Mesh(cantrailGeo, bodyPaintMat);
      cantrail.position.set(sx, 4.45 * s, -2.3 * s);
      this.carGroup.add(cantrail);

      // Door handles
      [0.6 * s, -1.8 * s].forEach(hz => {
        const handleGeo = new THREE.BoxGeometry(0.08 * s, 0.10 * s, 0.65 * s);
        const handleMesh = new THREE.Mesh(handleGeo, chromeMat);
        handleMesh.position.set(sx + (sx > 0 ? 0.05 : -0.05) * s, 2.25 * s, hz);
        this.carGroup.add(handleMesh);
      });
    });

    // C. Rear Tailgate Frame with OPEN rear window
    const rearHeaderGeo = new THREE.BoxGeometry(5.2 * s, 0.20 * s, 0.25 * s);
    const rearHeader = new THREE.Mesh(rearHeaderGeo, bodyPaintMat);
    rearHeader.position.set(0, 4.45 * s, -6.35 * s);
    this.carGroup.add(rearHeader);

    // ── 7. Solid Flat Roof with Drip Rails & Expedition Roof Rack ─────────────
    const roofCapGeo = new THREE.BoxGeometry(5.3 * s, 0.15 * s, 8.3 * s);
    const roofCap = new THREE.Mesh(roofCapGeo, bodyPaintMat);
    roofCap.position.set(0, 4.60 * s, -2.3 * s);
    roofCap.castShadow = true;
    this.carGroup.add(roofCap);

    // Longitudinal roof reinforcement ribs
    [-1.5 * s, -0.5 * s, 0.5 * s, 1.5 * s].forEach(rx => {
      const ribGeo = new THREE.BoxGeometry(0.08 * s, 0.05 * s, 7.8 * s);
      const ribMesh = new THREE.Mesh(ribGeo, bodyPaintMat);
      ribMesh.position.set(rx, 4.70 * s, -2.3 * s);
      this.carGroup.add(ribMesh);
    });

    // Low-profile expedition roof rails on left & right
    [-2.35 * s, 2.35 * s].forEach(rx => {
      const railGeo = new THREE.BoxGeometry(0.08 * s, 0.10 * s, 7.6 * s);
      const railMesh = new THREE.Mesh(railGeo, darkTrimMat);
      railMesh.position.set(rx, 4.76 * s, -2.3 * s);
      this.carGroup.add(railMesh);
    });

    // ── 8. Tailgate & Iconic Hard-Shell Mounted Spare Wheel ───────────────────
    const rearHandleGeo = new THREE.BoxGeometry(0.08 * s, 0.55 * s, 0.08 * s);
    const rearHandle = new THREE.Mesh(rearHandleGeo, chromeMat);
    rearHandle.position.set(1.95 * s, 2.35 * s, -6.45 * s);
    this.carGroup.add(rearHandle);

    // Full-size hard-shell mounted spare wheel on tailgate
    const spareGroup = new THREE.Group();
    spareGroup.position.set(0, 2.35 * s, -6.85 * s);

    const spareCoverGeo = new THREE.CylinderGeometry(1.05 * s, 1.05 * s, 0.55 * s, 24);
    spareCoverGeo.rotateX(Math.PI / 2);
    const spareCover = new THREE.Mesh(spareCoverGeo, bodyPaintMat);
    spareGroup.add(spareCover);

    const spareRingGeo = new THREE.TorusGeometry(1.06 * s, 0.04 * s, 12, 28);
    const spareRing = new THREE.Mesh(spareRingGeo, chromeMat);
    spareRing.position.set(0, 0, -0.28 * s);
    spareGroup.add(spareRing);

    const spareBadgeGeo = new THREE.CylinderGeometry(0.32 * s, 0.32 * s, 0.05 * s, 20);
    spareBadgeGeo.rotateX(Math.PI / 2);
    const spareBadge = new THREE.Mesh(spareBadgeGeo, chromeMat);
    spareBadge.position.set(0, 0, -0.29 * s);
    spareGroup.add(spareBadge);

    this.carGroup.add(spareGroup);

    // Vertical rear LED taillight clusters
    [-2.35 * s, 2.35 * s].forEach(tx => {
      const tailHousingGeo = new THREE.BoxGeometry(0.24 * s, 0.75 * s, 0.12 * s);
      const tailHousing = new THREE.Mesh(tailHousingGeo, darkTrimMat);
      tailHousing.position.set(tx, 1.85 * s, -6.44 * s);
      this.carGroup.add(tailHousing);

      const tailLensGeo = new THREE.BoxGeometry(0.20 * s, 0.68 * s, 0.08 * s);
      const tailLens = new THREE.Mesh(tailLensGeo, this.taillightMatOff);
      tailLens.position.set(tx, 1.85 * s, -6.48 * s);
      this.carGroup.add(tailLens);
      this.taillightMeshes.push(tailLens);
    });

    // Rear Bumper Bar & Tow Hitch
    const rearBumperGeo = new THREE.BoxGeometry(5.4 * s, 0.65 * s, 0.45 * s);
    const rearBumperMesh = new THREE.Mesh(rearBumperGeo, darkTrimMat);
    rearBumperMesh.position.set(0, 1.15 * s, -6.60 * s);
    this.carGroup.add(rearBumperMesh);

    // Dual polished chrome exhaust tips
    [-1.75 * s, 1.75 * s].forEach(ex => {
      const tipGeo = new THREE.CylinderGeometry(0.14 * s, 0.16 * s, 0.32 * s, 16);
      tipGeo.rotateX(Math.PI / 2);
      const tipMesh = new THREE.Mesh(tipGeo, chromeMat);
      tipMesh.position.set(ex, 0.85 * s, -6.80 * s);
      this.carGroup.add(tipMesh);
    });

    // Rear License Plate
    const rearPlate = new THREE.Mesh(plateGeo, plateMat);
    rearPlate.position.set(0, 1.15 * s, -6.85 * s);
    const rearFace = new THREE.Mesh(new THREE.PlaneGeometry(1.54 * s, 0.40 * s), plateFaceMat);
    rearFace.rotation.y = Math.PI;
    rearFace.position.z = -0.023 * s;
    rearPlate.add(rearFace);
    this.carGroup.add(rearPlate);

    // ── 9. Rugged Luxury Side Mirrors ─────────────────────────────────────────
    [-2.95 * s, 2.95 * s].forEach((mx, idx) => {
      const mirrorStalkGeo = new THREE.BoxGeometry(0.25 * s, 0.08 * s, 0.12 * s);
      const mirrorStalk = new THREE.Mesh(mirrorStalkGeo, darkTrimMat);
      mirrorStalk.position.set(mx + (idx === 0 ? 0.15 : -0.15) * s, 2.85 * s, 1.45 * s);
      this.carGroup.add(mirrorStalk);

      const mirrorHousingGeo = new THREE.BoxGeometry(0.35 * s, 0.55 * s, 0.22 * s);
      const mirrorHousing = new THREE.Mesh(mirrorHousingGeo, bodyPaintMat);
      mirrorHousing.position.set(mx, 2.85 * s, 1.45 * s);
      this.carGroup.add(mirrorHousing);

      // Mirror reflective glass face (facing -Z toward driver eyes)
      const mirrorGlassGeo = new THREE.PlaneGeometry(0.28 * s, 0.48 * s);
      mirrorGlassGeo.rotateY(Math.PI);
      const mirrorGlass = new THREE.Mesh(mirrorGlassGeo, chromeMat);
      mirrorGlass.position.set(mx + (idx === 0 ? 0.04 : -0.04) * s, 2.85 * s, 1.33 * s);
      this.carGroup.add(mirrorGlass);
    });

    // ── 10. High-Detail Luxury Interior Cockpit (RIGHT-HAND DRIVE FOR INDIA) ──
    const tanLeatherMat = new THREE.MeshStandardMaterial({
      color: 0x8f4d28,
      roughness: 0.55,
      metalness: 0.05
    });
    const walnutTrimMat = new THREE.MeshStandardMaterial({
      color: 0x3b2316,
      roughness: 0.32,
      metalness: 0.15
    });
    const headlinerMat = new THREE.MeshStandardMaterial({
      color: 0xd6d2c8,
      roughness: 0.88
    });
    const carpetMat = new THREE.MeshStandardMaterial({
      color: 0x16171b,
      roughness: 0.95
    });
    const bezelDarkMat = new THREE.MeshStandardMaterial({
      color: 0x111317,
      roughness: 0.38,
      metalness: 0.45
    });

    // Cabin Floor Carpet & Footwell Pedals
    const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(4.85 * s, 0.08 * s, 5.40 * s), carpetMat);
    cabinFloor.position.set(0, 1.04 * s, -0.80 * s);
    this.carGroup.add(cabinFloor);

    // Accelerator & Brake Pedals in Driver Footwell (RHD X = -1.15)
    [-1.00 * s, -1.28 * s].forEach((px, idx) => {
      const pedal = new THREE.Mesh(
        new THREE.BoxGeometry(idx === 0 ? 0.14 * s : 0.24 * s, 0.26 * s, 0.05 * s),
        silverTrimMat
      );
      pedal.position.set(px, 1.38 * s, 1.56 * s);
      pedal.rotation.x = 0.35;
      this.carGroup.add(pedal);
    });

    // Tiered Soft-Touch Dashboard Spine (low cowl profile so hood & windshield sightline stay wide open)
    const dashBody = new THREE.Mesh(new THREE.BoxGeometry(4.85 * s, 0.54 * s, 0.56 * s), interiorLeatherMat);
    dashBody.position.set(0, 2.24 * s, 1.72 * s);
    this.carGroup.add(dashBody);

    // Walnut & Silver Accent Fascia Strip across entire dashboard face (Z = 1.43)
    const woodFascia = new THREE.Mesh(new THREE.BoxGeometry(4.78 * s, 0.14 * s, 0.05 * s), walnutTrimMat);
    woodFascia.position.set(0, 2.34 * s, 1.43 * s);
    this.carGroup.add(woodFascia);

    // Sleek Low-Profile Driver Gauge Binnacle Hood over right-side cluster (X = -1.15)
    const binnacleHood = new THREE.Mesh(new THREE.BoxGeometry(1.38 * s, 0.36 * s, 0.22 * s), interiorLeatherMat);
    binnacleHood.position.set(-1.15 * s, 2.56 * s, 1.52 * s);
    this.carGroup.add(binnacleHood);

    // Driver Digital Instrument Cluster Screen (Proud at Z = 1.39 -> crystal clear!)
    const clusterTex = texGen ? texGen.getCarDashboardTexture('cluster') : null;
    const clusterMat = new THREE.MeshBasicMaterial({ map: clusterTex, color: clusterTex ? 0xffffff : 0x00e5ff });
    const clusterMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.20 * s, 0.32 * s), clusterMat);
    clusterMesh.position.set(-1.15 * s, 2.55 * s, 1.395 * s);
    clusterMesh.rotation.set(-0.14, Math.PI, 0, 'YXZ');
    this.carGroup.add(clusterMesh);

    // Floating Gloss-Black Bezel Infotainment Touchscreen (Center X = +0.12, Z = 1.36)
    const screenHousing = new THREE.Mesh(new THREE.BoxGeometry(1.22 * s, 0.42 * s, 0.07 * s), bezelDarkMat);
    screenHousing.position.set(0.12 * s, 2.56 * s, 1.38 * s);
    screenHousing.rotation.x = 0.14;
    this.carGroup.add(screenHousing);

    const infoTex = texGen ? texGen.getCarDashboardTexture('infotainment') : null;
    const screenMat = new THREE.MeshBasicMaterial({ map: infoTex, color: infoTex ? 0xffffff : 0x0284c7 });
    const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.12 * s, 0.36 * s), screenMat);
    screenMesh.position.set(0.12 * s, 2.56 * s, 1.34 * s);
    screenMesh.rotation.set(-0.14, Math.PI, 0, 'YXZ');
    this.carGroup.add(screenMesh);

    // 4 Chrome-Ringed Turbine Air Vents + Dual-Zone HVAC Rotary Dials
    [-2.05 * s, -0.45 * s, 0.72 * s, 2.08 * s].forEach(vx => {
      const ventRing = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.12 * s, 0.05 * s, 16), chromeMat);
      ventRing.rotation.x = Math.PI / 2;
      ventRing.position.set(vx, 2.34 * s, 1.41 * s);
      this.carGroup.add(ventRing);
      const ventCore = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * s, 0.095 * s, 0.06 * s, 12), bezelDarkMat);
      ventCore.rotation.x = Math.PI / 2;
      ventCore.position.set(vx, 2.34 * s, 1.405 * s);
      this.carGroup.add(ventCore);
    });
    [-0.14 * s, 0.12 * s, 0.38 * s].forEach(dx => {
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * s, 0.06 * s, 0.06 * s, 14), chromeMat);
      dial.rotation.x = Math.PI / 2;
      dial.position.set(dx, 2.16 * s, 1.40 * s);
      this.carGroup.add(dial);
    });

    // Passenger Dashboard Grab Handle Bar (clear in front of fascia at Z = 1.30)
    const grabBar = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * s, 0.042 * s, 1.25 * s, 12), chromeMat);
    grabBar.rotation.z = Math.PI / 2;
    grabBar.position.set(1.42 * s, 2.40 * s, 1.30 * s);
    this.carGroup.add(grabBar);
    [0.85 * s, 1.98 * s].forEach(gx => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, 0.08 * s, 0.14 * s), darkTrimMat);
      post.position.set(gx, 2.40 * s, 1.37 * s);
      this.carGroup.add(post);
    });

    // Waterfall Center Console, Tan Padded Armrest, Dual Cupholders & 4x4 Shifters
    const floorConsole = new THREE.Mesh(new THREE.BoxGeometry(0.92 * s, 0.56 * s, 2.85 * s), interiorLeatherMat);
    floorConsole.position.set(0, 1.32 * s, -0.02 * s);
    this.carGroup.add(floorConsole);

    const consoleLid = new THREE.Mesh(new THREE.BoxGeometry(0.84 * s, 0.16 * s, 1.28 * s), tanLeatherMat);
    consoleLid.position.set(0, 1.68 * s, -0.42 * s);
    this.carGroup.add(consoleLid);

    // Chrome-trimmed Cupholders
    [-0.22 * s, 0.22 * s].forEach(cx => {
      const cupRim = new THREE.Mesh(new THREE.TorusGeometry(0.14 * s, 0.022 * s, 8, 18), chromeMat);
      cupRim.rotation.x = Math.PI / 2;
      cupRim.position.set(cx, 1.61 * s, 0.42 * s);
      this.carGroup.add(cupRim);
      const cupWell = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * s, 0.12 * s, 0.05 * s, 16), bezelDarkMat);
      cupWell.position.set(cx, 1.59 * s, 0.42 * s);
      this.carGroup.add(cupWell);
    });

    // Leather Boot & Metallic Gear Shifter + 4x4 Selector
    const gearBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * s, 0.18 * s, 0.22 * s, 12), interiorLeatherMat);
    gearBoot.position.set(-0.14 * s, 1.68 * s, 0.92 * s);
    this.carGroup.add(gearBoot);
    const shifter = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.04 * s, 0.28 * s, 10), chromeMat);
    shifter.position.set(-0.14 * s, 1.84 * s, 0.92 * s);
    this.carGroup.add(shifter);
    const knob4x4 = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * s, 0.045 * s, 0.22 * s, 10), chromeMat);
    knob4x4.position.set(0.20 * s, 1.76 * s, 0.98 * s);
    this.carGroup.add(knob4x4);

    // Sculpted Inner Door Trim Cards with Tan Leather Inserts & Armrests
    [-2.42 * s, 2.42 * s].forEach(dx => {
      const sign = dx < 0 ? 1 : -1;
      const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.14 * s, 1.08 * s, 2.45 * s), interiorLeatherMat);
      doorPanel.position.set(dx, 1.68 * s, 0.55 * s);
      this.carGroup.add(doorPanel);

      const tanInsert = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 0.58 * s, 1.95 * s), tanLeatherMat);
      tanInsert.position.set(dx + sign * 0.06 * s, 1.80 * s, 0.55 * s);
      this.carGroup.add(tanInsert);

      const armPull = new THREE.Mesh(new THREE.BoxGeometry(0.18 * s, 0.12 * s, 1.10 * s), walnutTrimMat);
      armPull.position.set(dx + sign * 0.10 * s, 1.64 * s, 0.35 * s);
      this.carGroup.add(armPull);

      const speaker = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * s, 0.22 * s, 0.04 * s, 16), bezelDarkMat);
      speaker.rotation.z = Math.PI / 2;
      speaker.position.set(dx + sign * 0.07 * s, 1.32 * s, 1.15 * s);
      this.carGroup.add(speaker);
    });

    // Overhead Cabin Roof Liner, Sun Visors & Interior Rearview Mirror
    const liner = new THREE.Mesh(new THREE.BoxGeometry(4.80 * s, 0.06 * s, 7.60 * s), headlinerMat);
    liner.position.set(0, 4.50 * s, -2.20 * s);
    this.carGroup.add(liner);

    const rvMirror = new THREE.Mesh(new THREE.BoxGeometry(0.75 * s, 0.20 * s, 0.08 * s), bezelDarkMat);
    rvMirror.position.set(0, 4.18 * s, 1.50 * s);
    this.carGroup.add(rvMirror);
    const rvStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * s, 0.03 * s, 0.28 * s, 8), darkTrimMat);
    rvStem.position.set(0, 4.32 * s, 1.56 * s);
    this.carGroup.add(rvStem);

    [-1.25 * s, 1.25 * s].forEach(vx => {
      const visor = new THREE.Mesh(new THREE.BoxGeometry(1.55 * s, 0.06 * s, 0.42 * s), headlinerMat);
      visor.position.set(vx, 4.42 * s, 1.48 * s);
      visor.rotation.x = 0.18;
      this.carGroup.add(visor);
    });

    // 3-Spoke Sport Flat-Bottom Steering Wheel (mounted ergonomically slightly lower so cluster dials stay unobscured)
    const steeringColumnGeo = new THREE.CylinderGeometry(0.075 * s, 0.075 * s, 0.65 * s, 12);
    steeringColumnGeo.rotateX(Math.PI / 4);
    const steeringColumn = new THREE.Mesh(steeringColumnGeo, interiorLeatherMat);
    steeringColumn.position.set(-1.15 * s, 2.26 * s, 1.28 * s);
    this.carGroup.add(steeringColumn);

    this.interiorSteeringWheel = new THREE.Group();
    this.interiorSteeringWheel.position.set(-1.15 * s, 2.46 * s, 1.02 * s);
    this.interiorSteeringWheel.rotation.x = -Math.PI / 5;

    const steeringRim = new THREE.Mesh(new THREE.TorusGeometry(0.45 * s, 0.038 * s, 12, 24), interiorLeatherMat);
    this.interiorSteeringWheel.add(steeringRim);

    const redCenterMarker = new THREE.Mesh(new THREE.BoxGeometry(0.04 * s, 0.085 * s, 0.085 * s), brakeCaliperMat);
    redCenterMarker.position.set(0, 0.45 * s, 0);
    this.interiorSteeringWheel.add(redCenterMarker);

    const hornPadGeo = new THREE.CylinderGeometry(0.14 * s, 0.14 * s, 0.07 * s, 16);
    hornPadGeo.rotateX(Math.PI / 2);
    const hornPad = new THREE.Mesh(hornPadGeo, bezelDarkMat);
    this.interiorSteeringWheel.add(hornPad);

    const hornRing = new THREE.Mesh(new THREE.TorusGeometry(0.11 * s, 0.014 * s, 8, 16), chromeMat);
    hornRing.position.z = -0.038 * s;
    this.interiorSteeringWheel.add(hornRing);

    [Math.PI / 2, -Math.PI / 2, Math.PI].forEach(ang => {
      const spokeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.07 * s, 0.42 * s, 0.035 * s), silverTrimMat);
      spokeMesh.position.set(Math.sin(ang) * 0.22 * s, Math.cos(ang) * 0.22 * s, 0);
      spokeMesh.rotation.z = -ang;
      this.interiorSteeringWheel.add(spokeMesh);
    });
    this.carGroup.add(this.interiorSteeringWheel);

    // Front Sculpted Two-Tone Bucket Seats (Driver RHD = -1.15, Passenger = +1.15)
    [-1.15 * s, 1.15 * s].forEach(sx => {
      // Base rail mount
      const seatRail = new THREE.Mesh(new THREE.BoxGeometry(1.10 * s, 0.20 * s, 1.10 * s), darkTrimMat);
      seatRail.position.set(sx, 1.14 * s, 0.20 * s);
      this.carGroup.add(seatRail);

      // Center Saddle-Tan cushion + side charcoal thigh bolsters
      const seatCenter = new THREE.Mesh(new THREE.BoxGeometry(0.92 * s, 0.34 * s, 1.45 * s), tanLeatherMat);
      seatCenter.position.set(sx, 1.38 * s, 0.25 * s);
      this.carGroup.add(seatCenter);
      [-0.58 * s, 0.58 * s].forEach(bx => {
        const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.28 * s, 0.42 * s, 1.48 * s), interiorLeatherMat);
        bolster.position.set(sx + bx, 1.42 * s, 0.25 * s);
        this.carGroup.add(bolster);
      });

      // Stitched two-tone backrest + side rib bolsters
      const backCenter = new THREE.Mesh(new THREE.BoxGeometry(0.88 * s, 1.62 * s, 0.26 * s), tanLeatherMat);
      backCenter.rotation.x = 0.12;
      backCenter.position.set(sx, 2.20 * s, -0.44 * s);
      this.carGroup.add(backCenter);
      [-0.56 * s, 0.56 * s].forEach(bx => {
        const bSide = new THREE.Mesh(new THREE.BoxGeometry(0.26 * s, 1.62 * s, 0.32 * s), interiorLeatherMat);
        bSide.rotation.x = 0.12;
        bSide.position.set(sx + bx, 2.20 * s, -0.41 * s);
        this.carGroup.add(bSide);
      });

      // Twin chrome posts & contoured tan headrest
      [-0.22 * s, 0.22 * s].forEach(px => {
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * s, 0.03 * s, 0.30 * s, 8), chromeMat);
        stalk.position.set(sx + px, 3.04 * s, -0.54 * s);
        this.carGroup.add(stalk);
      });
      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.82 * s, 0.42 * s, 0.22 * s), tanLeatherMat);
      headrest.position.set(sx, 3.22 * s, -0.55 * s);
      this.carGroup.add(headrest);
    });

    // Rear Two-Tone Luxury Bench Seat & Headrests (Z = -2.20 to -2.95)
    const rearBench = new THREE.Mesh(new THREE.BoxGeometry(4.5 * s, 0.36 * s, 1.45 * s), tanLeatherMat);
    rearBench.position.set(0, 1.35 * s, -2.20 * s);
    this.carGroup.add(rearBench);

    const rearBack = new THREE.Mesh(new THREE.BoxGeometry(4.45 * s, 1.55 * s, 0.28 * s), tanLeatherMat);
    rearBack.rotation.x = 0.12;
    rearBack.position.set(0, 2.15 * s, -2.90 * s);
    this.carGroup.add(rearBack);

    const rearCenterArm = new THREE.Mesh(new THREE.BoxGeometry(0.65 * s, 0.22 * s, 0.85 * s), interiorLeatherMat);
    rearCenterArm.position.set(0, 1.62 * s, -2.42 * s);
    this.carGroup.add(rearCenterArm);

    [-1.45 * s, 1.45 * s].forEach(hx => {
      const rHead = new THREE.Mesh(new THREE.BoxGeometry(0.84 * s, 0.40 * s, 0.20 * s), tanLeatherMat);
      rHead.position.set(hx, 3.10 * s, -3.00 * s);
      this.carGroup.add(rHead);
    });

    // ── 11. Four Bold Off-Road Luxury Wheels & Brakes ─────────────────────────
    const buildWheelAssembly = () => {
      const wheelAssembly = new THREE.Group();

      // Deep radial-grooved rubber tire
      const tireGeo = new THREE.CylinderGeometry(1.10 * s, 1.10 * s, 0.78 * s, 24);
      tireGeo.rotateZ(Math.PI / 2);
      const tireMesh = new THREE.Mesh(tireGeo, tireRubberMat);
      tireMesh.castShadow = true;
      wheelAssembly.add(tireMesh);

      // Machine-finished alloy rim
      const rimGeo = new THREE.CylinderGeometry(0.82 * s, 0.82 * s, 0.80 * s, 20);
      rimGeo.rotateZ(Math.PI / 2);
      const rimMesh = new THREE.Mesh(rimGeo, alloyRimMat);
      wheelAssembly.add(rimMesh);

      // 5 Double-Spoke Star Design
      for (let sp = 0; sp < 5; sp++) {
        const spokeAng = (sp * 2 * Math.PI) / 5;
        [-0.05 * s, 0.05 * s].forEach(offset => {
          const spokeBarGeo = new THREE.BoxGeometry(0.06 * s, 0.70 * s, 0.08 * s);
          const spokeBar = new THREE.Mesh(spokeBarGeo, chromeMat);
          spokeBar.position.set(
            0.38 * s,
            Math.cos(spokeAng) * 0.38 * s + offset,
            Math.sin(spokeAng) * 0.38 * s
          );
          spokeBar.rotation.x = -spokeAng;
          wheelAssembly.add(spokeBar);
        });
      }

      // Center Hub Cap with Luxury Emblem
      const hubGeo = new THREE.CylinderGeometry(0.25 * s, 0.25 * s, 0.82 * s, 16);
      hubGeo.rotateZ(Math.PI / 2);
      const hubMesh = new THREE.Mesh(hubGeo, chromeMat);
      wheelAssembly.add(hubMesh);

      // Ventilated Brake Disc Rotor
      const discGeo = new THREE.CylinderGeometry(0.70 * s, 0.70 * s, 0.05 * s, 20);
      discGeo.rotateZ(Math.PI / 2);
      const discMesh = new THREE.Mesh(discGeo, brakeRotorMat);
      discMesh.position.set(-0.16 * s, 0, 0);
      wheelAssembly.add(discMesh);

      // Red Sport Brake Caliper
      const caliperGeo = new THREE.BoxGeometry(0.20 * s, 0.45 * s, 0.35 * s);
      const caliperMesh = new THREE.Mesh(caliperGeo, brakeCaliperMat);
      caliperMesh.position.set(-0.16 * s, 0.48 * s, 0);
      wheelAssembly.add(caliperMesh);

      mergeGroupByMaterial(wheelAssembly);
      return wheelAssembly;
    };

    // Front-Left Wheel (Steering + Spin)
    this.steeringGroupFL = new THREE.Group();
    this.steeringGroupFL.position.set(-2.45 * s, 1.10 * s, 3.8 * s);
    this.spinGroupFL = new THREE.Group();
    this.spinGroupFL.add(buildWheelAssembly());
    this.steeringGroupFL.add(this.spinGroupFL);
    this.carGroup.add(this.steeringGroupFL);

    // Front-Right Wheel (Steering + Spin)
    this.steeringGroupFR = new THREE.Group();
    this.steeringGroupFR.position.set(2.45 * s, 1.10 * s, 3.8 * s);
    this.spinGroupFR = new THREE.Group();
    const rightAssembly = buildWheelAssembly();
    rightAssembly.rotation.y = Math.PI; // Invert for right side
    this.spinGroupFR.add(rightAssembly);
    this.steeringGroupFR.add(this.spinGroupFR);
    this.carGroup.add(this.steeringGroupFR);

    // Rear-Left Wheel (Spin only)
    const rearPosRL = new THREE.Group();
    rearPosRL.position.set(-2.45 * s, 1.10 * s, -3.8 * s);
    this.spinGroupRL = new THREE.Group();
    this.spinGroupRL.add(buildWheelAssembly());
    rearPosRL.add(this.spinGroupRL);
    this.carGroup.add(rearPosRL);

    // Rear-Right Wheel (Spin only)
    const rearPosRR = new THREE.Group();
    rearPosRR.position.set(2.45 * s, 1.10 * s, -3.8 * s);
    this.spinGroupRR = new THREE.Group();
    const rearRightAssembly = buildWheelAssembly();
    rearRightAssembly.rotation.y = Math.PI;
    this.spinGroupRR.add(rearRightAssembly);
    rearPosRR.add(this.spinGroupRR);
    this.carGroup.add(rearPosRR);

    // ── 12. Interactive Hit Collider Mesh (for raycast / click) ───────────────
    const hitBoxGeo = new THREE.BoxGeometry(6.2 * s, 5.2 * s, 14.2 * s);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitBoxGeo, hitMat);
    hitMesh.position.set(0, 2.6 * s, 0);
    hitMesh.userData = { isVehicle: true, vehicle: this };
    this.carGroup.add(hitMesh);
    this.interactiveHitMesh = hitMesh;

    this.carGroup.userData = { isVehicle: true, vehicle: this };

    mergeGroupByMaterial(this.carGroup, {
      excludeMeshes: new Set([
        this.steeringGroupFL,
        this.steeringGroupFR,
        rearPosRL,
        rearPosRR,
        this.interiorSteeringWheel,
        hitMesh,
        ...this.headlightMeshes,
        ...this.taillightMeshes
      ])
    });

    this.rootGroup.add(this.carGroup);
    scene.add(this.rootGroup);

    // Link & synchronize oriented 4-corner collider box
    if (this.collision && this.collision.colliders) {
      this.carCollider = this.collision.colliders.find(c => c.id === 'COL-GAR-01');
      this.syncCarCollider();
    }

    return this.rootGroup;
  }

  syncCarCollider() {
    if (!this.carCollider) return;
    const { halfW, minLocalZ, maxLocalZ, height } = this.carFootprint;
    const cos = Math.cos(this.yaw);
    const sin = Math.sin(this.yaw);
    const midLocalZ = (minLocalZ + maxLocalZ) * 0.5;
    const halfL = (maxLocalZ - minLocalZ) * 0.5;

    const obbCenterX = this.posX + midLocalZ * sin;
    const obbCenterZ = this.posZ + midLocalZ * cos;
    const extX = halfW * Math.abs(cos) + halfL * Math.abs(sin);
    const extZ = halfW * Math.abs(sin) + halfL * Math.abs(cos);

    this.carCollider.obb = {
      cx: this.posX,
      cz: this.posZ,
      halfW,
      minZ: minLocalZ,
      maxZ: maxLocalZ,
      yaw: this.yaw
    };

    // Update world-aligned broad-phase AABB wrapping all 4 corners accurately
    this.carCollider.box = [
      obbCenterX - extX,
      obbCenterX + extX,
      -(obbCenterZ + extZ),
      -(obbCenterZ - extZ),
      this.posY,
      this.posY + height
    ];
  }

  toggleHeadlights(ui) {
    this.headlightsOn = !this.headlightsOn;
    const targetMat = this.headlightsOn ? this.headlightMatOn : this.headlightMatOff;
    const targetTailMat = this.headlightsOn ? this.taillightMatOn : this.taillightMatOff;

    this.headlightMeshes.forEach(m => { m.material = targetMat; });
    this.taillightMeshes.forEach(m => { m.material = targetTailMat; });

    const intensity = this.headlightsOn ? 4.8 : 0;
    if (this.spotLightLeft) this.spotLightLeft.intensity = intensity;
    if (this.spotLightRight) this.spotLightRight.intensity = intensity;

    if (ui) {
      ui.showToast(`💡 Car Headlights ${this.headlightsOn ? 'ON' : 'OFF'}`);
    }
  }

  toggleGarageDoor(doorManager, ui) {
    if (!doorManager || !doorManager.doors) return;
    const garageDoor = doorManager.doors.find(d => d.id === 'G2');
    if (garageDoor) {
      doorManager.toggleDoor(garageDoor);
      if (ui) {
        ui.showToast(`🚪 Garage Remote: ${garageDoor.isOpen ? 'Opening' : 'Closing'} Overhead Door...`);
      }
    }
  }

  toggleCameraPOV(ui) {
    this.cameraMode = (this.cameraMode === 'cockpit') ? 'chase' : 'cockpit';
    if (this.cameraMode === 'cockpit' && this.cameraCtrl && this.cameraCtrl.camera) {
      const s = WORLD_SCALE;
      const eyeWorldPos = this.carGroup.localToWorld(new THREE.Vector3(-1.15 * s, 3.22 * s, 0.35 * s));
      this.cameraCtrl.camera.position.copy(eyeWorldPos);
      const forwardTarget = this.carGroup.localToWorld(new THREE.Vector3(-1.15 * s, 2.75 * s, 30.0 * s));
      this.cameraCtrl.camera.lookAt(forwardTarget);
    }
    if (ui) {
      ui.showToast(`🎥 Camera: ${this.cameraMode === 'cockpit' ? 'Cockpit Driver View (India RHD)' : 'Third-Person Chase Cam'}`);
    }
  }

  enterCar(player, avatar, cameraCtrl, ui) {
    if (this.isDriving) return;
    this.isDriving = true;

    const s = WORLD_SCALE;

    // Disable static obstacle collision so player doesn't push against car
    if (this.carCollider) {
      this.carCollider.disabled = true;
    }

    this.playDoorAudio();
    this.startEngineAudio();

    this._activePlayer = player;
    this._activeAvatar = avatar;
    this._activeCameraCtrl = cameraCtrl;
    this._activeUi = ui;

    // Position player avatar in the FRONT DRIVER'S SEAT (India Right-Hand Drive: X = -1.15s, Z = +0.25s)
    this._seatPos.set(-1.15 * s, 1.35 * s, 0.25 * s);
    this.carGroup.localToWorld(this._seatPos);
    if (avatar) {
      avatar.setSitting(this._seatPos, this.yaw);
    }

    // Ensure First-Person mode is active if player entered from Orbit mode
    if (cameraCtrl) {
      this.cameraCtrl = cameraCtrl;
      if (cameraCtrl.isOrbitMode) {
        cameraCtrl.setMode(false, player);
      }
    }

    // Default to Cockpit view upon entering
    this.cameraMode = 'cockpit';

    // Position camera directly at FRONT DRIVER'S EYE LEVEL (India RHD: X = -1.15s, Y = 3.22s, Z = +0.35s)
    this._eyePos.set(-1.15 * s, 3.22 * s, 0.35 * s);
    this.carGroup.localToWorld(this._eyePos);
    if (cameraCtrl && cameraCtrl.camera) {
      cameraCtrl.camera.position.copy(this._eyePos);
      // Point camera straight FORWARD along car heading (+Z local) looking past steering wheel over hood
      this._lookTarget.set(-1.15 * s, 2.75 * s, 30.0 * s);
      this.carGroup.localToWorld(this._lookTarget);
      cameraCtrl.camera.lookAt(this._lookTarget);
    }

    if (ui) {
      ui.showToast(
        ui.isTouchDevice
          ? '🚗 Driving SUV (India RHD) • Left: Steer • Right: Gas / Rev'
          : '🚗 Driving (India RHD) • W/S: Drive/Brake • A/D: Steer • H: Horn • L: Lights • G: Garage Door • C: Camera • E: Exit',
        4000
      );
      ui.hideInteractionPrompt();
    }
  }

  exitCar(player, avatar, cameraCtrl, ui) {
    if (!this.isDriving) return;
    this.isDriving = false;
    this.velocity = 0;
    this._activePlayer = null;
    this._activeAvatar = null;
    this._activeCameraCtrl = null;
    this._activeUi = null;
    this.stopEngineAudio();
    this.playDoorAudio();

    const s = WORLD_SCALE;

    // Safely teleport player standing outside driver's side door (India RHD: exit on right side X = -3.4s)
    this._seatPos.set(-3.4 * s, 0, 0.25 * s);
    this.carGroup.localToWorld(this._seatPos);
    let spawnX = this._seatPos.x;
    let spawnZ = this._seatPos.z;
    if (player) {
      if (this.collision) {
        const [cleanX, cleanZ] = this.collision.resolveWallCollisions(spawnX, spawnZ, player.config.radius, this.posY);
        spawnX = cleanX;
        spawnZ = cleanZ;
      }
      player.position.set(spawnX, this.posY + player.config.eyeHeight, spawnZ);
      player.feetElevation = this.posY;
    }

    // Restore standing avatar pose
    if (avatar) {
      avatar.setStanding();
    }

    // Re-enable oriented 4-corner collider at car's parked pose & yaw
    if (this.carCollider) {
      this.carCollider.disabled = false;
      this.syncCarCollider();
    }

    if (ui) {
      ui.showToast('🚗 Exited Car • Parked');
    }
  }

  interact(ui) {
    // Interacted via Engine dispatch
  }

  handleOrbitClick(event, camera, player, avatar, cameraCtrl, ui) {
    if (!this.rootGroup.visible || !this.interactiveHitMesh) return;
    this._mouse.set(
      (event.clientX / window.innerWidth) * 2 - 1,
      -(event.clientY / window.innerHeight) * 2 + 1
    );
    this.raycaster.far = Infinity;
    this.raycaster.setFromCamera(this._mouse, camera);
    const intersects = this.raycaster.intersectObject(this.interactiveHitMesh, false);

    if (intersects.length > 0) {
      if (!this.isDriving) {
        this.enterCar(player, avatar, cameraCtrl, ui);
      } else {
        this.exitCar(player, avatar, cameraCtrl, ui);
      }
    }
  }

  update(delta, input, cameraCtrl, player, avatar, ui, doorManager) {
    const s = WORLD_SCALE;
    const dt = Math.min(delta, 0.05);

    // ── 1. Active Driving Physics Simulation ──────────────────────────────────
    if (this.isDriving) {
      const keys = input ? input.keys : {};

      // Acceleration / Braking
      if (keys.forward) {
        if (this.velocity < 0) {
          this.velocity = Math.min(0, this.velocity + this.brakeRate * dt);
        } else {
          this.velocity = Math.min(this.maxForwardSpeed, this.velocity + this.accelRate * dt);
        }
      } else if (keys.backward) {
        if (this.velocity > 0) {
          this.velocity = Math.max(0, this.velocity - this.brakeRate * dt);
        } else {
          this.velocity = Math.max(-this.maxReverseSpeed, this.velocity - this.reverseAccelRate * dt);
        }
      } else if (keys.jump) {
        // Spacebar Handbrake
        if (this.velocity > 0) {
          this.velocity = Math.max(0, this.velocity - this.brakeRate * 1.8 * dt);
        } else if (this.velocity < 0) {
          this.velocity = Math.min(0, this.velocity + this.brakeRate * 1.8 * dt);
        }
      } else {
        // Natural rolling friction / drag
        this.velocity = THREE.MathUtils.lerp(this.velocity, 0, dt * this.dragRate);
        if (Math.abs(this.velocity) < 0.05) this.velocity = 0;
      }

      // Steering
      if (keys.left) {
        this.steerAngle = Math.min(this.maxSteerAngle, this.steerAngle + this.steerSpeed * dt);
      } else if (keys.right) {
        this.steerAngle = Math.max(-this.maxSteerAngle, this.steerAngle - this.steerSpeed * dt);
      } else {
        this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, 0, dt * 7.5);
      }

      // Kinematic bicycle turning model
      const angularVelocity = (Math.abs(this.velocity) > 0.08)
        ? (this.velocity / this.wheelbase) * Math.tan(this.steerAngle)
        : 0;

      if (angularVelocity !== 0) {
        this.yaw += angularVelocity * dt;
      }

      // Calculate next intended position
      let nextX = this.posX + Math.sin(this.yaw) * this.velocity * dt;
      let nextZ = this.posZ + Math.cos(this.yaw) * this.velocity * dt;

      // ── Full 4-Corner Oriented Box (OBB) vs World AABB SAT Collision ───────
      let isGarageDoorOpen = false;
      let garageDoorColliderId = null;
      if (doorManager && doorManager.doors) {
        const gDoor = doorManager.doors.find(d => d.id === 'G2');
        if (gDoor) {
          garageDoorColliderId = gDoor.collider?.id || 'G2-COL';
          if ((gDoor.currentOffsetY || 0) > 5.10 * s) {
            isGarageDoorOpen = true;
          }
        }
      }

      const [resolvedX, resolvedZ, hitColliderId] = this._resolveFullCarCollisions(
        nextX,
        nextZ,
        this.yaw,
        this.posY,
        isGarageDoorOpen,
        garageDoorColliderId
      );

      const pushX = resolvedX - nextX;
      const pushZ = resolvedZ - nextZ;
      const pushLen = Math.hypot(pushX, pushZ);

      nextX = resolvedX;
      nextZ = resolvedZ;

      if (pushLen > 0.0005 * s && Math.abs(this.velocity) > 0.001) {
        const nx = pushX / pushLen;
        const nz = pushZ / pushLen;
        const vx = Math.sin(this.yaw) * this.velocity;
        const vz = Math.cos(this.yaw) * this.velocity;
        const vDotN = vx * nx + vz * nz;

        if (vDotN < 0) {
          const headOnRatio = -vDotN / Math.max(Math.abs(this.velocity), 0.001);
          if (headOnRatio > 0.62) {
            this.velocity = 0;
          } else {
            // Smooth side-scrape damping along wall without getting stuck
            this.velocity *= Math.max(0.25, 1.0 - headOnRatio * 0.72);
          }

          if (hitColliderId && garageDoorColliderId && hitColliderId === garageDoorColliderId && ui) {
            ui.showToast(
              ui.isTouchDevice
                ? '🛑 Garage Door Closed — Tap Garage Button'
                : '🛑 Garage Door is Closed! Press [G] to Open',
              1200
            );
          }
        }
      }

      // Ground Elevation Sampling (garage slab vs sloped apron vs street)
      let groundY = 0.0;
      if (nextZ <= 0 && nextX >= 36.5 * s && nextX <= 49.25 * s) {
        groundY = 0.25 * s; // Inside garage plinth
      } else if (nextZ > 0 && nextZ <= 3.5 * s && nextX >= 36.5 * s && nextX <= 49.25 * s) {
        groundY = (1.0 - (nextZ / (3.5 * s))) * 0.25 * s; // Driveway ramp
      } else {
        groundY = 0.0; // Street & colony level
      }

      this.posX = nextX;
      this.posY = groundY;
      this.posZ = nextZ;

      // Update 3D car group position & heading
      this.carGroup.position.set(this.posX, this.posY, this.posZ);
      this.carGroup.rotation.y = this.yaw;

      // Animate wheel steering & spin
      if (this.steeringGroupFL) this.steeringGroupFL.rotation.y = this.steerAngle;
      if (this.steeringGroupFR) this.steeringGroupFR.rotation.y = this.steerAngle;

      const wheelRadius = 1.10 * s;
      const spinDelta = (this.velocity * dt) / wheelRadius;
      this.wheelSpinAngle += spinDelta;

      if (this.spinGroupFL) this.spinGroupFL.rotation.x = this.wheelSpinAngle;
      if (this.spinGroupFR) this.spinGroupFR.rotation.x = this.wheelSpinAngle;
      if (this.spinGroupRL) this.spinGroupRL.rotation.x = this.wheelSpinAngle;
      if (this.spinGroupRR) this.spinGroupRR.rotation.x = this.wheelSpinAngle;

      // Animate cockpit steering wheel
      if (this.interiorSteeringWheel) {
        this.interiorSteeringWheel.rotation.z = -this.steerAngle * 2.2;
      }

      // Update engine audio pitch & volume
      this.updateEngineAudio();

      // Keep player position synchronized with FRONT DRIVER SEAT (India Right-Hand Drive: X = -1.15s, Z = +0.25s)
      this._seatPos.set(-1.15 * s, 1.35 * s, 0.25 * s);
      this.carGroup.localToWorld(this._seatPos);
      if (player) {
        player.position.copy(this._seatPos);
        player.feetElevation = this.posY;
      }

      // Keep avatar sitting in driver seat without allocation
      if (avatar) {
        avatar.setSitting(this._seatPos, this.yaw);
      }

      // Camera Positioning (Cockpit Driver View vs Chase Cam, guarding Orbit mode)
      if (cameraCtrl && cameraCtrl.camera && !cameraCtrl.isOrbitMode) {
        this.cameraCtrl = cameraCtrl;
        if (this.cameraMode === 'cockpit') {
          this._eyePos.set(-1.15 * s, 3.22 * s, 0.35 * s);
          this.carGroup.localToWorld(this._eyePos);
          cameraCtrl.camera.position.copy(this._eyePos);

          // Rotate around world UP axis cleanly so car turns never introduce camera roll
          if (angularVelocity !== 0) {
            cameraCtrl.camera.rotateOnWorldAxis(this._upAxis, angularVelocity * dt);
          }
        } else {
          this._chasePos.set(0, 8.0 * s, -16.5 * s);
          this.carGroup.localToWorld(this._chasePos);
          cameraCtrl.camera.position.lerp(this._chasePos, Math.min(1.0, dt * 8));

          this._lookTarget.set(0, 2.5 * s, 6.0 * s);
          this.carGroup.localToWorld(this._lookTarget);
          cameraCtrl.camera.lookAt(this._lookTarget);
        }
      }

      return;
    }

    // ── 2. On-Foot Proximity Reticle Raycast Targeting ────────────────────────
    if (!player || !cameraCtrl || cameraCtrl.isOrbitMode || !this.rootGroup.visible) {
      this.targetedCar = null;
      this.isDirectHit = false;
      this.targetedDistance = Infinity;
      this.promptLabel = null;
      return;
    }

    const playerPos = player.position;
    const { halfW, minLocalZ, maxLocalZ } = this.carFootprint;
    const dx = playerPos.x - this.posX;
    const dz = playerPos.z - this.posZ;
    const cos = Math.cos(this.yaw);
    const sin = Math.sin(this.yaw);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    const clampedLX = Math.max(-halfW, Math.min(lx, halfW));
    const clampedLZ = Math.max(minLocalZ, Math.min(lz, maxLocalZ));
    const surfaceDist = Math.hypot(lx - clampedLX, lz - clampedLZ);
    const surfaceReach = 4.6 * s;

    if (surfaceDist > surfaceReach) {
      this.targetedCar = null;
      this.isDirectHit = false;
      this.targetedDistance = Infinity;
      this.promptLabel = null;
      return;
    }

    const maxRayReach = surfaceDist + 9.5 * s;

    this.raycaster.far = 16 * s;
    this.raycaster.setFromCamera({ x: 0, y: 0 }, cameraCtrl.camera);
    const intersects = this.raycaster.intersectObject(this.interactiveHitMesh, false);

    if (intersects.length > 0 && intersects[0].distance <= maxRayReach) {
      this.targetedCar = this;
      this.isDirectHit = true;
      this.targetedDistance = intersects[0].distance;
      this.promptLabel = '[E] Enter Car';
    } else {
      // Look direction fallback if close to ANY side or corner of the car
      cameraCtrl.camera.getWorldDirection(this._camDir);
      this._nearestWorld.set(
        this.posX + clampedLX * cos + clampedLZ * sin,
        this.posY + 2.0 * s,
        this.posZ - clampedLX * sin + clampedLZ * cos
      );
      this._tmpVec.subVectors(this._nearestWorld, cameraCtrl.camera.position);
      const d = this._tmpVec.length();
      if (d > 0.001) this._tmpVec.divideScalar(d);
      const dot = this._camDir.dot(this._tmpVec);

      if ((dot > 0.72 || surfaceDist <= 2.4 * s) && surfaceDist <= surfaceReach) {
        this.targetedCar = this;
        this.isDirectHit = false;
        this.targetedDistance = surfaceDist;
        this.promptLabel = '[E] Enter Car';
      } else {
        this.targetedCar = null;
        this.isDirectHit = false;
        this.targetedDistance = Infinity;
        this.promptLabel = null;
      }
    }
  }

  /**
   * Resolves full 4-corner & perimeter OBB collisions against all solid colliders
   * (walls, closed doors/gates, garage tool chest, entrance steps & piers) using
   * 3-pass 2D Separating Axis Theorem (SAT).
   */
  _resolveFullCarCollisions(candX, candZ, yaw, groundY, isGarageDoorOpen, garageDoorColliderId) {
    const s = WORLD_SCALE;
    const { halfW, minLocalZ, maxLocalZ, height } = this.carFootprint;
    const midLocalZ = (minLocalZ + maxLocalZ) * 0.5;
    const halfL = (maxLocalZ - minLocalZ) * 0.5;

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    // Orthonormal local axes in world XZ: Right = (cosY, -sinY), Forward = (sinY, cosY)
    const rx = cosY;
    const rz = -sinY;
    const fx = sinY;
    const fz = cosY;

    let curX = candX;
    let curZ = candZ;
    let primaryHitId = null;

    const carMinElev = groundY + 0.52 * s;
    const carMaxElev = groundY + height;
    const allObstacles = this.collision?.colliders || [];
    if (!this._groundObstacles || this._groundObsColliderCount !== allObstacles.length) {
      const groundLimit = 6.0 * s;
      this._groundObsColliderCount = allObstacles.length;
      this._groundObstacles = allObstacles.filter(c => c && c.box && c.box[4] < groundLimit);
    }
    const obstacles = this._groundObstacles;

    const resolveAgainstBox = (item) => {
      if (!item || item === this.carCollider) return;

      // Enforce garage door physical barrier until overhead gate is mostly clear (> 4.5s open)
      const isClosedGarageGate = garageDoorColliderId && item.id === garageDoorColliderId && !isGarageDoorOpen;
      if (item.disabled && !isClosedGarageGate) return;

      const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
      if (zmax <= carMinElev || zmin >= carMaxElev) return;

      const boxCX = (xmin + xmax) * 0.5;
      const boxCZ = -(ymin + ymax) * 0.5;
      const ex = (xmax - xmin) * 0.5;
      const ez = (ymax - ymin) * 0.5;

      const obbCX = curX + midLocalZ * fx;
      const obbCZ = curZ + midLocalZ * fz;
      const dx = obbCX - boxCX;
      const dz = obbCZ - boxCZ;

      // 4 SAT candidate axes: World X, World Z, Car Right, Car Forward
      let minOverlap = Infinity;
      let bestAx = 0;
      let bestAz = 0;

      // Axis 1: World X (1, 0)
      const rCarX = halfW * Math.abs(rx) + halfL * Math.abs(fx);
      const ovX = rCarX + ex - Math.abs(dx);
      if (ovX <= 0) return;
      if (ovX < minOverlap) {
        minOverlap = ovX;
        bestAx = dx >= 0 ? 1 : -1;
        bestAz = 0;
      }

      // Axis 2: World Z (0, 1)
      const rCarZ = halfW * Math.abs(rz) + halfL * Math.abs(fz);
      const ovZ = rCarZ + ez - Math.abs(dz);
      if (ovZ <= 0) return;
      if (ovZ < minOverlap) {
        minOverlap = ovZ;
        bestAx = 0;
        bestAz = dz >= 0 ? 1 : -1;
      }

      // Axis 3: Car Right (rx, rz)
      const dR = dx * rx + dz * rz;
      const rBoxR = ex * Math.abs(rx) + ez * Math.abs(rz);
      const ovR = halfW + rBoxR - Math.abs(dR);
      if (ovR <= 0) return;
      if (ovR < minOverlap) {
        minOverlap = ovR;
        const sign = dR >= 0 ? 1 : -1;
        bestAx = sign * rx;
        bestAz = sign * rz;
      }

      // Axis 4: Car Forward (fx, fz)
      const dF = dx * fx + dz * fz;
      const rBoxF = ex * Math.abs(fx) + ez * Math.abs(fz);
      const ovF = halfL + rBoxF - Math.abs(dF);
      if (ovF <= 0) return;
      if (ovF < minOverlap) {
        minOverlap = ovF;
        const sign = dF >= 0 ? 1 : -1;
        bestAx = sign * fx;
        bestAz = sign * fz;
      }

      curX += bestAx * minOverlap;
      curZ += bestAz * minOverlap;
      if (!primaryHitId) primaryHitId = item.id || 'wall';
    };

    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < obstacles.length; i++) {
        resolveAgainstBox(obstacles[i]);
      }
      for (let j = 0; j < this.exteriorGroundObstructions.length; j++) {
        resolveAgainstBox(this.exteriorGroundObstructions[j]);
      }
    }

    // Enforce outer drive world boundary using all 4 rotated corners (keeps SUV cleanly on finished Mohalla / Ghat roads)
    const extX = halfW * Math.abs(cosY) + halfL * Math.abs(sinY);
    const extZ = halfW * Math.abs(sinY) + halfL * Math.abs(cosY);
    const obbCX = curX + midLocalZ * fx;
    const obbCZ = curZ + midLocalZ * fz;

    if (obbCX - extX < -194.0 * s) curX += (-194.0 * s) - (obbCX - extX);
    if (obbCX + extX > +164.0 * s) curX -= (obbCX + extX) - (+164.0 * s);
    if (obbCZ + extZ > 219.0 * s) curZ -= (obbCZ + extZ) - (219.0 * s);
    if (obbCZ - extZ < -128.0 * s) curZ += (-128.0 * s) - (obbCZ - extZ);

    return [curX, curZ, primaryHitId];
  }

  setFloorFilter(filter) {
    const isVisible = (filter === 'all' || filter === 'ground_floor');
    this.rootGroup.visible = isVisible;
    if (!isVisible && this.isDriving) {
      if (this._activePlayer) {
        this.exitCar(this._activePlayer, this._activeAvatar, this._activeCameraCtrl, this._activeUi);
      } else {
        this.isDriving = false;
        this.velocity = 0;
        this.stopEngineAudio();
      }
    }
  }

  getRoot() {
    return this.rootGroup;
  }
}
