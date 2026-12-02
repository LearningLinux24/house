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
 * BanarasNeighborhood — Authentic Varanasi Pakka Mahal Gullies, 4-Side Enclosure & Ganga Ghats
 *
 * Key architecture & smoothness properties:
 *  - Zero concrete/asphalt roads: continuous Chunar stone flagstone gully flooring everywhere
 *  - Authentic varying street widths: tight ~11.5–13.5ft 1-car Mohalla lanes & 5.5–8ft foot-only galis
 *  - Complete 4-side enclosure: dense multi-story houses on W/N/S + stepped Ganga Ghats & River on E
 *  - Strict river water collision barrier preventing walking or driving onto water
 *  - Batched quadrant chunks + InstancedMesh pools + single LineSegments cables + zero added PointLights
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
    return wx >= -46 * s && wx <= 72 * s && wz >= -58 * s && wz <= 46 * s;
  }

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

    const winLitMat = this._mat('M-BNR-WIN-LIT');
    const diyaGlowMat = this._mat('M-BNR-DIYA-GLOW');
    if (winLitMat) this._emissiveMaterials.push({ mat: winLitMat, base: 0.16, peak: 1.35 });
    if (diyaGlowMat) this._emissiveMaterials.push({ mat: diyaGlowMat, base: 0.55, peak: 1.95 });

    // 1. Continuous Flagstone Gully Flooring & Stone Nalis + Narrow Gully Bollards
    this._buildContinuousGaliFloorAndBollards(s);

    // 2. Heritage Havelis, Irregular Stone/Lime Lanes (1-car lanes & foot-only galis) & Full 4-Side Enclosure
    this._buildHeritageHavelisAndPerimeter(s, rng);

    // 3. Sacred Landmarks (Shivalaya Mandir, Peepal Chowk, Shrines), Shops & Streetlife
    this._buildSacredLandmarksAndStreetlife(s, rng);

    // 4. Tangled Overhead Catenary Cables (1 LineSegments)
    this._buildOverheadWires(s, rng);

    // 5. Stepped Chunar Ganga Ghats, Boats, Water Barrier & Opposite Shore Reti
    this._buildGangaGhatsAndWaterBarrier(s);

    // 6. Flush All Instanced Facade & Lantern Details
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

  // ── Layer 1 · Continuous Chunar Flagstone Gully Flooring & Narrow-Alley Bollards ─
  _buildContinuousGaliFloorAndBollards(s) {
    const floorGroup = new THREE.Group();
    floorGroup.name = 'Banaras_Continuous_Gali_Flooring';

    const addStonePlane = (x1, x2, z1, z2, yTop = 0.009, matKey = 'M-BNR-PAVER', tileFt = 6 * s) => {
      const w = (x2 - x1) * s;
      const d = (z2 - z1) * s;
      const h = 0.08 * s;
      this._addBoxMesh(
        floorGroup,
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

    // Full unbroken Chunar sandstone flagstone substrate spanning the ENTIRE urban ground
    // Split around the Hero Plot (-0.75..50.0, Z=-24..0.75); threshold aprons sit above at +0.012..0.014s
    addStonePlane(-290.0, 290.0, -210.0, -24.0, 0.008); // All West/Rear (-Z)
    addStonePlane(-290.0, -14.0, -24.0, 0.75, 0.008);  // West Chowk & South Enclosure (-X)
    addStonePlane(-14.0, -0.75, -24.0, -7.56, 0.008);  // Outside West garden wall
    addStonePlane(50.0, 290.0, -24.0, 0.75, 0.008);    // East Lane & North Enclosure (+X)
    addStonePlane(-290.0, 290.0, 0.75, 172.0, 0.008);  // Front Mohalla Gali + Cross-Galis + Ghat Esplanade (+Z)

    // Raised Temple Chowk Apron directly across from D7 & G2 (X = 6..24, Z = 16.5..34)
    addStonePlane(6.0, 24.0, 16.5, 34.0, 0.024, 'M-BNR-STONE', 5 * s);

    // Subtle recessed-edge Chunar stone drainage strips (nalis) framing main feeder gullies
    const addDrainEdge = (x1, x2, zPos) => {
      this._addBoxMesh(
        floorGroup,
        (x2 - x1) * s,
        0.16 * s,
        0.65 * s,
        ((x1 + x2) * 0.5) * s,
        0.08 * s,
        zPos * s,
        'M-BNR-STONE-DARK',
        { receiveShadow: true, tileFt: 5 * s }
      );
    };
    addDrainEdge(-84.0, -14.5, 3.15);
    addDrainEdge(-84.0, 62.0, 15.6);

    // Carved Sandstone Bollard Pairs blocking pedestrian-only 5.5–7.5ft narrow galis from the SUV
    const bollardCoords = [
      // Protect West G1 pedestrian plaza & narrow west gali from front 1-car Mohalla gully
      [-21.5, 3.4], [-14.0, 3.4], [-8.0, 3.4],
      // Guard Rear 7.5ft window gali entry off East Gali
      [51.4, -24.6], [51.4, -30.5],
      // Guard Narrow Pedestrian Gali #1 (-60..-52)
      [-59.2, 16.0], [-52.8, 16.0],
      // Guard Narrow Pedestrian Gali #2 (-30..-23)
      [-29.2, 16.0], [-23.8, 16.0],
      // Guard Narrow Pedestrian Gali #3 (-2..+5.5 beside Mandir)
      [-1.5, 16.0], [4.5, 16.0],
      // Guard Narrow Pedestrian Gali #4 (+33..+38.5 opposite Garage Wing)
      [33.8, 16.6], [37.8, 16.6],
      // Guard Ghat Esplanade car parapet bollards (prevent driving down pedestrian ghat steps)
      [-76, 170.0], [-64, 170.0], [-52, 170.0], [-40, 170.0], [-28, 170.0],
      [-16, 170.0], [-4, 170.0], [8, 170.0], [20, 170.0], [32, 170.0], [44, 170.0], [56, 170.0]
    ];

    bollardCoords.forEach(([bx, bz], idx) => {
      const w = 0.85 * s;
      const h = 2.9 * s;
      const d = 0.85 * s;
      const shadow = this._inShadowZone(bx * s, bz * s);
      this._addBoxMesh(floorGroup, w, h, d, bx * s, h * 0.5, bz * s, 'M-BNR-STONE-WARM', {
        castShadow: shadow,
        receiveShadow: true,
        tileFt: 3 * s
      });
      this._addBoxMesh(floorGroup, 1.05 * s, 0.36 * s, 1.05 * s, bx * s, h + 0.18 * s, bz * s, 'M-BNR-SINDOOR', {
        castShadow: shadow,
        receiveShadow: true,
        tileFt: 2 * s
      });
      this._addCollider(`BNR-BOLLARD-${idx}`, bx - 0.55, bx + 0.55, bz - 0.55, bz + 0.55, 0, 3.4, 'bollard');
    });

    mergeGroupByMaterial(floorGroup);
    this.rootGroup.add(floorGroup);
  }

  // ── Layer 2 · Tight Mohalla Stone Lanes + Pedestrian Galis + 4-Side Horizon Enclosure ─
  _buildHeritageHavelisAndPerimeter(s, rng) {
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
      enclosureWS: new THREE.Group(),
      enclosureNE: new THREE.Group()
    };
    Object.entries(chunks).forEach(([k, grp]) => { grp.name = `Banaras_Chunk_${k}`; });

    const pushBracket = (wx, wy, wz, rotY) => this._instanceBuckets.brackets.push({ wx, wy, wz, rotY });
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
        chabutraDepth = 1.1,
        addJharokha = true,
        addMumty = rng() > 0.35,
        addTank = rng() > 0.28,
        noShadow = false,
        skipDetails = false,
        skipCollider = false
      } = spec;

      const wFt = x2 - x1;
      const dFt = z2 - z1;
      const cxFt = (x1 + x2) * 0.5;
      const czFt = (z1 + z2) * 0.5;
      const castShadow = !noShadow && this._inShadowZone(cxFt * s, czFt * s);

      const storyH = 9.5 + rng() * 1.4;
      const gfH = storyH + 1.1;
      const upperStories = Math.max(1, stories - 1);
      const totalH = gfH + upperStories * storyH;
      const skew = skipDetails ? 0 : (rng() - 0.5) * 0.036;

      const bGrp = new THREE.Group();
      bGrp.position.set(cxFt * s, 0, czFt * s);
      bGrp.rotation.y = skew;

      // 1) Protruding Sandstone Plinth (0..1.8 ft) cleanly separated from GF wall
      const plinthH = 1.8 * s;
      const plinthOut = skipDetails ? 0 : 0.22 * s;
      this._addBoxMesh(
        bGrp,
        wFt * s + plinthOut,
        plinthH,
        dFt * s + plinthOut,
        0,
        plinthH * 0.5,
        0,
        'M-BNR-STONE-DARK',
        { castShadow, receiveShadow: true, tileFt: 8 * s }
      );

      // 2) Ground Floor Body
      const gfBodyH = gfH * s - plinthH;
      this._addBoxMesh(bGrp, wFt * s, gfBodyH, dFt * s, 0, plinthH + gfBodyH * 0.5, 0, wallMatKey, {
        castShadow,
        receiveShadow: true,
        tileFt: 10 * s
      });

      // 3) Upper Cantilevered Floors (+0.8ft along street-facing facade for detailed lots)
      const overhangX = skipDetails ? 0 : ((facing === '+X') ? 0.8 : (facing === '-X' ? -0.8 : 0));
      const overhangZ = skipDetails ? 0 : ((facing === '+Z') ? 0.8 : (facing === '-Z' ? -0.8 : 0));
      const upperW = (wFt + Math.abs(overhangX)) * s;
      const upperD = (dFt + Math.abs(overhangZ)) * s;
      const upperH = upperStories * storyH * s;
      const upperBaseY = gfH * s;
      const upperOffX = (overhangX * 0.5) * s;
      const upperOffZ = (overhangZ * 0.5) * s;

      this._addBoxMesh(bGrp, upperW, upperH, upperD, upperOffX, upperBaseY + upperH * 0.5, upperOffZ, wallMatKey, {
        castShadow,
        receiveShadow: true,
        tileFt: 10 * s
      });

      if (!skipDetails) {
        for (let st = 1; st <= upperStories; st++) {
          const cy = (gfH + (st - 1) * storyH) * s;
          this._addBoxMesh(bGrp, upperW + 0.42 * s, 0.42 * s, upperD + 0.42 * s, upperOffX, cy, upperOffZ, 'M-BNR-STONE', {
            castShadow: false,
            receiveShadow: true,
            tileFt: 6 * s
          });
        }
      }

      // 4) Rooftop Masonry Parapet + Mumty + Tank
      const parapetH = 2.8 * s;
      const roofY = totalH * s;
      const pThick = 0.65 * s;
      if (!skipDetails) {
        this._addBoxMesh(bGrp, upperW, parapetH, pThick, upperOffX, roofY + parapetH * 0.5, upperOffZ - upperD * 0.5 + pThick * 0.5, 'M-BNR-STONE', { castShadow });
        this._addBoxMesh(bGrp, upperW, parapetH, pThick, upperOffX, roofY + parapetH * 0.5, upperOffZ + upperD * 0.5 - pThick * 0.5, 'M-BNR-STONE', { castShadow });
        this._addBoxMesh(bGrp, pThick, parapetH, upperD - pThick * 2, upperOffX - upperW * 0.5 + pThick * 0.5, roofY + parapetH * 0.5, upperOffZ, 'M-BNR-STONE', { castShadow });
        this._addBoxMesh(bGrp, pThick, parapetH, upperD - pThick * 2, upperOffX + upperW * 0.5 - pThick * 0.5, roofY + parapetH * 0.5, upperOffZ, 'M-BNR-STONE', { castShadow });
      } else {
        // Light parapet rim on distant perimeter horizon houses
        this._addBoxMesh(bGrp, upperW + 0.2 * s, parapetH * 0.8, upperD + 0.2 * s, upperOffX, roofY + parapetH * 0.4, upperOffZ, 'M-BNR-STONE', { castShadow: false });
      }

      if (!skipDetails && addMumty && wFt >= 10 && dFt >= 10) {
        const mw = Math.min(6.2, wFt * 0.40) * s;
        const md = Math.min(6.2, dFt * 0.40) * s;
        const mh = 7.0 * s;
        this._addBoxMesh(bGrp, mw, mh, md, upperOffX - upperW * 0.2, roofY + mh * 0.5, upperOffZ - upperD * 0.15, wallMatKey, {
          castShadow: false,
          receiveShadow: true
        });
      }

      bGrp.updateMatrixWorld(true);
      const localToWorld = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyMatrix4(bGrp.matrixWorld);

      if (!skipDetails && addTank) {
        const tw = localToWorld(upperOffX + upperW * 0.2, roofY + 2.1 * s, upperOffZ + upperD * 0.15);
        this._instanceBuckets.waterTanks.push({ wx: tw.x, wy: tw.y, wz: tw.z, rotY: skew });
        const tankPalette = [0x1c2833, 0x1e6091, 0xd4a017];
        this._instanceBuckets.tankColors.push(tankPalette[Math.floor(rng() * tankPalette.length)]);
      }

      // 5) Detailed Facade Elements along Facing Side
      if (!skipDetails) {
        let fYaw = 0;
        let fNormalX = 0;
        let fNormalZ = 1;
        let spanLen = wFt;
        let halfDepth = dFt * 0.5;
        if (facing === '-Z') { fYaw = Math.PI; fNormalZ = -1; }
        else if (facing === '+X') { fYaw = Math.PI / 2; fNormalX = 1; fNormalZ = 0; spanLen = dFt; halfDepth = wFt * 0.5; }
        else if (facing === '-X') { fYaw = -Math.PI / 2; fNormalX = -1; fNormalZ = 0; spanLen = dFt; halfDepth = wFt * 0.5; }
        const worldYaw = fYaw + skew;

        const isSideX = facing === '+X' || facing === '-X';
        const doorSideSign = spanLen >= 11 ? (rng() > 0.5 ? -1 : 1) : 0;
        const doorW = 3.5 * s;
        const doorH = 7.0 * s;
        const doorShift = doorSideSign * Math.min(spanLen * 0.24, 3.4) * s;
        const doorDist = (halfDepth + 0.15) * s;
        const doorX = fNormalX * doorDist + (fNormalZ !== 0 ? doorShift : 0);
        const doorZ = fNormalZ * doorDist + (fNormalX !== 0 ? doorShift : 0);

        this._addBoxMesh(
          bGrp,
          isSideX ? 0.26 * s : doorW,
          doorH,
          isSideX ? doorW : 0.26 * s,
          doorX,
          plinthH + doorH * 0.5,
          doorZ,
          woodMatKey,
          { castShadow: false, receiveShadow: true, tileFt: 5 * s }
        );
        this._addBoxMesh(
          bGrp,
          isSideX ? 0.5 * s : doorW + 0.85 * s,
          0.5 * s,
          isSideX ? doorW + 0.85 * s : 0.5 * s,
          doorX + fNormalX * 0.1 * s,
          plinthH + doorH + 0.25 * s,
          doorZ + fNormalZ * 0.1 * s,
          'M-BNR-STONE',
          { castShadow: false, receiveShadow: true, tileFt: 4 * s }
        );

        if (chabutraDepth > 0 && spanLen >= 11) {
          const chLen = Math.min(spanLen * 0.38, 5.8) * s;
          const chOffT = -doorSideSign * Math.max(chLen * 0.5 + 1.0 * s, spanLen * 0.20 * s);
          const chDist = (halfDepth + chabutraDepth * 0.5 + 0.11) * s;
          this._addBoxMesh(
            bGrp,
            isSideX ? chabutraDepth * s : chLen,
            1.1 * s,
            isSideX ? chLen : chabutraDepth * s,
            fNormalX * chDist + (fNormalZ !== 0 ? chOffT : 0),
            0.55 * s,
            fNormalZ * chDist + (fNormalX !== 0 ? chOffT : 0),
            'M-BNR-STONE-WARM',
            { castShadow: false, receiveShadow: true, tileFt: 4 * s }
          );
        }

        const brCount = Math.max(2, Math.floor(spanLen / 5.5));
        for (let bi = 0; bi < brCount; bi++) {
          const tOff = ((bi + 0.5) / brCount - 0.5) * (spanLen * 0.78) * s;
          const dist = (halfDepth + 0.42) * s;
          const lx = fNormalX * dist + (fNormalZ !== 0 ? tOff : 0);
          const lz = fNormalZ * dist + (fNormalX !== 0 ? tOff : 0);
          const wp = localToWorld(lx, (gfH - 0.5) * s, lz);
          pushBracket(wp.x, wp.y, wp.z, worldYaw);
        }

        if (!noShadow) {
          const topWire = localToWorld(
            fNormalX * (halfDepth + 0.7) * s,
            (gfH + upperStories * storyH * 0.75) * s,
            fNormalZ * (halfDepth + 0.7) * s
          );
          this._wireAnchors.push(topWire);

          if (rng() > 0.38) {
            const lampPos = localToWorld(
              fNormalX * (halfDepth + 1.05) * s,
              (gfH - 0.4) * s,
              fNormalZ * (halfDepth + 1.05) * s
            );
            this._lampMounts.push({ wx: lampPos.x, wy: lampPos.y, wz: lampPos.z, rotY: worldYaw });
          }
        }

        for (let st = 1; st <= upperStories; st++) {
          const winY = (gfH + (st - 1) * storyH + 4.7) * s;
          const cantFaceDist = (halfDepth + 0.82) * s;
          if (addJharokha && st === 1 && spanLen >= 10) {
            const jx = fNormalX * (cantFaceDist + 0.68 * s);
            const jz = fNormalZ * (cantFaceDist + 0.68 * s);
            const jp = localToWorld(jx, winY + 0.2 * s, jz);
            pushJharokha(jp.x, jp.y, jp.z, worldYaw, Math.min(1.18, spanLen / 14));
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
      }

      if (!skipCollider) {
        this._addCollider(
          `BNR-BLD-${id}`,
          x1 - (facing === '-X' ? 0.14 : 0.08),
          x2 + (facing === '+X' ? 0.14 : 0.08),
          z1 - (facing === '-Z' ? 0.14 : 0.08),
          z2 + (facing === '+Z' ? 0.14 : 0.08),
          0,
          totalH + 3.0,
          'haveli'
        );
      }

      chunkGrp.add(bGrp);
    };

    // ── INNER MOHALLA FABRIC: Tight 1-Car Lanes (~12-13ft) & Narrow Foot-Only Galis (5.5-7.5ft) ──

    // Pocket 1: West Pakka Mahal (X = -83..-23, Z = -44..+2.4, Rear Car Lane at Z = -58..-45.5, West Car Lane X = -97..-84)
    const westSpecs = [
      { id: 'W1', x1: -47, x2: -24, z1: -2.6, z2: 2.4, stories: 2, facing: '-Z', chabutraDepth: 0.5 },
      { id: 'W2', x1: -83, x2: -54, z1: -2.6, z2: 2.4, stories: 3, facing: '-Z', chabutraDepth: 0.5 },
      { id: 'W3', x1: -47, x2: -24, z1: -31, z2: -10.5, stories: 3, facing: '+Z' },
      { id: 'W4', x1: -83, x2: -54, z1: -31, z2: -10.5, stories: 4, facing: '+Z' },
      { id: 'W5', x1: -47, x2: -24, z1: -45.2, z2: -33.5, stories: 3, facing: '-Z', chabutraDepth: 0.7 },
      { id: 'W6', x1: -83, x2: -54, z1: -45.2, z2: -33.5, stories: 3, facing: '-Z', chabutraDepth: 0.7 }
    ];
    westSpecs.forEach(sp => addHaveli(chunks.west, sp));

    // Arched Chunar Stone Mohalla Phatak spanning West Pedestrian Gali Entry at X = -23.5
    const addArchPhatak = (chunkGrp, wx, z1, z2) => {
      const midZ = (z1 + z2) * 0.5;
      const gW = z2 - z1;
      const sh = this._inShadowZone(wx * s, midZ * s);
      this._addBoxMesh(chunkGrp, 2.2 * s, 14.5 * s, 2.0 * s, wx * s, 7.25 * s, (z1 + 0.8) * s, 'M-BNR-STONE', { castShadow: sh });
      this._addBoxMesh(chunkGrp, 2.2 * s, 14.5 * s, 2.0 * s, wx * s, 7.25 * s, (z2 - 0.8) * s, 'M-BNR-STONE', { castShadow: sh });
      this._addBoxMesh(chunkGrp, 2.6 * s, 3.8 * s, (gW + 1.0) * s, wx * s, 14.8 * s, midZ * s, 'M-BNR-STONE-WARM', { castShadow: sh });
      this._addBoxMesh(chunkGrp, 3.2 * s, 0.9 * s, (gW + 1.6) * s, wx * s, 17.0 * s, midZ * s, 'M-BNR-SINDOOR', { castShadow: sh });
      this._addCollider('BNR-PHATAK-N', wx - 1.1, wx + 1.1, z1 - 0.2, z1 + 1.8, 0, 17.0, 'arch_pier');
      this._addCollider('BNR-PHATAK-S', wx - 1.1, wx + 1.1, z2 - 1.8, z2 + 0.2, 0, 17.0, 'arch_pier');
    };
    addArchPhatak(chunks.west, -23.5, -11.2, -2.2);

    // Overhead Chhatta Bridge Room #1 spanning West Pedestrian Gali
    this._addBoxMesh(chunks.west, 8.5 * s, 9.5 * s, 8.8 * s, -36.5 * s, 17.5 * s, -6.5 * s, 'M-BNR-WALL-OCHRE', {
      castShadow: true,
      receiveShadow: true,
      tileFt: 8 * s
    });

    // Pocket 2: Rear Heritage Row Behind Hero House (7.5ft window court -31.5..-24.0; Rear 1-car stone lane -58.5..-46.0)
    const rearSpecs = [
      { id: 'R1', x1: -14, x2: 15, z1: -45.5, z2: -31.8, stories: 3, facing: '+Z', chabutraDepth: 0.7 },
      { id: 'R2', x1: 21, x2: 40, z1: -45.5, z2: -31.8, stories: 4, facing: '+Z', chabutraDepth: 0.7 },
      { id: 'R3', x1: 45, x2: 49.5, z1: -45.5, z2: -31.8, stories: 3, facing: '+Z', chabutraDepth: 0.6 }
    ];
    rearSpecs.forEach(sp => addHaveli(chunks.rear, sp));

    // Pocket 3: North Side across 12ft East Gali (Hero X=50..East Lane 50..62 -> Buildings start X = 62.5!)
    const eastSpecs = [
      { id: 'E1', x1: 62.5, x2: 86, z1: -45, z2: -18, stories: 3, facing: '-X' },
      { id: 'E2', x1: 62.5, x2: 86, z1: -11, z2: 14, stories: 3, facing: '-X' },
      { id: 'E3', x1: 62.5, x2: 86, z1: 22, z2: 76, stories: 4, facing: '-X', noShadow: true },
      { id: 'E4', x1: 62.5, x2: 86, z1: 92, z2: 170, stories: 3, facing: '-X', noShadow: true }
    ];
    eastSpecs.forEach(sp => addHaveli(chunks.east, sp));

    // Pocket 4: Across-Street Pakka Mahal (Z = +16.2..+77s & Z = +92..+154s)
    // Leaves crisp 12-13.5ft 1-car Front Gali (Z=3..16), 13ft Mid Cross-Gali (Z=77.5..91), 15ft Ghat Esplanade (Z=154.5..170)
    // Branched inside by tight 5.5-7ft pedestrian-only alleys!
    const acrossWSpecs = [
      { id: 'F1', x1: -83, x2: -60, z1: 16.5, z2: 50, stories: 3, facing: '-Z' },
      { id: 'F2', x1: -52, x2: -30, z1: 16.5, z2: 50, stories: 4, facing: '-Z' },
      { id: 'F3', x1: -22.5, x2: -3, z1: 16.5, z2: 50, stories: 3, facing: '-Z' },
      // Deeper row across middle cross-gali (Z = 57..77)
      { id: 'F4', x1: -83, x2: -54, z1: 57, z2: 77, stories: 3, facing: '+Z' },
      { id: 'F5', x1: -46, x2: -14, z1: 57, z2: 77, stories: 4, facing: '+Z' },
      { id: 'F6', x1: -7, x2: 4, z1: 57, z2: 77, stories: 3, facing: '+Z' },
      // East of Middle Gali to Ghat Esplanade (Z = 91.5..154)
      { id: 'F7', x1: -83, x2: -52, z1: 91.5, z2: 154, stories: 3, facing: '-Z', noShadow: true },
      { id: 'F8', x1: -44, x2: -10, z1: 91.5, z2: 154, stories: 2, facing: '-Z', noShadow: true }
    ];
    acrossWSpecs.forEach(sp => addHaveli(chunks.acrossW, sp));

    const acrossESpecs = [
      // X = +6..+24, Z = +16.5..+34 hosts Corner Shivalaya Mandir! House F9 starts cleanly behind Mandir at Z = +35!
      { id: 'F9', x1: 6, x2: 24, z1: 35, z2: 51, stories: 2, facing: '-Z', chabutraDepth: 0.4 },
      { id: 'F10', x1: 25, x2: 33.0, z1: 16.8, z2: 50, stories: 3, facing: '-Z', chabutraDepth: 0.4 },
      { id: 'F11', x1: 38.5, x2: 49.5, z1: 18.0, z2: 50, stories: 3, facing: '-Z', chabutraDepth: 0.4 },
      { id: 'F12', x1: 11, x2: 49.5, z1: 57, z2: 77, stories: 2, facing: '+Z' },
      { id: 'F13', x1: -2, x2: 25, z1: 91.5, z2: 154, stories: 2, facing: '+Z', noShadow: true },
      { id: 'F14', x1: 32, x2: 49.5, z1: 91.5, z2: 154, stories: 2, facing: '+Z', noShadow: true }
    ];
    acrossESpecs.forEach(sp => addHaveli(chunks.acrossE, sp));

    // Overhead Chhatta Bridge Room #2 spanning Across-Street Pedestrian Cross-Gali
    this._addBoxMesh(chunks.acrossE, 9.0 * s, 9.5 * s, 8.2 * s, 30.0 * s, 17.5 * s, 53.5 * s, 'M-BNR-WALL-GERUA', {
      castShadow: false,
      receiveShadow: true,
      tileFt: 8 * s
    });

    // ── COMPLETE 4-SIDE ENCLOSURE WALLS (Real Visible Building Walls Only — Zero Invisible Walls!) ──
    // 1) West/South Perimeter Bank (X = -280..-98 from Z = -59..+172 -> unbroken skyline with zero gaps!)
    const westEnclRows = [
      [-150, -98, -59, 13, 3, '+X'],
      [-150, -98, 13, 89, 4, '+X'],
      [-150, -98, 89, 172, 3, '+X'],
      [-220, -152, -59, 52, 4, '+X'],
      [-220, -152, 52, 172, 4, '+X'],
      [-280, -222, -59, 172, 4, '+X']
    ];
    westEnclRows.forEach(([x1, x2, z1, z2, stories, facing], idx) => {
      addHaveli(chunks.enclosureWS, {
        id: `ENC-S${idx}`, x1, x2, z1, z2, stories, facing,
        noShadow: true, skipDetails: true, chabutraDepth: 0, addJharokha: false, skipCollider: idx >= 3
      });
    });

    // 2) West/Rear Horizon Enclosure (-Z = -175..-59 across X = -280..+280 seamlessly!)
    for (let rx = -280, i = 0; rx < 265; rx += 54, i++) {
      addHaveli(chunks.enclosureWS, {
        id: `ENC-R1-${i}`, x1: rx, x2: rx + 54, z1: -112, z2: -59,
        stories: 3 + (i % 2), facing: '+Z', noShadow: true, skipDetails: true, chabutraDepth: 0, addJharokha: false
      });
      addHaveli(chunks.enclosureWS, {
        id: `ENC-R2-${i}`, x1: rx - 14, x2: rx + 40, z1: -175, z2: -115,
        stories: 4 + ((i + 1) % 2), facing: '+Z', noShadow: true, skipDetails: true, chabutraDepth: 0, addJharokha: false, skipCollider: true
      });
    }

    // 3) North/East Outer Enclosure (+X = +87..+280 from -59 down to Ghats at +Z = +172, leaving open alleys between E1..E4 accessible up to +87!)
    const eastEnclRows = [
      [87, 146, -59, 23, 4, '-X'],
      [87, 146, 23, 97, 3, '-X'],
      [87, 146, 97, 172, 3, '-X'],
      [148, 215, -59, 56, 4, '-X'],
      [148, 215, 56, 172, 4, '-X'],
      [217, 280, -59, 172, 4, '-X']
    ];
    eastEnclRows.forEach(([x1, x2, z1, z2, stories, facing], idx) => {
      addHaveli(chunks.enclosureNE, {
        id: `ENC-N${idx}`, x1, x2, z1, z2, stories, facing,
        noShadow: true, skipDetails: true, chabutraDepth: 0, addJharokha: false, skipCollider: idx >= 3
      });
    });

    Object.values(chunks).forEach(grp => {
      mergeGroupByMaterial(grp);
      this.rootGroup.add(grp);
    });
  }

  // ── Layer 3 · Shivalaya Mandir, Peepal Chowk, Shrines, Bazaars & Streetlife ─
  _buildSacredLandmarksAndStreetlife(s) {
    const landmarkGroup = new THREE.Group();
    landmarkGroup.name = 'Banaras_Landmarks_And_Streetlife';

    const buildShikharaTower = (px, pyBase, pz, scaleMul = 1.0, castShadow = true) => {
      const tiers = [
        [7.2, 3.6], [6.1, 3.8], [4.9, 3.8], [3.7, 3.6], [2.6, 3.2]
      ];
      let curY = pyBase;
      tiers.forEach(([w, h], ti) => {
        const sw = w * scaleMul * s;
        const sh = h * scaleMul * s;
        const key = ti % 2 === 0 ? 'M-BNR-STONE-WARM' : 'M-BNR-SAFFRON';
        this._addBoxMesh(landmarkGroup, sw, sh, sw, px, curY + sh * 0.5, pz, key, {
          castShadow, receiveShadow: true, tileFt: 4 * s
        });
        curY += sh;
      });
      const amR = 1.65 * scaleMul * s;
      this._addGeoMesh(landmarkGroup, new THREE.CylinderGeometry(amR, amR * 1.1, 0.9 * scaleMul * s, 12), px, curY + 0.45 * scaleMul * s, pz, 'M-BNR-STONE-WARM', { castShadow });
      curY += 0.9 * scaleMul * s;
      this._addGeoMesh(landmarkGroup, new THREE.ConeGeometry(0.95 * scaleMul * s, 2.2 * scaleMul * s, 10), px, curY + 1.1 * scaleMul * s, pz, 'M-POT-GOLD-TRIM', { castShadow });
      const poleH = 4.5 * scaleMul * s;
      this._addGeoMesh(landmarkGroup, new THREE.CylinderGeometry(0.08 * s, 0.1 * s, poleH, 6), px, curY + poleH * 0.5 + 1.4 * scaleMul * s, pz, 'M-ALU-FRAME');
      this._addBoxMesh(landmarkGroup, 2.2 * scaleMul * s, 1.1 * scaleMul * s, 0.08 * s, px + 1.1 * scaleMul * s, curY + poleH + 0.7 * scaleMul * s, pz, 'M-BNR-SINDOOR');
    };

    // 1) HERO CORNER SHIVALAYA MANDIR right across the 13ft stone Mohalla lane from D7 (X = +15, Z = +25)
    const mx = 15.0 * s;
    const mz = 25.0 * s;
    this._addBoxMesh(landmarkGroup, 14.0 * s, 2.2 * s, 12.5 * s, mx, 1.1 * s, mz, 'M-BNR-STONE-DARK', { castShadow: true, receiveShadow: true });
    this._addBoxMesh(landmarkGroup, 6.0 * s, 1.1 * s, 1.4 * s, mx, 0.55 * s, mz - 6.8 * s, 'M-BNR-STONE', { receiveShadow: true });
    [[-4.8, -4.3], [4.8, -4.3], [-4.8, 4.3], [4.8, 4.3]].forEach(([ox, oz]) => {
      this._addBoxMesh(landmarkGroup, 1.3 * s, 9.6 * s, 1.3 * s, mx + ox * s, 2.2 * s + 4.8 * s, mz + oz * s, 'M-BNR-STONE', { castShadow: true });
    });
    this._addBoxMesh(landmarkGroup, 13.0 * s, 1.4 * s, 11.4 * s, mx, 12.5 * s, mz, 'M-BNR-STONE-WARM', { castShadow: true });
    this._addBoxMesh(landmarkGroup, 7.4 * s, 9.0 * s, 7.0 * s, mx, 2.2 * s + 4.5 * s, mz + 1.1 * s, 'M-BNR-WALL-GERUA', { castShadow: true });
    this._addBoxMesh(landmarkGroup, 2.5 * s, 4.5 * s, 0.4 * s, mx, 5.1 * s, mz - 2.35 * s, 'M-BNR-DIYA-GLOW');
    this._addGeoMesh(landmarkGroup, new THREE.CylinderGeometry(0.15 * s, 0.45 * s, 0.9 * s, 10), mx, 10.4 * s, mz - 4.2 * s, 'M-POT-GOLD-TRIM');
    buildShikharaTower(mx, 13.2 * s, mz + 0.8 * s, 1.0, true);
    // Nandi Bull facing Sanctum
    this._addBoxMesh(landmarkGroup, 2.2 * s, 0.9 * s, 2.6 * s, mx, 2.65 * s, mz - 4.6 * s, 'M-BNR-STONE');
    this._addBoxMesh(landmarkGroup, 1.3 * s, 1.25 * s, 2.1 * s, mx, 3.65 * s, mz - 4.6 * s, 'M-POT-CERAMIC-WHITE');
    this._addBoxMesh(landmarkGroup, 0.8 * s, 0.9 * s, 0.9 * s, mx, 4.45 * s, mz - 3.7 * s, 'M-POT-CERAMIC-WHITE');
    this._addCollider('BNR-MANDIR-MAIN', 7.8, 22.2, 18.0, 32.0, 0, 14.0, 'mandir');

    // Background Temple Shikhara rising over North/East neighborhood roofs (+X = 67, -Z = -28)
    this._addBoxMesh(landmarkGroup, 9.0 * s, 18.0 * s, 9.0 * s, 67.0 * s, 9.0 * s, -28.0 * s, 'M-BNR-STONE');
    buildShikharaTower(67.0 * s, 18.0 * s, -28.0 * s, 0.95, false);

    // 2) SACRED PEEPAL CHABUTRA inside West G1 Chowk
    const px = -18.5 * s;
    const pz = -17.5 * s;
    this._addBoxMesh(landmarkGroup, 6.2 * s, 2.2 * s, 6.2 * s, px, 1.1 * s, pz, 'M-BNR-STONE-WARM', { castShadow: true, receiveShadow: true });
    this._addBoxMesh(landmarkGroup, 6.45 * s, 0.45 * s, 6.45 * s, px, 2.35 * s, pz, 'M-BNR-SINDOOR', { castShadow: true });
    this._addGeoMesh(landmarkGroup, new THREE.CylinderGeometry(0.65 * s, 1.05 * s, 12.0 * s, 9), px, 8.2 * s, pz, 'M-WOOD-DARK', { castShadow: true });
    [[0, 15.2, 0, 5.2], [-2.8, 13.8, 1.8, 3.8], [2.9, 14.2, -1.6, 3.6], [0.5, 16.8, 2.4, 3.4]].forEach(([ox, oy, oz, rad]) => {
      this._addGeoMesh(landmarkGroup, new THREE.SphereGeometry(rad * s, 9, 8), px + ox * s, oy * s, pz + oz * s, 'M-PLANT-LUSH', { castShadow: true });
    });
    this._addCollider('BNR-PEEPAL-CHOWK', -21.8, -15.2, -20.8, -14.2, 0, 12.0, 'chabutra_tree');

    // 3) KONA-KONA WALL MICRO-SHRINES
    const wallShrines = [
      [-1.0, -9.5, Math.PI / 2],
      [-23.2, -12.6, Math.PI],
      [-3.5, 16.2, Math.PI],
      [-30.5, 16.2, Math.PI],
      [-60.5, 16.2, Math.PI],
      [25.3, 16.6, Math.PI],
      [62.2, -4.5, -Math.PI / 2],
      [18.0, -31.5, 0]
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

    // 4) BANARAS TAPRI & BAZAAR SHOPFRONTS tucked snugly into Gali Alcoves
    const addTapriStall = (id, x, z, rotY, awningMat, trimMat) => {
      const st = new THREE.Group();
      st.position.set(x * s, 0, z * s);
      st.rotation.y = rotY;
      this._addBoxMesh(st, 5.8 * s, 2.9 * s, 2.8 * s, 0, 1.45 * s, 0, 'M-DOOR-TEAK', { castShadow: true });
      this._addBoxMesh(st, 6.4 * s, 0.35 * s, 4.2 * s, 0, 6.6 * s, 0.6 * s, awningMat, { castShadow: true });
      this._addBoxMesh(st, 6.0 * s, 0.8 * s, 0.22 * s, 0, 6.1 * s, 2.55 * s, trimMat);
      this._addGeoMesh(st, new THREE.SphereGeometry(0.30 * s, 8, 6), 0, 5.8 * s, 0.7 * s, 'M-BNR-DIYA-GLOW');
      [-2.7, 2.7].forEach(bx => {
        this._addBoxMesh(st, 0.20 * s, 6.6 * s, 0.20 * s, bx * s, 3.3 * s, 1.7 * s, 'M-WOOD-DARK');
        this._addBoxMesh(st, 0.20 * s, 6.6 * s, 0.20 * s, bx * s, 3.3 * s, -1.1 * s, 'M-WOOD-DARK');
      });
      landmarkGroup.add(st);
      const hw = Math.abs(Math.cos(rotY)) > 0.5 ? 3.0 : 1.6;
      const hd = Math.abs(Math.cos(rotY)) > 0.5 ? 1.6 : 3.0;
      this._addCollider(`BNR-STALL-${id}`, x - hw, x + hw, z - hd, z + hd, 0, 6.4, 'stall');
    };
    addTapriStall('CHAI', -19.0, -0.6, 0, 'M-BNR-SAFFRON', 'M-BNR-TEAL-WOOD');
    addTapriStall('PAAN', 44.0, 17.0, Math.PI, 'M-BNR-SINDOOR', 'M-BNR-SAFFRON');
    addTapriStall('SILK', -12.0, 16.5, Math.PI, 'M-FLOWER-ROSE', 'M-POT-GOLD-TRIM');
    addTapriStall('PHOOL', 23.8, 22.8, -Math.PI / 2, 'M-MARIGOLD', 'M-BNR-SINDOOR');

    // 5) LIVED-IN STREETLIFE (Cows, Autos, Fruit Thelas, Bicycles) placed clear of tight car paths
    const addCow = (x, z, rotY) => {
      const c = new THREE.Group();
      c.position.set(x * s, 0, z * s);
      c.rotation.y = rotY;
      this._addBoxMesh(c, 1.6 * s, 1.6 * s, 3.6 * s, 0, 2.0 * s, 0, 'M-POT-CERAMIC-WHITE', { castShadow: true });
      this._addBoxMesh(c, 1.1 * s, 0.85 * s, 1.0 * s, 0, 3.0 * s, 0.7 * s, 'M-POT-CERAMIC-WHITE');
      this._addBoxMesh(c, 0.8 * s, 0.9 * s, 1.0 * s, 0, 2.7 * s, 1.8 * s, 'M-POT-CERAMIC-WHITE');
      this._addBoxMesh(c, 0.6 * s, 0.5 * s, 0.7 * s, 0, 2.5 * s, 2.4 * s, 'M-BNR-WALL-ROSE');
      this._addBoxMesh(c, 1.4 * s, 0.16 * s, 0.2 * s, 0, 3.3 * s, 1.8 * s, 'M-BNR-STONE-DARK');
      [[-0.5, -1.3], [0.5, -1.3], [-0.5, 1.3], [0.5, 1.3]].forEach(([lx, lz]) => {
        this._addBoxMesh(c, 0.28 * s, 1.4 * s, 0.28 * s, lx * s, 0.7 * s, lz * s, 'M-POT-CERAMIC-WHITE');
      });
      landmarkGroup.add(c);
      this._addCollider(`BNR-COW-${Math.round(x)}_${Math.round(z)}`, x - 1.3, x + 1.3, z - 1.3, z + 1.3, 0, 3.5, 'cow');
    };
    addCow(-10.5, -14.0, 0.5);
    addCow(21.0, 17.5, -0.7);
    if (!this.isTouchDevice) {
      addCow(59.5, -28.0, 0.2);
    }

    const addAutoRickshaw = (x, z, rotY) => {
      const a = new THREE.Group();
      a.position.set(x * s, 0, z * s);
      a.rotation.y = rotY;
      this._addBoxMesh(a, 3.4 * s, 2.1 * s, 5.8 * s, 0, 1.65 * s, 0, 'M-GYM-RUBBER', { castShadow: true });
      this._addBoxMesh(a, 3.5 * s, 2.0 * s, 5.2 * s, 0, 3.6 * s, -0.1 * s, 'M-MARIGOLD', { castShadow: true });
      this._addBoxMesh(a, 2.6 * s, 1.15 * s, 0.2 * s, 0, 3.2 * s, 2.6 * s, 'M-GLASS-CLEAR');
      [[0, 2.1], [-1.5, -1.9], [1.5, -1.9]].forEach(([wx, wz]) => {
        this._addGeoMesh(a, new THREE.CylinderGeometry(0.7 * s, 0.7 * s, 0.42 * s, 10), wx * s, 0.7 * s, wz * s, 'M-GYM-RUBBER', { rotZ: Math.PI / 2 });
      });
      landmarkGroup.add(a);
      this._addCollider(`BNR-AUTO-${Math.round(x)}`, x - 2.4, x + 2.4, z - 2.4, z + 2.4, 0, 5.0, 'rickshaw');
    };
    // Tucked inside wider Middle Bazaar cross-gali & East Ghat turnaround (leaves 13ft narrow car lane free!)
    addAutoRickshaw(-55.0, 88.5, Math.PI / 2);
    addAutoRickshaw(57.5, 165.0, 0);

    const addThelaCart = (x, z, rotY) => {
      const th = new THREE.Group();
      th.position.set(x * s, 0, z * s);
      th.rotation.y = rotY;
      this._addBoxMesh(th, 5.0 * s, 0.42 * s, 3.0 * s, 0, 2.1 * s, 0, 'M-DOOR-TEAK', { castShadow: true });
      this._addGeoMesh(th, new THREE.SphereGeometry(0.9 * s, 8, 6), -1.3 * s, 2.45 * s, 0, 'M-MARIGOLD');
      this._addGeoMesh(th, new THREE.SphereGeometry(0.85 * s, 8, 6), 0, 2.45 * s, 0.1 * s, 'M-FLOWER-ROSE');
      this._addGeoMesh(th, new THREE.SphereGeometry(0.8 * s, 8, 6), 1.3 * s, 2.4 * s, -0.05 * s, 'M-PLANT-LUSH');
      [[-1.9, 1.3], [1.9, 1.3], [-1.9, -1.3], [1.9, -1.3]].forEach(([wx, wz]) => {
        this._addGeoMesh(th, new THREE.CylinderGeometry(0.95 * s, 0.95 * s, 0.2 * s, 10), wx * s, 0.95 * s, wz * s, 'M-ALU-FRAME', { rotX: Math.PI / 2 });
      });
      landmarkGroup.add(th);
      this._addCollider(`BNR-THELA-${Math.round(x)}`, x - 2.4, x + 2.4, z - 2.0, z + 2.0, 0, 3.4, 'cart');
    };
    addThelaCart(-11.5, 1.4, 0.12);
    if (!this.isTouchDevice) {
      addThelaCart(52.5, -18.0, Math.PI / 2);
    }

    const cycleSpots = [[-22.5, -4.0, 0.4], [-26.5, 16.8, 1.5], [27.0, 17.0, -0.8]];
    cycleSpots.forEach(([cx, cz, ry], idx) => {
      if (this.isTouchDevice && idx >= 2) return;
      const cyc = new THREE.Group();
      cyc.position.set(cx * s, 0, cz * s);
      cyc.rotation.y = ry;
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

  // ── Layer 4 · Single-Draw Overhead Cables (Hero House Exclusion) ────────────
  _buildOverheadWires(s, rng) {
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
        if (dist < 14 * s || dist > 44 * s) continue;
        if (crossesHeroPlot(a.x, a.z, b.x, b.z)) continue;
        pairs++;

        for (let st = 0; st < strandCount; st++) {
          const drop = (1.5 + rng() * 2.0 + st * 0.6) * s;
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

  // ── Layer 5 · Stepped Chunar Ganga Ghats, Boats, Water Barrier & Opposite Shore ─
  _buildGangaGhatsAndWaterBarrier(s) {
    const ghatGroup = new THREE.Group();
    ghatGroup.name = 'Banaras_Ganga_Ghats_Horizon';

    // Stepped Chunar Sandstone Ghats descending East from Ghat Esplanade (+Z = 172..208 across full horizon!)
    const steps = [
      { z1: 172, z2: 184, yTop: 0.0, h: 2.0 },
      { z1: 184, z2: 195, yTop: -1.4, h: 2.0 },
      { z1: 195, z2: 206, yTop: -2.8, h: 2.0 }
    ];
    steps.forEach((st, idx) => {
      const d = (st.z2 - st.z1) * s;
      const cz = ((st.z1 + st.z2) * 0.5) * s;
      this._addBoxMesh(
        ghatGroup,
        780 * s,
        st.h * s,
        d,
        0,
        st.yTop * s - st.h * 0.5 * s,
        cz,
        idx % 2 === 0 ? 'M-BNR-STONE' : 'M-BNR-STONE-WARM',
        { castShadow: false, receiveShadow: true, tileFt: 14 * s }
      );
    });

    // Waterfront Octagonal Chhatri Pavilions, Ghat Shikharas & Reed Chatta Umbrellas
    const chhatriXs = [-165, -90, -24, 16, 56, 130];
    chhatriXs.forEach((cx, i) => {
      const wx = cx * s;
      const wz = 178 * s;
      this._addBoxMesh(ghatGroup, 10 * s, 2.8 * s, 10 * s, wx, 1.4 * s, wz, 'M-BNR-STONE-DARK');
      [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]].forEach(([ox, oz]) => {
        this._addBoxMesh(ghatGroup, 1.0 * s, 8.8 * s, 1.0 * s, wx + ox * s, 7.2 * s, wz + oz * s, 'M-BNR-STONE');
      });
      this._addGeoMesh(ghatGroup, new THREE.SphereGeometry(5.0 * s, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), wx, 11.6 * s, wz, i % 2 === 0 ? 'M-BNR-STONE-WARM' : 'M-BNR-SAFFRON');
      if (i % 2 === 1) {
        this._addGeoMesh(ghatGroup, new THREE.ConeGeometry(4.4 * s, 22.0 * s, 6), wx + 12 * s, 13.0 * s, wz - 2 * s, 'M-BNR-STONE-WARM');
        this._addGeoMesh(ghatGroup, new THREE.ConeGeometry(1.1 * s, 2.6 * s, 8), wx + 12 * s, 24.8 * s, wz - 2 * s, 'M-POT-GOLD-TRIM');
      }
      // Reed Ghat Chatta Umbrellas grounded cleanly on upper ghat masonry step (Z = 180)
      this._addGeoMesh(ghatGroup, new THREE.CylinderGeometry(0.18 * s, 0.22 * s, 7.2 * s, 6), wx + 7.2 * s, 3.6 * s, wz + 2.5 * s, 'M-WOOD-DARK');
      this._addGeoMesh(ghatGroup, new THREE.ConeGeometry(3.6 * s, 1.7 * s, 10), wx + 7.2 * s, 7.3 * s, wz + 2.5 * s, 'M-MARIGOLD');
    });

    // Sacred River Ganga Shimmering Plane (+Z = 200..380s across full X span -500..+500)
    const gangaGeo = new THREE.PlaneGeometry(1000 * s, 180 * s);
    const ganga = new THREE.Mesh(gangaGeo, this._mat('M-BNR-GANGA'));
    ganga.rotation.x = -Math.PI / 2;
    ganga.position.set(0, -3.8 * s, 290 * s);
    ganga.receiveShadow = false;
    ghatGroup.add(ganga);

    // Opposite Eastern Sandbar Bank (Reti across the Ganga at Z = 335..455s) so far shore is crisp ahead of fog
    this._addBoxMesh(ghatGroup, 1000 * s, 3.6 * s, 120 * s, 0, -2.4 * s, 395 * s, 'M-BNR-STONE-WARM', { tileFt: 28 * s });

    // Wooden Bajra & Dinghi Riverboats moored on Ganga Water (+Z = 216..245s)
    const boatSpots = [[-68, 224, 0.22], [-20, 232, -0.14], [12, 218, 0.08], [42, 238, -0.22], [92, 225, 0.08]];
    boatSpots.forEach(([bx, bz, ry], idx) => {
      const b = new THREE.Group();
      b.position.set(bx * s, -3.6 * s, bz * s);
      b.rotation.y = ry;
      this._addBoxMesh(b, 13.0 * s, 1.7 * s, 4.0 * s, 0, 0.85 * s, 0, 'M-WOOD-DARK');
      this._addGeoMesh(b, new THREE.ConeGeometry(2.0 * s, 4.2 * s, 6), -8.0 * s, 1.0 * s, 0, 'M-DOOR-TEAK', { rotZ: Math.PI / 2 });
      this._addGeoMesh(b, new THREE.ConeGeometry(1.9 * s, 3.8 * s, 6), 7.8 * s, 1.0 * s, 0, 'M-DOOR-TEAK', { rotZ: -Math.PI / 2 });
      this._addBoxMesh(b, 7.2 * s, 2.8 * s, 3.4 * s, 0, 3.0 * s, 0, idx % 2 === 0 ? 'M-BNR-SAFFRON' : 'M-BNR-WALL-CREAM');
      this._addBoxMesh(b, 7.8 * s, 0.35 * s, 3.9 * s, 0, 4.5 * s, 0, idx % 2 === 0 ? 'M-BNR-SINDOOR' : 'M-BNR-SAFFRON');
      ghatGroup.add(b);
    });

    // Flanking Sandstone Ghat Bastion Wing Walls (visible masonry walls at X = -99..-97 & X = +87..+89 along Z = 172..206)
    [
      ['BNR-GHAT-WALL-S', -100, -98, 172, 206],
      ['BNR-GHAT-WALL-N', 87, 89, 172, 206]
    ].forEach(([id, x1, x2, z1, z2]) => {
      const w = (x2 - x1) * s;
      const d = (z2 - z1) * s;
      const h = 10.5 * s; // -4.0..+6.5s spanning all lowered ghat steps into River Ganga
      this._addBoxMesh(ghatGroup, w, h, d, ((x1 + x2) * 0.5) * s, 1.25 * s, ((z1 + z2) * 0.5) * s, 'M-BNR-STONE-WARM', { tileFt: 10 * s });
      this._addBoxMesh(ghatGroup, w + 0.4 * s, 0.5 * s, d + 0.4 * s, ((x1 + x2) * 0.5) * s, 6.6 * s, ((z1 + z2) * 0.5) * s, 'M-BNR-SINDOOR', { tileFt: 6 * s });
      this._addCollider(id, x1, x2, z1, z2, -5.0, 12.0, 'ghat_wing_wall');
    });

    // Strict Waterline Safety Barrier: lets pedestrians walk down Ghat steps to Z = 204.2s, NEVER into/onto River Ganga!
    this._addCollider('BNR-RIVER-WATER-BARRIER', -380, 380, 204.5, 620, -10, 75, 'water_barrier');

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
    buildPool(litPanes, createWorldBoxGeo(2.3 * s, 3.1 * s, 0.42 * s, 3 * s), 'M-BNR-WIN-LIT');
    buildPool(
      waterTanks,
      new THREE.CylinderGeometry(1.45 * s, 1.45 * s, 3.6 * s, 10),
      'M-BNR-WALL-INST',
      { colors: tankColors }
    );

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
