import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { WORLD_SCALE } from '../config/constants.js';
import { mergeGroupByMaterial } from './GeometryBatcher.js';
import { BanarasNeighborhood } from './BanarasNeighborhood.js';

/**
 * Environment & Neighbourhood Exterior Builder
 * Manages the physical sky dome, FogExp2 atmosphere, drivable Banaras Mohalla & Bazaar
 * street network, Hero House threshold paving (D7/G1/G2), and BanarasNeighborhood.
 */
export class Environment {
  constructor(scene, materialManager = null, { isTouchDevice = false } = {}) {
    this.scene = scene;
    this.materials = materialManager;
    this.isTouchDevice = !!isTouchDevice;
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'Environment_Banaras_Root';
    this.scene.add(this.rootGroup);

    this.sky = null;
    this.neighborhood = null;
    this.exteriorColliders = [];
    this.init();
  }

  init() {
    const s = WORLD_SCALE;

    this.initMaterials();
    this.initAtmosphere(s);
    this.initTerrain(s);
    this.initRoadMesh(s);

    this.neighborhood = new BanarasNeighborhood(this.materials, s, {
      isTouchDevice: this.isTouchDevice
    });
    const built = this.neighborhood.build();
    this.exteriorColliders = built.colliders || [];
    this.rootGroup.add(built.rootGroup);
  }

  getExteriorColliders() {
    return this.exteriorColliders;
  }

  initMaterials() {
    const texGen = this.materials?.getTextureGenerator ? this.materials.getTextureGenerator() : null;
    const asphaltTriplet = texGen ? texGen.getTriplet('asphaltRoad') : null;
    let asphaltMap = null;
    let asphaltBump = null;
    if (asphaltTriplet?.map) {
      asphaltMap = asphaltTriplet.map.clone();
      asphaltMap.repeat.set(22, 22);
      asphaltMap.needsUpdate = true;
    }
    if (asphaltTriplet?.bumpMap) {
      asphaltBump = asphaltTriplet.bumpMap.clone();
      asphaltBump.repeat.set(22, 22);
      asphaltBump.needsUpdate = true;
    }

    this.mats = {
      asphalt: new THREE.MeshStandardMaterial({
        color: 0x383a3f,
        map: asphaltMap,
        bumpMap: asphaltBump,
        bumpScale: 0.014,
        roughness: 0.88,
        metalness: 0.06
      }),
      asphaltPatch: new THREE.MeshStandardMaterial({
        color: 0x25272b,
        roughness: 0.85,
        metalness: 0.08
      }),
      berm: new THREE.MeshStandardMaterial({
        color: 0x766752,
        roughness: 0.96,
        metalness: 0.0
      }),
      curb: new THREE.MeshStandardMaterial({
        color: 0x9c8e78,
        roughness: 0.82
      }),
      speedBreaker: new THREE.MeshStandardMaterial({
        color: 0x222428,
        roughness: 0.85
      }),
      hazardYellow: new THREE.MeshBasicMaterial({ color: 0xeab308 }),
      whiteMark: new THREE.MeshBasicMaterial({ color: 0xd9d2c5 })
    };
  }

  initAtmosphere(s) {
    this.sky = new Sky();
    this.sky.scale.setScalar(1100 * s);
    this.scene.add(this.sky);

    this.scene.fog = new THREE.FogExp2(0xd9ccb8, 0.0011);
  }

  applyLightingPreset(preset, sunDirection) {
    if (!this.sky || !preset) return;
    const u = this.sky.material.uniforms;
    u.turbidity.value = preset.sky.turbidity;
    u.rayleigh.value = preset.sky.rayleigh;
    u.mieCoefficient.value = preset.sky.mieCoefficient;
    u.mieDirectionalG.value = preset.sky.mieDirectionalG;
    if (sunDirection) {
      u.sunPosition.value.copy(sunDirection);
    }
    if (u.cloudCoverage) u.cloudCoverage.value = preset.sky.cloudCoverage;
    if (u.cloudDensity) u.cloudDensity.value = preset.sky.cloudDensity;
    if (u.cloudElevation) u.cloudElevation.value = preset.sky.cloudElevation;

    if (this.scene.fog) {
      this.scene.fog.color.set(preset.fogColor);
      this.scene.fog.density = preset.fogDensity;
    }

    if (this.neighborhood) {
      this.neighborhood.applyLightingPreset(preset);
    }
  }

  getSkyForPMREM() {
    return {
      skyMesh: this.sky,
      fallbackSky: '#8ec5eb'
    };
  }

  update(delta) {
    if (this.sky?.material?.uniforms?.time) {
      this.sky.material.uniforms.time.value += delta * 0.45;
    }
  }

