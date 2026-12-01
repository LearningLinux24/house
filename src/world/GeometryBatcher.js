import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Safely merges static Mesh children of a THREE.Group by material & shadow flags
 * to drastically cut WebGL draw calls on integrated GPUs while keeping animated
 * or excluded children completely intact.
 */
export function mergeGroupByMaterial(group, {
  excludeMeshes = null,
  copyUserData = false
} = {}) {
  if (!group || !group.children || group.children.length < 2) return group;

  group.updateMatrixWorld(true);
  const buckets = new Map();
  const toRemove = [];

  for (const child of [...group.children]) {
    if (!child.isMesh || !child.geometry || !child.material) continue;
    if (excludeMeshes && excludeMeshes.has(child)) continue;
    if (child.material.visible === false) continue;

    // Skip multi-material arrays or meshes with nested dynamic children
    if (Array.isArray(child.material) || child.children.length > 0) continue;

    const key = `${child.material.uuid}|${child.castShadow ? 1 : 0}|${child.receiveShadow ? 1 : 0}`;
    if (!buckets.has(key)) {
      buckets.set(key, {
        material: child.material,
        castShadow: child.castShadow,
        receiveShadow: child.receiveShadow,
        geos: []
      });
    }

    child.updateMatrix();
    let g = child.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(child.matrix);

    // Strip non-standard attributes (e.g. tangents) so mergeGeometries never fails attribute equality
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
        g.deleteAttribute(attr);
      }
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }

    buckets.get(key).geos.push(g);
    toRemove.push(child);
  }

  if (toRemove.length < 2) {
    // Nothing worthwhile to merge
    for (const b of buckets.values()) b.geos.forEach(g => g.dispose());
    return group;
  }

  for (const child of toRemove) {
    group.remove(child);
  }

  for (const bucket of buckets.values()) {
    if (bucket.geos.length === 1) {
      const m = new THREE.Mesh(bucket.geos[0], bucket.material);
      m.castShadow = bucket.castShadow;
      m.receiveShadow = bucket.receiveShadow;
      if (copyUserData && group.userData) m.userData = group.userData;
      group.add(m);
      continue;
    }

    const merged = mergeGeometries(bucket.geos, false);
    bucket.geos.forEach(g => g.dispose());
    if (merged) {
      const m = new THREE.Mesh(merged, bucket.material);
      m.castShadow = bucket.castShadow;
      m.receiveShadow = bucket.receiveShadow;
      if (copyUserData && group.userData) m.userData = group.userData;
      group.add(m);
    }
  }

  return group;
}
