import * as THREE from 'three';
import { WORLD_SCALE } from '../config/constants.js';
import { mergeGroupByMaterial } from './GeometryBatcher.js';

export const SINK_SPECS = [
  // Ground Floor Sinks & Basins
  {
    id: 'SINK-GF-KIT',
    name: 'Kitchen Sink Tap',
    floor: 'ground_floor',
    x: 17.75,
    y_cad: 4.80,
    z_cad: 4.70,
    basinZ: 3.65,
    facing: 'North'
  },
  {
    id: 'SINK-GF-BATH-W',
    name: 'West Bathroom Basin Tap',
    floor: 'ground_floor',
    x: 10.875,
    y_cad: 23.06,
    z_cad: 4.24,
    basinZ: 3.75,
    facing: 'South'
  },
  {
    id: 'SINK-GF-BATH-E',
    name: 'East Bathroom Basin Tap',
    floor: 'ground_floor',
    x: 40.275,
    y_cad: 23.06,
    z_cad: 4.24,
    basinZ: 3.75,
    facing: 'South'
  },

  // First Floor Sinks & Basins
  {
    id: 'SINK-FF-KIT',
    name: 'First Floor Kitchen Tap',
    floor: 'first_floor',
    x: 4.25,
    y_cad: 8.25,
    z_cad: 15.10,
    basinZ: 14.15,
    facing: 'East'
  },
  {
    id: 'SINK-FF-NICHE',
    name: 'Basin Niche Tap',
    floor: 'first_floor',
    x: 15.625,
    y_cad: 23.06,
    z_cad: 14.74,
    basinZ: 14.25,
    facing: 'South'
  },
  {
    id: 'SINK-FF-BATH1',
    name: 'Bathroom 1 Basin Tap',
    floor: 'first_floor',
    x: 18.875,
    y_cad: 23.06,
    z_cad: 14.74,
    basinZ: 14.25,
    facing: 'South'
  },
  {
    id: 'SINK-FF-BATH2',
    name: 'Bathroom 2 Basin Tap',
    floor: 'first_floor',
    x: 38.875,
    y_cad: 23.06,
    z_cad: 14.74,
    basinZ: 14.25,
    facing: 'South'
  },
  {
    id: 'SINK-FF-GALLERY',
    name: 'West Gallery Basin Tap',
    floor: 'first_floor',
    x: 34.38,
    y_cad: 4.85,
    z_cad: 14.75,
    basinZ: 14.25,
    facing: 'East'
  }
];

export const SHOWER_SPECS = [
  {
    id: 'SHOWER-GF-BATH-W',
    name: 'West Bathroom Rain Shower',
    floor: 'ground_floor',
    x: 5.30,
    wallY_cad: 23.25,
    headY_cad: 22.45,
    headZ_cad: 7.85,
    mixerZ_cad: 4.95,
    floorZ_cad: 1.50
  },
  {
    id: 'SHOWER-GF-BATH-E',
    name: 'East Bathroom Rain Shower',
    floor: 'ground_floor',
    x: 35.30,
    wallY_cad: 23.25,
    headY_cad: 22.45,
    headZ_cad: 7.85,
    mixerZ_cad: 4.95,
    floorZ_cad: 1.50
  },
  {
    id: 'SHOWER-FF-BATH1',
    name: 'Bathroom 1 Rain Shower',
    floor: 'first_floor',
    x: 25.30,
    wallY_cad: 23.25,
    headY_cad: 22.45,
    headZ_cad: 18.35,
    mixerZ_cad: 15.45,
    floorZ_cad: 12.00
  },
  {
    id: 'SHOWER-FF-BATH2',
    name: 'Bathroom 2 Rain Shower',
    floor: 'first_floor',
    x: 33.90,
    wallY_cad: 23.25,
    headY_cad: 22.45,
    headZ_cad: 18.35,
    mixerZ_cad: 15.45,
    floorZ_cad: 12.00
  }
];

