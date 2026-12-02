/**
 * Collision & Elevation System
 * Evaluates exact floor elevations across plinths, stairs, garage ramps, and steps.
 * Resolves horizontal wall circle-to-AABB collisions with smooth sliding physics.
 *
 * Supports ground floor (Z_F0 = 1.50 * s) and first floor (Z_F1 = 12.00 * s).
 * The player's current feetElevation is used to disambiguate which floor
 * they are on when both floors share the same X/Y footprint.
 */

import { WORLD_SCALE } from '../config/constants.js';

export class CollisionSystem {
  constructor(zones, colliders, scale = WORLD_SCALE, slabs = []) {
    this.zones = zones;
    this.colliders = colliders;
    this.slabs = slabs;
    this.scale = scale;
    this.exteriorEnabled = true;
    this._terraceGymZone = zones.find(z => z.id === 'F15') || null;
    this._precomputeBounds();
  }

  _precomputeBounds() {
    const prep = (item) => {
      if (!item || !item.box) return;
      const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
      item._bMinX = xmin;
      item._bMaxX = xmax;
      item._bMinZ = -ymax;
      item._bMaxZ = -ymin;
      item._zmin = zmin;
      item._zmax = zmax;
      item._obsH = zmax - zmin;
    };
    if (this.colliders) this.colliders.forEach(prep);
    if (this.slabs) this.slabs.forEach(prep);
    this._precomputedLen = this.colliders ? this.colliders.length : 0;
  }

  _ensurePrecomputed() {
    if (this.colliders && this.colliders.length !== this._precomputedLen) {
      this._precomputeBounds();
    }
  }

  _isInsideObbXZ(px, pz, obb) {
    const cos = Math.cos(obb.yaw);
    const sin = Math.sin(obb.yaw);
    const dx = px - obb.cx;
    const dz = pz - obb.cz;
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    return lx >= -obb.halfW && lx <= obb.halfW && lz >= obb.minZ && lz <= obb.maxZ;
  }

  _resolveCircleAgainstObb(px, pz, radius, obb) {
    const cos = Math.cos(obb.yaw);
    const sin = Math.sin(obb.yaw);
    const dx = px - obb.cx;
    const dz = pz - obb.cz;
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;

    const clampedX = Math.max(-obb.halfW, Math.min(lx, obb.halfW));
    const clampedZ = Math.max(obb.minZ, Math.min(lz, obb.maxZ));

    const dlx = lx - clampedX;
    const dlz = lz - clampedZ;
    const distSq = dlx * dlx + dlz * dlz;

    let outLX = lx;
    let outLZ = lz;

    if (distSq < radius * radius && distSq > 0.000001) {
      const dist = Math.sqrt(distSq);
      const overlap = radius - dist;
      outLX += (dlx / dist) * overlap;
      outLZ += (dlz / dist) * overlap;
    } else if (distSq <= 0.000001) {
      const dLeft = lx - (-obb.halfW);
      const dRight = obb.halfW - lx;
      const dRear = lz - obb.minZ;
      const dFront = obb.maxZ - lz;
      const minEdge = Math.min(dLeft, dRight, dRear, dFront);

      if (minEdge === dLeft) outLX = -obb.halfW - radius;
      else if (minEdge === dRight) outLX = obb.halfW + radius;
      else if (minEdge === dRear) outLZ = obb.minZ - radius;
      else outLZ = obb.maxZ + radius;
    } else {
      return [px, pz];
    }

    return [
      obb.cx + outLX * cos + outLZ * sin,
      obb.cz - outLX * sin + outLZ * cos
    ];
  }

