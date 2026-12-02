import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { WORLD_SCALE } from '../config/constants.js';
import { mergeGroupByMaterial } from './GeometryBatcher.js';
import { BanarasNeighborhood } from './BanarasNeighborhood.js';

/**
 * Environment & Neighbourhood Exterior Builder
 * Manages the physical sky dome, FogExp2 atmosphere, Hero House entrance aprons,
 * continuous Banaras stone gully flooring (zero asphalt/concrete roads), and
 * the toggleable BanarasNeighborhood container.
 */
export class Environment {
  constructor(scene, materialManager = null, { isTouchDevice = false } = {}) {
    this.scene = scene;
    this.materials = materialManager;
    this.isTouchDevice = !!isTouchDevice;

    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'Environment_Banaras_Root';
    this.scene.add(this.rootGroup);

    // Direct Hero House doorstep thresholds (kept visible even in isolated House/Dollhouse views)
    this.heroApronGroup = new THREE.Group();
    this.heroApronGroup.name = 'Hero_Threshold_Aprons';
    this.rootGroup.add(this.heroApronGroup);

    // Complete surrounding neighborhood (auto-hidden in Dollhouse or toggled via [X])
    this.exteriorGroup = new THREE.Group();
    this.exteriorGroup.name = 'Banaras_Surrounding_Exterior';
    this.rootGroup.add(this.exteriorGroup);

    this.sky = null;
    this.isolationGround = null;
    this.neighborhood = null;
    this.exteriorColliders = [];
    this.init();
  }

  init() {
    const s = WORLD_SCALE;

    this.initAtmosphere(s);
    this.initBaseGround(s);
    this.initHeroAprons(s);

    this.neighborhood = new BanarasNeighborhood(this.materials, s, {
      isTouchDevice: this.isTouchDevice
    });
    const built = this.neighborhood.build();
    this.exteriorColliders = built.colliders || [];
    this.exteriorGroup.add(built.rootGroup);
  }

  getExteriorColliders() {
    return this.exteriorColliders;
  }

  setExteriorVisible(visible) {
    const show = !!visible;
    this.exteriorGroup.visible = show;
    if (this.isolationGround) {
      this.isolationGround.visible = !show;
    }
  }

  isExteriorVisible() {
    return this.exteriorGroup.visible;
  }

  initAtmosphere(s) {
    this.sky = new Sky();
    this.sky.scale.setScalar(1200 * s);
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

  initBaseGround(s) {
    // Neutral sandstone ground plinth beneath Hero House (shown ONLY when exterior is hidden in Dollhouse / [X] off)
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x6f685c,
      roughness: 0.94,
      metalness: 0.0
    });
    const base = new THREE.Mesh(new THREE.PlaneGeometry(1200 * s, 1200 * s), baseMat);
    base.rotation.x = -Math.PI / 2;
    base.position.set(0, -0.08 * s, 50 * s);
    base.receiveShadow = true;
    base.visible = false;
    base.name = 'Hero_Isolation_Ground';
    this.isolationGround = base;
    this.rootGroup.add(base);
  }

  initHeroAprons(s) {
    // Seamless stone cobble thresholds flush with D7 Entrance Stairs, G1 Gate & G2 Garage
    const texGen = this.materials?.getTextureGenerator ? this.materials.getTextureGenerator() : null;
    const paverTriplet = texGen ? texGen.getTriplet('cobblePaver') : null;
    const galiTriplet = texGen ? texGen.getTriplet('galiFlagstone') : null;

    const paverMat = new THREE.MeshStandardMaterial({
      color: 0xd8cebe,
      map: paverTriplet?.map || null,
      bumpMap: paverTriplet?.bumpMap || null,
      bumpScale: 0.015,
      roughness: 0.78
    });

    const galiMat = new THREE.MeshStandardMaterial({
      color: 0xc9bfaa,
      map: galiTriplet?.map || null,
      bumpMap: galiTriplet?.bumpMap || null,
      bumpScale: 0.018,
      roughness: 0.80
    });

    const applyWorldPlaneUVs = (geo, centerX, centerZ, tileScale = 4 * s) => {
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      const invRepeat = 1 / tileScale;
      for (let i = 0; i < pos.count; i++) {
        const wx = centerX + pos.getX(i);
        const wz = centerZ - pos.getY(i);
        uv.setXY(i, wx * invRepeat, -wz * invRepeat);
      }
      uv.needsUpdate = true;
    };

    // Flagstone Garage Forecourt outside G2 (replaces concrete/asphalt with Banaras Chunar stone)
    const g2Geo = new THREE.PlaneGeometry(13.0 * s, 3.6 * s);
    applyWorldPlaneUVs(g2Geo, 42.0 * s, 2.25 * s, 6 * s);
    const garageApron = new THREE.Mesh(g2Geo, galiMat);
    garageApron.rotation.x = -Math.PI / 2;
    garageApron.position.set(42.0 * s, 0.012 * s, 2.25 * s);
    garageApron.receiveShadow = true;
    this.heroApronGroup.add(garageApron);

    // Entrance Plaza at D7 Stairs
    const d7Geo = new THREE.PlaneGeometry(8.5 * s, 3.4 * s);
    applyWorldPlaneUVs(d7Geo, 30.125 * s, 1.70 * s);
    const d7Plaza = new THREE.Mesh(d7Geo, paverMat);
    d7Plaza.rotation.x = -Math.PI / 2;
    d7Plaza.position.set(30.125 * s, 0.014 * s, 1.70 * s);
    d7Plaza.receiveShadow = true;
    this.heroApronGroup.add(d7Plaza);

    // Pedestrian Gate G1 Cobble Walkway
    const g1WGeo = new THREE.PlaneGeometry(13.6 * s, 7.55 * s);
    applyWorldPlaneUVs(g1WGeo, -7.175 * s, -3.775 * s);
    const g1WalkWest = new THREE.Mesh(g1WGeo, paverMat);
    g1WalkWest.rotation.x = -Math.PI / 2;
    g1WalkWest.position.set(-7.175 * s, 0.014 * s, -3.775 * s);
    g1WalkWest.receiveShadow = true;
    this.heroApronGroup.add(g1WalkWest);

    const g1SGeo = new THREE.PlaneGeometry(14.5 * s, 3.2 * s);
    applyWorldPlaneUVs(g1SGeo, -6.75 * s, 1.60 * s);
    const g1WalkSouth = new THREE.Mesh(g1SGeo, paverMat);
    g1WalkSouth.rotation.x = -Math.PI / 2;
    g1WalkSouth.position.set(-6.75 * s, 0.014 * s, 1.60 * s);
    g1WalkSouth.receiveShadow = true;
    this.heroApronGroup.add(g1WalkSouth);

    // Subtle stone frontage curb around hero entrances
    const curbMat = new THREE.MeshStandardMaterial({ color: 0xa19480, roughness: 0.84 });
    const addCurb = (x1, x2) => {
      const curb = new THREE.Mesh(new THREE.BoxGeometry((x2 - x1) * s, 0.20 * s, 0.5 * s), curbMat);
      curb.position.set(((x1 + x2) / 2) * s, 0.10 * s, 0.5 * s);
      curb.receiveShadow = true;
      this.heroApronGroup.add(curb);
    };
    addCurb(0.5, 25.8);
    addCurb(34.5, 36.4);
    addCurb(47.6, 50.2);

    mergeGroupByMaterial(this.heroApronGroup);
  }
}