class SinkAudio {
  constructor() {
    this.ctx = null;
    this.activeNodes = new Map();
  }

  ensureContext() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  playTapClick() {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.05);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    } catch (_) {}
  }

  startWaterStream(sinkId, isShower = false) {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      if (this.activeNodes.has(sinkId)) return;

      const now = ctx.currentTime;

      // 1. Cached 2-second white noise buffer
      if (!this.waterNoiseBuffer) {
        const bufferSize = ctx.sampleRate * 2;
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          output[i] = Math.random() * 2 - 1;
        }
        this.waterNoiseBuffer = noiseBuffer;
      }

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = this.waterNoiseBuffer;
      whiteNoise.loop = true;

      // 2. Bandpass filter for running water / rain shower spray
      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(isShower ? 1100 : 1450, now);
      bandpass.Q.setValueAtTime(isShower ? 0.9 : 1.8, now);

      // 3. Lowpass filter to soften harsh treble
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(isShower ? 3200 : 2800, now);

      // 4. Subtle splash gurgle LFO
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(isShower ? 2.8 : 4.5, now);
      lfoGain.gain.setValueAtTime(isShower ? 85 : 120, now);
      lfo.connect(lfoGain);
      lfoGain.connect(bandpass.frequency);

      // 5. Master stream gain with smooth fade in
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.001, now);
      masterGain.gain.linearRampToValueAtTime(isShower ? 0.14 : 0.12, now + 0.18);

      whiteNoise.connect(bandpass);
      bandpass.connect(lowpass);
      lowpass.connect(masterGain);
      masterGain.connect(ctx.destination);

      whiteNoise.start(now);
      lfo.start(now);

      this.activeNodes.set(sinkId, {
        whiteNoise,
        lfo,
        masterGain
      });
    } catch (_) {}
  }

  stopWaterStream(sinkId) {
    try {
      const node = this.activeNodes.get(sinkId);
      if (!node || !this.ctx) return;
      const now = this.ctx.currentTime;
      node.masterGain.gain.setValueAtTime(node.masterGain.gain.value, now);
      node.masterGain.gain.linearRampToValueAtTime(0.001, now + 0.18);
      setTimeout(() => {
        try {
          node.whiteNoise.stop();
          node.lfo.stop();
          node.whiteNoise.disconnect();
          node.lfo.disconnect();
          node.masterGain.disconnect();
        } catch (_) {}
      }, 220);
      this.activeNodes.delete(sinkId);
    } catch (_) {}
  }
}

export class SinkManager {
  constructor(materialManager) {
    this.materials = materialManager;
    this.audio = new SinkAudio();

    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'InteractiveSinksRoot';

    this.sinks = [];
    this.interactiveMeshes = [];
    this.targetedSink = null;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 10 * WORLD_SCALE;

    this.waterTime = 0;
    this._mouse = new THREE.Vector2();
    this._camDir = new THREE.Vector3();
    this._tmpVec = new THREE.Vector3();
    this._activeSinks = [];
    this._candidateMeshes = [];
  }

  _isVisibleInHierarchy(node) {
    let cur = node;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  }

