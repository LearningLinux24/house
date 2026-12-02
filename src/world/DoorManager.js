import * as THREE from 'three';
import { WORLD_SCALE } from '../config/constants.js';
import { mergeGroupByMaterial } from './GeometryBatcher.js';

/**
 * 12 CAD-Accurate Interactive Residential Doors:
 * 6 Ground Floor Doors + 6 First Floor Doors
 * Each door defines its exact CAD coordinates, hinge position, swing direction, and floor.
 */
export const DOOR_SPECS = [
  // ── GROUND FLOOR DOORS ──────────────────────────────────────────────────
  {
    id: 'D1',
    name: 'Bedroom Door',
    floor: 'ground_floor',
    material: 'M-DOOR-TEAK',
    box: [10.815, 13.435, 7.630, 7.745, 1.540, 8.310],
    axis: 'X',
    hinge: [10.815, 7.688], // West edge
    dir: '+X',
    openAngle: Math.PI / 2   // Swings north into Bedroom along west wall
  },
  {
    id: 'D2',
    name: 'West Washroom Door',
    floor: 'ground_floor',
    material: 'M-DOOR-PVC',
    box: [13.755, 13.870, 19.440, 21.560, 1.540, 8.310],
    axis: 'Y',
    hinge: [13.812, 21.560], // North edge
    dir: '-Y',
    openAngle: -Math.PI / 2  // Swings west into West Washroom along north wall
  },
  {
    id: 'D3',
    name: 'Kitchen Door',
    floor: 'ground_floor',
    material: 'M-DOOR-TEAK',
    box: [23.190, 25.810, 11.505, 11.620, 1.540, 8.310],
    axis: 'X',
    hinge: [25.810, 11.562], // East edge
    dir: '-X',
    openAngle: Math.PI / 2   // Swings south into Kitchen along east wall
  },
  {
    id: 'D4',
    name: 'East Washroom Door',
    floor: 'ground_floor',
    material: 'M-DOOR-PVC',
    box: [38.940, 41.060, 19.005, 19.120, 1.540, 8.310],
    axis: 'X',
    hinge: [41.060, 19.062], // East edge
    dir: '-X',
    openAngle: -Math.PI / 2  // Swings north into East WC along east wall
  },
  {
    id: 'D5',
    name: 'Storeroom Door',
    floor: 'ground_floor',
    material: 'M-DOOR-TEAK',
    box: [41.380, 41.495, 15.565, 18.685, 1.540, 8.310],
    axis: 'Y',
    hinge: [41.438, 15.565], // South edge
    dir: '+Y',
    openAngle: -Math.PI / 2  // Swings east into Storeroom along south wall
  },
  {
    id: 'D6',
    name: 'Lobby East Door',
    floor: 'ground_floor',
    material: 'M-DOOR-TEAK',
    box: [26.125, 26.240, 15.170, 18.705, 1.540, 8.310],
    axis: 'Y',
    hinge: [26.182, 18.705], // North edge
    dir: '-Y',
    openAngle: -Math.PI / 2  // Swings west into Lobby along north wall
  },
  {
    id: 'D7',
    name: 'East Entrance Door',
    floor: 'ground_floor',
    material: 'M-DOOR-TEAK',
    box: [28.690, 31.560, -0.435, -0.315, 1.540, 8.310],
    axis: 'X',
    hinge: [28.690, -0.375], // West edge
    dir: '+X',
    openAngle: Math.PI / 2   // Swings north into South Hallway along west pier
  },

  // ── FIRST FLOOR DOORS ───────────────────────────────────────────────────
  {
    id: 'DF1',
    name: 'Master Bedroom Door',
    floor: 'first_floor',
    material: 'M-DOOR-TEAK',
    box: [13.755, 13.870, 11.940, 14.810, 12.040, 18.810],
    axis: 'Y',
    hinge: [13.812, 11.940], // South edge
    dir: '+Y',
    openAngle: Math.PI / 2   // Swings west into Master Bedroom along south wall
  },
  {
    id: 'DF2',
    name: '1F Kitchen Door',
    floor: 'first_floor',
    material: 'M-DOOR-TEAK',
    box: [13.755, 13.870, 8.565, 11.185, 12.040, 18.810],
    axis: 'Y',
    hinge: [13.812, 11.185], // North edge
    dir: '-Y',
    openAngle: -Math.PI / 2  // Swings west into Kitchen along north wall
  },
  {
    id: 'DF3',
    name: 'Kitchen Balcony Door',
    floor: 'first_floor',
    material: 'M-ALU-FRAME',
    isGlazed: true,
    box: [11.170, 13.455, 4.140, 4.255, 12.040, 18.810],
    axis: 'X',
    hinge: [11.170, 4.198], // West edge
    dir: '+X',
    openAngle: Math.PI / 2   // Swings north into Kitchen along west wall
  },
  {
    id: 'DF4',
    name: 'Bathroom 1 Door',
    floor: 'first_floor',
    material: 'M-DOOR-PVC',
    box: [17.815, 19.935, 19.005, 19.120, 12.040, 18.810],
    axis: 'X',
    hinge: [17.815, 19.062], // West edge
    dir: '+X',
    openAngle: Math.PI / 2   // Swings north into Bathroom 1 along west wall
  },
  {
    id: 'DF5',
    name: 'Bathroom 2 Door',
    floor: 'first_floor',
    material: 'M-DOOR-PVC',
    box: [37.315, 39.685, 19.005, 19.120, 12.040, 18.810],
    axis: 'X',
    hinge: [39.685, 19.062], // East edge
    dir: '-X',
    openAngle: -Math.PI / 2  // Swings north into Bathroom 2 along east wall
  },
  {
    id: 'DF6',
    name: 'Child Bedroom Door',
    floor: 'first_floor',
    material: 'M-DOOR-TEAK',
    box: [40.005, 40.120, 9.565, 12.685, 12.040, 18.810],
    axis: 'Y',
    hinge: [40.062, 9.565], // South edge
    dir: '+Y',
    openAngle: -Math.PI / 2  // Swings east into Child Bedroom along south wall
  },
  {
    id: 'DF7',
    name: 'Mandir Door',
    floor: 'first_floor',
    material: 'M-DOOR-TEAK',
    box: [40.005, 40.120, 6.690, 8.810, 12.040, 18.810],
    axis: 'Y',
    hinge: [40.062, 8.810], // North edge
    dir: '-Y',
    openAngle: Math.PI / 2   // Swings east into Mandir along north wall
  },
  {
    id: 'DF8',
    name: 'Master Bedroom Balcony Door',
    floor: 'first_floor',
    material: 'M-ALU-FRAME',
    isGlazed: true,
    box: [0.670, 3.080, 11.515, 11.630, 12.040, 18.810],
    axis: 'X',
    hinge: [3.080, 11.572], // East edge
    dir: '-X',
    openAngle: -Math.PI / 2  // Swings north into Master Bedroom along east wall
  },

  // ── EXTERIOR BOUNDARY GATES (HIGH REALISM) ──────────────────────────────
  // Main Pedestrian Entrance Gate (Dual Leaves — full 7.8 ft architectural height)
  {
    id: 'G1-L1',
    pairId: 'G1',
    name: 'Main Entrance Gate',
    floor: 'ground_floor',
    material: 'M-GATE-MS',
    isGate: true,
    box: [-0.435, -0.315, 0.020, 3.730, 0.150, 7.800],
    axis: 'Y',
    hinge: [-0.375, 0.020], // South post
    dir: '+Y',
    openAngle: -Math.PI / 2  // Swings east into Gate Landing
  },
  {
    id: 'G1-L2',
    pairId: 'G1',
    name: 'Main Entrance Gate',
    floor: 'ground_floor',
    material: 'M-GATE-MS',
    isGate: true,
    box: [-0.435, -0.315, 3.770, 7.480, 0.150, 7.800],
    axis: 'Y',
    hinge: [-0.375, 7.480], // North post
    dir: '-Y',
    openAngle: Math.PI / 2   // Swings east into Gate Landing
  },

  // Motorized Overhead Sectional Garage Door (Rolls Vertically UP to Ceiling)
  {
    id: 'G2',
    name: 'Garage Overhead Door',
    floor: 'ground_floor',
    material: 'M-GATE-MS',
    isGarageOverhead: true,
    box: [36.520, 49.230, -0.435, -0.315, 0.050, 7.950],
    axis: 'X',
    openHeight: 7.60 // Lifts vertically UP into ceiling tracks
  },

  // ── TERRACE GYM SLIDING PATIO DOOR ────────────────────────────────────────
  {
    id: 'TER-GYM-DR-GLZ-SLD',
    name: 'Gym Sliding Door',
    floor: 'first_floor',
    material: 'M-ALU-FRAME',
    isSliding: true,
    box: [14.270, 14.370, 12.200, 14.300, 22.540, 29.300],
    axis: 'Y',
    slideOffset: -1.88 // Slides north alongside fixed panel (Y = 10.32..12.42), opening clear 12.42..14.30 walkway
  }
];

