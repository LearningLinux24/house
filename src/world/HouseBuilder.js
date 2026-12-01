import * as THREE from 'three';
import { WORLD_SCALE } from '../config/constants.js';
import { mergeGroupByMaterial } from './GeometryBatcher.js';

export class HouseBuilder {
  constructor(materialManager) {
    this.materials = materialManager;
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'HouseStructure';

    this.floorGroups = new Map();
    this._offsetMatCache = new Map();
    this.slabMeshes = [];
    this.topRoofMeshes = [];
    this.midSlabMeshes = [];
    this.terraceMeshes = [];
    this.wallMeshes = [];
    this.currentFloorFilter = 'all';
  }

  /**
   * Projects continuous tri-planar world-space UVs in canonical CAD feet onto any BoxGeometry
   * so tile seams and plaster patterns align seamlessly across segmented piers, sills & walls.
   */
  applyWorldSpaceBoxUVs(geo, box, repeatFt = 4) {
    const s = WORLD_SCALE;
    const [xmin, xmax, ymin, ymax, zmin, zmax] = box;
    const cx = (xmin + xmax) / 2;
    const cy = (zmin + zmax) / 2;
    const cz = -(ymin + ymax) / 2;

    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const uv = geo.attributes.uv;
    if (!pos || !norm || !uv) return;

    const invScale = 1 / (s * Math.max(0.25, repeatFt));

    for (let i = 0; i < pos.count; i++) {
      const wx = cx + pos.getX(i);
      const wy = cy + pos.getY(i);
      const wz = cz + pos.getZ(i);

      const nx = Math.abs(norm.getX(i));
      const ny = Math.abs(norm.getY(i));

      if (ny > 0.5) {
        // Horizontal surface (+Y / -Y): CAD (X, Y)
        uv.setXY(i, wx * invScale, -wz * invScale);
      } else if (nx > 0.5) {
        // West/East wall faces (+X / -X): CAD (Y, Z)
        uv.setXY(i, -wz * invScale, wy * invScale);
      } else {
        // North/South wall faces (+Z / -Z): CAD (X, Z)
        uv.setXY(i, wx * invScale, wy * invScale);
      }
    }
    uv.needsUpdate = true;
  }

  buildFloor(floorData) {
    const floorGroup = new THREE.Group();
    floorGroup.name = `Floor_${floorData.id}`;

    // 1. Build standard structural box solids with continuous world-space UVs
    floorData.solids.forEach(item => {
      // Skip invisible collision-only volumes (e.g. balcony railing colliders)
      if (item.type === 'railing_collider') return;

      const mesh = this.createBoxMesh(item);
      floorGroup.add(mesh);

      if (item.id && item.id.startsWith('TER-')) {
        this.terraceMeshes.push(mesh);
      }

      // Track roof/slab meshes for smart multi-floor visibility
      if (item.type === 'slab') {
        this.slabMeshes.push(mesh);
        const zmax = item.box[5];
        if (zmax > 20.0 * WORLD_SCALE) {
          this.topRoofMeshes.push(mesh); // Top terrace roof slab (RF1-RF4)
        } else {
          this.midSlabMeshes.push(mesh); // Intermediate floor slab (SL1-SL4)
        }
      }
      if (
        item.type.startsWith('wall') ||
        item.type === 'lintel' ||
        item.type === 'duct'
      ) {
        this.wallMeshes.push(mesh);
      }
    });

    // 2. Room-accurate floor tiles, dado wall claddings, skirting & stair trim
    this.buildArchitecturalFinishes(floorData, floorGroup);

    // 3. Build stair finishes and stainless steel railings (GF & FF->Terrace)
    if (floorData.id === 'ground_floor') {
      const stairRailingGroup = this.buildStairRailing();
      if (stairRailingGroup) {
        floorGroup.add(stairRailingGroup);
      }
    } else if (floorData.id === 'first_floor') {
      const upperStairRailingGroup = this.buildUpperStairRailing();
      if (upperStairRailingGroup) {
        floorGroup.add(upperStairRailingGroup);
      }
    }

    this.floorGroups.set(floorData.id, floorGroup);
    this.rootGroup.add(floorGroup);
    return floorGroup;
  }