  initTerrain(s) {
    const groundGeo = new THREE.PlaneGeometry(1100 * s, 1100 * s);
    const texGen = this.materials?.getTextureGenerator ? this.materials.getTextureGenerator() : null;
    const grassTriplet = texGen ? texGen.getTriplet('lushGrass') : null;
    let groundMap = null;
    if (grassTriplet?.map) {
      groundMap = grassTriplet.map.clone();
      groundMap.repeat.set(95, 95);
      groundMap.needsUpdate = true;
    }

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x6b674f,
      map: groundMap,
      roughness: 0.94,
      metalness: 0.0
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(10 * s, -0.06 * s, 55 * s);
    ground.receiveShadow = true;
    ground.name = 'BanarasGround_Substrate';
    this.rootGroup.add(ground);
  }

  initRoadMesh(s) {
    const roadGroup = new THREE.Group();
    roadGroup.name = 'Banaras_Mohalla_Road_Network';

    const addRoad = (name, posX, posZ, widthX, lengthZ, mat = this.mats.asphalt) => {
      const geo = new THREE.PlaneGeometry(widthX, lengthZ);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(posX, 0.005 * s, posZ);
      mesh.receiveShadow = true;
      mesh.name = name;
      roadGroup.add(mesh);
      return mesh;
    };

    const spanX = 365 * s;
    const midX = -15 * s;

    // 1. EAST-WEST DRIVABLE MOHALLA & BAZAAR ROADS
    // Front Pakka Mohalla Feeder Street: narrowed to 21ft scaled (Z = 3.0s..24.0s) outside D7/G2
    addRoad('Road_Front_Main', midX, 13.5 * s, spanX, 21.0 * s);
    // Rear Bazaar Feeder Street (Z = -68.0s..-48.0s behind rear havelis)
    addRoad('Road_Rear_Bazaar', midX, -58.0 * s, spanX, 20.0 * s);
    // Outer East Bazaar Ring (Z = +116.0s..+137.0s)
    addRoad('Road_Outer_East_Ring', midX, 126.5 * s, spanX, 21.0 * s);
    // East Riverfront Ghat Promenade (Z = +200.0s..+220.0s looking east over stepped Ganga Ghats)
    addRoad('Road_Ghat_Promenade', -12 * s, 210.0 * s, 320 * s, 20.0 * s);

    // 2. NORTH-SOUTH CONNECTOR AVENUES
    const nsSpan = 350 * s;
    const nsMidZ = 45.0 * s;
    // West Mohalla Connector (X = -128s..-106s)
    addRoad('CrossRoad_West_Connector', -117.0 * s, nsMidZ, 22.0 * s, nsSpan);
    // East Bazaar Avenue (X = +66s..+89s)
    addRoad('CrossRoad_East_Bazaar', 77.5 * s, nsMidZ, 23.0 * s, nsSpan);
    // Outer Perimeter Connector Lanes
    addRoad('CrossRoad_Far_West', -184.5 * s, 32.0 * s, 21.0 * s, 290 * s);
    addRoad('CrossRoad_Far_East', 154.5 * s, 32.0 * s, 21.0 * s, 290 * s);

    // 3. HERO HOUSE THRESHOLD APRONS (Untouched seamless flushing with D7, G1 & G2)
    const texGen = this.materials?.getTextureGenerator ? this.materials.getTextureGenerator() : null;
    const paverTriplet = texGen ? texGen.getTriplet('cobblePaver') : null;
    const paverMat = new THREE.MeshStandardMaterial({
      color: 0xdcd2c2,
      map: paverTriplet?.map || null,
      bumpMap: paverTriplet?.bumpMap || null,
      bumpScale: 0.015,
      roughness: 0.78
    });

    const applyWorldPlaneUVs = (geo, centerX, centerZ) => {
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      const invRepeat = 1 / (4 * s);
      for (let i = 0; i < pos.count; i++) {
        const wx = centerX + pos.getX(i);
        const wz = centerZ - pos.getY(i);
        uv.setXY(i, wx * invRepeat, -wz * invRepeat);
      }
      uv.needsUpdate = true;
    };

    // Driveway apron outside G2 threshold (Z = +0.55s to +4.0s)
    const garageApron = new THREE.Mesh(new THREE.PlaneGeometry(11.0 * s, 3.45 * s), this.mats.asphalt);
    garageApron.rotation.x = -Math.PI / 2;
    garageApron.position.set(42.0 * s, 0.008 * s, 2.275 * s);
    garageApron.receiveShadow = true;
    roadGroup.add(garageApron);

    // Entrance Plaza at D7 Stairs (ST-EXT-S1..S3 sit at X = 27.25..33.0, Z = +0.75..+3.00)
    const d7PlazaGeo = new THREE.PlaneGeometry(8.5 * s, 3.4 * s);
    applyWorldPlaneUVs(d7PlazaGeo, 30.125 * s, 1.70 * s);
    const d7Plaza = new THREE.Mesh(d7PlazaGeo, paverMat);
    d7Plaza.rotation.x = -Math.PI / 2;
    d7Plaza.position.set(30.125 * s, 0.009 * s, 1.70 * s);
    d7Plaza.receiveShadow = true;
    roadGroup.add(d7Plaza);

    // Pedestrian Gate G1 Walkway (Z in [-7.55*s, 0.00*s], flush with g1WalkSouth)
    const g1WestGeo = new THREE.PlaneGeometry(13.6 * s, 7.55 * s);
    applyWorldPlaneUVs(g1WestGeo, -7.175 * s, -3.775 * s);
    const g1WalkWest = new THREE.Mesh(g1WestGeo, paverMat);
    g1WalkWest.rotation.x = -Math.PI / 2;
    g1WalkWest.position.set(-7.175 * s, 0.009 * s, -3.775 * s);
    g1WalkWest.receiveShadow = true;
    roadGroup.add(g1WalkWest);

    const g1SouthGeo = new THREE.PlaneGeometry(14.5 * s, 3.2 * s);
    applyWorldPlaneUVs(g1SouthGeo, -6.75 * s, 1.60 * s);
    const g1WalkSouth = new THREE.Mesh(g1SouthGeo, paverMat);
    g1WalkSouth.rotation.x = -Math.PI / 2;
    g1WalkSouth.position.set(-6.75 * s, 0.009 * s, 1.60 * s);
    g1WalkSouth.receiveShadow = true;
    roadGroup.add(g1WalkSouth);

    // 4. WEATHERS, TRAFFIC CALMING SPEED HUMPS & ROAD MARKINGS
    const patches = [
      [18.0 * s, 15.0 * s, 7.0 * s, 8.0 * s],
      [-52.0 * s, 12.0 * s, 9.0 * s, 6.0 * s],
      [77.5 * s, 28.0 * s, 10.0 * s, 8.0 * s],
      [-117.0 * s, 14.0 * s, 12.0 * s, 12.0 * s],
      [25.0 * s, 126.5 * s, 11.0 * s, 7.5 * s],
      [-45.0 * s, -58.0 * s, 9.0 * s, 6.5 * s]
    ];
    patches.forEach(([px, pz, pw, pl]) => {
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(pw, pl), this.mats.asphaltPatch);
      pm.rotation.x = -Math.PI / 2;
      pm.position.set(px, 0.008 * s, pz);
      pm.receiveShadow = true;
      roadGroup.add(pm);
    });