/**
 * Built-in audio generator for tactile mechanical door latch click
 */
class DoorAudio {
  constructor() {
    this.ctx = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioClass = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
      if (AudioClass) this.ctx = new AudioClass();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  playLatch(isOpen) {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isOpen ? 175 : 125, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.08);

      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      osc.start(now);
      osc.stop(now + 0.08);
    } catch (_) {}
  }

  playGate(isOpen) {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Heavy low-frequency metallic clank
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.connect(gain1);
      gain1.connect(ctx.destination);

      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(isOpen ? 95 : 75, now);
      osc1.frequency.exponentialRampToValueAtTime(25, now + 0.18);
      gain1.gain.setValueAtTime(0.28, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      // Metallic high ring
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.connect(gain2);
      gain2.connect(ctx.destination);

      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(isOpen ? 380 : 290, now);
      osc2.frequency.exponentialRampToValueAtTime(80, now + 0.12);
      gain2.gain.setValueAtTime(0.14, now);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.18);
      osc2.stop(now + 0.12);
    } catch (_) {}
  }

  playGarageMotor(isOpen) {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Motorized drive hum
      const motorOsc = ctx.createOscillator();
      const motorGain = ctx.createGain();
      motorOsc.type = 'sawtooth';
      motorOsc.frequency.setValueAtTime(isOpen ? 115 : 95, now);
      motorOsc.frequency.linearRampToValueAtTime(isOpen ? 125 : 105, now + 0.3);
      motorOsc.frequency.linearRampToValueAtTime(isOpen ? 105 : 90, now + 1.2);

      motorGain.gain.setValueAtTime(0.12, now);
      motorGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

      // Mechanical chain & roller track rumble
      const rumbleOsc = ctx.createOscillator();
      const rumbleGain = ctx.createGain();
      rumbleOsc.type = 'triangle';
      rumbleOsc.frequency.setValueAtTime(58, now);
      rumbleGain.gain.setValueAtTime(0.18, now);
      rumbleGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

      motorOsc.connect(motorGain);
      rumbleOsc.connect(rumbleGain);
      motorGain.connect(ctx.destination);
      rumbleGain.connect(ctx.destination);

      motorOsc.start(now);
      rumbleOsc.start(now);
      motorOsc.stop(now + 1.2);
      rumbleOsc.stop(now + 1.2);
    } catch (_) {}
  }
}