  createBoxMesh(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin; // Spec Z is Three.js Y (elevation)
    const sizeZ = ymax - ymin; // Spec Y is Three.js Z (depth)

    const geo = new THREE.BoxGeometry(sizeX, sizeY, sizeZ);
    const isExtLintel = item.type === 'lintel' && (
      item.id?.startsWith('W-EXT-') ||
      item.id?.startsWith('F-EXT-') ||
      item.id?.startsWith('TER-GYM-W-')
    );
    const matKey = isExtLintel ? 'wall_ext' : (item.material || item.type);
    const mat = this.materials.get(matKey);
    const repeatFt = mat?.userData?.tileRepeatFt || 6;
    this.applyWorldSpaceBoxUVs(geo, item.box, repeatFt);

    const mesh = new THREE.Mesh(geo, mat);

    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -(ymin + ymax) / 2;

    mesh.position.set(posX, posY, posZ);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = item;

    // Avoid CAD seam outlines on plastered walls/slabs/grass; retain only crisp step/cap accents
    if (item.type === 'step' || item.type === 'tread') {
      this._addStepNosing(mesh, sizeX, sizeY, sizeZ);
    }

    return mesh;
  }

  /**
   * Adds a subtle brushed metallic edge trim at the front lip of granite treads & entrance steps.
   */
  _addStepNosing(stepMesh, sizeX, sizeY, sizeZ) {
    const s = WORLD_SCALE;
    const ssMat = this.materials.get('M-STEEL-SS');
    const isEastStep = stepMesh.userData?.id?.startsWith('S') && !stepMesh.userData?.id?.startsWith('ST-');
    const stripThick = 0.028 * s;
    const stripHeight = 0.016 * s;

    let trimGeo;
    const trim = new THREE.Mesh();
    trim.material = ssMat;
    if (isEastStep) {
      // Porch entrance steps S1-S3 face West (-X)
      trimGeo = new THREE.BoxGeometry(stripThick, stripHeight, sizeZ * 0.99);
      trim.geometry = trimGeo;
      trim.position.set(-sizeX / 2 + stripThick / 2, sizeY / 2 + stripHeight / 2 - 0.002 * s, 0);
    } else {
      // Staircase treads & D7 front entrance steps run along Y axis
      trimGeo = new THREE.BoxGeometry(sizeX * 0.99, stripHeight, stripThick);
      trim.geometry = trimGeo;
      const isUpperDownSouth = stepMesh.userData?.id?.startsWith('U');
      const isFrontDoorStep = stepMesh.userData?.id?.startsWith('ST-EXT');
      const zSign = isUpperDownSouth ? -1 : isFrontDoorStep ? 1 : 1;
      trim.position.set(0, sizeY / 2 + stripHeight / 2 - 0.002 * s, zSign * (sizeZ / 2 - stripThick / 2));
    }
    trim.castShadow = false;
    trim.receiveShadow = true;
    stepMesh.add(trim);
  }