  /**
   * Samples exact floor surface elevation in feet at Three.js coordinates (x, z).
   * @param {number} x - Three.js X (= spec X)
   * @param {number} z - Three.js Z (= -spec Y)
   * @param {number} [currentElev=0] - player's current feet elevation, used for multi-floor disambiguation
   */
  getFloorElevation(x, z, currentElev = 0) {
    const s = this.scale;
    const xs = x / s;         // canonical spec X
    const ys = -z / s;        // canonical spec Y
    const unscaledElev = currentElev / s;

    // Base floor elevation across grounds, plinth, and stairs
    let baseElev = 0.00;

    // 0. Outside plot boundary — street level (exempt exterior entrance stairs at D7)
    const isEastEntranceStairs = (xs >= 27.00 && xs <= 33.25 && ys >= -3.10 && ys < -0.75);

    if ((xs < -0.75 || xs > 50.0 || ys < -0.75 || ys > 24.0) && !isEastEntranceStairs) {
      if (this.exteriorEnabled && ys <= -184 && ys > -195) {
        baseElev = -1.40 * s;
      } else if (this.exteriorEnabled && ys <= -195 && ys >= -206) {
        baseElev = -2.80 * s;
      } else {
        baseElev = 0.00;
      }
    } else if (unscaledElev >= 18.0) {
      // ═════════════════════════════════════════════════════════════════════
      // TIER 1 · TERRACE FLOOR  (unscaledElev >= 18.0)
      // ═════════════════════════════════════════════════════════════════════
      if (xs >= 26.375 && xs <= 29.625 && ys >= 4.0 && ys <= 11.0) {
        const k = Math.min(13, Math.max(1, Math.ceil((14.01 - ys) / 0.770)));
        baseElev = (12.00 + 0.75 * k) * s;
      } else if (unscaledElev >= 30.0 && xs >= -0.75 && xs <= 14.75 && ys >= -0.75 && ys <= 24.0) {
        // Top roof of the Gym & Yoga room + Water Tank Pedestal Pad
        if (xs >= 4.0 && xs <= 9.5 && ys >= 8.0 && ys <= 13.5) {
          baseElev = 32.60 * s;
        } else {
          baseElev = 32.00 * s;
        }
      } else {
        baseElev = 22.50 * s;
      }
    } else if (unscaledElev >= 6.5) {
      // ═════════════════════════════════════════════════════════════════════
      // TIER 2 · FIRST FLOOR  (6.5 <= unscaledElev < 18.0)
      // ═════════════════════════════════════════════════════════════════════
      if (xs >= 26.375 && xs <= 29.625) {
        if (ys < 4.0) {
          baseElev = 22.50 * s;
        } else if (ys <= 14.01) {
          const k = Math.min(13, Math.max(1, Math.ceil((14.01 - ys) / 0.770)));
          baseElev = (12.00 + 0.75 * k) * s;
        } else {
          baseElev = 12.00 * s;
        }
      } else if (xs >= 30.125 && xs <= 33.875) {
        if (ys < 7.0 || (ys >= 13.24 && ys <= 15.0)) {
          baseElev = 12.00 * s; // SL3 slab (Y: 0..7) & top arrival landing (Y: 13.24..15)
        } else if (ys >= 7.0 && ys < 13.24) {
          const treadIndex = Math.min(12, Math.max(1, Math.floor((ys - 4.0) / 0.770) + 1));
          baseElev = (1.50 + 0.8077 * treadIndex) * s;
        } else {
          baseElev = 12.00 * s;
        }
      } else {
        baseElev = 12.00 * s;
      }
    } else {
      // ═════════════════════════════════════════════════════════════════════
      // TIER 3 · GROUND FLOOR  (unscaledElev < 6.5)
      // ═════════════════════════════════════════════════════════════════════
      if (isEastEntranceStairs) {
        // D7 East Entrance Tapered Stairs (ST-EXT-S1..S3)
        if (ys >= -1.50 && xs >= 28.00 && xs <= 32.25) {
          baseElev = 1.50 * s;
        } else if (ys >= -2.25 && ys < -1.50 && xs >= 27.625 && xs <= 32.625) {
          baseElev = 1.00 * s;
        } else if (ys >= -3.00 && ys < -2.25 && xs >= 27.25 && xs <= 33.00) {
          baseElev = 0.50 * s;
        } else {
          baseElev = 0.00;
        }
      } else if (xs >= 30.125 && xs <= 33.875 && ys >= 0.0 && ys <= 15.0) {
        if (ys >= 13.24) {
          baseElev = 1.50 * s;
        } else if (ys >= 4.0) {
          const treadIndex = Math.min(12, Math.max(1, Math.floor((ys - 4.0) / 0.770) + 1));
          baseElev = (1.50 + 0.8077 * treadIndex) * s;
        } else {
          baseElev = 1.50 * s;
        }
      } else if (xs >= 34.25 && xs <= 41.25 && ys >= 14.0 && ys <= 15.0) {
        baseElev = 1.00 * s;
      } else if (xs >= 34.25 && xs <= 49.25 && ys >= 0.0 && ys <= 15.0) {
        baseElev = 0.00;
      } else if (xs >= 13.625 && xs <= 34.25 && ys >= 0.0 && ys <= 7.5) {
        // P2 Plinth (South Hallway & South Porch)
        baseElev = 1.50 * s;
      } else if (xs >= 28.5 && xs <= 31.75 && ys >= -0.75 && ys < 0.0) {
        // D7 Door Threshold
        baseElev = 1.50 * s;
      } else if (xs >= 6.15 && xs <= 13.625 && ys >= 0.0 && ys <= 7.5) {
        // P3 Plinth (Entrance Porch)
        baseElev = 1.50 * s;
      } else if (ys >= 0.0 && ys <= 7.5 && xs >= 3.25 && xs < 6.15) {
        // Entrance steps S1, S2, S3
        if (xs >= 3.25 && xs < 3.75) baseElev = 0.00;
        else if (xs >= 3.75 && xs < 4.55) baseElev = 0.50 * s;
        else if (xs >= 4.55 && xs < 5.35) baseElev = 1.00 * s;
        else baseElev = 1.50 * s;
      } else if (xs >= 3.25 && xs <= 34.25 && ys >= 7.5 && ys <= 23.25) {
        // P1 Plinth (Main Ground Floor)
        baseElev = 1.50 * s;
      } else if (xs >= 34.25 && xs <= 49.25 && ys >= 15.0 && ys <= 23.25) {
        // P4 Plinth (Kitchen Wing)
        baseElev = 1.50 * s;
      } else {
        baseElev = 0.00;
      }
    }

    this._ensurePrecomputed();

    // Sample explicitly stepable furniture surface elevations (beds, tables, counters, chairs, sofas)
    let highestSurface = baseElev;

    if (this.colliders) {
      for (let i = 0; i < this.colliders.length; i++) {
        const item = this.colliders[i];
        if (item.disabled || item.isStepable !== true) continue;

        const obsHeight = item._obsH ?? (item.box[5] - item.box[4]);
        if (obsHeight > 5.5 * s) continue;

        const zmax = item._zmax ?? item.box[5];
        if (currentElev < zmax - 1.8 * s || currentElev > zmax + 4.5 * s) continue;

        const insideXZ = item.obb
          ? this._isInsideObbXZ(x, z, item.obb)
          : (x >= item._bMinX && x <= item._bMaxX && z >= item._bMinZ && z <= item._bMaxZ);

        if (insideXZ && zmax > highestSurface) {
          highestSurface = zmax;
        }
      }
    }

    return highestSurface;
  }

