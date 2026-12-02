import * as THREE from 'three';
import { WORLD_SCALE } from '../config/constants.js';
import { mergeGroupByMaterial } from './GeometryBatcher.js';

/**
 * Deterministic PRNG (Mulberry32) so neighborhood layout, facade colors,
 * brackets, jharokhas, temples, and streetlife stay identical across reloads.
 */
function createSeededRng(seed = 202605) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds a BoxGeometry whose UVs match world dimensions in scaled feet so
 * Chunar stone courses, plaster cracks, and flagstones stay crisp at any size.
 */
function createWorldBoxGeo(w, h, d, tileFt = 8 * WORLD_SCALE) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  const inv = 1 / Math.max(0.5, tileFt);

  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    if (ny > 0.5) {
      uv.setXY(i, (x + w * 0.5) * inv, (z + d * 0.5) * inv);
    } else if (nx > 0.5) {
      uv.setXY(i, (z + d * 0.5) * inv, (y + h * 0.5) * inv);
    } else {
      uv.setXY(i, (x + w * 0.5) * inv, (y + h * 0.5) * inv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * BanarasNeighborhood — Batched & Instanced Old Varanasi (Pakka Mahal) Urban Fabric
 *
 * Designed strictly within a tight desktop/mobile draw-call budget:
 *  - Spatial quadrant chunks merged via mergeGroupByMaterial()
 *  - InstancedMesh pools for brackets, jharokha bays, shutters, lamps & water tanks
 *  - Zero added dynamic PointLights (emissive glow controlled by preset.lampGlow)
 *  - Single THREE.LineSegments draw call for 150+ catenary alley wires
 *  - Coarse exterior AABBs integrating seamlessly with Player, Camera Boom & 4-Corner SUV OBB
 */
export class BanarasNeighborhood {
  constructor(materialManager, scale = WORLD_SCALE, { isTouchDevice = false } = {}) {
    this.materials = materialManager;
    this.scale = scale;
    this.isTouchDevice = !!isTouchDevice;
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'Banaras_Pakka_Mahal';

    this.colliders = [];
    this._emissiveMaterials = [];
    this._wireAnchors = [];
    this._lampMounts = [];
    this._instanceBuckets = {
      brackets: [],
      jharokhaHoods: [],
      jharokhaJaali: [],
      windowFrames: [],
      litPanes: [],
      waterTanks: [],
      tankColors: []
    };
  }

  _mat(key, fallbackHex = 0xd8c8b0) {
    return this.materials ? this.materials.get(key) : new THREE.MeshStandardMaterial({ color: fallbackHex });
  }

  _inShadowZone(wx, wz) {
    const s = this.scale;
    return wx >= -46 * s && wx <= 92 * s && wz >= -64 * s && wz <= 46 * s;
  }

  /**
   * Registers an exterior collider using engine spec convention:
   *   world X in [wx1, wx2], world Z in [wz1, wz2] -> Spec Y in [-wz2, -wz1]
   */
  _addCollider(id, wx1, wx2, wz1, wz2, elevMin = 0, elevMax = 24, type = 'wall_ext') {
    const s = this.scale;
    const minX = Math.min(wx1, wx2) * s;
    const maxX = Math.max(wx1, wx2) * s;
    const minZ = Math.min(wz1, wz2) * s;
    const maxZ = Math.max(wz1, wz2) * s;
    this.colliders.push({
      id,
      type,
      isExterior: true,
      box: [minX, maxX, -maxZ, -minZ, elevMin * s, elevMax * s]
    });
  }

  _addBoxMesh(parent, w, h, d, cx, cy, cz, matKey, {
    castShadow = false,
    receiveShadow = true,
    rotY = 0,
    tileFt = 8 * this.scale
  } = {}) {
    const geo = createWorldBoxGeo(w, h, d, tileFt);
    const mesh = new THREE.Mesh(geo, this._mat(matKey));
    mesh.position.set(cx, cy, cz);
    if (rotY) mesh.rotation.y = rotY;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    parent.add(mesh);
    return mesh;
  }

  _addGeoMesh(parent, geo, cx, cy, cz, matKey, {
    castShadow = false,
    receiveShadow = true,
    rotX = 0,
    rotY = 0,
    rotZ = 0
  } = {}) {
    const mesh = new THREE.Mesh(geo, this._mat(matKey));
    mesh.position.set(cx, cy, cz);
    if (rotX || rotY || rotZ) mesh.rotation.set(rotX, rotY, rotZ);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    parent.add(mesh);
    return mesh;
  }

  build() {
    const s = this.scale;
    const rng = createSeededRng(20260518);

    // Track emissive material hooks once for golden/daylight/evening updates
    const winLitMat = this._mat('M-BNR-WIN-LIT');
    const diyaGlowMat = this._mat('M-BNR-DIYA-GLOW');
    if (winLitMat) this._emissiveMaterials.push({ mat: winLitMat, base: 0.16, peak: 1.35 });
    if (diyaGlowMat) this._emissiveMaterials.push({ mat: diyaGlowMat, base: 0.55, peak: 1.95 });

    // 1. Inner Gali Flagstone Paving, Nalis & Pedestrian Bollards
    this._buildGaliPavingAndBollards(s);

    // 2. Heritage Havelis, Overhanging Balconies & Overhead Chhatta Bridges
    this._buildHeritageHavelisAndChhattas(s, rng);

    // 3. Sacred Landmarks (Shivalaya Mandir, Peepal Chowk, Shrines), Shops & Streetlife
    this._buildSacredLandmarksAndStreetlife(s, rng);

    // 4. Tangled Overhead Catenary Cables (1 LineSegments) & Heritage Wall Lanterns
    this._buildOverheadWiresAndLanterns(s, rng);

    // 5. Distant Ganga Ghats Skyline, Chhatris, River & Boats Horizon
    this._buildGangaGhatsHorizon(s, rng);

    // 6. Flush All Repetitive Architectural & Lantern Instances
    this._flushInstancedDetails(s);

    return {
      rootGroup: this.rootGroup,
      colliders: this.colliders
    };
  }

  applyLightingPreset(preset) {
    if (!preset) return;
    const glow = preset.lampGlow ?? 0.15;
    for (let i = 0; i < this._emissiveMaterials.length; i++) {
      const entry = this._emissiveMaterials[i];
      entry.mat.emissiveIntensity = entry.base + glow * (entry.peak - entry.base);
    }
  }

  // ── Layer 1 · Continuous Chunar Flagstone Gali Network & Gully Bollards ────────
  _buildGaliPavingAndBollards(s) {
    const paveGroup = new THREE.Group();
    paveGroup.name = 'Banaras_Gali_Paving';

    const addStoneSlab = (x1, x2, z1, z2, yTop = 0.015, matKey = 'M-BNR-PAVER', tileFt = 6 * s) => {
      const w = (x2 - x1) * s;
      const d = (z2 - z1) * s;
      const h = 0.08 * s;
      this._addBoxMesh(
        paveGroup,
        w,
        h,
        d,
        ((x1 + x2) * 0.5) * s,
        (yTop * s) - h * 0.5,
        ((z1 + z2) * 0.5) * s,
        matKey,
        { castShadow: false, receiveShadow: true, tileFt }
      );
    };

    // West Chowk Plaza outside G1 (-23..0, Z = -24.5..3.0, clear of G1 pavers)
    addStoneSlab(-23.0, -13.9, -24.5, 3.0, 0.012);
    addStoneSlab(-14.0, -0.5, -24.5, -7.56, 0.012);
    addStoneSlab(-106.0, -23.0, -48.0, 2.8, 0.011);

    // Side Mandir Gali (+X east of hero plot) & Rear Heritage Gali (-Z behind hero plot)
    addStoneSlab(50.0, 66.0, -48.0, 3.0, 0.012);
    addStoneSlab(-14.0, 50.0, -48.0, -24.0, 0.012);

    // Across-Street Pakka Mahal Flagstone Floor & Temple Apron
    addStoneSlab(-106.0, 66.0, 24.0, 116.0, 0.011);
    addStoneSlab(6.0, 25.5, 24.0, 41.0, 0.025, 'M-BNR-STONE', 5 * s);
    // Ghat Vista Avenue Plaza between O2 and O3 (X = 4..28, Z = 137..200)
    addStoneSlab(4.0, 28.0, 137.0, 200.0, 0.014, 'M-BNR-STONE', 6 * s);

    // Covered Stone Nali Curbs along Front Mohalla Street
    const addDrainCurb = (x1, x2, zPos) => {
      const len = (x2 - x1) * s;
      this._addBoxMesh(
        paveGroup,
        len,
        0.24 * s,
        0.75 * s,
        ((x1 + x2) * 0.5) * s,
        0.12 * s,
        zPos * s,
        'M-BNR-STONE-DARK',
        { receiveShadow: true, tileFt: 5 * s }
      );
    };
    addDrainCurb(-106.0, -14.2, 2.8);
    addDrainCurb(50.2, 66.0, 2.8);
    addDrainCurb(-106.0, 66.0, 24.25);

    // Carved Sandstone Bollard Pairs blocking narrow pedestrian gali entrances from SUV traffic
    const bollardCoords = [
      [-21.0, 3.3], [-14.0, 3.3], [-8.0, 3.3],
      [51.4, 3.3], [55.2, 3.3],
      [-69.0, 24.6], [-63.5, 24.6],
      [-35.0, 24.6], [-29.5, 24.6],
      [-3.5, 24.6], [2.5, 24.6],
      [39.0, 24.6], [44.5, 24.6],
      [-35.0, 115.6], [-29.5, 115.6], [39.0, 115.6], [44.5, 115.6],
      [-105.5, -10.5], [-105.5, -3.5], [65.5, -31.5], [65.5, -24.5]
    ];

    bollardCoords.forEach(([bx, bz], idx) => {
      const w = 0.9 * s;
      const h = 3.0 * s;
      const d = 0.9 * s;
      const shadow = this._inShadowZone(bx * s, bz * s);
      this._addBoxMesh(paveGroup, w, h, d, bx * s, h * 0.5, bz * s, 'M-BNR-STONE-WARM', {
        castShadow: shadow,
        receiveShadow: true,
        tileFt: 3 * s
      });
      this._addBoxMesh(paveGroup, 1.1 * s, 0.38 * s, 1.1 * s, bx * s, h + 0.18 * s, bz * s, 'M-BNR-SINDOOR', {
        castShadow: shadow,
        receiveShadow: true,
        tileFt: 2 * s
      });
      this._addCollider(`BNR-BOLLARD-${idx}`, bx - 0.55, bx + 0.55, bz - 0.55, bz + 0.55, 0, 3.4, 'bollard');
    });

    mergeGroupByMaterial(paveGroup);
    this.rootGroup.add(paveGroup);
  }

  // ── Layer 2 · Multi-Story Havelis, Irregular Facades, Chhattas & Courtyard Lots ──
  _buildHeritageHavelisAndChhattas(s, rng) {
    const WALL_KEYS = [
      'M-BNR-WALL-CREAM',
      'M-BNR-WALL-OCHRE',
      'M-BNR-WALL-GERUA',
      'M-BNR-WALL-ROSE',
      'M-BNR-WALL-BLUE',
      'M-BNR-WALL-SAGE',
      'M-BNR-STONE'
    ];

    const chunks = {
      west: new THREE.Group(),
      rear: new THREE.Group(),
      east: new THREE.Group(),
      acrossW: new THREE.Group(),
      acrossE: new THREE.Group(),
      outer: new THREE.Group()
    };
    Object.entries(chunks).forEach(([k, grp]) => { grp.name = `Banaras_Chunk_${k}`; });

    const pushBracket = (wx, wy, wz, rotY) => {
      this._instanceBuckets.brackets.push({ wx, wy, wz, rotY });
    };
    const pushJharokha = (wx, wy, wz, rotY, sx = 1.0) => {
      this._instanceBuckets.jharokhaHoods.push({ wx, wy, wz, rotY, sx });
      this._instanceBuckets.jharokhaJaali.push({ wx, wy, wz, rotY, sx });
    };
    const pushWindow = (wx, wy, wz, rotY, isLit) => {
      this._instanceBuckets.windowFrames.push({ wx, wy, wz, rotY });
      if (isLit) this._instanceBuckets.litPanes.push({ wx, wy, wz, rotY });
    };

    const addHaveli = (chunkGrp, spec) => {
      const {
        id,
        x1, x2,
        z1, z2,
        stories = 3,
        facing = '-Z',
        wallMatKey = WALL_KEYS[Math.floor(rng() * WALL_KEYS.length)],
        woodMatKey = rng() > 0.45 ? 'M-BNR-TEAL-WOOD' : 'M-BNR-TIMBER',
        chabutraDepth = 1.4,
        addJharokha = true,
        addMumty = rng() > 0.3,
        addTank = rng() > 0.25,
        noShadow = false
      } = spec;

      const wFt = x2 - x1;
      const dFt = z2 - z1;
      const cxFt = (x1 + x2) * 0.5;
      const czFt = (z1 + z2) * 0.5;
      const castShadow = !noShadow && this._inShadowZone(cxFt * s, czFt * s);

      const storyH = 9.5 + rng() * 1.4;
      const gfH = storyH + 1.2;
      const upperStories = Math.max(1, stories - 1);
      const totalH = gfH + upperStories * storyH;
      const skew = (rng() - 0.5) * 0.042;

      const bGrp = new THREE.Group();
      bGrp.position.set(cxFt * s, 0, czFt * s);
      bGrp.rotation.y = skew;

      // 1) Protruding Sandstone Plinth (0..1.8 ft) — sits cleanly BELOW GF walls to eliminate coplanar Z-fighting
      const plinthH = 1.8 * s;
      const plinthOut = 0.24 * s;
      this._addBoxMesh(
        bGrp,
        wFt * s + plinthOut,
        plinthH,
        dFt * s + plinthOut,
        0,
        plinthH * 0.5,
        0,
        'M-BNR-STONE-DARK',
        { castShadow, receiveShadow: true, tileFt: 7 * s }
      );

      // 2) Ground Floor Body (starts cleanly at y = plinthH up to gfH * s)
      const gfBodyH = gfH * s - plinthH;
      this._addBoxMesh(
        bGrp,
        wFt * s,
        gfBodyH,
        dFt * s,
        0,
        plinthH + gfBodyH * 0.5,
        0,
        wallMatKey,
        { castShadow, receiveShadow: true, tileFt: 9 * s }
      );

      // 3) Upper Cantilevered Floors (+0.9 ft along street-facing facade)
      const overhangX = (facing === '+X') ? 0.9 : (facing === '-X' ? -0.9 : 0);
      const overhangZ = (facing === '+Z') ? 0.9 : (facing === '-Z' ? -0.9 : 0);
      const upperW = (wFt + Math.abs(overhangX)) * s;
      const upperD = (dFt + Math.abs(overhangZ)) * s;
      const upperH = upperStories * storyH * s;
      const upperBaseY = gfH * s;
      const upperOffX = (overhangX * 0.5) * s;
      const upperOffZ = (overhangZ * 0.5) * s;

      this._addBoxMesh(bGrp, upperW, upperH, upperD, upperOffX, upperBaseY + upperH * 0.5, upperOffZ, wallMatKey, {
        castShadow,
        receiveShadow: true,
        tileFt: 9 * s
      });

      // Decorative stringcourse cornices between floors
      for (let st = 1; st <= upperStories; st++) {
        const cy = (gfH + (st - 1) * storyH) * s;
        this._addBoxMesh(
          bGrp,
          upperW + 0.45 * s,
          0.45 * s,
          upperD + 0.45 * s,
          upperOffX,
          cy,
          upperOffZ,
          'M-BNR-STONE',
          { castShadow: false, receiveShadow: true, tileFt: 5 * s }
        );
      }

      // 4) Rooftop Masonry Parapet + Mumty Stair Tower + Water Tank
      const parapetH = 3.0 * s;
      const roofY = totalH * s;
      const pThick = 0.65 * s;
      this._addBoxMesh(bGrp, upperW, parapetH, pThick, upperOffX, roofY + parapetH * 0.5, upperOffZ - upperD * 0.5 + pThick * 0.5, 'M-BNR-STONE', { castShadow, receiveShadow: true });
      this._addBoxMesh(bGrp, upperW, parapetH, pThick, upperOffX, roofY + parapetH * 0.5, upperOffZ + upperD * 0.5 - pThick * 0.5, 'M-BNR-STONE', { castShadow, receiveShadow: true });
      this._addBoxMesh(bGrp, pThick, parapetH, upperD - pThick * 2, upperOffX - upperW * 0.5 + pThick * 0.5, roofY + parapetH * 0.5, upperOffZ, 'M-BNR-STONE', { castShadow, receiveShadow: true });
      this._addBoxMesh(bGrp, pThick, parapetH, upperD - pThick * 2, upperOffX + upperW * 0.5 - pThick * 0.5, roofY + parapetH * 0.5, upperOffZ, 'M-BNR-STONE', { castShadow, receiveShadow: true });

      if (addMumty && wFt >= 10 && dFt >= 10) {
        const mw = Math.min(6.5, wFt * 0.42) * s;
        const md = Math.min(6.5, dFt * 0.42) * s;
        const mh = 7.2 * s;
        this._addBoxMesh(bGrp, mw, mh, md, upperOffX - upperW * 0.2, roofY + mh * 0.5, upperOffZ - upperD * 0.15, wallMatKey, {
          castShadow: false,
          receiveShadow: true
        });
      }

      bGrp.updateMatrixWorld(true);
      const localToWorld = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyMatrix4(bGrp.matrixWorld);

      if (addTank) {
        const tw = localToWorld(upperOffX + upperW * 0.2, roofY + 2.2 * s, upperOffZ + upperD * 0.15);
        this._instanceBuckets.waterTanks.push({ wx: tw.x, wy: tw.y, wz: tw.z, rotY: skew });
        const tankPalette = [0x1c2833, 0x1e6091, 0xd4a017];
        this._instanceBuckets.tankColors.push(tankPalette[Math.floor(rng() * tankPalette.length)]);
      }

      // 5) Facade Details along Facing Side
      let fYaw = 0;
      let fNormalX = 0;
      let fNormalZ = 1;
      let spanLen = wFt;
      let halfDepth = dFt * 0.5;
      if (facing === '-Z') { fYaw = Math.PI; fNormalZ = -1; }
      else if (facing === '+X') { fYaw = Math.PI / 2; fNormalX = 1; fNormalZ = 0; spanLen = dFt; halfDepth = wFt * 0.5; }
      else if (facing === '-X') { fYaw = -Math.PI / 2; fNormalX = -1; fNormalZ = 0; spanLen = dFt; halfDepth = wFt * 0.5; }
      const worldYaw = fYaw + skew;

      // Ground Street Carved Darwaza positioned flush ON TOP of plinth & offset cleanly from chabutra!
      const isSideX = facing === '+X' || facing === '-X';
      const doorSideSign = spanLen >= 11 ? (rng() > 0.5 ? -1 : 1) : 0;
      const doorW = 3.6 * s;
      const doorH = 7.0 * s;
      const doorShift = doorSideSign * Math.min(spanLen * 0.24, 3.6) * s;
      const doorDist = (halfDepth + 0.16) * s;
      const doorX = fNormalX * doorDist + (fNormalZ !== 0 ? doorShift : 0);
      const doorZ = fNormalZ * doorDist + (fNormalX !== 0 ? doorShift : 0);

      this._addBoxMesh(
        bGrp,
        isSideX ? 0.28 * s : doorW,
        doorH,
        isSideX ? doorW : 0.28 * s,
        doorX,
        plinthH + doorH * 0.5,
        doorZ,
        woodMatKey,
        { castShadow: false, receiveShadow: true, tileFt: 5 * s }
      );
      // Carved sandstone lintel hood over darwaza
      this._addBoxMesh(
        bGrp,
        isSideX ? 0.55 * s : doorW + 0.9 * s,
        0.55 * s,
        isSideX ? doorW + 0.9 * s : 0.55 * s,
        doorX + fNormalX * 0.12 * s,
        plinthH + doorH + 0.27 * s,
        doorZ + fNormalZ * 0.12 * s,
        'M-BNR-STONE',
        { castShadow: false, receiveShadow: true, tileFt: 4 * s }
      );

      // Street Chabutra Plinth placed strictly beside door (never overlapping door width!)
      if (chabutraDepth > 0 && spanLen >= 11) {
        const chLen = Math.min(spanLen * 0.40, 6.2) * s;
        const chOffT = -doorSideSign * Math.max(chLen * 0.5 + 1.1 * s, spanLen * 0.20 * s);
        const chDist = (halfDepth + chabutraDepth * 0.5 + 0.12) * s;
        this._addBoxMesh(
          bGrp,
          isSideX ? chabutraDepth * s : chLen,
          1.2 * s,
          isSideX ? chLen : chabutraDepth * s,
          fNormalX * chDist + (fNormalZ !== 0 ? chOffT : 0),
          0.6 * s,
          fNormalZ * chDist + (fNormalX !== 0 ? chOffT : 0),
          'M-BNR-STONE-WARM',
          { castShadow: false, receiveShadow: true, tileFt: 4 * s }
        );
      }

      // Queue Instanced Carved Brackets under cantilever slab
      const brCount = Math.max(2, Math.floor(spanLen / 5.5));
      for (let bi = 0; bi < brCount; bi++) {
        const tOff = ((bi + 0.5) / brCount - 0.5) * (spanLen * 0.78) * s;
        const dist = (halfDepth + 0.45) * s;
        const lx = fNormalX * dist + (fNormalZ !== 0 ? tOff : 0);
        const lz = fNormalZ * dist + (fNormalX !== 0 ? tOff : 0);
        const wp = localToWorld(lx, (gfH - 0.55) * s, lz);
        pushBracket(wp.x, wp.y, wp.z, worldYaw);
      }

      // Register wire & lantern anchors on tall front/inner buildings
      if (!noShadow) {
        const topWire = localToWorld(
          fNormalX * (halfDepth + 0.8) * s,
          (gfH + upperStories * storyH * 0.75) * s,
          fNormalZ * (halfDepth + 0.8) * s
        );
        this._wireAnchors.push(topWire);

        if (rng() > 0.35) {
          const lampPos = localToWorld(
            fNormalX * (halfDepth + 1.15) * s,
            (gfH - 0.4) * s,
            fNormalZ * (halfDepth + 1.15) * s
          );
          this._lampMounts.push({ wx: lampPos.x, wy: lampPos.y, wz: lampPos.z, rotY: worldYaw });
        }
      }

      // Queue Instanced Carved Jharokha Balcony + Upper Windows
      for (let st = 1; st <= upperStories; st++) {
        const winY = (gfH + (st - 1) * storyH + 4.8) * s;
        const cantFaceDist = (halfDepth + 0.92) * s;

        if (addJharokha && st === 1 && spanLen >= 10) {
          const jx = fNormalX * (cantFaceDist + 0.72 * s);
          const jz = fNormalZ * (cantFaceDist + 0.72 * s);
          const jp = localToWorld(jx, winY + 0.2 * s, jz);
          pushJharokha(jp.x, jp.y, jp.z, worldYaw, Math.min(1.22, spanLen / 14));
        } else {
          const winCols = spanLen >= 15 ? 2 : 1;
          for (let wc = 0; wc < winCols; wc++) {
            const wOff = winCols === 1 ? 0 : (wc === 0 ? -spanLen * 0.24 : spanLen * 0.24) * s;
            const lx = fNormalX * (cantFaceDist + 0.06 * s) + (fNormalZ !== 0 ? wOff : 0);
            const lz = fNormalZ * (cantFaceDist + 0.06 * s) + (fNormalX !== 0 ? wOff : 0);
            const wp = localToWorld(lx, winY, lz);
            pushWindow(wp.x, wp.y, wp.z, worldYaw, rng() > 0.42);
          }
        }
      }

      this._addCollider(
        `BNR-BLD-${id}`,
        x1 - (facing === '-X' ? 0.5 : 0),
        x2 + (facing === '+X' ? 0.5 : 0),
        z1 - (facing === '-Z' ? 0.5 : 0),
        z2 + (facing === '+Z' ? 0.5 : 0),
        0,
        totalH + 3.0,
        'haveli'
      );

      chunkGrp.add(bGrp);
    };

    // Pocket 1: West Pakka Mahal (-104..-23, Z = -47..+2.2)
    const westSpecs = [
      { id: 'W1', x1: -48, x2: -24, z1: -2.8, z2: 2.2, stories: 2, facing: '-Z', chabutraDepth: 0.6 },
      { id: 'W2', x1: -72, x2: -59, z1: -2.8, z2: 2.2, stories: 3, facing: '-Z', chabutraDepth: 0.6 },
      { id: 'W3', x1: -102, x2: -74, z1: -2.8, z2: 2.2, stories: 3, facing: '-Z', chabutraDepth: 0.6 },
      { id: 'W4', x1: -48, x2: -25, z1: -31, z2: -11, stories: 3, facing: '+Z', chabutraDepth: 1.2 },
      { id: 'W5', x1: -75, x2: -59, z1: -30, z2: -11, stories: 4, facing: '+Z', chabutraDepth: 1.2 },
      { id: 'W6', x1: -102, x2: -77, z1: -30, z2: -11, stories: 3, facing: '+Z', chabutraDepth: 1.2 },
      { id: 'W7', x1: -48, x2: -25, z1: -47, z2: -34, stories: 3, facing: '-Z', chabutraDepth: 1.0 },
      { id: 'W8', x1: -76, x2: -59, z1: -47, z2: -33, stories: 4, facing: '-Z', chabutraDepth: 1.0 },
      { id: 'W9', x1: -103, x2: -78, z1: -47, z2: -33, stories: 2, facing: '-Z', chabutraDepth: 1.0 }
    ];
    westSpecs.forEach(sp => addHaveli(chunks.west, sp));

    // Arched Chunar Stone Mohalla Phatak Gate spanning West Gali Entry
    const addArchPhatak = (chunkGrp, wx, z1, z2) => {
      const midZ = (z1 + z2) * 0.5;
      const gW = z2 - z1;
      const sh = this._inShadowZone(wx * s, midZ * s);
      this._addBoxMesh(chunkGrp, 2.2 * s, 14.5 * s, 2.0 * s, wx * s, 7.25 * s, (z1 + 0.8) * s, 'M-BNR-STONE', { castShadow: sh, receiveShadow: true });
      this._addBoxMesh(chunkGrp, 2.2 * s, 14.5 * s, 2.0 * s, wx * s, 7.25 * s, (z2 - 0.8) * s, 'M-BNR-STONE', { castShadow: sh, receiveShadow: true });
      this._addBoxMesh(chunkGrp, 2.6 * s, 3.8 * s, (gW + 1.0) * s, wx * s, 14.8 * s, midZ * s, 'M-BNR-STONE-WARM', { castShadow: sh, receiveShadow: true });
      this._addBoxMesh(chunkGrp, 3.2 * s, 0.9 * s, (gW + 1.6) * s, wx * s, 17.0 * s, midZ * s, 'M-BNR-SINDOOR', { castShadow: sh, receiveShadow: true });
      this._addCollider('BNR-PHATAK-N', wx - 1.1, wx + 1.1, z1 - 0.2, z1 + 1.8, 0, 17.0, 'arch_pier');
      this._addCollider('BNR-PHATAK-S', wx - 1.1, wx + 1.1, z2 - 1.8, z2 + 0.2, 0, 17.0, 'arch_pier');
    };
    addArchPhatak(chunks.west, -23.5, -11.5, -2.2);

    // Overhead Chhatta Bridge Room #1 spanning West Gali around X = -41..-33
    this._addBoxMesh(chunks.west, 8.5 * s, 9.5 * s, 9.4 * s, -37.0 * s, 17.5 * s, -6.9 * s, 'M-BNR-WALL-OCHRE', {
      castShadow: true,
      receiveShadow: true,
      tileFt: 8 * s
    });

    // Pocket 2: Rear Heritage Row Behind Hero House (Z = -47..-32, clear 8ft gali -32..-24)
    const rearSpecs = [
      { id: 'R1', x1: -14, x2: 14, z1: -47, z2: -32, stories: 3, facing: '+Z', chabutraDepth: 0.8 },
      { id: 'R2', x1: 21, x2: 40, z1: -47, z2: -32, stories: 4, facing: '+Z', chabutraDepth: 0.8 },
      { id: 'R3', x1: 47, x2: 64, z1: -47, z2: -32, stories: 3, facing: '+Z', chabutraDepth: 0.8 }
    ];
    rearSpecs.forEach(sp => addHaveli(chunks.rear, sp));

    // Pocket 3: East Side Mandir Gali Wall (X = +57..+65, clear 7ft gali 50..57 outside WF-7)
    const eastSpecs = [
      { id: 'E1', x1: 57, x2: 65, z1: -28, z2: -14, stories: 3, facing: '-X', chabutraDepth: 0.8 },
      { id: 'E2', x1: 57, x2: 65, z1: -12, z2: 2.2, stories: 3, facing: '-X', chabutraDepth: 0.8 }
    ];
    eastSpecs.forEach(sp => addHaveli(chunks.east, sp));

    // Pocket 4: Across-Street Pakka Mahal (Z = +25..+113, 4 twisting galis)
    const acrossWSpecs = [
      { id: 'F1', x1: -103, x2: -70, z1: 25.5, z2: 63, stories: 3, facing: '-Z' },
      { id: 'F2', x1: -62, x2: -36, z1: 25.5, z2: 62, stories: 4, facing: '-Z' },
      { id: 'F3', x1: -28, x2: -5, z1: 25.5, z2: 63, stories: 3, facing: '-Z' },
      { id: 'F4', x1: -103, x2: -71, z1: 72, z2: 113, stories: 3, facing: '-Z' },
      { id: 'F5', x1: -63, x2: -36, z1: 71, z2: 113, stories: 4, facing: '+Z' },
      { id: 'F6', x1: -28, x2: 3, z1: 72, z2: 113, stories: 3, facing: '+Z' }
    ];
    acrossWSpecs.forEach(sp => addHaveli(chunks.acrossW, sp));

    const acrossESpecs = [
      // X = +6..+25, Z = +25..+41 hosts our Hero Corner Shivalaya Mandir!
      { id: 'F7', x1: 6, x2: 25, z1: 42, z2: 63, stories: 2, facing: '-Z', chabutraDepth: 0.5 },
      { id: 'F8', x1: 27, x2: 38.5, z1: 25.5, z2: 63, stories: 3, facing: '-Z' },
      { id: 'F9', x1: 45.5, x2: 65, z1: 25.5, z2: 62, stories: 3, facing: '-Z' },
      { id: 'F10', x1: 9, x2: 38, z1: 71, z2: 113, stories: 2, facing: '+Z' },
      { id: 'F11', x1: 46, x2: 65, z1: 71, z2: 113, stories: 2, facing: '+Z' }
    ];
    acrossESpecs.forEach(sp => addHaveli(chunks.acrossE, sp));

    // Overhead Chhatta Bridge Room #2 spanning Across-Street Cross Gali
    this._addBoxMesh(chunks.acrossE, 9.0 * s, 9.8 * s, 9.0 * s, 32.5 * s, 17.5 * s, 67.0 * s, 'M-BNR-WALL-GERUA', {
      castShadow: false,
      receiveShadow: true,
      tileFt: 8 * s
    });

    // Pocket 5: Outer Mohalla & Pre-Ghat Perimeter Blocks (kept 2 stories along East river approach)
    const outerSpecs = [
      { id: 'O1', x1: -100, x2: -55, z1: 138, z2: 196, stories: 2, facing: '+Z', noShadow: true },
      { id: 'O2', x1: -48, x2: 4, z1: 138, z2: 196, stories: 2, facing: '+Z', noShadow: true },
      { id: 'O3', x1: 28, x2: 64, z1: 138, z2: 196, stories: 2, facing: '+Z', noShadow: true },
      { id: 'O4', x1: -172, x2: -130, z1: -50, z2: -2, stories: 3, facing: '+X', noShadow: true },
      { id: 'O5', x1: -172, x2: -130, z1: 28, z2: 95, stories: 3, facing: '+X', noShadow: true },
      { id: 'O6', x1: -172, x2: -130, z1: 108, z2: 185, stories: 2, facing: '+X', noShadow: true },
      { id: 'O7', x1: 91, x2: 138, z1: -48, z2: 2, stories: 3, facing: '-X', noShadow: true },
      { id: 'O8', x1: 91, x2: 138, z1: 28, z2: 98, stories: 4, facing: '-X', noShadow: true },
      { id: 'O9', x1: 91, x2: 138, z1: 112, z2: 188, stories: 3, facing: '-X', noShadow: true },
      { id: 'O10', x1: -110, x2: -45, z1: -112, z2: -70, stories: 3, facing: '+Z', noShadow: true },
      { id: 'O11', x1: -38, x2: 28, z1: -112, z2: -70, stories: 4, facing: '+Z', noShadow: true },
      { id: 'O12', x1: 36, x2: 95, z1: -112, z2: -70, stories: 3, facing: '+Z', noShadow: true }
    ];
    outerSpecs.forEach(sp => addHaveli(chunks.outer, sp));

    Object.values(chunks).forEach(grp => {
      mergeGroupByMaterial(grp);
      this.rootGroup.add(grp);
    });
  }

  // ── Layer 3 · Shivalaya Mandir, Peepal Chowk, Wall Shrines, Bazaars & Streetlife ─
  _buildSacredLandmarksAndStreetlife(s, rng) {
    const landmarkGroup = new THREE.Group();
    landmarkGroup.name = 'Banaras_Landmarks_And_Streetlife';

    // 1) HERO CORNER SHIVALAYA MANDIR (X = +15.5, Z = +33.0 facing D7/G2 across Front Street)
    const buildShikharaTower = (px, pyBase, pz, scaleMul = 1.0, castShadow = true) => {
      // Multi-tiered Nagara Shikhara spire (5 corbelled tiers + amalaka + golden kalash + saffron flag)
      const tiers = [
        [7.2, 3.6],
        [6.1, 3.8],
        [4.9, 3.8],
        [3.7, 3.6],
        [2.6, 3.2]
      ];
      let curY = pyBase;
      tiers.forEach(([w, h], ti) => {
        const sw = w * scaleMul * s;
        const sh = h * scaleMul * s;
        const key = ti % 2 === 0 ? 'M-BNR-STONE-WARM' : 'M-BNR-SAFFRON';
        this._addBoxMesh(landmarkGroup, sw, sh, sw, px, curY + sh * 0.5, pz, key, {
          castShadow,
          receiveShadow: true,
          tileFt: 4 * s
        });
        curY += sh;
      });
      // Ribbed Amalaka cushion
      const amR = 1.65 * scaleMul * s;
      const amGeo = new THREE.CylinderGeometry(amR, amR * 1.1, 0.9 * scaleMul * s, 12);
      this._addGeoMesh(landmarkGroup, amGeo, px, curY + 0.45 * scaleMul * s, pz, 'M-BNR-STONE-WARM', { castShadow });
      curY += 0.9 * scaleMul * s;
      // Golden Kalash finial + Dhwaja Mast & Saffron Flag
      const kalGeo = new THREE.ConeGeometry(0.95 * scaleMul * s, 2.2 * scaleMul * s, 10);
      this._addGeoMesh(landmarkGroup, kalGeo, px, curY + 1.1 * scaleMul * s, pz, 'M-POT-GOLD-TRIM', { castShadow });
      const poleH = 4.5 * scaleMul * s;
      this._addGeoMesh(landmarkGroup, new THREE.CylinderGeometry(0.08 * s, 0.1 * s, poleH, 6), px, curY + poleH * 0.5 + 1.4 * scaleMul * s, pz, 'M-ALU-FRAME');
      this._addBoxMesh(landmarkGroup, 2.2 * scaleMul * s, 1.1 * scaleMul * s, 0.08 * s, px + 1.1 * scaleMul * s, curY + poleH + 0.7 * scaleMul * s, pz, 'M-BNR-SINDOOR');
    };

    const mx = 15.5 * s;
    const mz = 33.2 * s;
    // Jagati Plinth & Steps facing Front Street (-Z)
    this._addBoxMesh(landmarkGroup, 14.5 * s, 2.2 * s, 13.0 * s, mx, 1.1 * s, mz, 'M-BNR-STONE-DARK', { castShadow: true, receiveShadow: true });
    this._addBoxMesh(landmarkGroup, 6.0 * s, 1.1 * s, 1.4 * s, mx, 0.55 * s, mz - 7.1 * s, 'M-BNR-STONE', { receiveShadow: true });
    // 4 Mandapa Pillars
    [[-5.0, -4.5], [5.0, -4.5], [-5.0, 4.5], [5.0, 4.5]].forEach(([ox, oz]) => {
      this._addBoxMesh(landmarkGroup, 1.3 * s, 9.8 * s, 1.3 * s, mx + ox * s, 2.2 * s + 4.9 * s, mz + oz * s, 'M-BNR-STONE', { castShadow: true });
    });
    // Mandapa Cornice Slab & Inner Sanctum Garbhagriha Cube + Glowing Diya Lamp + Hanging Brass Bell
    this._addBoxMesh(landmarkGroup, 13.4 * s, 1.4 * s, 11.8 * s, mx, 12.7 * s, mz, 'M-BNR-STONE-WARM', { castShadow: true });
    this._addBoxMesh(landmarkGroup, 7.6 * s, 9.2 * s, 7.2 * s, mx, 2.2 * s + 4.6 * s, mz + 1.2 * s, 'M-BNR-WALL-GERUA', { castShadow: true });
    this._addBoxMesh(landmarkGroup, 2.6 * s, 4.6 * s, 0.4 * s, mx, 5.2 * s, mz - 2.35 * s, 'M-BNR-DIYA-GLOW');
    // Brass Ghanti Bell hanging from front lintel
    this._addGeoMesh(landmarkGroup, new THREE.CylinderGeometry(0.15 * s, 0.45 * s, 0.9 * s, 10), mx, 10.6 * s, mz - 4.4 * s, 'M-POT-GOLD-TRIM');
    // Main Shivalaya Shikhara Spire
    buildShikharaTower(mx, 13.4 * s, mz + 0.8 * s, 1.05, true);
    // White Marble Nandi Bull facing sanctum on small pedestal
    this._addBoxMesh(landmarkGroup, 2.2 * s, 0.9 * s, 2.8 * s, mx, 2.65 * s, mz - 4.8 * s, 'M-BNR-STONE');
    this._addBoxMesh(landmarkGroup, 1.3 * s, 1.3 * s, 2.2 * s, mx, 3.7 * s, mz - 4.8 * s, 'M-POT-CERAMIC-WHITE');
    this._addBoxMesh(landmarkGroup, 0.85 * s, 0.95 * s, 0.95 * s, mx, 4.55 * s, mz - 3.9 * s, 'M-POT-CERAMIC-WHITE');

    this._addCollider('BNR-MANDIR-MAIN', 8.0, 23.0, 26.2, 40.0, 0, 14.0, 'mandir');

    // Background Tall Temple Shikhara rising above Rear-East roofs (visible from Terrace Garden & WF-7!)
    this._addBoxMesh(landmarkGroup, 9.0 * s, 18.0 * s, 9.0 * s, 60.5 * s, 9.0 * s, -40.0 * s, 'M-BNR-STONE', { castShadow: false });
    buildShikharaTower(60.5 * s, 18.0 * s, -40.0 * s, 0.95, false);

    // 2) SACRED PEEPAL CHABUTRA inside West G1 Chowk (X = -18.5, Z = -17.5, clear of road & G1 swing)
    const px = -18.5 * s;
    const pz = -17.5 * s;
    this._addBoxMesh(landmarkGroup, 6.2 * s, 2.2 * s, 6.2 * s, px, 1.1 * s, pz, 'M-BNR-STONE-WARM', { castShadow: true, receiveShadow: true });
    this._addBoxMesh(landmarkGroup, 6.45 * s, 0.45 * s, 6.45 * s, px, 2.35 * s, pz, 'M-BNR-SINDOOR', { castShadow: true });
    // Tree trunk (natural dark bark, no diamond carving) + organic spreading Peepal canopy
    this._addGeoMesh(landmarkGroup, new THREE.CylinderGeometry(0.65 * s, 1.05 * s, 12.0 * s, 9), px, 8.2 * s, pz, 'M-WOOD-DARK', { castShadow: true });
    [[0, 15.2, 0, 5.2], [-2.8, 13.8, 1.8, 3.8], [2.9, 14.2, -1.6, 3.6], [0.5, 16.8, 2.4, 3.4]].forEach(([ox, oy, oz, rad]) => {
      this._addGeoMesh(landmarkGroup, new THREE.SphereGeometry(rad * s, 9, 8), px + ox * s, oy * s, pz + oz * s, 'M-PLANT-LUSH', { castShadow: true });
    });
    this._addCollider('BNR-PEEPAL-CHOWK', -21.8, -15.2, -20.8, -14.2, 0, 12.0, 'chabutra_tree');

    // 3) KONA-KONA SINDOOR WALL MICRO-SHRINES with DIYA GLOW & MARIGOLDS (clear of stalls)
    const wallShrines = [
      [-1.0, -9.5, Math.PI / 2],
      [-23.2, -12.6, Math.PI],
      [-5.8, 25.8, Math.PI],
      [-28.0, 25.0, Math.PI],
      [-62.0, 25.0, Math.PI],
      [27.4, 25.2, Math.PI],
      [56.8, -4.5, -Math.PI / 2],
      [21.0, -31.8, 0]
    ];
    wallShrines.forEach(([sx, sz, rotY]) => {
      const shGrp = new THREE.Group();
      shGrp.position.set(sx * s, 4.2 * s, sz * s);
      shGrp.rotation.y = rotY;
      this._addBoxMesh(shGrp, 1.8 * s, 2.5 * s, 0.7 * s, 0, 0, 0, 'M-BNR-SINDOOR');
      this._addBoxMesh(shGrp, 0.65 * s, 0.9 * s, 0.25 * s, 0, -0.15 * s, 0.36 * s, 'M-BNR-DIYA-GLOW');
      this._addBoxMesh(shGrp, 1.4 * s, 0.35 * s, 0.4 * s, 0, 0.95 * s, 0.25 * s, 'M-MARIGOLD');
      landmarkGroup.add(shGrp);
    });

    // 4) AUTHENTIC BANARAS SHOPFRONTS (Chai Tapri, Paan Bhandar, Kashi Silk Saree, Marigold Stand)
    const addTapriStall = (id, x, z, rotY, awningMat, trimMat) => {
      const st = new THREE.Group();
      st.position.set(x * s, 0, z * s);
      st.rotation.y = rotY;
      // Smooth wood counter + back pillars + attached awning & clean hanging sign banner
      this._addBoxMesh(st, 6.2 * s, 3.0 * s, 3.0 * s, 0, 1.5 * s, 0, 'M-DOOR-TEAK', { castShadow: true, receiveShadow: true });
      this._addBoxMesh(st, 6.8 * s, 0.35 * s, 4.6 * s, 0, 6.8 * s, 0.7 * s, awningMat, { castShadow: true });
      // Fascia banner tucked directly onto awning front lip + warm pendant lamp under canopy
      this._addBoxMesh(st, 6.4 * s, 0.85 * s, 0.22 * s, 0, 6.25 * s, 2.85 * s, trimMat);
      this._addGeoMesh(st, new THREE.SphereGeometry(0.32 * s, 8, 6), 0, 5.9 * s, 0.8 * s, 'M-BNR-DIYA-GLOW');
      [-2.9, 2.9].forEach(bx => {
        this._addBoxMesh(st, 0.22 * s, 6.8 * s, 0.22 * s, bx * s, 3.4 * s, 1.9 * s, 'M-WOOD-DARK');
        this._addBoxMesh(st, 0.22 * s, 6.8 * s, 0.22 * s, bx * s, 3.4 * s, -1.2 * s, 'M-WOOD-DARK');
      });
      landmarkGroup.add(st);
      const hw = Math.abs(Math.cos(rotY)) > 0.5 ? 3.2 : 1.7;
      const hd = Math.abs(Math.cos(rotY)) > 0.5 ? 1.7 : 3.2;
      this._addCollider(`BNR-STALL-${id}`, x - hw, x + hw, z - hd, z + hd, 0, 6.5, 'stall');
    };

    // Pappu-style Chai Ki Tapri near G1 Chowk & Phatak Entry
    addTapriStall('CHAI', -19.0, -0.6, 0, 'M-BNR-SAFFRON', 'M-BNR-TEAL-WOOD');
    // Banarasi Paan & Sweet Bhandar across Front Street facing D7 Entrance Steps
    addTapriStall('PAAN', 33.8, 25.8, Math.PI, 'M-BNR-SINDOOR', 'M-BNR-SAFFRON');
    // Kashi Silk Saree & Embroidery Shop flanking South Front Block
    addTapriStall('SILK', -14.0, 25.6, Math.PI, 'M-FLOWER-ROSE', 'M-POT-GOLD-TRIM');
    // Mandir Phool-Mala Stall tucked on east plaza wing of Shivalaya Mandir (clear of wall shrine)
    addTapriStall('PHOOL', 25.0, 31.0, -Math.PI / 2, 'M-MARIGOLD', 'M-BNR-SINDOOR');

    // 5) LIVED-IN STREETLIFE (Banaras Cows, Auto-Rickshaws, Loaded Fruit Thela Handcarts, Cycles)
    const addCow = (x, z, rotY) => {
      const c = new THREE.Group();
      c.position.set(x * s, 0, z * s);
      c.rotation.y = rotY;
      this._addBoxMesh(c, 1.65 * s, 1.65 * s, 3.7 * s, 0, 2.05 * s, 0, 'M-POT-CERAMIC-WHITE', { castShadow: true });
      // Zebu shoulder hump, tapering neck/muzzle & curved horns
      this._addBoxMesh(c, 1.15 * s, 0.85 * s, 1.05 * s, 0, 3.1 * s, 0.75 * s, 'M-POT-CERAMIC-WHITE');
      this._addBoxMesh(c, 0.85 * s, 0.95 * s, 1.1 * s, 0, 2.75 * s, 1.85 * s, 'M-POT-CERAMIC-WHITE');
      this._addBoxMesh(c, 0.65 * s, 0.55 * s, 0.75 * s, 0, 2.55 * s, 2.5 * s, 'M-BNR-WALL-ROSE');
      this._addBoxMesh(c, 1.45 * s, 0.18 * s, 0.22 * s, 0, 3.35 * s, 1.85 * s, 'M-BNR-STONE-DARK');
      [[-0.55, -1.35], [0.55, -1.35], [-0.55, 1.35], [0.55, 1.35]].forEach(([lx, lz]) => {
        this._addBoxMesh(c, 0.28 * s, 1.45 * s, 0.28 * s, lx * s, 0.725 * s, lz * s, 'M-POT-CERAMIC-WHITE');
      });
      landmarkGroup.add(c);
      this._addCollider(`BNR-COW-${Math.round(x)}_${Math.round(z)}`, x - 1.4, x + 1.4, z - 1.4, z + 1.4, 0, 3.5, 'cow');
    };
    addCow(-10.5, -14.0, 0.5);
    addCow(22.2, 25.4, -0.7);
    if (!this.isTouchDevice) {
      addCow(-48.0, 24.8, 1.1);
      addCow(53.0, -10.5, 0.2);
    }

    const addAutoRickshaw = (x, z, rotY) => {
      const a = new THREE.Group();
      a.position.set(x * s, 0, z * s);
      a.rotation.y = rotY;
      this._addBoxMesh(a, 3.6 * s, 2.2 * s, 6.2 * s, 0, 1.7 * s, 0, 'M-GYM-RUBBER', { castShadow: true });
      this._addBoxMesh(a, 3.7 * s, 2.1 * s, 5.6 * s, 0, 3.7 * s, -0.1 * s, 'M-MARIGOLD', { castShadow: true });
      this._addBoxMesh(a, 2.8 * s, 1.2 * s, 0.2 * s, 0, 3.3 * s, 2.8 * s, 'M-GLASS-CLEAR');
      [[0, 2.2], [-1.6, -2.0], [1.6, -2.0]].forEach(([wx, wz]) => {
        this._addGeoMesh(a, new THREE.CylinderGeometry(0.75 * s, 0.75 * s, 0.45 * s, 10), wx * s, 0.75 * s, wz * s, 'M-GYM-RUBBER', { rotZ: Math.PI / 2 });
      });
      landmarkGroup.add(a);
      this._addCollider(`BNR-AUTO-${Math.round(x)}`, x - 2.6, x + 2.6, z - 2.6, z + 2.6, 0, 5.0, 'rickshaw');
    };
    addAutoRickshaw(-55.0, 21.8, Math.PI / 2);
    addAutoRickshaw(52.5, 21.8, -Math.PI / 2);

    // Loaded Fruit & Flower Thela Handcarts
    const addThelaCart = (x, z, rotY) => {
      const th = new THREE.Group();
      th.position.set(x * s, 0, z * s);
      th.rotation.y = rotY;
      this._addBoxMesh(th, 5.2 * s, 0.45 * s, 3.2 * s, 0, 2.2 * s, 0, 'M-DOOR-TEAK', { castShadow: true });
      // Vibrant produce mounds (marigolds, tomatoes/apples, greens) instead of flat slab
      this._addGeoMesh(th, new THREE.SphereGeometry(0.95 * s, 8, 6), -1.4 * s, 2.55 * s, 0, 'M-MARIGOLD');
      this._addGeoMesh(th, new THREE.SphereGeometry(0.9 * s, 8, 6), 0, 2.55 * s, 0.1 * s, 'M-FLOWER-ROSE');
      this._addGeoMesh(th, new THREE.SphereGeometry(0.85 * s, 8, 6), 1.4 * s, 2.5 * s, -0.05 * s, 'M-PLANT-LUSH');
      [[-2.0, 1.4], [2.0, 1.4], [-2.0, -1.4], [2.0, -1.4]].forEach(([wx, wz]) => {
        this._addGeoMesh(th, new THREE.CylinderGeometry(1.0 * s, 1.0 * s, 0.22 * s, 10), wx * s, 1.0 * s, wz * s, 'M-ALU-FRAME', { rotX: Math.PI / 2 });
      });
      landmarkGroup.add(th);
      this._addCollider(`BNR-THELA-${Math.round(x)}`, x - 2.5, x + 2.5, z - 2.2, z + 2.2, 0, 3.4, 'cart');
    };
    addThelaCart(-11.5, 1.4, 0.12);
    if (!this.isTouchDevice) {
      addThelaCart(52.5, -18.0, Math.PI / 2);
    }

    const cycleSpots = [[-22.5, -4.0, 0.4], [-1.8, 25.0, 1.5], [27.2, 25.2, -0.9], [46.0, 25.0, 1.2]];
    cycleSpots.forEach(([cx, cz, ry], idx) => {
      if (this.isTouchDevice && idx >= 2) return;
      const cyc = new THREE.Group();
      cyc.position.set(cx * s, 0, cz * s);
      cyc.rotation.y = ry;
      // Thin wheel rims + tubular crossbar + seat + handlebar
      const wheelGeo = new THREE.TorusGeometry(0.82 * s, 0.10 * s, 6, 14);
      this._addGeoMesh(cyc, wheelGeo, -1.35 * s, 0.92 * s, 0, 'M-GYM-RUBBER');
      this._addGeoMesh(cyc, wheelGeo, 1.35 * s, 0.92 * s, 0, 'M-GYM-RUBBER');
      this._addBoxMesh(cyc, 2.5 * s, 0.14 * s, 0.14 * s, 0, 1.75 * s, 0, 'M-ALU-FRAME');
      this._addBoxMesh(cyc, 0.14 * s, 1.4 * s, 0.14 * s, 0.9 * s, 1.65 * s, 0, 'M-ALU-FRAME');
      this._addBoxMesh(cyc, 0.2 * s, 0.14 * s, 1.0 * s, 0.9 * s, 2.35 * s, 0, 'M-GYM-RUBBER');
      this._addBoxMesh(cyc, 0.5 * s, 0.2 * s, 0.35 * s, -0.5 * s, 2.0 * s, 0, 'M-DOOR-TEAK');
      landmarkGroup.add(cyc);
    });

    mergeGroupByMaterial(landmarkGroup);
    this.rootGroup.add(landmarkGroup);
  }

  // ── Layer 4 · Single-Draw Tangled Overhead Cables (Hero House Exclusion) ───
  _buildOverheadWiresAndLanterns(s, rng) {
    // Keep Hero House airspace (X = -3..53s, Z = -26..3s) 100% clear of overhead wires!
    const crossesHeroPlot = (ax, az, bx, bz) => {
      const hx1 = -3.0 * s, hx2 = 53.0 * s, hz1 = -26.5 * s, hz2 = 3.2 * s;
      for (let t = 0; t <= 1.0; t += 0.25) {
        const px = THREE.MathUtils.lerp(ax, bx, t);
        const pz = THREE.MathUtils.lerp(az, bz, t);
        if (px >= hx1 && px <= hx2 && pz >= hz1 && pz <= hz2) return true;
      }
      return false;
    };

    const positions = [];
    const anchors = this._wireAnchors;
    const strandCount = this.isTouchDevice ? 1 : 2;

    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      let pairs = 0;
      for (let j = i + 1; j < anchors.length && pairs < 2; j++) {
        const b = anchors[j];
        const dist = a.distanceTo(b);
        if (dist < 14 * s || dist > 46 * s) continue;
        if (crossesHeroPlot(a.x, a.z, b.x, b.z)) continue;
        pairs++;

        for (let st = 0; st < strandCount; st++) {
          const drop = (1.5 + rng() * 2.1 + st * 0.65) * s;
          const offX = (st - 0.5) * 0.42 * s;
          const segs = 6;
          for (let k = 0; k < segs; k++) {
            const t0 = k / segs;
            const t1 = (k + 1) / segs;
            const sag0 = 4 * t0 * (1 - t0) * drop;
            const sag1 = 4 * t1 * (1 - t1) * drop;
            positions.push(
              THREE.MathUtils.lerp(a.x, b.x, t0) + offX,
              THREE.MathUtils.lerp(a.y, b.y, t0) - sag0,
              THREE.MathUtils.lerp(a.z, b.z, t0),
              THREE.MathUtils.lerp(a.x, b.x, t1) + offX,
              THREE.MathUtils.lerp(a.y, b.y, t1) - sag1,
              THREE.MathUtils.lerp(a.z, b.z, t1)
            );
          }
        }
      }
    }

    if (positions.length > 0) {
      const wireGeo = new THREE.BufferGeometry();
      wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      const wireMat = new THREE.LineBasicMaterial({ color: 0x1e2530 });
      const lines = new THREE.LineSegments(wireGeo, wireMat);
      lines.name = 'Banaras_Overhead_Cables_Batched';
      this.rootGroup.add(lines);
    }
  }

  // ── Layer 5 · Far East Ganga Ghats Horizon, River Boats & Distant Skyline ─────
  _buildGangaGhatsHorizon(s) {
    const ghatGroup = new THREE.Group();
    ghatGroup.name = 'Banaras_Ganga_Ghats_Horizon';

    // 1. Stepped Chunar Sandstone Ghats & Bathing Platforms (+Z = 220..260)
    const steps = [
      { z1: 220, z2: 230, yTop: 0.0, h: 2.2 },
      { z1: 230, z2: 240, yTop: -1.4, h: 2.0 },
      { z1: 240, z2: 250, yTop: -2.8, h: 2.0 },
      { z1: 250, z2: 260, yTop: -4.1, h: 1.8 }
    ];
    steps.forEach((st, idx) => {
      const d = (st.z2 - st.z1) * s;
      const cz = ((st.z1 + st.z2) * 0.5) * s;
      this._addBoxMesh(
        ghatGroup,
        520 * s,
        st.h * s,
        d,
        0,
        st.yTop * s - st.h * 0.5 * s,
        cz,
        idx % 2 === 0 ? 'M-BNR-STONE' : 'M-BNR-STONE-WARM',
        { castShadow: false, receiveShadow: true, tileFt: 14 * s }
      );
    });

    // Raised Ghat Parapet Curb & Ritual Aarti Deck Pedestals visible cleanly from Ghat Road
    this._addBoxMesh(ghatGroup, 140 * s, 1.3 * s, 1.2 * s, -90 * s, 0.65 * s, 220.6 * s, 'M-BNR-STONE-WARM');
    this._addBoxMesh(ghatGroup, 140 * s, 1.3 * s, 1.2 * s, 90 * s, 0.65 * s, 220.6 * s, 'M-BNR-STONE-WARM');

    // 2. Waterfront Octagonal Chhatri Pavilions, Ceremonial Umbrellas & Ghat Temple Shikharas
    const chhatriXs = [-145, -75, -18, 18, 52, 118];
    chhatriXs.forEach((cx, i) => {
      const wx = cx * s;
      const wz = 225 * s;
      this._addBoxMesh(ghatGroup, 10 * s, 3.0 * s, 10 * s, wx, 1.5 * s, wz, 'M-BNR-STONE-DARK');
      [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]].forEach(([ox, oz]) => {
        this._addBoxMesh(ghatGroup, 1.0 * s, 9.0 * s, 1.0 * s, wx + ox * s, 7.5 * s, wz + oz * s, 'M-BNR-STONE');
      });
      this._addGeoMesh(ghatGroup, new THREE.SphereGeometry(5.2 * s, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), wx, 12.0 * s, wz, i % 2 === 0 ? 'M-BNR-STONE-WARM' : 'M-BNR-SAFFRON');
      // Towering riverbank temple shikhara on alternating ghat kiosks
      if (i % 2 === 1) {
        this._addGeoMesh(ghatGroup, new THREE.ConeGeometry(4.5 * s, 24.0 * s, 6), wx + 12 * s, 14.0 * s, wz - 2 * s, 'M-BNR-STONE-WARM');
        this._addGeoMesh(ghatGroup, new THREE.ConeGeometry(1.1 * s, 2.8 * s, 8), wx + 12 * s, 26.8 * s, wz - 2 * s, 'M-POT-GOLD-TRIM');
      }
      // Reed Ghat Chatta Umbrellas grounded cleanly on the upper Chunar ghat terrace
      this._addGeoMesh(ghatGroup, new THREE.CylinderGeometry(0.18 * s, 0.22 * s, 7.5 * s, 6), wx + 7.2 * s, 3.7 * s, wz + 3.0 * s, 'M-WOOD-DARK');
      this._addGeoMesh(ghatGroup, new THREE.ConeGeometry(3.8 * s, 1.8 * s, 10), wx + 7.2 * s, 7.6 * s, wz + 3.0 * s, 'M-MARIGOLD');
    });

    // 3. Sacred River Ganga Shimmering Plane (+Z = 254..540s) + Opposite Eastern Sandbar Bank (Reti)
    const gangaGeo = new THREE.PlaneGeometry(760 * s, 300 * s);
    const ganga = new THREE.Mesh(gangaGeo, this._mat('M-BNR-GANGA'));
    ganga.rotation.x = -Math.PI / 2;
    ganga.position.set(0, -4.3 * s, 402 * s);
    ganga.receiveShadow = false;
    ghatGroup.add(ganga);
    this._addBoxMesh(ghatGroup, 760 * s, 2.2 * s, 85 * s, 0, -3.5 * s, 515 * s, 'M-BNR-WALL-CREAM', { tileFt: 28 * s });

    // 4. Wooden Bajra & Dinghi Riverboats with curved bow tips & festive canopies
    const boatSpots = [[-65, 268, 0.22], [-18, 274, -0.14], [10, 264, 0.08], [38, 282, -0.22], [85, 272, 0.08]];
    boatSpots.forEach(([bx, bz, ry], idx) => {
      const b = new THREE.Group();
      b.position.set(bx * s, -4.0 * s, bz * s);
      b.rotation.y = ry;
      this._addBoxMesh(b, 13.0 * s, 1.7 * s, 4.0 * s, 0, 0.85 * s, 0, 'M-WOOD-DARK');
      // Bow & stern curved taper cones
      this._addGeoMesh(b, new THREE.ConeGeometry(2.1 * s, 4.4 * s, 6), -8.2 * s, 1.1 * s, 0, 'M-DOOR-TEAK', { rotZ: Math.PI / 2 });
      this._addGeoMesh(b, new THREE.ConeGeometry(2.0 * s, 4.0 * s, 6), 8.0 * s, 1.1 * s, 0, 'M-DOOR-TEAK', { rotZ: -Math.PI / 2 });
      // Roof cabin / Bajra saffron or rose awning
      this._addBoxMesh(b, 7.2 * s, 2.8 * s, 3.4 * s, 0, 3.0 * s, 0, idx % 2 === 0 ? 'M-BNR-SAFFRON' : 'M-BNR-WALL-CREAM');
      this._addBoxMesh(b, 7.8 * s, 0.35 * s, 3.9 * s, 0, 4.5 * s, 0, idx % 2 === 0 ? 'M-BNR-SINDOOR' : 'M-BNR-SAFFRON');
      ghatGroup.add(b);
    });

    mergeGroupByMaterial(ghatGroup);
    this.rootGroup.add(ghatGroup);
  }

  // ── Layer 6 · Flush All Repetitive Architectural & Lantern Instances ──────────
  _flushInstancedDetails(s) {
    const instGroup = new THREE.Group();
    instGroup.name = 'Banaras_Instanced_Details';
    const dummy = new THREE.Object3D();

    const buildPool = (entries, geo, matKey, { colors = null, baseRotX = 0, castShadow = false } = {}) => {
      if (!entries || entries.length === 0) return;
      const mat = this._mat(matKey);
      const im = new THREE.InstancedMesh(geo, mat, entries.length);
      im.castShadow = castShadow;
      im.receiveShadow = true;
      const tmpColor = new THREE.Color();

      for (let i = 0; i < entries.length; i++) {
        const it = entries[i];
        dummy.position.set(it.wx, it.wy, it.wz);
        dummy.rotation.set(baseRotX, it.rotY || 0, 0);
        dummy.scale.set(it.sx || 1, it.sy || 1, it.sz || 1);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        if (colors && colors[i] !== undefined) {
          im.setColorAt(i, tmpColor.setHex(colors[i]));
        }
      }
      im.instanceMatrix.needsUpdate = true;
      if (colors && im.instanceColor) im.instanceColor.needsUpdate = true;
      instGroup.add(im);
    };

    const { brackets, jharokhaHoods, jharokhaJaali, windowFrames, litPanes, waterTanks, tankColors } = this._instanceBuckets;

    buildPool(brackets, createWorldBoxGeo(0.55 * s, 1.35 * s, 1.25 * s, 3 * s), 'M-BNR-STONE-WARM');
    buildPool(jharokhaJaali, createWorldBoxGeo(4.2 * s, 3.6 * s, 1.5 * s, 4 * s), 'M-BNR-TIMBER');
    buildPool(
      jharokhaHoods.map(j => ({ ...j, wy: j.wy + 2.15 * s, sx: (j.sx || 1) * 1.12 })),
      createWorldBoxGeo(4.6 * s, 0.75 * s, 1.9 * s, 4 * s),
      'M-BNR-STONE'
    );
    buildPool(windowFrames, createWorldBoxGeo(3.2 * s, 4.0 * s, 0.32 * s, 4 * s), 'M-BNR-TEAL-WOOD');
    buildPool(
      litPanes.map(w => ({ ...w, wy: w.wy })),
      createWorldBoxGeo(2.3 * s, 3.1 * s, 0.42 * s, 3 * s),
      'M-BNR-WIN-LIT'
    );
    buildPool(
      waterTanks,
      new THREE.CylinderGeometry(1.45 * s, 1.45 * s, 3.6 * s, 10),
      'M-BNR-WALL-INST',
      { colors: tankColors }
    );

    // Wall-mounted Cast-Iron Heritage Lantern Arms + Glowing Dusk Bulbs
    if (this._lampMounts.length > 0) {
      buildPool(this._lampMounts, createWorldBoxGeo(0.28 * s, 0.35 * s, 1.4 * s, 2 * s), 'M-GYM-RUBBER');
      buildPool(
        this._lampMounts.map(l => ({
          ...l,
          wx: l.wx + Math.sin(l.rotY) * 0.55 * s,
          wy: l.wy - 0.38 * s,
          wz: l.wz + Math.cos(l.rotY) * 0.55 * s
        })),
        new THREE.SphereGeometry(0.32 * s, 7, 6),
        'M-BNR-DIYA-GLOW'
      );
    }

    this.rootGroup.add(instGroup);
  }
}