export class DoorManager {
  constructor(materialManager, collisionSystem) {
    this.materials = materialManager;
    this.collision = collisionSystem;
    this.audio = new DoorAudio();

    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'InteractiveDoorsRoot';

    this.doors = [];
    this.interactiveMeshes = [];
    this.targetedDoor = null;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 12 * WORLD_SCALE;

    this.currentFloorFilter = 'all';
    this._mouse = new THREE.Vector2();
    this._camDir = new THREE.Vector3();
    this._tmpVec = new THREE.Vector3();
    this._activeDoors = [];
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

  buildDoors(scene) {
    const s = WORLD_SCALE;

    DOOR_SPECS.forEach(spec => {
      // 1. Motorized Overhead Sectional Garage Door
      if (spec.isGarageOverhead) {
        this.buildOverheadGarageDoor(spec, s);
        return;
      }

      // 2. Architectural Glazed Sliding Patio Door (e.g., Terrace Gym Entrance)
      if (spec.isSliding) {
        this.buildSlidingDoor(spec, s);
        return;
      }

      const [xmin, xmax, ymin, ymax, zmin, zmax] = spec.box;
      const width = (spec.axis === 'X' ? (xmax - xmin) : (ymax - ymin)) * s;
      const height = (zmax - zmin) * s;
      const thickness = 0.115 * s; // 1.35 inches scaled

      const hx = spec.hinge[0] * s;
      const hy = ((zmin + zmax) / 2) * s;
      const hz = -spec.hinge[1] * s;

      // Hinge Pivot Group
      const pivotGroup = new THREE.Group();
      pivotGroup.name = `DoorHinge_${spec.id}`;
      pivotGroup.position.set(hx, hy, hz);

      // Door Leaf Geometry
      let geo;
      let meshOffset;
      if (spec.axis === 'X') {
        geo = new THREE.BoxGeometry(width, height, thickness);
        meshOffset = (spec.dir === '+X')
          ? new THREE.Vector3(+width / 2, 0, 0)
          : new THREE.Vector3(-width / 2, 0, 0);
      } else {
        geo = new THREE.BoxGeometry(thickness, height, width);
        // In Three.js: -Y in spec is +Z, +Y in spec is -Z
        meshOffset = (spec.dir === '+Y')
          ? new THREE.Vector3(0, 0, -width / 2)
          : new THREE.Vector3(0, 0, +width / 2);
      }

      const mat = spec.isGate
        ? new THREE.MeshBasicMaterial({ visible: false })
        : this.materials.get(spec.material);
      const leafMesh = new THREE.Mesh(geo, mat);
      leafMesh.position.copy(meshOffset);
      leafMesh.castShadow = !spec.isGate;
      leafMesh.receiveShadow = !spec.isGate;

      // Modern Door Details (Open-Louver Gate vs Glazed Balcony vs Carved Panelled Teak/PVC Door)
      if (spec.isGate) {
        this.addGateDetails(leafMesh, spec, width, height, thickness, s);
      } else if (spec.isGlazed) {
        this.addGlazedBalconyDetails(leafMesh, spec, width, height, thickness, s);
      } else {
        this.addPanelDoorDetails(leafMesh, spec, width, height, thickness, s);
        this.addDoorHandles(leafMesh, spec, width, thickness, s);
      }

      pivotGroup.add(leafMesh);
      this.rootGroup.add(pivotGroup);

      // Register collision box in CollisionSystem with full doorway depth to prevent sprint tunneling
      const midX = (xmin + xmax) / 2;
      const midY = (ymin + ymax) / 2;
      let colXmin = xmin;
      let colXmax = xmax;
      let colYmin = ymin;
      let colYmax = ymax;

      if (spec.axis === 'X') {
        const halfDepth = Math.max((ymax - ymin) / 2, 0.28);
        colYmin = midY - halfDepth;
        colYmax = midY + halfDepth;
      } else {
        const halfDepth = Math.max((xmax - xmin) / 2, 0.28);
        colXmin = midX - halfDepth;
        colXmax = midX + halfDepth;
      }

      const colliderItem = {
        id: `${spec.id}-COL`,
        box: [colXmin * s, colXmax * s, colYmin * s, colYmax * s, zmin * s, zmax * s],
        disabled: false // closed by default
      };
      if (this.collision && this.collision.colliders) {
        this.collision.colliders.push(colliderItem);
      }

      const doorObj = {
        spec: spec,
        id: spec.id,
        name: spec.name,
        floor: spec.floor,
        pivotGroup: pivotGroup,
        leafMesh: leafMesh,
        collider: colliderItem,
        isOpen: false,
        currentAngle: 0,
        targetAngle: 0,
        openAngle: spec.openAngle,
        isAnimating: false,
        worldCenter: new THREE.Vector3(
          ((xmin + xmax) / 2) * s,
          hy,
          -((ymin + ymax) / 2) * s
        ),
        toggle: () => this.toggleDoor(doorObj)
      };

      leafMesh.userData = { door: doorObj };
      this.interactiveMeshes.push(leafMesh);
      this.doors.push(doorObj);
    });

    scene.add(this.rootGroup);
    return this.rootGroup;
  }

  /**
   * Evaluates 3D path (Z, Y) along the sectional overhead garage door guide track
   * parameterized by arc distance u >= 0 measured up from sill (zmin).
   */
  _sampleGarageTrack(u, cfg) {
    const { zminY, cz, curveStartY, curveR, vertLen, curveLen, trackY } = cfg;
    if (u <= vertLen) {
      return { y: zminY + u, z: cz };
    }
    if (u <= vertLen + curveLen) {
      const theta = (u - vertLen) / curveR; // 0 -> PI/2
      return {
        y: curveStartY + curveR * Math.sin(theta),
        z: (cz - curveR) + curveR * Math.cos(theta)
      };
    }
    const horizDist = u - (vertLen + curveLen);
    return {
      y: trackY,
      z: (cz - curveR) - horizDist
    };
  }

  _updateGarageDoorPanels(door) {
    if (!door.garageTrackCfg || !door.garagePanels) return;
    const cfg = door.garageTrackCfg;
    const uOffset = door.currentOffsetY;

    door.garagePanels.forEach(p => {
      const bot = this._sampleGarageTrack(p.baseBotU + uOffset, cfg);
      const top = this._sampleGarageTrack(p.baseTopU + uOffset, cfg);
      const dy = top.y - bot.y;
      const dz = top.z - bot.z;

      p.mesh.position.set(0, (bot.y + top.y) * 0.5, (bot.z + top.z) * 0.5);
      p.mesh.rotation.x = Math.atan2(dz, dy);
    });

    // Spin overhead torsion shaft proportional to linear door travel
    if (door.garageBarrel) {
      door.garageBarrel.rotation.x = -uOffset / cfg.barrelRadius;
    }

    // Slide center opener trolley carriage along ceiling rail behind doorway
    if (door.garageTrolley) {
      const topLead = this._sampleGarageTrack(cfg.totalHeight + uOffset, cfg);
      const railZ = Math.min(cfg.trolleyStartZ, topLead.z - 0.15 * cfg.s);
      door.garageTrolley.position.set(0, cfg.openerRailY, railZ);
    }
  }

  buildOverheadGarageDoor(spec, s) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = spec.box;
    const width = (xmax - xmin) * s;
    const height = (zmax - zmin) * s;
    const thickness = 0.12 * s; // 1.6 inches insulated panel
    const cx = ((xmin + xmax) / 2) * s;
    const baseY = ((zmin + zmax) / 2) * s;
    const cz = -((ymin + ymax) / 2) * s;
    const openOffsetY = 8.05 * s; // Articulated travel sliding panels completely into ceiling tracks

    const curveR = 0.85 * s;
    const zminY = zmin * s;
    const curveStartY = 6.95 * s;
    const vertLen = Math.max(0.1 * s, curveStartY - zminY);
    const curveLen = (Math.PI / 2) * curveR;
    const trackY = curveStartY + curveR; // 7.80s horizontal track height (< 8.00s GB header!)
    const ceilingSlabY = 11.50 * s;
    const openerRailY = 8.20 * s;
    const barrelRadius = 0.09 * s;
    const trolleyStartZ = cz - 0.55 * s;

    const msMat = this.materials.get('M-GATE-MS'); // Architectural dark charcoal steel
    const frameMat = this.materials.get('M-ALU-FRAME');
    const steelMat = this.materials.get('M-STEEL-SS');
    const glassMat = this.materials.get('M-GLASS');
    const edgeMat = this.materials.getEdgeMaterial();

    // 1. Static Door Assembly (Vertical C-tracks, Curved Elbows, Ceiling Rails, Torsion Shaft & Opener Motor)
    const staticGroup = new THREE.Group();
    staticGroup.name = `GarageStaticFrame_${spec.id}`;

    const trackWidth = 0.14 * s;
    const trackDepth = 0.18 * s;
    const vertTrackH = curveStartY - zminY;

    const leftTrackX = xmin * s + trackWidth / 2;
    const rightTrackX = xmax * s - trackWidth / 2;
    const horizStartZ = cz - curveR;
    const horizTrackLen = 8.55 * s;
    const horizEndZ = horizStartZ - horizTrackLen;

    [leftTrackX, rightTrackX].forEach((tx, idx) => {
      // Vertical jamb C-track (up to bend start)
      const trackGeo = new THREE.BoxGeometry(trackWidth, vertTrackH, trackDepth);
      const trackMesh = new THREE.Mesh(trackGeo, frameMat);
      trackMesh.position.set(tx, zminY + vertTrackH / 2, cz);
      trackMesh.castShadow = true;
      trackMesh.receiveShadow = true;
      staticGroup.add(trackMesh);

      // Wall anchor brackets
      for (let b = 0; b < 3; b++) {
        const by = zminY + 0.8 * s + b * (height * 0.36);
        const bMesh = new THREE.Mesh(new THREE.BoxGeometry(trackWidth * 1.4, 0.08 * s, 0.08 * s), msMat);
        bMesh.position.set(tx + (idx === 0 ? -trackWidth * 0.2 : trackWidth * 0.2), by, cz);
        staticGroup.add(bMesh);
      }

      // Segmented quarter-circle curved elbow guide track connecting vertical -> horizontal
      const arcSegs = 8;
      const segLen = (curveLen / arcSegs) * 1.08;
      for (let a = 0; a < arcSegs; a++) {
        const th = ((a + 0.5) / arcSegs) * (Math.PI / 2);
        const arcSeg = new THREE.Mesh(new THREE.BoxGeometry(trackWidth * 0.78, segLen, 0.11 * s), frameMat);
        arcSeg.position.set(tx, curveStartY + curveR * Math.sin(th), horizStartZ + curveR * Math.cos(th));
        arcSeg.rotation.x = -th;
        staticGroup.add(arcSeg);
      }

      // Horizontal ceiling guide rail inside garage (Y = 7.88s, clear below GB header & ceiling lights)
      const ceilMesh = new THREE.Mesh(new THREE.BoxGeometry(trackWidth * 0.78, 0.10 * s, horizTrackLen), frameMat);
      ceilMesh.position.set(tx, trackY + 0.07 * s, horizStartZ - horizTrackLen / 2);
      ceilMesh.castShadow = true;
      staticGroup.add(ceilMesh);

      // Vertical slotted-angle ceiling hanger drop struts anchoring rear tracks to 11.5 ft slab
      const hangerH = ceilingSlabY - (trackY + 0.12 * s);
      const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, hangerH, 0.08 * s), steelMat);
      hanger.position.set(tx, trackY + 0.12 * s + hangerH / 2, horizEndZ + 0.45 * s);
      staticGroup.add(hanger);
    });

    // Top Header Torsion Shaft, Cable Drums & Spring Coils (positioned cleanly inside garage behind GB wall at Z = -0.22s)
    const barrelY = 8.32 * s;
    const barrelZ = -0.22 * s;
    const barrelLen = width + 0.12 * s;
    const barrelGeo = new THREE.CylinderGeometry(barrelRadius, barrelRadius, barrelLen, 14);
    barrelGeo.rotateZ(Math.PI / 2);
    const barrelMesh = new THREE.Mesh(barrelGeo, steelMat);
    barrelMesh.position.set(cx, barrelY, barrelZ);
    barrelMesh.castShadow = true;
    staticGroup.add(barrelMesh);

    // Side cable drums & twin black wound torsion springs on the shaft
    [leftTrackX + 0.18 * s, rightTrackX - 0.18 * s].forEach(dx => {
      const drumGeo = new THREE.CylinderGeometry(0.20 * s, 0.20 * s, 0.26 * s, 14);
      drumGeo.rotateZ(Math.PI / 2);
      const drum = new THREE.Mesh(drumGeo, msMat);
      drum.position.set(dx, barrelY, barrelZ);
      staticGroup.add(drum);
    });
    [-1.4 * s, 1.4 * s].forEach(sx => {
      const springGeo = new THREE.CylinderGeometry(0.14 * s, 0.14 * s, 1.35 * s, 12);
      springGeo.rotateZ(Math.PI / 2);
      const spring = new THREE.Mesh(springGeo, msMat);
      spring.position.set(cx + sx, barrelY, barrelZ);
      staticGroup.add(spring);
    });

    // Central Ceiling T-Rail Opener Beam & Rear Motorized Drive Unit (Z = -0.30s to -9.30s)
    const railLen = 9.0 * s;
    const railEndZ = -9.30 * s;
    const openerRail = new THREE.Mesh(new THREE.BoxGeometry(0.16 * s, 0.10 * s, railLen), steelMat);
    openerRail.position.set(cx, openerRailY, -0.30 * s - railLen / 2);
    staticGroup.add(openerRail);

    const motorHead = new THREE.Mesh(new THREE.BoxGeometry(1.15 * s, 0.42 * s, 1.35 * s), msMat);
    motorHead.position.set(cx, openerRailY + 0.24 * s, railEndZ);
    motorHead.castShadow = true;
    staticGroup.add(motorHead);
    const motorDropH = ceilingSlabY - (openerRailY + 0.45 * s);
    [-0.45 * s, 0.45 * s].forEach(mx => {
      const mStrut = new THREE.Mesh(new THREE.BoxGeometry(0.07 * s, motorDropH, 0.07 * s), steelMat);
      mStrut.position.set(cx + mx, openerRailY + 0.45 * s + motorDropH / 2, railEndZ);
      staticGroup.add(mStrut);
    });

    // 2. Articulated Moving Sectional Door Group (centered at X = cx, Y = 0, Z = 0 for clean curve tracking)
    const movingGroup = new THREE.Group();
    movingGroup.name = `GarageMovingPanels_${spec.id}`;
    movingGroup.position.set(cx, 0, 0);

    // Animated sliding trolley carriage along center T-rail
    const trolleyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28 * s, 0.24 * s, 0.42 * s), msMat);
    trolleyMesh.position.set(0, openerRailY, trolleyStartZ);
    movingGroup.add(trolleyMesh);

    const numPanels = 5;
    const panelSpacing = 0.014 * s; // joint hinge reveal between panels
    const panelPitch = (height + panelSpacing) / numPanels;
    const panelHeight = panelPitch - panelSpacing;
    const panelWidth = width - 0.22 * s;
    const garagePanels = [];

    for (let i = 0; i < numPanels; i++) {
      const baseBotU = i * panelPitch;
      const baseTopU = baseBotU + panelHeight;

      const panelGroup = new THREE.Group();
      const pMesh = new THREE.Mesh(new THREE.BoxGeometry(panelWidth, panelHeight, thickness), msMat);
      pMesh.castShadow = true;
      pMesh.receiveShadow = true;
      panelGroup.add(pMesh);
      movingGroup.add(panelGroup);
      garagePanels.push({ mesh: panelGroup, baseBotU, baseTopU });

      // Contemporary horizontal embossed grooves (2 per panel)
      [-panelHeight * 0.22, panelHeight * 0.22].forEach(grooveY => {
        const grooveMesh = new THREE.Mesh(
          new THREE.BoxGeometry(panelWidth * 0.96, 0.03 * s, thickness * 1.05),
          frameMat
        );
        grooveMesh.position.set(0, grooveY, 0);
        grooveMesh.castShadow = true;
        panelGroup.add(grooveMesh);
      });

      // Panel 3 (eye level): 4 architectural frosted window lites
      if (i === 3) {
        const numWindows = 4;
        const winW = (panelWidth / numWindows) * 0.65;
        const winH = panelHeight * 0.52;
        const winSpacing = panelWidth / numWindows;

        for (let w = 0; w < numWindows; w++) {
          const wx = -panelWidth / 2 + (w + 0.5) * winSpacing;
          const winMesh = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, thickness * 0.4), glassMat);
          winMesh.position.set(wx, 0, 0);
          winMesh.receiveShadow = true;
          panelGroup.add(winMesh);

          const frameMesh = new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(winW + 0.05 * s, winH + 0.05 * s, thickness * 1.08)),
            edgeMat
          );
          frameMesh.position.set(wx, 0, 0);
          panelGroup.add(frameMesh);
        }
      }

      // Bottom panel (i = 0): Heavy-duty rubber floor seal
      if (i === 0) {
        const sealMesh = new THREE.Mesh(
          new THREE.BoxGeometry(panelWidth * 1.01, 0.09 * s, thickness * 1.22),
          msMat
        );
        sealMesh.position.set(0, -panelHeight / 2 - 0.025 * s, 0);
        panelGroup.add(sealMesh);
      }

      // Panel 1: Sleek flush stainless lift handle
      if (i === 1) {
        [-1, 1].forEach(side => {
          const handleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.70 * s, 0.12 * s, 0.03 * s), steelMat);
          handleMesh.position.set(0, 0, (thickness / 2 + 0.015 * s) * side);
          panelGroup.add(handleMesh);
        });
      }

      // Side guide rollers riding inside C-tracks
      [-panelWidth / 2, panelWidth / 2].forEach(hx => {
        const rollerGeo = new THREE.CylinderGeometry(0.035 * s, 0.035 * s, 0.12 * s, 8);
        rollerGeo.rotateZ(Math.PI / 2);
        const rollerMesh = new THREE.Mesh(rollerGeo, steelMat);
        rollerMesh.position.set(hx, 0, 0);
        panelGroup.add(rollerMesh);
      });

      mergeGroupByMaterial(panelGroup);
    }

    mergeGroupByMaterial(staticGroup);
    this.rootGroup.add(staticGroup);
    this.rootGroup.add(movingGroup);

    // Dynamic collision barrier across doorway opening while closed
    const midY = (ymin + ymax) / 2;
    const halfDepth = Math.max((ymax - ymin) / 2, 0.35);
    const colliderItem = {
      id: `${spec.id}-COL`,
      box: [xmin * s, xmax * s, (midY - halfDepth) * s, (midY + halfDepth) * s, zmin * s, zmax * s],
      disabled: false
    };
    if (this.collision && this.collision.colliders) {
      this.collision.colliders.push(colliderItem);
    }

    const garageTrackCfg = {
      s,
      zminY,
      cz,
      curveStartY,
      curveR,
      vertLen,
      curveLen,
      trackY,
      totalHeight: height,
      barrelRadius,
      openerRailY,
      trolleyStartZ
    };

    const doorObj = {
      spec: spec,
      id: spec.id,
      name: spec.name,
      floor: spec.floor,
      isGarageOverhead: true,
      staticGroup: staticGroup,
      movingGroup: movingGroup,
      leafMesh: movingGroup,
      collider: colliderItem,
      garagePanels,
      garageTrackCfg,
      garageBarrel: barrelMesh,
      garageTrolley: trolleyMesh,
      isOpen: false,
      baseY: baseY,
      currentOffsetY: 0,
      targetOffsetY: 0,
      openOffsetY: openOffsetY,
      isAnimating: false,
      worldCenter: new THREE.Vector3(cx, baseY, cz),
      toggle: () => this.toggleDoor(doorObj)
    };

    // Place panels cleanly at closed u = 0 track coordinates
    this._updateGarageDoorPanels(doorObj);

    movingGroup.userData = { door: doorObj };
    movingGroup.traverse(child => {
      child.userData = { door: doorObj };
    });

    this.interactiveMeshes.push(movingGroup);
    this.doors.push(doorObj);
  }

  buildSlidingDoor(spec, s) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = spec.box;
    const sizeX = (xmax - xmin) * s;
    const sizeY = (zmax - zmin) * s;
    const sizeZ = (ymax - ymin) * s;
    const cx = ((xmin + xmax) / 2) * s;
    const cy = ((zmin + zmax) / 2) * s;
    const cz = -((ymin + ymax) / 2) * s;

    const movingGroup = new THREE.Group();
    movingGroup.name = `SlidingDoor_${spec.id}`;
    movingGroup.position.set(cx, cy, cz);

    const aluMat = this.materials.get('M-ALU-FRAME');
    const glassMat = this.materials.get('M-GLASS-CLEAR') || this.materials.get('M-GLASS');
    const ssMat = this.materials.get('M-STEEL-SS');

    const stileW = 0.14 * s;
    const railH = 0.18 * s;
    const frameD = Math.max(sizeX, 0.10 * s);

    // 4-sided Aluminum Sash Perimeter Frame
    [-sizeZ / 2 + stileW / 2, sizeZ / 2 - stileW / 2].forEach(pz => {
      const stile = new THREE.Mesh(new THREE.BoxGeometry(frameD, sizeY, stileW), aluMat);
      stile.position.set(0, 0, pz);
      stile.castShadow = true;
      movingGroup.add(stile);
    });
    [-sizeY / 2 + (railH * 1.4) / 2, sizeY / 2 - railH / 2].forEach((py, idx) => {
      const h = idx === 0 ? railH * 1.4 : railH;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(frameD, h, sizeZ - stileW * 2), aluMat);
      rail.position.set(0, py, 0);
      rail.castShadow = true;
      movingGroup.add(rail);
    });

    // Clear Tempered Safety Glass Inset Pane
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(frameD * 0.28, sizeY - railH * 2.4, sizeZ - stileW * 2),
      glassMat
    );
    glass.position.y = railH * 0.2;
    movingGroup.add(glass);

    // Dual-Sided Brushed Stainless Vertical Pull Handles near closing/opening latch stile (-Z end = Y_max edge)
    [-1, 1].forEach(side => {
      const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * s, 0.025 * s, 1.45 * s, 10), ssMat);
      pull.position.set(side * (frameD * 0.75), -0.35 * s, -sizeZ * 0.36);
      movingGroup.add(pull);
      [-0.55 * s, 0.55 * s].forEach(sy => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * s, 0.018 * s, frameD * 0.5, 8), ssMat);
        post.rotation.z = Math.PI / 2;
        post.position.set(side * (frameD * 0.52), -0.35 * s + sy, -sizeZ * 0.36);
        movingGroup.add(post);
      });
    });

    mergeGroupByMaterial(movingGroup, { copyUserData: true });
    this.rootGroup.add(movingGroup);

    // Full doorway depth collider along X (13.97..14.53) so player cannot clip through closed glass
    const midX = (xmin + xmax) / 2;
    const halfDepth = Math.max((xmax - xmin) / 2, 0.28);
    const colliderItem = {
      id: `${spec.id}-COL`,
      box: [(midX - halfDepth) * s, (midX + halfDepth) * s, ymin * s, ymax * s, zmin * s, zmax * s],
      disabled: false
    };
    if (this.collision && this.collision.colliders) {
      this.collision.colliders.push(colliderItem);
    }

    // Spec slideOffset in spec Y -> Three.js delta Z = -slideOffset * s
    const openSlideZ = -(spec.slideOffset || -1.88) * s;

    const doorObj = {
      spec: spec,
      id: spec.id,
      name: spec.name,
      floor: spec.floor,
      isSliding: true,
      movingGroup: movingGroup,
      leafMesh: movingGroup,
      collider: colliderItem,
      isOpen: false,
      baseX: cx,
      baseZ: cz,
      currentSlideOffset: 0,
      targetSlideOffset: 0,
      openSlideOffset: openSlideZ,
      isAnimating: false,
      worldCenter: new THREE.Vector3(cx, cy, cz),
      toggle: () => this.toggleDoor(doorObj)
    };

    movingGroup.userData = { door: doorObj };
    movingGroup.traverse(child => {
      child.userData = { door: doorObj };
    });

    this.interactiveMeshes.push(movingGroup);
    this.doors.push(doorObj);
  }

  addGateDetails(leafMesh, spec, width, height, thickness, s) {
    const msMat = this.materials.get('M-GATE-MS');
    const ssMat = this.materials.get('M-STEEL-SS');
    const brassMat = this.materials.get('M-BRASS');

    const group = new THREE.Group();
    group.name = `GateDetails_${spec.id}`;

    const isAxisX = spec.axis === 'X';
    const frameTubeSize = 0.18 * s; // 2.4 inches RHS square tube
    const kickHeight = Math.min(2.65 * s, height * 0.36);
    const kickY = -height / 2 + kickHeight / 2;

    // 0. Open Outer RHS Perimeter Steel Tube Frame (Stiles + Top/Bottom Rails)
    const stileGeo = isAxisX
      ? new THREE.BoxGeometry(frameTubeSize, height, thickness)
      : new THREE.BoxGeometry(thickness, height, frameTubeSize);
    [-width / 2 + frameTubeSize / 2, width / 2 - frameTubeSize / 2].forEach(offset => {
      const stile = new THREE.Mesh(stileGeo, msMat);
      stile.position.set(isAxisX ? offset : 0, 0, isAxisX ? 0 : offset);
      stile.castShadow = true;
      group.add(stile);
    });
    const railLen = width - frameTubeSize * 2;
    const railGeo = isAxisX
      ? new THREE.BoxGeometry(railLen, frameTubeSize, thickness)
      : new THREE.BoxGeometry(thickness, frameTubeSize, railLen);
    [-height / 2 + frameTubeSize / 2, height / 2 - frameTubeSize / 2].forEach(ry => {
      const rail = new THREE.Mesh(railGeo, msMat);
      rail.position.set(0, ry, 0);
      rail.castShadow = true;
      group.add(rail);
    });

    // 1. Solid lower steel privacy panel + warm brass architectural divider strip
    const kickWidth = width - frameTubeSize * 2;
    const kickGeo = isAxisX
      ? new THREE.BoxGeometry(kickWidth, kickHeight, thickness * 0.80)
      : new THREE.BoxGeometry(thickness * 0.80, kickHeight, kickWidth);
    const kickMesh = new THREE.Mesh(kickGeo, msMat);
    kickMesh.position.set(0, kickY, 0);
    kickMesh.castShadow = true;
    kickMesh.receiveShadow = true;
    group.add(kickMesh);

    const brassBandGeo = isAxisX
      ? new THREE.BoxGeometry(kickWidth, 0.055 * s, thickness * 0.88)
      : new THREE.BoxGeometry(thickness * 0.88, 0.055 * s, kickWidth);
    const brassBand = new THREE.Mesh(brassBandGeo, brassMat);
    brassBand.position.set(0, kickY + kickHeight / 2 + 0.028 * s, 0);
    group.add(brassBand);

    // Subtle recessed stiffening center mullion behind privacy louvers
    const spineGeo = isAxisX
      ? new THREE.BoxGeometry(0.10 * s, height - kickHeight - frameTubeSize, thickness * 0.42)
      : new THREE.BoxGeometry(thickness * 0.42, height - kickHeight - frameTubeSize, 0.10 * s);
    [-width * 0.20, width * 0.20].forEach(mPos => {
      const spine = new THREE.Mesh(spineGeo, msMat);
      spine.position.set(isAxisX ? mPos : 0, (kickY + kickHeight / 2 + height / 2) * 0.5, isAxisX ? 0 : mPos);
      group.add(spine);
    });

    // 2. High-Privacy Closely Spaced Architectural Louver Planks (only narrow 0.05 ft daylight slits)
    const louverBottom = kickY + kickHeight / 2 + 0.20 * s;
    const louverTop = height / 2 - frameTubeSize - 0.16 * s;
    const numSlats = height > 6.5 * s ? 17 : 13;
    const slatSpacing = (louverTop - louverBottom) / Math.max(1, numSlats - 1);
    const slatHeight = Math.min(0.24 * s, slatSpacing * 0.82);
    const slatThick = thickness * 0.90;
    const slatWidth = width - frameTubeSize * 2;

    for (let i = 0; i < numSlats; i++) {
      const curY = louverBottom + i * slatSpacing;
      const slatGeo = isAxisX
        ? new THREE.BoxGeometry(slatWidth, slatHeight, slatThick)
        : new THREE.BoxGeometry(slatThick, slatHeight, slatWidth);
      const slatMesh = new THREE.Mesh(slatGeo, msMat);
      slatMesh.position.set(0, curY, 0);
      slatMesh.castShadow = true;
      slatMesh.receiveShadow = true;
      group.add(slatMesh);
    }

    // 3. Contemporary Vertical Stainless Steel Pull Handle Bar (at comfortable chest height)
    const handleBarHeight = Math.min(3.2 * s, height * 0.48);
    const handleY = height > 6.5 * s ? -0.35 * s : 0;
    const handleOffset = (width / 2) - frameTubeSize * 1.2;
    const barRadius = 0.038 * s;

    [-1, 1].forEach(side => {
      const barZ = (thickness / 2 + 0.06 * s) * side;
      const barGeo = new THREE.CylinderGeometry(barRadius, barRadius, handleBarHeight, 12);
      const barMesh = new THREE.Mesh(barGeo, ssMat);

      // Standoff mount posts
      const mountGeo = new THREE.CylinderGeometry(0.025 * s, 0.025 * s, 0.07 * s, 8);
      const mountTop = new THREE.Mesh(mountGeo, ssMat);
      const mountBot = new THREE.Mesh(mountGeo, ssMat);
      mountTop.rotation.x = Math.PI / 2;
      mountBot.rotation.x = Math.PI / 2;
      mountTop.position.set(0, handleBarHeight * 0.38, (0.035 * s) * -side);
      mountBot.position.set(0, -handleBarHeight * 0.38, (0.035 * s) * -side);

      const barAssembly = new THREE.Group();
      barAssembly.add(barMesh);
      barAssembly.add(mountTop);
      barAssembly.add(mountBot);

      if (isAxisX) {
        const xPos = (spec.dir === '+X') ? handleOffset : -handleOffset;
        barAssembly.position.set(xPos, handleY, barZ);
      } else {
        const zPos = (spec.dir === '+Y') ? -handleOffset : handleOffset;
        barAssembly.rotation.y = Math.PI / 2;
        barAssembly.position.set(barZ, handleY, zPos);
      }
      group.add(barAssembly);
    });

    mergeGroupByMaterial(group);
    leafMesh.add(group);
  }

  addGlazedBalconyDetails(leafMesh, spec, width, height, thickness, s) {
    const glassMat = this.materials.get('M-GLASS');
    const aluMat = this.materials.get('M-ALU-FRAME');

    const group = new THREE.Group();
    group.name = `GlazedDetails_${spec.id}`;

    const isAxisX = spec.axis === 'X';
    const glassWidth = width - 0.34 * s;
    const glassHeight = height - 0.40 * s;

    // Large safety glass panel inset
    const glassGeo = isAxisX
      ? new THREE.BoxGeometry(glassWidth, glassHeight, thickness * 0.35)
      : new THREE.BoxGeometry(thickness * 0.35, glassHeight, glassWidth);
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.castShadow = false;
    glassMesh.receiveShadow = true;
    group.add(glassMesh);

    // Horizontal aluminium mid-rail (at handle level, Y = -0.35 * s)
    const railGeo = isAxisX
      ? new THREE.BoxGeometry(glassWidth, 0.18 * s, thickness * 1.05)
      : new THREE.BoxGeometry(thickness * 1.05, 0.18 * s, glassWidth);
    const railMesh = new THREE.Mesh(railGeo, aluMat);
    railMesh.position.set(0, -0.35 * s, 0);
    railMesh.castShadow = true;
    group.add(railMesh);

    leafMesh.add(group);

    // Also add sleek lever handles
    this.addDoorHandles(leafMesh, spec, width, thickness, s);
  }

  /**
   * Adds classic Indian recessed panel trim moldings & brass/steel butt hinges
   * to solid Burma teak and bathroom PVC doors.
   */
  addPanelDoorDetails(leafMesh, spec, width, height, thickness, s) {
    const isPVC = spec.material === 'M-DOOR-PVC';
    const trimMat = isPVC ? this.materials.get('M-LAMINATE-GREY') : this.materials.get('M-FRAME-WOOD');
    const brassMat = this.materials.get(isPVC ? 'M-STEEL-SS' : 'M-BRASS');
    const isAxisX = spec.axis === 'X';
    const panelW = width * 0.70;
    const panelThick = 0.014 * s;
    const barW = 0.065 * s;

    const detailGroup = new THREE.Group();

    // Two architectural vertical panel reliefs on both sides of door leaf
    [height * 0.20, -height * 0.22].forEach((py, idx) => {
      const panelH = idx === 0 ? height * 0.36 : height * 0.30;
      [-1, 1].forEach(side => {
        const zFace = side * (thickness / 2 + panelThick / 2);
        const railGeo = isAxisX
          ? new THREE.BoxGeometry(panelW, barW, panelThick)
          : new THREE.BoxGeometry(panelThick, barW, panelW);
        const stileGeo = isAxisX
          ? new THREE.BoxGeometry(barW, panelH, panelThick)
          : new THREE.BoxGeometry(panelThick, panelH, barW);

        [-panelH / 2, panelH / 2].forEach(ry => {
          const r = new THREE.Mesh(railGeo, trimMat);
          r.position.set(isAxisX ? 0 : zFace, py + ry, isAxisX ? zFace : 0);
          detailGroup.add(r);
        });
        [-panelW / 2, panelW / 2].forEach(rx => {
          const st = new THREE.Mesh(stileGeo, trimMat);
          st.position.set(isAxisX ? rx : zFace, py, isAxisX ? zFace : rx);
          detailGroup.add(st);
        });
      });
    });

    // Three metallic barrel hinges along the hinge stile
    const hingeGeo = new THREE.CylinderGeometry(0.022 * s, 0.022 * s, 0.24 * s, 8);
    const hingeSign = (spec.dir === '+X' || spec.dir === '+Y') ? -1 : 1;
    const hingeOffset = hingeSign * (width / 2 - 0.01 * s);
    [-height * 0.34, 0, height * 0.34].forEach(hy => {
      const hm = new THREE.Mesh(hingeGeo, brassMat);
      if (isAxisX) hm.position.set(hingeOffset, hy, 0);
      else hm.position.set(0, hy, -hingeOffset);
      detailGroup.add(hm);
    });

    mergeGroupByMaterial(detailGroup);
    leafMesh.add(detailGroup);
  }

  addDoorHandles(leafMesh, spec, width, thickness, s) {
    const handleMat = this.materials.get(spec.material === 'M-DOOR-PVC' ? 'M-STEEL-SS' : 'M-BRASS');
    const handleY = -0.35 * s; // ~3.3 ft elevation from floor
    const latchOffset = 0.82 * (width / 2);

    const handleGroup = new THREE.Group();
    handleGroup.name = `Handles_${spec.id}`;

    // Create front and back lever handles
    [-1, 1].forEach(side => {
      const zOffset = (thickness / 2 + 0.02 * s) * side;

      // Base backplate
      const plateGeo = new THREE.BoxGeometry(0.12 * s, 0.40 * s, 0.02 * s);
      const plateMesh = new THREE.Mesh(plateGeo, handleMat);

      // Post stem
      const stemGeo = new THREE.CylinderGeometry(0.025 * s, 0.025 * s, 0.08 * s, 8);
      const stemMesh = new THREE.Mesh(stemGeo, handleMat);
      stemMesh.rotation.x = Math.PI / 2;
      stemMesh.position.set(0, 0, (0.04 * s) * side);

      // Horizontal lever grip pointing back inward toward door leaf center
      const gripDir = (spec.dir === '+X' || spec.dir === '+Y') ? -1 : 1;
      const gripGeo = new THREE.BoxGeometry(0.32 * s, 0.04 * s, 0.04 * s);
      const gripMesh = new THREE.Mesh(gripGeo, handleMat);
      gripMesh.position.set(gripDir * 0.10 * s, 0, (0.08 * s) * side);

      const sideGroup = new THREE.Group();
      sideGroup.add(plateMesh);
      sideGroup.add(stemMesh);
      sideGroup.add(gripMesh);

      if (spec.axis === 'X') {
        const xPos = (spec.dir === '+X') ? latchOffset : -latchOffset;
        sideGroup.position.set(xPos, handleY, zOffset);
      } else {
        const zPos = (spec.dir === '+Y') ? -latchOffset : latchOffset;
        sideGroup.rotation.y = Math.PI / 2;
        sideGroup.position.set(zOffset, handleY, zPos);
      }

      handleGroup.add(sideGroup);
    });

    mergeGroupByMaterial(handleGroup);
    leafMesh.add(handleGroup);
  }

  toggleDoor(door) {
    const newOpenState = !door.isOpen;

    // Support paired leaves (e.g. double gate leaves G1)
    const targets = door.spec.pairId
      ? this.doors.filter(d => d.spec.pairId === door.spec.pairId)
      : [door];

    targets.forEach(d => {
      d.isOpen = newOpenState;
      if (d.isGarageOverhead) {
        d.targetOffsetY = d.isOpen ? d.openOffsetY : 0;
        d.isAnimating = true;
      } else if (d.isSliding) {
        d.targetSlideOffset = d.isOpen ? d.openSlideOffset : 0;
        d.isAnimating = true;
      } else {
        d.targetAngle = d.isOpen ? d.openAngle : 0;
        d.isAnimating = true;
      }

      // Immediately toggle physical collider so opening can be walked/driven through
      if (d.collider) {
        d.collider.disabled = d.isOpen;
      }
    });

    if (door.isGarageOverhead) {
      this.audio.playGarageMotor(newOpenState);
    } else if (door.spec.isGate) {
      this.audio.playGate(newOpenState);
    } else {
      this.audio.playLatch(newOpenState);
    }
  }

  interact(ui, showPrompt = false) {
    if (this.targetedDoor) {
      this.targetedDoor.toggle();
      if (ui && showPrompt) {
        ui.showInteractionPrompt(`[E] ${this.targetedDoor.isOpen ? 'Close' : 'Open'} ${this.targetedDoor.name}`);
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
      while (cur && !cur.userData?.door) cur = cur.parent;
      if (cur && cur.userData?.door) {
        cur.userData.door.toggle();
      }
    }
  }

  update(delta, camera, playerPosition, isFPActive, ui, showPrompt = false) {
    const s = WORLD_SCALE;
    const animSpeed = 5.5;

    // 1. Smooth Animation (Hinge swing or Overhead lift)
    this.doors.forEach(door => {
      if (door.isAnimating) {
        if (door.isGarageOverhead) {
          door.currentOffsetY = THREE.MathUtils.lerp(
            door.currentOffsetY,
            door.targetOffsetY,
            Math.min(1.0, delta * 3.0)
          );
          if (Math.abs(door.currentOffsetY - door.targetOffsetY) < 0.01) {
            door.currentOffsetY = door.targetOffsetY;
            door.isAnimating = false;
          }
          this._updateGarageDoorPanels(door);
        } else if (door.isSliding) {
          door.currentSlideOffset = THREE.MathUtils.lerp(
            door.currentSlideOffset,
            door.targetSlideOffset,
            Math.min(1.0, delta * 4.8)
          );
          door.movingGroup.position.z = door.baseZ + door.currentSlideOffset;
          door.worldCenter.z = door.baseZ + door.currentSlideOffset;

          if (Math.abs(door.currentSlideOffset - door.targetSlideOffset) < 0.01) {
            door.currentSlideOffset = door.targetSlideOffset;
            door.movingGroup.position.z = door.baseZ + door.targetSlideOffset;
            door.worldCenter.z = door.baseZ + door.targetSlideOffset;
            door.isAnimating = false;
          }
        } else {
          door.currentAngle = THREE.MathUtils.lerp(
            door.currentAngle,
            door.targetAngle,
            Math.min(1.0, delta * animSpeed)
          );
          door.pivotGroup.rotation.y = door.currentAngle;

          if (Math.abs(door.currentAngle - door.targetAngle) < 0.005) {
            door.currentAngle = door.targetAngle;
            door.pivotGroup.rotation.y = door.targetAngle;
            door.isAnimating = false;
          }
        }
      }
    });

    // 2. Targeting & Prompt Detection (First Person Walkthrough)
    if (!isFPActive || !camera || !playerPosition) {
      if (this.targetedDoor) {
        this.targetedDoor = null;
        this.isDirectHit = false;
        this.targetedDistance = Infinity;
        this.promptLabel = null;
        if (ui && showPrompt) ui.hideInteractionPrompt();
      }
      return;
    }

    const activeDoors = this._activeDoors;
    const candidateMeshes = this._candidateMeshes;
    activeDoors.length = 0;
    candidateMeshes.length = 0;

    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      if (!this._isVisibleInHierarchy(d.leafMesh)) continue;
      const dDist = playerPosition.distanceTo(d.worldCenter);
      const reach = (d.spec.isGate || d.spec.isGarageOverhead) ? (11.0 * s) : (6.5 * s);
      if (dDist <= reach) {
        activeDoors.push(d);
        candidateMeshes.push(d.leafMesh);
      }
    }

    let bestDoor = null;
    let closestDist = Infinity;
    let isDirectHit = false;

    if (candidateMeshes.length > 0) {
      // Direct center reticle raycast (deep check through gate slats/frame/garage panels)
      this.raycaster.far = 12 * s;
      this.raycaster.setFromCamera({ x: 0, y: 0 }, camera);
      const intersects = this.raycaster.intersectObjects(candidateMeshes, true);

      if (intersects.length > 0) {
        let cur = intersects[0].object;
        while (cur && !cur.userData?.door) cur = cur.parent;
        if (cur && cur.userData?.door) {
          const hitDoor = cur.userData.door;
          const reach = (hitDoor.spec.isGate || hitDoor.spec.isGarageOverhead) ? (11.0 * s) : (6.5 * s);
          if (intersects[0].distance <= reach) {
            bestDoor = hitDoor;
            closestDist = intersects[0].distance;
            isDirectHit = true;
          }
        }
      }

      if (!bestDoor) {
        // Proximity & look-angle fallback
        camera.getWorldDirection(this._camDir);

        for (let i = 0; i < activeDoors.length; i++) {
          const door = activeDoors[i];
          this._tmpVec.subVectors(door.worldCenter, camera.position);
          const dist = this._tmpVec.length();
          if (dist > 0.0001) this._tmpVec.divideScalar(dist);
          const dot = this._camDir.dot(this._tmpVec);
          const maxDist = (door.spec.isGate || door.spec.isGarageOverhead) ? (8.5 * s) : (4.5 * s);
          const minDot = (door.spec.isGate || door.spec.isGarageOverhead) ? 0.65 : 0.82;

          if (dot > minDot && dist <= maxDist && dist < closestDist) {
            closestDist = dist;
            bestDoor = door;
            isDirectHit = false;
          }
        }
      }
    }

    this.targetedDoor = bestDoor;
    this.isDirectHit = isDirectHit;
    this.targetedDistance = closestDist;
    this.promptLabel = bestDoor ? `[E] ${bestDoor.isOpen ? 'Close' : 'Open'} ${bestDoor.name}` : null;

    if (ui && showPrompt) {
      if (this.targetedDoor) {
        ui.showInteractionPrompt(this.promptLabel);
      } else {
        ui.hideInteractionPrompt();
      }
    }
  }

  setFloorFilter(filter) {
    this.currentFloorFilter = filter;
    this.doors.forEach(door => {
      const isVisible = (filter === 'all') || (door.floor === filter);
      if (door.pivotGroup) door.pivotGroup.visible = isVisible;
      if (door.staticGroup) door.staticGroup.visible = isVisible;
      if (door.movingGroup) door.movingGroup.visible = isVisible;
      if (door.leafMesh) door.leafMesh.visible = isVisible;
    });
  }

  setVisibility(visible) {
    this.rootGroup.visible = visible;
  }

  getRoot() {
    return this.rootGroup;
  }
}