  /**
   * Returns lowest overhead ceiling/lintel underside above feetElev, or Infinity if open air.
   */
  getCeilingElevation(x, z, feetElev, maxCheckHeight) {
    this._ensurePrecomputed();
    const s = this.scale;
    const minHeadClear = feetElev + 1.5 * s;
    const maxCheck = feetElev + maxCheckHeight;
    let lowestCeil = Infinity;

    const checkList = (arr) => {
      if (!arr) return;
      for (let i = 0; i < arr.length; i++) {
        const item = arr[i];
        if (item.disabled || !item.box) continue;
        const zmin = item._zmin ?? item.box[4];
        if (zmin <= minHeadClear || zmin >= maxCheck) continue;
        if (x >= item._bMinX && x <= item._bMaxX && z >= item._bMinZ && z <= item._bMaxZ) {
          if (zmin < lowestCeil) lowestCeil = zmin;
        }
      }
    };
    checkList(this.slabs);
    checkList(this.colliders);
    return lowestCeil;
  }

  /**
   * Resolves horizontal circle-to-AABB collisions against walls and doorway lintels.
   */
  resolveWallCollisions(px, pz, radius, playerElev) {
    this._ensurePrecomputed();
    let resolvedX = px;
    let resolvedZ = pz;
    const s = this.scale;

    for (let i = 0; i < this.colliders.length; i++) {
      const item = this.colliders[i];
      if (item.disabled) {
        continue;
      }

      const zmin = item._zmin ?? item.box[4];
      const zmax = item._zmax ?? item.box[5];
      const obsH = item._obsH ?? (zmax - zmin);

      // Skip strictly stepable furniture when player is on/above its top surface
      const isStepableFurniture = (item.isStepable === true) && (obsH <= 5.5 * s);
      if (isStepableFurniture && playerElev >= zmax - 0.20 * s) {
        continue;
      }

      // Skip boxes that don't vertically intersect the player torso
      if (zmax <= playerElev + 0.25 * s || zmin >= playerElev + 5.0 * s) {
        continue;
      }

      if (item.obb) {
        [resolvedX, resolvedZ] = this._resolveCircleAgainstObb(resolvedX, resolvedZ, radius, item.obb);
        continue;
      }

      const bMinX = item._bMinX;
      const bMaxX = item._bMaxX;
      const bMinZ = item._bMinZ;
      const bMaxZ = item._bMaxZ;

      const closestX = Math.max(bMinX, Math.min(resolvedX, bMaxX));
      const closestZ = Math.max(bMinZ, Math.min(resolvedZ, bMaxZ));

      const distX = resolvedX - closestX;
      const distZ = resolvedZ - closestZ;
      const distSq = distX * distX + distZ * distZ;

      if (distSq < radius * radius && distSq > 0.000001) {
        const dist = Math.sqrt(distSq);
        const overlap = radius - dist;
        resolvedX += (distX / dist) * overlap;
        resolvedZ += (distZ / dist) * overlap;
      } else if (distSq <= 0.000001) {
        // Player centre inside box — push out along nearest axis
        const leftDist   = resolvedX - bMinX;
        const rightDist  = bMaxX - resolvedX;
        const topDist    = resolvedZ - bMinZ;
        const bottomDist = bMaxZ - resolvedZ;
        const minEdge = Math.min(leftDist, rightDist, topDist, bottomDist);

        if      (minEdge === leftDist)   resolvedX = bMinX - radius;
        else if (minEdge === rightDist)  resolvedX = bMaxX + radius;
        else if (minEdge === topDist)    resolvedZ = bMinZ - radius;
        else                             resolvedZ = bMaxZ + radius;
      }
    }

    return [resolvedX, resolvedZ];
  }