  _addOverlayBox(parentGroup, boxFt, matKey, {
    repeatFt = null,
    isTerrace = false,
    castShadow = false,
    polygonOffsetFactor = -1
  } = {}) {
    const s = WORLD_SCALE;
    const scaledBox = [
      boxFt[0] * s, boxFt[1] * s,
      boxFt[2] * s, boxFt[3] * s,
      boxFt[4] * s, boxFt[5] * s
    ];
    const [xmin, xmax, ymin, ymax, zmin, zmax] = scaledBox;
    const sx = Math.max(0.001, xmax - xmin);
    const sy = Math.max(0.001, zmax - zmin);
    const sz = Math.max(0.001, ymax - ymin);

    const geo = new THREE.BoxGeometry(sx, sy, sz);
    const baseMat = this.materials.get(matKey);
    const tileFt = repeatFt || baseMat?.userData?.tileRepeatFt || 4;
    this.applyWorldSpaceBoxUVs(geo, scaledBox, tileFt);

    // Share cloned polygonOffset materials by key so mergeGroupByMaterial batches identically tiled overlays
    let mat = baseMat;
    if (polygonOffsetFactor !== 0 && !baseMat.polygonOffset) {
      const cacheKey = `${matKey}|${polygonOffsetFactor}`;
      if (!this._offsetMatCache.has(cacheKey)) {
        const cloned = baseMat.clone();
        cloned.polygonOffset = true;
        cloned.polygonOffsetFactor = polygonOffsetFactor;
        cloned.polygonOffsetUnits = polygonOffsetFactor;
        this._offsetMatCache.set(cacheKey, cloned);
      }
      mat = this._offsetMatCache.get(cacheKey);
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((xmin + xmax) / 2, (zmin + zmax) / 2, -(ymin + ymax) / 2);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parentGroup.add(mesh);
    return mesh;
  }

  buildArchitecturalFinishes(floorData, floorGroup) {
    if (floorData.id === 'ground_floor') {
      this._buildGroundFloorFinishes(floorGroup);
    } else if (floorData.id === 'first_floor') {
      this._buildFirstFloorFinishes(floorGroup);
    }
  }

  _buildGroundFloorFinishes(fg) {
    const finGroup = new THREE.Group();
    finGroup.name = 'GF_SurfaceFinishes';

    // A. Room Flooring Overlays (0.006 ft thick over Z = 1.500 plinth or 0.000 ground slab)
    const gfFloors = [
      // Vitrified 2x2 ft polished ivory porcelain
      { box: [6.150, 34.250, 0.000, 4.000, 1.500, 1.506], mat: 'M-VIT-FLOOR' },
      { box: [6.150, 13.625, 4.000, 7.500, 1.500, 1.506], mat: 'M-VIT-FLOOR' },
      { box: [28.500, 31.750, -0.750, 0.000, 1.500, 1.506], mat: 'M-VIT-FLOOR' },
      { box: [26.375, 30.125, 4.000, 15.000, 1.500, 1.506], mat: 'M-VIT-FLOOR' },
      { box: [30.125, 33.875, 13.240, 15.000, 1.500, 1.506], mat: 'M-VIT-FLOOR' },
      { box: [3.625, 13.625, 7.875, 18.875, 1.500, 1.506], mat: 'M-VIT-FLOOR' },
      { box: [10.625, 13.625, 7.500, 7.875, 1.500, 1.506], mat: 'M-VIT-FLOOR' },
      { box: [14.000, 26.000, 11.750, 23.250, 1.500, 1.506], mat: 'M-VIT-FLOOR' },
      { box: [23.000, 26.000, 11.375, 11.750, 1.500, 1.506], mat: 'M-VIT-FLOOR' },
      { box: [26.000, 26.375, 15.000, 18.875, 1.500, 1.506], mat: 'M-VIT-FLOOR' },
      { box: [26.375, 41.250, 15.000, 18.875, 1.500, 1.506], mat: 'M-VIT-FLOOR' },
      // Shaft alcove perimeter keeping shaft center open
      { box: [26.375, 27.625, 18.875, 23.250, 1.500, 1.506], mat: 'M-VIT-FLOOR' },
      { box: [32.375, 33.875, 18.875, 23.250, 1.500, 1.506], mat: 'M-VIT-FLOOR' },
      { box: [27.625, 32.375, 22.875, 23.250, 1.500, 1.506], mat: 'M-VIT-FLOOR' },
      { box: [27.625, 32.375, 18.875, 19.125, 1.500, 1.506], mat: 'M-VIT-FLOOR' },

      // Anti-skid matte tiles in Kitchen & Washrooms
      { box: [14.000, 26.000, 4.375, 11.375, 1.500, 1.506], mat: 'M-ANTISKID' },
      { box: [3.625, 13.625, 19.250, 23.250, 1.500, 1.506], mat: 'M-ANTISKID' },
      { box: [34.250, 41.250, 19.250, 23.250, 1.500, 1.506], mat: 'M-ANTISKID' },

      // Kota stone in Storeroom, Gate Landing, Garage floor & Garden walkway stones
      { box: [41.625, 49.250, 15.375, 23.250, 1.500, 1.506], mat: 'M-KOTA' },
      { box: [0.000, 3.750, 0.000, 7.500, 0.000, 0.008], mat: 'M-KOTA' },
      { box: [34.250, 49.250, -0.300, 14.000, 0.000, 0.008], mat: 'M-KOTA' }
    ];

    gfFloors.forEach(item => this._addOverlayBox(finGroup, item.box, item.mat));

    // Kota stone stepping pavers along Ground West Garden Z2 (leaving plush grass visible around each stone)
    for (let y = 8.4; y <= 21.5; y += 2.2) {
      this._addOverlayBox(finGroup, [0.95, 2.30, y, y + 1.25, 0.020, 0.032], 'M-KOTA');
    }

    // B. Glazed Ceramic Wall Dado Tiling + Decorative Border Band
    const gfDadoWalls = [
      // Kitchen South backsplash (2.25 ft high behind counter) & West backsplash
      [14.000, 24.250, 4.375, 4.385, 4.250, 6.500],
      [14.000, 14.010, 4.375, 11.375, 4.250, 6.500],

      // West Washroom Z5 (7 ft dado, clipped neatly beneath VT-1 ventilator)
      [3.625, 13.625, 23.240, 23.250, 1.500, 8.500],
      [3.625, 13.625, 19.250, 19.260, 1.500, 8.500],
      [3.625, 3.635, 19.250, 20.250, 1.500, 8.500],
      [3.625, 3.635, 20.250, 22.250, 1.500, 7.000],
      [3.625, 3.635, 22.250, 23.250, 1.500, 8.500],
      [13.615, 13.625, 21.750, 23.250, 1.500, 8.500],

      // East Washroom Z12 (7 ft dado, clipped cleanly beneath VT-2 ventilator & beside D3 door)
      [34.250, 37.000, 23.240, 23.250, 1.500, 8.500],
      [37.000, 39.000, 23.240, 23.250, 1.500, 7.000],
      [39.000, 41.250, 23.240, 23.250, 1.500, 8.500],
      [34.250, 34.260, 19.250, 23.250, 1.500, 8.500],
      [41.240, 41.250, 19.250, 23.250, 1.500, 8.500],
      [34.250, 38.750, 19.250, 19.260, 1.500, 8.500]
    ];
    gfDadoWalls.forEach(box => this._addOverlayBox(finGroup, box, 'M-DADO-CERAMIC'));

    // Decorative Indian Bathroom Dado Highlighter Border Band (~4 ft above GF plinth)
    const gfDadoBorders = [
      [3.636, 13.625, 23.237, 23.250, 5.200, 5.550],
      [3.636, 13.625, 19.250, 19.263, 5.200, 5.550],
      [3.625, 3.638, 19.250, 23.250, 5.200, 5.550],
      [13.612, 13.625, 21.750, 23.250, 5.200, 5.550],
      [34.250, 41.250, 23.237, 23.250, 5.200, 5.550],
      [34.250, 34.263, 19.250, 23.250, 5.200, 5.550],
      [41.237, 41.250, 19.250, 23.250, 5.200, 5.550],
      [34.250, 38.750, 19.250, 19.263, 5.200, 5.550]
    ];
    gfDadoBorders.forEach(box => this._addOverlayBox(finGroup, box, 'M-DADO-BORDER', { polygonOffsetFactor: -2 }));

    // C. Perimeter 4-inch Skirting in Bedrooms & Lobby
    const gfSkirt = [
      [3.625, 3.635, 7.875, 18.875, 1.506, 1.830],
      [3.625, 10.625, 7.875, 7.885, 1.506, 1.830],
      [13.615, 13.625, 7.875, 18.875, 1.506, 1.830],
      [3.625, 13.625, 18.865, 18.875, 1.506, 1.830],
      [14.000, 14.010, 11.750, 15.000, 1.506, 1.830],
      [14.000, 14.010, 18.875, 23.250, 1.506, 1.830],
      [14.000, 26.000, 23.240, 23.250, 1.506, 1.830],
      [25.990, 26.000, 11.750, 15.000, 1.506, 1.830],
      [25.990, 26.000, 18.875, 23.250, 1.506, 1.830]
    ];
    gfSkirt.forEach(box => this._addOverlayBox(finGroup, box, 'M-VIT-FLOOR'));

    mergeGroupByMaterial(finGroup);
    fg.add(finGroup);
  }

  _buildFirstFloorFinishes(fg) {
    const finGroup = new THREE.Group();
    finGroup.name = 'FF_SurfaceFinishes';

    // A. First Floor Finish Overlays (0.006 ft thick over Z = 12.000 floor plate)
    const ffFloors = [
      // Balconies F1 & F2 — kept strictly empty per spec, upgraded with clean anti-skid tiles
      { box: [-0.750, 14.000, -0.750, 4.000, 12.000, 12.006], mat: 'M-ANTISKID' },
      { box: [-0.750, 3.250, 4.000, 11.750, 12.000, 12.006], mat: 'M-ANTISKID' },

      // Kitchen F3 & Bathrooms F6, F11 (anti-skid matte tiles)
      { box: [3.625, 13.625, 4.375, 11.375, 12.000, 12.006], mat: 'M-ANTISKID' },
      { box: [11.000, 13.625, 4.000, 4.375, 12.000, 12.006], mat: 'M-ANTISKID' },
      { box: [17.625, 26.625, 19.250, 23.250, 12.000, 12.006], mat: 'M-ANTISKID' },
      { box: [32.875, 39.875, 19.250, 23.250, 12.000, 12.006], mat: 'M-ANTISKID' },

      // Master Bedroom, Child Bedroom, Lobby, Basin Niche, West Gallery, Hallway & Doorways (2x2 Vitrified)
      { box: [0.000, 13.625, 11.750, 23.250, 12.000, 12.006], mat: 'M-VIT-FLOOR' },
      { box: [13.625, 14.000, 11.750, 15.000, 12.000, 12.006], mat: 'M-VIT-FLOOR' },
      { box: [14.000, 26.000, 0.000, 18.875, 12.000, 12.006], mat: 'M-VIT-FLOOR' },
      { box: [14.000, 17.250, 18.875, 23.250, 12.000, 12.006], mat: 'M-VIT-FLOOR' },
      { box: [17.250, 27.000, 18.875, 19.250, 12.000, 12.006], mat: 'M-VIT-FLOOR' },
      { box: [26.000, 34.250, 15.000, 18.875, 12.000, 12.006], mat: 'M-VIT-FLOOR' },
      { box: [34.250, 39.875, 0.000, 18.875, 12.000, 12.006], mat: 'M-VIT-FLOOR' },
      { box: [40.250, 49.250, 9.375, 23.250, 12.000, 12.006], mat: 'M-VIT-FLOOR' },
      { box: [39.875, 40.250, 9.375, 12.875, 12.000, 12.006], mat: 'M-VIT-FLOOR' },
      { box: [39.875, 40.250, 6.500, 9.000, 12.000, 12.006], mat: 'M-VIT-FLOOR' },
      // Shaft outer collar margins (clearing GR-FL-*)
      { box: [27.000, 27.625, 18.875, 23.250, 12.000, 12.006], mat: 'M-VIT-FLOOR' },
      { box: [32.375, 32.500, 18.875, 23.250, 12.000, 12.006], mat: 'M-VIT-FLOOR' },
      { box: [27.625, 32.375, 18.875, 19.125, 12.000, 12.006], mat: 'M-VIT-FLOOR' },
      { box: [27.625, 32.375, 22.875, 23.250, 12.000, 12.006], mat: 'M-VIT-FLOOR' },

      // Mandir Floor — Pure White Veined Makrana Marble
      { box: [40.250, 49.250, 0.000, 9.000, 12.000, 12.007], mat: 'M-MARBLE-WHITE' }
    ];
    ffFloors.forEach(item => this._addOverlayBox(finGroup, item.box, item.mat));

    // B. 1F Kitchen Backsplash & Bathrooms 1 & 2 Ceramic Dado Cladding
    const ffDadoWalls = [
      // 1F Kitchen backsplash (between 14.75 counter & 18.25 cabinets; clips below WF-2 sill at 15.50)
      [3.625, 11.000, 4.375, 4.385, 14.750, 17.250],
      [3.625, 3.635, 4.375, 6.750, 14.750, 17.250],
      [3.625, 3.635, 6.750, 9.750, 14.750, 15.500],
      [3.625, 3.635, 9.750, 11.375, 14.750, 17.250],

      // Bathroom 1 (F6) 7 ft glazed dado clipped neatly around VF-1 & DF4
      [17.625, 22.800, 23.240, 23.250, 12.000, 19.000],
      [22.800, 24.800, 23.240, 23.250, 12.000, 17.500],
      [24.800, 26.625, 23.240, 23.250, 12.000, 19.000],
      [17.625, 17.635, 19.250, 23.250, 12.000, 19.000],
      [26.615, 26.625, 19.250, 23.250, 12.000, 19.000],
      [20.125, 26.625, 19.250, 19.260, 12.000, 19.000],

      // Bathroom 2 (F11) 7 ft glazed dado clipped cleanly around VF-2 & DF5
      [32.875, 35.400, 23.240, 23.250, 12.000, 19.000],
      [35.400, 37.400, 23.240, 23.250, 12.000, 17.500],
      [37.400, 39.875, 23.240, 23.250, 12.000, 19.000],
      [32.875, 32.885, 19.250, 23.250, 12.000, 19.000],
      [39.865, 39.875, 19.250, 23.250, 12.000, 19.000],
      [32.875, 37.125, 19.250, 19.260, 12.000, 19.000]
    ];
    ffDadoWalls.forEach(box => this._addOverlayBox(finGroup, box, 'M-DADO-CERAMIC'));

    // Decorative Indian Bathroom Dado Border Band (~4 ft above 1F slab)
    const ffDadoBorders = [
      [17.625, 26.625, 23.237, 23.250, 15.700, 16.050],
      [17.625, 17.638, 19.250, 23.250, 15.700, 16.050],
      [26.612, 26.625, 19.250, 23.250, 15.700, 16.050],
      [20.125, 26.625, 19.250, 19.263, 15.700, 16.050],
      [32.875, 39.875, 23.237, 23.250, 15.700, 16.050],
      [32.875, 32.888, 19.250, 23.250, 15.700, 16.050],
      [39.862, 39.875, 19.250, 23.250, 15.700, 16.050],
      [32.875, 37.125, 19.250, 19.263, 15.700, 16.050]
    ];
    ffDadoBorders.forEach(box => this._addOverlayBox(finGroup, box, 'M-DADO-BORDER', { polygonOffsetFactor: -2 }));

    // C. 1F Skirting & Mandir Marble Skirting
    const ffSkirts = [
      [0.000, 0.010, 11.750, 15.500, 12.006, 12.330],
      [0.000, 0.010, 19.500, 23.250, 12.006, 12.330],
      [0.000, 13.625, 23.240, 23.250, 12.006, 12.330],
      [40.250, 49.250, 23.240, 23.250, 12.006, 12.330],
      [49.240, 49.250, 9.375, 23.250, 12.006, 12.330],
      // Mandir marble base skirting
      [40.250, 49.250, 0.000, 0.010, 12.007, 12.350],
      [40.250, 49.250, 8.990, 9.000, 12.007, 12.350],
      [49.240, 49.250, 0.000, 3.000, 12.007, 12.350],
      [49.240, 49.250, 6.000, 9.000, 12.007, 12.350]
    ];
    ffSkirts.forEach((box, idx) => {
      this._addOverlayBox(finGroup, box, idx >= 5 ? 'M-MARBLE-WHITE' : 'M-VIT-FLOOR');
    });

    mergeGroupByMaterial(finGroup);
    fg.add(finGroup);

    // D. Terrace Open-Air Deck Tiles & Stone Parapet Coping (merged separately & registered in terraceMeshes + topRoofMeshes)
    const terGroup = new THREE.Group();
    terGroup.name = 'TER_SurfaceFinishes';
    const terraceTiles = [
      [14.500, 26.375, 0.000, 23.250, 22.500, 22.508],
      [26.375, 29.625, 0.000, 4.000, 22.500, 22.508],
      [26.375, 29.625, 11.375, 19.125, 22.500, 22.508],
      [29.625, 32.375, 0.000, 19.125, 22.500, 22.508],
      [32.375, 49.250, 0.000, 23.250, 22.500, 22.508],
      [26.375, 27.625, 19.125, 23.250, 22.500, 22.508],
      [27.625, 32.375, 22.875, 23.250, 22.500, 22.508]
    ];
    terraceTiles.forEach(box => this._addOverlayBox(terGroup, box, 'M-TERRACE-TILE'));

    // Granite / sandstone parapet coping stone along terrace parapets
    const parapetCopings = [
      [-0.040, 49.290, 23.210, 24.040, 25.750, 25.840],
      [49.210, 50.040, -0.790, 24.040, 25.750, 25.840],
      [14.460, 49.250, -0.790, 0.040, 25.750, 25.840]
    ];
    parapetCopings.forEach(box => this._addOverlayBox(terGroup, box, 'M-KOTA', { castShadow: true }));

    mergeGroupByMaterial(terGroup);
    for (const child of terGroup.children) {
      this.terraceMeshes.push(child);
      this.topRoofMeshes.push(child);
    }
    fg.add(terGroup);
  }

  _buildInclinedStairRailing({ name, xCad, p1Cad, p2Cad, posts }) {
    const s = WORLD_SCALE;
    const group = new THREE.Group();
    group.name = name;
    const ssMat = this.materials.get('M-STEEL-SS');

    const p1 = new THREE.Vector3(p1Cad[0] * s, p1Cad[1] * s, p1Cad[2] * s);
    const p2 = new THREE.Vector3(p2Cad[0] * s, p2Cad[1] * s, p2Cad[2] * s);

    const dir = new THREE.Vector3().subVectors(p2, p1);
    const railGeo = new THREE.CylinderGeometry(0.065 * s, 0.065 * s, dir.length(), 14);
    const railMesh = new THREE.Mesh(railGeo, ssMat);
    railMesh.position.addVectors(p1, p2).multiplyScalar(0.5);
    railMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    railMesh.castShadow = true;
    group.add(railMesh);

    const capGeo = new THREE.SphereGeometry(0.066 * s, 12, 10);
    [p1, p2].forEach(pt => {
      const cap = new THREE.Mesh(capGeo, ssMat);
      cap.position.copy(pt);
      group.add(cap);
    });

    const collarGeo = new THREE.CylinderGeometry(0.055 * s, 0.065 * s, 0.04 * s, 10);
    posts.forEach(({ ySpec, zBottom, zTop }) => {
      const postHeight = (zTop - zBottom) * s;
      if (postHeight <= 0.1 * s) return;
      const postGeo = new THREE.CylinderGeometry(0.025 * s, 0.025 * s, postHeight, 8);
      const postMesh = new THREE.Mesh(postGeo, ssMat);
      postMesh.position.set(xCad * s, ((zBottom + zTop) * 0.5) * s, -ySpec * s);
      postMesh.castShadow = true;
      group.add(postMesh);

      const collar = new THREE.Mesh(collarGeo, ssMat);
      collar.position.set(xCad * s, (zBottom + 0.02) * s, -ySpec * s);
      group.add(collar);
    });

    mergeGroupByMaterial(group);
    return group;
  }

  buildStairRailing() {
    const posts = [];
    for (let i = 0; i < 24; i++) {
      const ySpec = 4.1925 + 0.385 * i;
      const k = Math.min(12, Math.max(1, Math.floor((ySpec - 4.0) / 0.77) + 1));
      posts.push({
        ySpec,
        zBottom: 1.5 + 0.8077 * k,
        zTop: 5.308 + (ySpec - 4.385) * 1.0489 - 0.065,
      });
    }
    return this._buildInclinedStairRailing({
      name: 'StairRailing',
      xCad: 30.20,
      p1Cad: [30.20, 5.308, -4.385],
      p2Cad: [30.20, 14.192, -12.855],
      posts,
    });
  }

  buildUpperStairRailing() {
    const posts = [];
    const slope = 0.75 / 0.77;
    for (let i = 0; i < 26; i++) {
      const ySpec = 13.8175 - 0.385 * i;
      const k = Math.min(13, Math.max(1, Math.floor((14.01 - ySpec) / 0.77) + 1));
      posts.push({
        ySpec,
        zBottom: 12.0 + 0.75 * k,
        zTop: 15.75 + (13.625 - ySpec) * slope - 0.065,
      });
    }
    // Slight extension to meet Terrace stairwell edge parapet cleanly at Y=4.05 (Z=25.07)
    const yEndCad = 4.05;
    const zEndCad = 15.75 + (13.625 - yEndCad) * slope;
    return this._buildInclinedStairRailing({
      name: 'UpperStairRailing',
      xCad: 29.54,
      p1Cad: [29.54, 15.75, -13.625],
      p2Cad: [29.54, zEndCad, -yEndCad],
      posts,
    });
  }

  setRoofVisibility(visible) {
    const ffGroup = this.floorGroups.get('first_floor');
    const isFirstFloorActive = ffGroup ? ffGroup.visible : false;

    if (isFirstFloorActive) {
      this.topRoofMeshes.forEach(mesh => {
        mesh.visible = visible;
      });
      this.terraceMeshes.forEach(mesh => {
        mesh.visible = visible;
      });
      this.midSlabMeshes.forEach(mesh => {
        mesh.visible = true;
      });
    } else {
      this.midSlabMeshes.forEach(mesh => {
        mesh.visible = visible;
      });
    }
  }

  setFloorFilter(filter) {
    this.currentFloorFilter = filter;
    const gfGroup = this.floorGroups.get('ground_floor');
    const ffGroup = this.floorGroups.get('first_floor');

    if (filter === 'ground_floor') {
      if (gfGroup) gfGroup.visible = true;
      if (ffGroup) ffGroup.visible = false;
      this.midSlabMeshes.forEach(mesh => {
        mesh.visible = false;
      });
    } else if (filter === 'first_floor') {
      if (gfGroup) gfGroup.visible = false;
      if (ffGroup) ffGroup.visible = true;
      this.midSlabMeshes.forEach(mesh => {
        mesh.visible = true;
      });
      this.topRoofMeshes.forEach(mesh => {
        mesh.visible = false;
      });
      this.terraceMeshes.forEach(mesh => {
        mesh.visible = false;
      });
    } else {
      if (gfGroup) gfGroup.visible = true;
      if (ffGroup) ffGroup.visible = true;
      this.midSlabMeshes.forEach(mesh => {
        mesh.visible = true;
      });
      this.topRoofMeshes.forEach(mesh => {
        mesh.visible = true;
      });
      this.terraceMeshes.forEach(mesh => {
        mesh.visible = true;
      });
    }
  }

  getRoot() {
    return this.rootGroup;
  }
}
