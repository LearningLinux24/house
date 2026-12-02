import * as THREE from 'three';
import { PALETTE } from '../config/palette.js';
import { TextureGenerator } from './TextureGenerator.js';

export class MaterialManager {
  constructor(maxAnisotropy = 4) {
    this.materials = new Map();
    this.lowerMaterials = new Map();
    this.interiorMaterials = [];
    this.texGen = new TextureGenerator(maxAnisotropy);
    this.interiorEnvMap = null;

    // Subtle outline material kept only where explicitly requested
    this.edgeMaterial = new THREE.LineBasicMaterial({
      color: PALETTE.edge_outline.color,
      transparent: true,
      opacity: PALETTE.edge_outline.opacity,
      depthTest: true
    });

    this.initMaterials();
  }

  initMaterials() {
    const canonicalCache = new Map();

    for (const [key, cfg] of Object.entries(PALETTE)) {
      if (key === 'edge_outline') continue;

      const sig = JSON.stringify([
        cfg.color,
        cfg.roughness ?? 0.7,
        cfg.metalness ?? 0.0,
        cfg.envMapIntensity ?? 0.65,
        cfg.textureKey ?? null,
        Boolean(cfg.keepTint),
        cfg.noBump ? 0 : (cfg.bumpScale ?? 0.012),
        Boolean(cfg.transparent),
        cfg.opacity ?? null,
        cfg.polygonOffsetFactor ?? 0,
        cfg.emissive ?? null,
        cfg.emissiveIntensity ?? null,
        Boolean(cfg.physical),
        cfg.clearcoat ?? null,
        cfg.clearcoatRoughness ?? null,
        cfg.ior ?? null,
        Boolean(cfg.interiorEnv),
        cfg.tileRepeatFt ?? 0
      ]);

      let mat = canonicalCache.get(sig);
      if (!mat) {
        const matParams = {
          color: new THREE.Color(cfg.color),
          roughness: cfg.roughness ?? 0.7,
          metalness: cfg.metalness ?? 0.0,
          envMapIntensity: cfg.envMapIntensity ?? 0.65
        };

        if (cfg.textureKey) {
          const triplet = this.texGen.getTriplet(cfg.textureKey);
          if (triplet) {
            if (triplet.map) {
              matParams.map = triplet.map;
              // Let procedural map hues show faithfully when tinted neutral white/cream
              if (!cfg.keepTint) {
                matParams.color = new THREE.Color('#ffffff').lerp(new THREE.Color(cfg.color), 0.22);
              }
            }
            if (triplet.roughnessMap) {
              matParams.roughnessMap = triplet.roughnessMap;
              matParams.roughness = 1.0;
            }
            if (triplet.bumpMap && !cfg.noBump) {
              matParams.bumpMap = triplet.bumpMap;
              matParams.bumpScale = cfg.bumpScale ?? 0.012;
            }
          }
        }

        if (cfg.transparent) {
          matParams.transparent = true;
          matParams.opacity = cfg.opacity ?? 0.5;
          matParams.depthWrite = false;
        }

        if (cfg.polygonOffsetFactor) {
          matParams.polygonOffset = true;
          matParams.polygonOffsetFactor = cfg.polygonOffsetFactor;
          matParams.polygonOffsetUnits = cfg.polygonOffsetFactor;
        }

        if (cfg.emissive) {
          matParams.emissive = new THREE.Color(cfg.emissive);
          matParams.emissiveIntensity = cfg.emissiveIntensity ?? 1.0;
        }

        if (cfg.physical) {
          matParams.clearcoat = cfg.clearcoat ?? 0.6;
          matParams.clearcoatRoughness = cfg.clearcoatRoughness ?? 0.08;
          if (cfg.ior) matParams.ior = cfg.ior;
          mat = new THREE.MeshPhysicalMaterial(matParams);
        } else {
          mat = new THREE.MeshStandardMaterial(matParams);
        }

        mat.name = key;
        if (cfg.tileRepeatFt) {
          mat.userData.tileRepeatFt = cfg.tileRepeatFt;
        }
        if (cfg.interiorEnv) {
          this.interiorMaterials.push(mat);
        }
        canonicalCache.set(sig, mat);
      }

      this.materials.set(key, mat);
      this.lowerMaterials.set(key.toLowerCase(), mat);
    }
  }

  setInteriorEnvMap(envMap) {
    this.interiorEnvMap = envMap;
    if (!envMap) return;
    for (const mat of this.interiorMaterials) {
      mat.envMap = envMap;
      mat.needsUpdate = true;
    }
  }

  getTextureGenerator() {
    return this.texGen;
  }

  get(type) {
    if (!type) return this.materials.get('wall_int');
    if (this.materials.has(type)) {
      return this.materials.get(type);
    }

    const lowerType = type.toLowerCase();
    if (this.lowerMaterials.has(lowerType)) {
      return this.lowerMaterials.get(lowerType);
    }

    if (lowerType.includes('glass')) return this.materials.get('M-GLASS');
    if (lowerType.includes('wood')) return this.materials.get('M-WOOD-DARK');
    if (lowerType.includes('door')) return this.materials.get('M-DOOR-TEAK');
    if (lowerType.includes('wall')) return this.materials.get('wall_int');
    if (lowerType.includes('step') || lowerType.includes('tread')) return this.materials.get('step');

    return this.materials.get('wall_int');
  }

  getEdgeMaterial() {
    return this.edgeMaterial;
  }
}