  /**
   * Enable or disable a specific collision obstacle by id (e.g. occupied bed/sofa or open door)
   */
  setColliderDisabled(id, disabled) {
    const col = this.colliders.find(c => c.id === id);
    if (col) {
      col.disabled = disabled;
    }
  }

  /**
   * Detects which architectural zone player is standing in.
   * Uses player elevation to disambiguate between Ground Floor (Z ~ 1.5) and First Floor (Z ~ 12.0).
   */
  getZoneAt(x, z, playerElev = 0) {
    const xs = x;
    const ys = -z;
    const s = this.scale;
    const isTerrace = playerElev >= 18.0 * s;
    const isFirstFloor = playerElev >= 6.5 * s && !isTerrace;

    if (isTerrace) {
      if (playerElev >= 30.0 * s) {
        return { id: 'TER-ROOF', name: 'Gym Roof & Water Tank Deck' };
      }
      if (this._terraceGymZone) {
        const [gx1, gx2, gy1, gy2] = this._terraceGymZone.bounds;
        if (xs >= gx1 && xs <= gx2 && ys >= gy1 && ys <= gy2) {
          return this._terraceGymZone;
        }
      }
      return { id: 'TER', name: 'Terrace (Open Air)' };
    }

    for (const zone of this.zones) {
      if (zone.id === 'F15') continue; // Terrace Gym only applies on Terrace (Z >= 18*s)
      const isZoneF1 = zone.id.startsWith('F');
      if (isFirstFloor !== isZoneF1) continue;

      const [x1, x2, y1, y2] = zone.bounds;
      if (xs >= x1 && xs <= x2 && ys >= y1 && ys <= y2) {
        return zone;
      }
    }

    return {
      id: 'EXT',
      name: isFirstFloor ? '1F Terrace / Open Air' : 'Exterior Street Area'
    };
  }
}
