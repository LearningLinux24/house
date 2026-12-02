import * as THREE from 'three';
import { WORLD_SCALE } from '../config/constants.js';

export const LIGHTING_PRESETS = {
  golden: {
    id: 'golden',
    label: 'Golden Morning',
    sunElevationDeg: 34,
    sunAzimuthDeg: 122,
    sunColor: '#ffe7c2',
    sunIntensity: 2.55,
    ambientColor: '#fff1dc',
    ambientIntensity: 0.62,
    fillColor: '#cfe3ff',
    fillIntensity: 0.58,
    hemiSky: '#ffeccc',
    hemiGround: '#7a755f',
    hemiIntensity: 0.52,
    exposure: 1.06,
    envIntensity: 0.72,
    interiorMultiplier: 0.85,
    lampGlow: 0.15,
    fogColor: '#d9ccb8',
    fogDensity: 0.0011,
    sky: {
      turbidity: 5.5,
      rayleigh: 1.75,
      mieCoefficient: 0.0045,
      mieDirectionalG: 0.84,
      cloudCoverage: 0.36,
      cloudDensity: 0.42,
      cloudElevation: 0.55
    }
  },
  daylight: {
    id: 'daylight',
    label: 'Crisp Daylight',
    sunElevationDeg: 58,
    sunAzimuthDeg: 138,
    sunColor: '#fff9ed',
    sunIntensity: 2.80,
    ambientColor: '#f7f8fb',
    ambientIntensity: 0.68,
    fillColor: '#d4e9ff',
    fillIntensity: 0.65,
    hemiSky: '#f0f7ff',
    hemiGround: '#828b77',
    hemiIntensity: 0.58,
    exposure: 1.02,
    envIntensity: 0.80,
    interiorMultiplier: 0.65,
    lampGlow: 0.05,
    fogColor: '#c9dfef',
    fogDensity: 0.0010,
    sky: {
      turbidity: 2.6,
      rayleigh: 1.05,
      mieCoefficient: 0.003,
      mieDirectionalG: 0.78,
      cloudCoverage: 0.32,
      cloudDensity: 0.40,
      cloudElevation: 0.52
    }
  },
  evening: {
    id: 'evening',
    label: 'Evening Warm Showcase',
    sunElevationDeg: 6.5,
    sunAzimuthDeg: 245,
    sunColor: '#ffad69',
    sunIntensity: 1.25,
    ambientColor: '#4c5f8c',
    ambientIntensity: 0.42,
    fillColor: '#7692c8',
    fillIntensity: 0.48,
    hemiSky: '#6b7fae',
    hemiGround: '#3e352d',
    hemiIntensity: 0.45,
    exposure: 1.12,
    envIntensity: 0.48,
    interiorMultiplier: 1.38,
    lampGlow: 1.00,
    fogColor: '#4a4b63',
    fogDensity: 0.00135,
    sky: {
      turbidity: 8.5,
      rayleigh: 2.65,
      mieCoefficient: 0.006,
      mieDirectionalG: 0.88,
      cloudCoverage: 0.42,
      cloudDensity: 0.48,
      cloudElevation: 0.50
    }
  }
};

export const LIGHTING_PRESET_ORDER = ['golden', 'daylight', 'evening'];

export class Lighting {
  constructor(scene) {
    this.scene = scene;
    this.currentPresetId = 'golden';
    this.sunDirection = new THREE.Vector3(1, 0.7, -0.5).normalize();
    this.init();
  }

  init() {
    const s = WORLD_SCALE;

    // 1. Ambient Light (warm, natural base)
    this.ambientLight = new THREE.AmbientLight(0xfff1dc, 0.62);
    this.scene.add(this.ambientLight);

    // 2. Warm Sun DirectionalLight — focused frustum around house & immediate garden
    // for crisp architectural shadows on steps, railings & window grills
    this.sun = new THREE.DirectionalLight(0xffe7c2, 2.55);
    this.sun.castShadow = true;

    this.sun.shadow.mapSize.width = 1536;
    this.sun.shadow.mapSize.height = 1536;
    this.sun.shadow.camera.near = 14 * s;
    this.sun.shadow.camera.far = 165 * s;
    this.sun.shadow.camera.left = -40 * s;
    this.sun.shadow.camera.right = 44 * s;
    this.sun.shadow.camera.top = 34 * s;
    this.sun.shadow.camera.bottom = -34 * s;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.018;

    // Target center of house plot
    this.sun.target.position.set(25 * s, 6 * s, -12 * s);
    this.scene.add(this.sun.target);
    this.scene.add(this.sun);

    // 3. Sky bounce fill light from opposite azimuth (aimed at plot center too)
    this.fillLight = new THREE.DirectionalLight(0xcfe3ff, 0.58);
    this.fillLight.target = this.sun.target;
    this.fillLight.position.set(-25 * s, 32 * s, 55 * s);
    this.scene.add(this.fillLight);

    // 4. Hemisphere light for sky/ground natural bounce transition
    this.hemiLight = new THREE.HemisphereLight(0xffeccc, 0x7a755f, 0.52);
    this.scene.add(this.hemiLight);

    this.applyPreset('golden');
  }

  applyPreset(presetId) {
    const preset = LIGHTING_PRESETS[presetId] || LIGHTING_PRESETS.golden;
    this.currentPresetId = preset.id;
    const s = WORLD_SCALE;

    const phi = THREE.MathUtils.degToRad(90 - preset.sunElevationDeg);
    const theta = THREE.MathUtils.degToRad(preset.sunAzimuthDeg);
    this.sunDirection.setFromSphericalCoords(1, phi, theta).normalize();

    const sunDist = 92 * s;
    this.sun.position.set(
      this.sun.target.position.x + this.sunDirection.x * sunDist,
      this.sun.target.position.y + this.sunDirection.y * sunDist,
      this.sun.target.position.z + this.sunDirection.z * sunDist
    );
    this.sun.color.set(preset.sunColor);
    this.sun.intensity = preset.sunIntensity;

    // Position cool fill opposite the sun
    this.fillLight.position.set(
      this.sun.target.position.x - this.sunDirection.x * 65 * s,
      34 * s,
      this.sun.target.position.z - this.sunDirection.z * 65 * s
    );
    this.fillLight.color.set(preset.fillColor);
    this.fillLight.intensity = preset.fillIntensity;

    this.ambientLight.color.set(preset.ambientColor);
    this.ambientLight.intensity = preset.ambientIntensity;

    this.hemiLight.color.set(preset.hemiSky);
    this.hemiLight.groundColor.set(preset.hemiGround);
    this.hemiLight.intensity = preset.hemiIntensity;

    return preset;
  }

  cyclePreset() {
    const idx = LIGHTING_PRESET_ORDER.indexOf(this.currentPresetId);
    const nextId = LIGHTING_PRESET_ORDER[(idx + 1) % LIGHTING_PRESET_ORDER.length];
    return this.applyPreset(nextId);
  }

  getPreset() {
    return LIGHTING_PRESETS[this.currentPresetId] || LIGHTING_PRESETS.golden;
  }
}