    const speedBreakers = [
      [-98.0 * s, 13.5 * s, 20.5 * s, 0],
      [60.0 * s, 13.5 * s, 20.5 * s, 0],
      [77.5 * s, 32.0 * s, 22.0 * s, Math.PI / 2],
      [-117.0 * s, 32.0 * s, 21.0 * s, Math.PI / 2]
    ];
    speedBreakers.forEach(([bx, bz, bLen, rotY]) => {
      const sb = new THREE.Group();
      sb.position.set(bx, 0.01 * s, bz);
      sb.rotation.y = rotY;
      const hump = new THREE.Mesh(new THREE.BoxGeometry(bLen, 0.14 * s, 2.2 * s), this.mats.speedBreaker);
      hump.position.y = 0.07 * s;
      hump.receiveShadow = true;
      sb.add(hump);
      const stripeW = 1.6 * s;
      for (let sx = -bLen / 2 + stripeW / 2; sx < bLen / 2; sx += stripeW * 2) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(stripeW, 2.1 * s), this.mats.hazardYellow);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(sx, 0.15 * s, 0);
        sb.add(stripe);
      }
      roadGroup.add(sb);
    });

    // Center dashed lane lines along Front Mohalla Street (leaving junctions clear)
    for (let x = -170 * s; x <= 140 * s; x += 8.0 * s) {
      if ((x >= -132 * s && x <= -102 * s) || (x >= 62 * s && x <= 92 * s)) continue;
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(4.2 * s, 0.30 * s), this.mats.whiteMark);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, 0.009 * s, 13.5 * s);
      roadGroup.add(dash);
    }

    // House frontage sandstone/concrete curbs gapped neatly around G1 walkway, D7 plaza & G2 driveway
    const addCurb = (x1, x2) => {
      const len = (x2 - x1) * s;
      const curb = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22 * s, 0.5 * s), this.mats.curb);
      curb.position.set(((x1 + x2) / 2) * s, 0.11 * s, 0.5 * s);
      curb.receiveShadow = true;
      roadGroup.add(curb);
    };
    addCurb(0.5, 25.8);
    addCurb(34.5, 36.4);
    addCurb(47.6, 50.2);

    mergeGroupByMaterial(roadGroup);
    this.rootGroup.add(roadGroup);
  }
}