  buildSinks(scene) {
    const s = WORLD_SCALE;

    // Materials
    const chromeMat = this.materials.get('M-CHROME') || new THREE.MeshStandardMaterial({
      color: '#E0E5E8',
      metalness: 0.95,
      roughness: 0.15
    });

    const waterMat = new THREE.MeshStandardMaterial({
      color: '#C8EEFA',
      roughness: 0.05,
      metalness: 0.1,
      transparent: true,
      opacity: 0.68,
      depthWrite: false
    });

    const rippleMat = new THREE.MeshBasicMaterial({
      color: '#BEE7F5',
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    SINK_SPECS.forEach(spec => {
      const group = new THREE.Group();
      group.name = `Sink_${spec.id}`;

      const worldX = spec.x * s;
      const worldY = spec.z_cad * s;
      const worldZ = -spec.y_cad * s;
      const basinWorldY = spec.basinZ * s;
      const streamHeight = Math.max(0.6 * s, worldY - basinWorldY);

      group.position.set(worldX, worldY, worldZ);

      // Facing orientation vector: where spout curves into basin
      let fx = 0, fz = 1;
      if (spec.facing === 'North') { fx = 0; fz = -1; }
      else if (spec.facing === 'South') { fx = 0; fz = 1; }
      else if (spec.facing === 'East') { fx = 1; fz = 0; }
      else if (spec.facing === 'West') { fx = -1; fz = 0; }

      const tipX = fx * 0.28 * s;
      const tipZ = fz * 0.28 * s;
      const midCtrlX = fx * 0.20 * s + (fz !== 0 ? 0.05 * s : 0);
      const midCtrlZ = fz * 0.20 * s + (fx !== 0 ? 0.05 * s : 0);

      // 1. Chrome Tap Spout (Curved Gooseneck / Mixer)
      const spoutCurve = new THREE.CubicBezierCurve3(
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0.40 * s, 0),
        new THREE.Vector3(midCtrlX, 0.50 * s, midCtrlZ),
        new THREE.Vector3(tipX, 0.32 * s, tipZ)
      );
      const spoutGeo = new THREE.TubeGeometry(spoutCurve, 16, 0.038 * s, 8, false);
      const spoutMesh = new THREE.Mesh(spoutGeo, chromeMat);
      spoutMesh.castShadow = true;
      group.add(spoutMesh);

      // Base ring mount
      const baseGeo = new THREE.CylinderGeometry(0.08 * s, 0.09 * s, 0.04 * s, 12);
      const baseMesh = new THREE.Mesh(baseGeo, chromeMat);
      baseMesh.position.set(0, 0.02 * s, 0);
      group.add(baseMesh);

      // 2. Interactive Lever Handle
      const handlePivot = new THREE.Group();
      handlePivot.position.set(-fz * 0.03 * s, 0.20 * s, -fx * 0.03 * s);

      const leverGeo = new THREE.CylinderGeometry(0.022 * s, 0.022 * s, 0.26 * s, 8);
      const leverMesh = new THREE.Mesh(leverGeo, chromeMat);
      leverMesh.rotation.z = Math.PI / 4;
      leverMesh.position.set(0.09 * s, 0.09 * s, 0);
      leverMesh.castShadow = true;
      handlePivot.add(leverMesh);

      group.add(handlePivot);

      // 3. Animated Running Water Stream
      // Positioned at spout tip down to basin
      const streamGeo = new THREE.CylinderGeometry(0.024 * s, 0.032 * s, streamHeight, 8, 1, true);
      const streamMesh = new THREE.Mesh(streamGeo, waterMat);
      streamMesh.position.set(tipX, 0.32 * s - streamHeight / 2, tipZ);
      streamMesh.visible = false;
      group.add(streamMesh);

      // 4. Basin Splash Ripple Rings (per-sink cloned material so opacities animate independently)
      const rippleGeo = new THREE.RingGeometry(0.03 * s, 0.16 * s, 16);
      const rippleMesh = new THREE.Mesh(rippleGeo, rippleMat.clone());
      rippleMesh.rotation.x = -Math.PI / 2;
      rippleMesh.position.set(tipX, 0.32 * s - streamHeight + 0.01 * s, tipZ);
      rippleMesh.visible = false;
      group.add(rippleMesh);

      // 5. Interactive Hit Box for Raycasting
      const hitGeo = new THREE.BoxGeometry(0.70 * s, 0.85 * s, 0.70 * s);
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.set(tipX / 2, 0.30 * s, tipZ / 2);
      group.add(hitMesh);

      mergeGroupByMaterial(group, { excludeMeshes: new Set([handlePivot, streamMesh, rippleMesh, hitMesh]) });
      this.rootGroup.add(group);

      const sinkObj = {
        spec: spec,
        id: spec.id,
        name: spec.name,
        floor: spec.floor,
        group: group,
        handlePivot: handlePivot,
        streamMesh: streamMesh,
        rippleMesh: rippleMesh,
        hitMesh: hitMesh,
        isOn: false,
        targetAngle: 0,
        currentAngle: 0,
        worldCenter: new THREE.Vector3(worldX + tipX * 0.5, worldY + 0.30 * s, worldZ + tipZ * 0.5),
        toggle: () => this.toggleSink(sinkObj)
      };

      hitMesh.userData = { sink: sinkObj };
      spoutMesh.userData = { sink: sinkObj };
      leverMesh.userData = { sink: sinkObj };

      this.interactiveMeshes.push(hitMesh);
      this.sinks.push(sinkObj);
    });

    // Build all 4 interactive rain showers
    SHOWER_SPECS.forEach(spec => {
      this._buildShower(spec, chromeMat, waterMat, rippleMat, s);
    });

    scene.add(this.rootGroup);
    return this.rootGroup;
  }

  _buildShower(spec, chromeMat, waterMat, rippleMat, s) {
    const group = new THREE.Group();
    group.name = `Shower_${spec.id}`;

    const wallWorldX = spec.x * s;
    const mixerWorldY = spec.mixerZ_cad * s;
    const wallWorldZ = -spec.wallY_cad * s;
    group.position.set(wallWorldX, mixerWorldY, wallWorldZ);

    const armExtend = (spec.wallY_cad - spec.headY_cad) * s;
    const headRelY = (spec.headZ_cad - spec.mixerZ_cad) * s;
    const floorRelY = (spec.floorZ_cad - spec.mixerZ_cad) * s;

    // 1. Thermostatic Wall Mixer Escutcheon & Temperature Trim
    const plateMat = chromeMat;
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16 * s, 0.16 * s, 0.03 * s, 20),
      plateMat
    );
    plate.rotation.x = Math.PI / 2;
    plate.position.set(0, 0, 0.015 * s);
    group.add(plate);

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055 * s, 0.062 * s, 0.12 * s, 16),
      chromeMat
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0, 0.075 * s);
    group.add(collar);

    // Interactive rotating mixer lever
    const handlePivot = new THREE.Group();
    handlePivot.position.set(0, 0, 0.125 * s);
    const leverStem = new THREE.Mesh(
      new THREE.BoxGeometry(0.24 * s, 0.045 * s, 0.045 * s),
      chromeMat
    );
    leverStem.position.set(0.09 * s, 0, 0);
    handlePivot.add(leverStem);
    group.add(handlePivot);

    // 2. Concealed Rain Shower Wall Flange, Square Arm & Swivel Rain Head
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11 * s, 0.11 * s, 0.03 * s, 16),
      chromeMat
    );
    flange.rotation.x = Math.PI / 2;
    flange.position.set(0, headRelY, 0.015 * s);
    group.add(flange);

    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.06 * s, 0.055 * s, armExtend),
      chromeMat
    );
    arm.position.set(0, headRelY, armExtend / 2);
    arm.castShadow = true;
    group.add(arm);

    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03 * s, 0.035 * s, 0.12 * s, 12),
      chromeMat
    );
    neck.position.set(0, headRelY - 0.06 * s, armExtend);
    group.add(neck);

    // Sleek Square Rain Shower Rose
    const rainHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.68 * s, 0.038 * s, 0.68 * s),
      chromeMat
    );
    rainHead.position.set(0, headRelY - 0.11 * s, armExtend);
    rainHead.castShadow = true;
    group.add(rainHead);

    const nozzleMat = new THREE.MeshStandardMaterial({ color: 0x353c45, roughness: 0.7 });
    const nozzlePlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.58 * s, 0.012 * s, 0.58 * s),
      nozzleMat
    );
    nozzlePlate.position.set(0, headRelY - 0.132 * s, armExtend);
    group.add(nozzlePlate);

    // 3. Running Shower Water Fan (Multi-jet streams + animated droplets)
    const streamTopY = headRelY - 0.14 * s;
    const streamBotY = floorRelY + 0.02 * s;
    const sprayH = Math.max(2.0 * s, streamTopY - streamBotY);

    const streamGroup = new THREE.Group();
    streamGroup.position.set(0, 0, armExtend);
    streamGroup.visible = false;

    const jetGeo = new THREE.CylinderGeometry(0.008 * s, 0.016 * s, sprayH, 6, 1, true);
    const jetOffsets = [
      [0, 0],
      [-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14],
      [-0.22, 0], [0.22, 0], [0, -0.22], [0, 0.22],
      [-0.08, -0.20], [0.08, 0.20], [-0.20, 0.08], [0.20, -0.08]
    ];
    jetOffsets.forEach(([ox, oz]) => {
      const jet = new THREE.Mesh(jetGeo, waterMat);
      jet.position.set(ox * s * 1.1, streamBotY + sprayH / 2, oz * s * 1.1);
      jet.rotation.z = -ox * 0.11;
      jet.rotation.x = oz * 0.11;
      streamGroup.add(jet);
    });
    mergeGroupByMaterial(streamGroup);

    // Animated falling sparkling shower droplets
    const dropletCount = 84;
    const dropPos = new Float32Array(dropletCount * 3);
    const dropSpeeds = new Float32Array(dropletCount);
    for (let i = 0; i < dropletCount; i++) {
      dropPos[i * 3] = (Math.random() - 0.5) * 0.58 * s;
      dropPos[i * 3 + 1] = streamBotY + Math.random() * sprayH;
      dropPos[i * 3 + 2] = (Math.random() - 0.5) * 0.58 * s;
      dropSpeeds[i] = (8.5 + Math.random() * 4.5) * s;
    }
    const dropGeo = new THREE.BufferGeometry();
    dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
    const dropMat = new THREE.PointsMaterial({
      color: 0xdff6ff,
      size: 0.065 * s,
      transparent: true,
      opacity: 0.78,
      depthWrite: false
    });
    const dropletPoints = new THREE.Points(dropGeo, dropMat);
    streamGroup.add(dropletPoints);
    group.add(streamGroup);

    // 4. Floor Splash Ripple Ring (own cloned material so opacity animates independently)
    const showerRippleMat = rippleMat.clone();
    const rippleMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.14 * s, 0.42 * s, 24),
      showerRippleMat
    );
    rippleMesh.rotation.x = -Math.PI / 2;
    rippleMesh.position.set(0, streamBotY + 0.01 * s, armExtend);
    rippleMesh.visible = false;
    group.add(rippleMesh);

    // 5. Chest-Height Interactive Raycast Hitbox around Mixer Valve
    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.95 * s, 1.30 * s, 0.90 * s),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.set(0, 0.10 * s, 0.32 * s);
    group.add(hitMesh);

    mergeGroupByMaterial(group, { excludeMeshes: new Set([handlePivot, streamGroup, rippleMesh, hitMesh]) });
    this.rootGroup.add(group);

    const showerObj = {
      spec,
      id: spec.id,
      name: spec.name,
      floor: spec.floor,
      isShower: true,
      group,
      handlePivot,
      streamMesh: streamGroup,
      rippleMesh,
      hitMesh,
      dropletPoints,
      dropSpeeds,
      streamTopY,
      streamBotY,
      maxDropRadius: 0.36 * s,
      isOn: false,
      targetAngle: 0,
      currentAngle: 0,
      worldCenter: new THREE.Vector3(wallWorldX, mixerWorldY, wallWorldZ + 0.35 * s),
      toggle: () => this.toggleSink(showerObj)
    };

    hitMesh.userData = { sink: showerObj };
    plate.userData = { sink: showerObj };
    leverStem.userData = { sink: showerObj };
    rainHead.userData = { sink: showerObj };

    this.interactiveMeshes.push(hitMesh);
    this.sinks.push(showerObj);
  }

  toggleSink(sink) {
    sink.isOn = !sink.isOn;
    sink.targetAngle = sink.isOn ? (sink.isShower ? 0.55 : 0.60) : 0;
    sink.streamMesh.visible = sink.isOn;
    sink.rippleMesh.visible = sink.isOn;

    this.audio.playTapClick();

    if (sink.isOn) {
      this.audio.startWaterStream(sink.id, !!sink.isShower);
    } else {
      this.audio.stopWaterStream(sink.id);
    }
  }

  interact(ui, showPrompt = false) {
    if (this.targetedSink) {
      this.targetedSink.toggle();
      if (ui && showPrompt) {
        ui.showInteractionPrompt(`[E] ${this.targetedSink.isOn ? 'Turn Off' : 'Turn On'} ${this.targetedSink.name}`);
      }
    }
  }

  handleOrbitClick(event, camera) {
    this._mouse.set(
      (event.clientX / window.innerWidth) * 2 - 1,
      -(event.clientY / window.innerHeight) * 2 + 1
    );
    this.raycaster.far = Infinity;
    this.raycaster.setFromCamera(this._mouse, camera);

    const activeMeshes = this.interactiveMeshes.filter(m => this._isVisibleInHierarchy(m));
    if (activeMeshes.length === 0) return;
    const intersects = this.raycaster.intersectObjects(activeMeshes, true);

    if (intersects.length > 0) {
      let cur = intersects[0].object;
      while (cur && !cur.userData?.sink) cur = cur.parent;
      if (cur && cur.userData?.sink) {
        cur.userData.sink.toggle();
      }
    }
  }

  update(delta, camera, playerPosition, isFPActive, ui, showPrompt = false, isDoorTargeted = false) {
    const s = WORLD_SCALE;
    this.waterTime += delta * 12.0;

    // 1. Water stream animation & handle rotation lerp
    this.sinks.forEach(sink => {
      // Smooth handle rotation
      sink.currentAngle = THREE.MathUtils.lerp(sink.currentAngle, sink.targetAngle, delta * 8.0);
      sink.handlePivot.rotation.z = sink.currentAngle;

      if (sink.isOn) {
        if (sink.isShower) {
          // Subtle jet shimmer + gravity droplet stream
          const pulse = 1.0 + Math.sin(this.waterTime * 1.4) * 0.04;
          sink.streamMesh.scale.set(pulse, 1.0, pulse);

          if (sink.dropletPoints) {
            const posAttr = sink.dropletPoints.geometry.getAttribute('position');
            const arr = posAttr.array;
            const speeds = sink.dropSpeeds;
            const span = sink.streamTopY - sink.streamBotY;
            for (let i = 0; i < speeds.length; i++) {
              let y = arr[i * 3 + 1] - speeds[i] * delta;
              if (y < sink.streamBotY) {
                y = sink.streamTopY - (Math.random() * 0.15 * span);
                const frac = Math.random();
                const ang = Math.random() * Math.PI * 2;
                const r = Math.sqrt(frac) * sink.maxDropRadius * 0.65;
                arr[i * 3] = Math.cos(ang) * r;
                arr[i * 3 + 2] = Math.sin(ang) * r;
              }
              arr[i * 3 + 1] = y;
            }
            posAttr.needsUpdate = true;
          }

          const rippleCycle = (this.waterTime * 0.45) % 1.0;
          const rippleScale = 0.65 + rippleCycle * 1.15;
          sink.rippleMesh.scale.set(rippleScale, rippleScale, 1.0);
          sink.rippleMesh.material.opacity = Math.max(0, 0.58 - rippleCycle * 0.54);
        } else {
          // Subtle shimmer / pulsation of water stream
          const pulse = 1.0 + Math.sin(this.waterTime) * 0.08;
          sink.streamMesh.scale.set(pulse, 1.0, pulse);

          // Ripple ring expansion and fading
          const rippleCycle = (this.waterTime * 0.35) % 1.0;
          const rippleScale = 0.5 + rippleCycle * 0.9;
          sink.rippleMesh.scale.set(rippleScale, rippleScale, 1.0);
          sink.rippleMesh.material.opacity = Math.max(0, 0.65 - rippleCycle * 0.60);
        }
      }
    });

    // 2. Targeting detection (First-Person Walkthrough)
    if (!isFPActive || !camera || !playerPosition) {
      if (this.targetedSink) {
        this.targetedSink = null;
        this.isDirectHit = false;
        this.targetedDistance = Infinity;
        this.promptLabel = null;
        if (ui && showPrompt && !isDoorTargeted) ui.hideInteractionPrompt();
      }
      return;
    }

    // Realistic arm-reach to sink basin / tap (~4.8 ft)
    const reach = 3.6 * s;
    const activeSinks = this._activeSinks;
    const candidateMeshes = this._candidateMeshes;
    activeSinks.length = 0;
    candidateMeshes.length = 0;

    for (let i = 0; i < this.sinks.length; i++) {
      const sink = this.sinks[i];
      if (!this._isVisibleInHierarchy(sink.group)) continue;
      if (playerPosition.distanceTo(sink.worldCenter) <= reach) {
        activeSinks.push(sink);
        candidateMeshes.push(sink.hitMesh);
      }
    }

    let bestSink = null;
    let closestDist = Infinity;
    let isDirectHit = false;

    if (candidateMeshes.length > 0) {
      // Center reticle raycast (strict priority)
      this.raycaster.far = 10 * s;
      this.raycaster.setFromCamera({ x: 0, y: 0 }, camera);
      const intersects = this.raycaster.intersectObjects(candidateMeshes, false);

      if (intersects.length > 0) {
        const hitObj = intersects[0].object;
        if (hitObj && hitObj.userData?.sink && intersects[0].distance <= reach) {
          bestSink = hitObj.userData.sink;
          closestDist = intersects[0].distance;
          isDirectHit = true;
        }
      }

      // Very tight look-angle fallback only when directly facing tap (cone < 20°, dist <= 2.6 * s)
      if (!bestSink) {
        camera.getWorldDirection(this._camDir);

        for (let i = 0; i < activeSinks.length; i++) {
          const sink = activeSinks[i];
          this._tmpVec.subVectors(sink.worldCenter, camera.position);
          const dist = this._tmpVec.length();
          if (dist > 0.0001) this._tmpVec.divideScalar(dist);
          const dot = this._camDir.dot(this._tmpVec);
          if (dot > 0.94 && dist <= 2.6 * s && dist < closestDist) {
            closestDist = dist;
            bestSink = sink;
            isDirectHit = false;
          }
        }
      }
    }

    this.targetedSink = bestSink;
    this.isDirectHit = isDirectHit;
    this.targetedDistance = closestDist;
    this.promptLabel = bestSink ? `[E] ${bestSink.isOn ? 'Turn Off' : 'Turn On'} ${bestSink.name}` : null;

    // Show prompt only when owning the HUD prompt slot
    if (ui && showPrompt && !isDoorTargeted) {
      if (this.targetedSink) {
        ui.showInteractionPrompt(this.promptLabel);
      } else {
        ui.hideInteractionPrompt();
      }
    }
  }

  setFloorFilter(filter) {
    this.sinks.forEach(sink => {
      const isVisible = (filter === 'all') || (sink.floor === filter);
      sink.group.visible = isVisible;
      if (!isVisible && sink.isOn) {
        this.toggleSink(sink); // shut off water if floor hidden
      }
    });
  }

  getRoot() {
    return this.rootGroup;
  }
}
