import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { WORLD_SCALE } from '../config/constants.js';
import { mergeGroupByMaterial } from './GeometryBatcher.js';

export class FitoutBuilder {
  constructor(materialManager) {
    this.materials = materialManager;
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'FitoutRoot';

    // Category groups
    this.groups = {
      furniture: new THREE.Group(),
      doors: new THREE.Group(),
      windows: new THREE.Group(),
      gates: new THREE.Group(),
      lighting: new THREE.Group(),
      electrical: new THREE.Group(),
      vehicles: new THREE.Group(),
      garden: new THREE.Group(),
      fans: new THREE.Group()
    };

    // Label and add groups
    for (const [key, grp] of Object.entries(this.groups)) {
      grp.name = `Fitout_${key}`;
      this.rootGroup.add(grp);
    }

    // Fans tracking for rotation animation
    this.fans = [];

    // Animated warm Mandir diya flames & emissive accents
    this.mandirFlames = [];
    this.mandirAnimTime = 0;

    // All objects tracked for floor filtering
    this.allFitoutObjects = [];
    this.currentFloorFilter = 'all';

    // Fixed 6-light pool (always visible=true to eliminate Firefox WebGL shader recompilation spikes)
    this.maxActiveLights = 6;
    this.lightPool = [];
    this.lightSources = [];
    this.lightUpdateTimer = 0;
    this.interiorLightMultiplier = 0.85;

    this.furnitureVisible = true;
    this.televisions = [];
    this._sharedMats = new Map();
    this._lightSlotsTemp = [];
    this._staticBatches = null;
  }

  _sharedMat(key, factory) {
    if (!this._sharedMats.has(key)) {
      this._sharedMats.set(key, factory());
    }
    return this._sharedMats.get(key);
  }

  _addStaticToBatch(category, floorKey, obj) {
    const cat = this.groups[category] ? category : 'furniture';
    const floor = floorKey || 'first_floor';
    const key = `${cat}|${floor}`;
    if (!this._staticBatches) this._staticBatches = new Map();
    if (!this._staticBatches.has(key)) {
      const batch = new THREE.Group();
      batch.name = `FitoutBatch_${cat}_${floor}`;
      batch.userData = { floor };
      this._staticBatches.set(key, { category: cat, group: batch });
    }
    this._staticBatches.get(key).group.add(obj);
  }

  buildFitout(fitoutData, fansData = [], lightsData = []) {
    this._staticBatches = new Map();

    // 1. Build box-based fitout items and bucket static items per (category, floor)
    fitoutData.forEach(item => {
      const mesh = this.createFitoutMesh(item);
      if (!mesh) return;
      if (!mesh.userData) mesh.userData = {};
      if (!mesh.userData.floor && item.floor) {
        mesh.userData.floor = item.floor;
      }

      const cat = item.category || 'furniture';
      if (item.id === 'LOB-08' || item.id === 'LB-08') {
        this.allFitoutObjects.push(mesh);
        (this.groups[cat] || this.groups.furniture).add(mesh);
        return;
      }

      this._addStaticToBatch(cat, mesh.userData.floor || 'first_floor', mesh);
    });

    // 2. Build ceiling fans (detailed 3D assemblies)
    fansData.forEach(fanSpec => {
      const fanObj = this.createCeilingFan(fanSpec);
      this.groups.fans.add(fanObj.root);
      this.fans.push(fanObj);
      this.allFitoutObjects.push(fanObj.root);
    });

    // 3. Build ceiling lights (recessed LED panels + pooled point lights)
    lightsData.forEach(lightSpec => {
      const lightObj = this.createCeilingLight(lightSpec);
      this.groups.lighting.add(lightObj.mesh);
      this.allFitoutObjects.push(lightObj.mesh);
    });

    // 4. Add non-blocking Typical Indian Home Showcase staging accents (rugs, wall art, toran, Tulsi Vrindavan)
    this._buildIndianShowcaseAccents();

    // Merge static fitout once per (category, floor) excluding animated mandir/diya flames
    const excludeFlames = new Set(this.mandirFlames);
    for (const { category, group } of this._staticBatches.values()) {
      mergeGroupByMaterial(group, { excludeMeshes: excludeFlames, copyUserData: true });
      this.allFitoutObjects.push(group);
      (this.groups[category] || this.groups.furniture).add(group);
    }
    this._staticBatches = null;

    // Initialize fixed pool of 6 active point lights on rootGroup so hiding luminaire panels keeps lighting active
    for (let i = 0; i < this.maxActiveLights; i++) {
      const pl = new THREE.PointLight(0xfff1d6, 0, 22 * WORLD_SCALE, 2.0);
      pl.visible = true;
      pl.name = `PooledPointLight_${i}`;
      this.rootGroup.add(pl);
      this.lightPool.push(pl);
    }

    return this.rootGroup;
  }

  setInteriorLightMultiplier(mult) {
    this.interiorLightMultiplier = mult;
    this.lightUpdateTimer = 1.0; // trigger immediate refresh on next frame
  }

  createFitoutMesh(item) {
    // Skip door leaves, handles, boundary gates, toilets (WCs), curtains, wardrobes, cupboards, and bedside nightstands because they are dynamically built and animated by DoorManager, FurnitureManager, CurtainManager & StorageManager
    if (
      item.type === 'door_leaf' ||
      item.type === 'door-leaf' ||
      item.id === 'TER-GYM-DR-GLZ-SLD' ||
      item.id === 'D6-HANDLE' ||
      item.category === 'gates' ||
      item.type === 'gate' ||
      item.id === 'WW-01' ||
      item.id === 'EW-01' ||
      item.id === 'B1-01' ||
      item.id === 'B2-01' ||
      item.id === 'WW-06' ||
      item.id === 'EW-06' ||
      item.id === 'B1-06' ||
      item.id === 'B1-07' ||
      item.id === 'B1-08' ||
      item.id === 'B2-06' ||
      item.id === 'B2-07' ||
      item.id === 'B2-08' ||
      item.material === 'M-FABRIC-CURTAIN' ||
      item.id === 'BED-06' ||
      item.id === 'BED-07' ||
      item.id === 'BED-08' ||
      item.id === 'KIT-09' ||
      item.id === 'KIT-10' ||
      item.id === 'MB-06' ||
      item.id === 'MB-07' ||
      item.id === 'MB-08' ||
      item.id === 'CH-05' ||
      item.id === 'CH-06' ||
      item.id === 'CH-07' ||
      item.id === 'POR-01' ||
      item.id === 'GAR-01' ||
      item.id === 'GAR-02' ||
      item.id === 'GAR-03' ||
      item.id === 'GAR-04' ||
      item.id === 'GAR-05' ||
      item.id === 'GAR-06' ||
      item.id === 'GAR-07' ||
      item.id === 'KIT-06' ||
      item.id === 'KF-06' ||
      item.id === 'HW-04' ||
      item.id === 'KIT-01' ||
      item.id === 'KIT-03' ||
      item.id === 'KF-01' ||
      item.id === 'KF-03' ||
      item.id === 'DIN-02' ||
      item.id === 'DIN-03' ||
      item.id === 'DIN-04' ||
      item.id === 'DIN-05' ||
      item.id === 'LOB-10' ||
      item.id === 'LOB-11' ||
      item.id === 'LOB-12' ||
      item.id === 'LOB-13' ||
      item.id === 'LB-10' ||
      item.id === 'LB-11' ||
      item.id === 'LB-12' ||
      item.id === 'LB-13' ||
      item.id === 'CH-12'
    ) {
      return null;
    }

    let [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const s = WORLD_SCALE;

    // Specialized Washing Machine 3D Appliance model for First Floor Hallway
    if (item.id === 'HW-06') {
      return this.createWashingMachine(item);
    }

    // Specialized Refrigerator 3D Appliance model for Kitchens
    if (item.id === 'KIT-11' || item.id === 'KF-11') {
      return this.createRefrigerator(item);
    }

    // Specialized 55-inch Ultra-Slim Smart TVs (OLED Panel, Bezel, Soundbar, Wall Mount)
    if (item.id === 'LOB-08' || item.id === 'LB-08') {
      return this.createTelevision(item);
    }

    // Specialized Modern TV Media Consoles (Elevated Tapered Legs, Open AV Cubby, Brass Pulls)
    if (item.id === 'LOB-07' || item.id === 'LB-07') {
      return this.createTVCabinet(item);
    }

    // Specialized Modern Dining Tables
    if (item.id === 'DIN-01' || item.id === 'LOB-09' || item.id === 'LB-09') {
      return this.createDiningTable(item);
    }

    // Specialized Modern Dining Chairs
    if (
      item.id === 'DIN-06' ||
      item.id === 'DIN-07' ||
      item.id === 'DIN-08' ||
      item.id === 'DIN-09' ||
      item.id === 'LOB-14' ||
      item.id === 'LOB-15' ||
      item.id === 'LOB-16' ||
      item.id === 'LOB-17' ||
      item.id === 'LB-14' ||
      item.id === 'LB-15' ||
      item.id === 'LB-16' ||
      item.id === 'LB-17' ||
      item.id === 'LB-18' ||
      item.id === 'LB-19'
    ) {
      return this.createDiningChair(item);
    }

    // Specialized Modern Coffee Tables
    if (item.id === 'LOB-06' || item.id === 'LB-06') {
      return this.createCoffeeTable(item);
    }

    // Specialized Study Desk Chair
    if (item.id === 'CH-11') {
      return this.createStudyChair(item);
    }

    // Specialized Stainless Steel Kitchen Sinks (Double Hollow Basins & Strainers)
    if (item.id === 'KIT-05' || item.id === 'KF-05') {
      return this.createKitchenSink(item);
    }

    // Specialized Hallway Vanity Base Cabinet & Oval-Cutout Granite Countertop
    if (item.id === 'HW-01') {
      return this.createHallwayVanityCabinet(item);
    }
    if (item.id === 'HW-02') {
      return this.createHallwayVanityTop(item);
    }

    // Specialized Ceramic Washbasins (Hollow Contoured Bowl, Pop-Up Stopper & Overflow)
    if (
      item.id === 'WW-02' ||
      item.id === 'EW-02' ||
      item.id === 'NB-01' ||
      item.id === 'B1-02' ||
      item.id === 'B2-02' ||
      item.id === 'HW-03'
    ) {
      return this.createBathroomBasin(item);
    }

    // Specialized Ceramic Basin Pedestals (Tapered Fluted Column Shaft)
    if (
      item.id === 'WW-03' ||
      item.id === 'EW-03' ||
      item.id === 'NB-02' ||
      item.id === 'B1-03' ||
      item.id === 'B2-03'
    ) {
      return this.createBasinPedestal(item);
    }

    // Specialized Mandir Shrine with holy mandir.jpg photo (exact 4166:2136 aspect ratio)
    if (item.id === 'MD-02') {
      return this.createMandirShrine(item);
    }

    // Specialized Mandir Marble Altar Platform
    if (item.id === 'MD-01') {
      return this.createMandirPlatform(item);
    }

    // Specialized Mandir Traditional Brass Oil Lamps (Diyas / Samai)
    if (item.id === 'MD-03' || item.id === 'MD-04') {
      return this.createBrassDiya(item);
    }

    // Specialized Rooftop Water Tank (Sintex Cylindrical Ribbed Tank + Lid)
    if (item.id === 'TER-WATER-TANK') {
      return this.createWaterTank(item);
    }

    // Specialized Gym Treadmill
    if (item.id === 'TER-GYM-TREADMILL') {
      return this.createGymTreadmill(item);
    }

    // Specialized Gym Weight Bench
    if (item.id === 'TER-GYM-BENCH') {
      return this.createGymBench(item);
    }

    // Specialized Gym Dumbbell Rack & Dumbbells
    if (item.id === 'TER-GYM-DBRACK') {
      return this.createDumbbellRack(item);
    }

    // Specialized Yoga Mats
    if (item.type === 'yoga_mat') {
      return this.createYogaMat(item);
    }

    // Specialized Flower Pots & Planters
    if (item.type === 'flower_pot') {
      return this.createFlowerPot(item);
    }

    // Specialized Gym Sliding Glass Patio Doors & Glazed Transom Header
    if (item.type === 'gym_sliding_panel') {
      return this.createGymSlidingDoorPanel(item);
    }
    if (item.type === 'gym_transom') {
      return this.createGymTransomWindow(item);
    }

    // Specialized Gym High-Visibility Ventilator & Exhaust Unit
    if (item.type === 'gym_exhaust_unit') {
      return this.createGymVentilator(item);
    }

    // Specialized Rooftop Wind Turbine / Mushroom Vent Cowl
    if (item.type === 'roof_turbine_vent') {
      return this.createRoofTurbineVent(item);
    }

    // Specialized 4-Burner Glass Gas Hobs (Kitchen GF & 1F)
    if (item.id === 'KIT-07' || item.id === 'KF-07') {
      return this.createGasHob(item);
    }

    // Specialized Kitchen Upper Wall Cabinets (Shaker Doors + Chrome Handles)
    if (item.id === 'KIT-08' || item.id === 'KF-08' || item.id === 'KF-09' || item.id === 'KF-10') {
      return this.createUpperCabinet(item);
    }

    // Specialized Bed Components (Teak Raised Bedsteads, Jaipuri Quilted Mattresses, Headboards, Cushions)
    if (/^(BED|MB|CH)-0[1-5]$/.test(item.id) && item.id !== 'CH-05') {
      return this.createBedComponent(item);
    }

    // Specialized Sofa Components (Living Room & 1F Lobby Tailored Cushions + Throw Pillows)
    if (/^(LOB|LB)-0[1-5]$/.test(item.id)) {
      return this.createSofaComponent(item);
    }

    // Specialized Mirrors (Backlit Halo & Sleek Bezel Trim)
    if (item.material === 'M-MIRROR' || item.type === 'mirror') {
      return this.createMirrorAssembly(item);
    }

    // Specialized Electric Water Geysers (Rounded Cylinder & Pipes)
    if (/^(WW|EW|B1|B2)-05$/.test(item.id)) {
      return this.createGeyserUnit(item);
    }

    // Specialized Rain Shower Heads
    if (/^(WW|EW|B1|B2)-06$/.test(item.id)) {
      return this.createShowerHead(item);
    }

    // Specialized Child Bedroom Bookshelf, Study Desk & Master Dressing Unit
    if (item.id === 'CH-13') {
      return this.createBookshelf(item);
    }
    if (item.id === 'CH-08') {
      return this.createStudyDeskTop(item);
    }
    if (item.id === 'MB-09' || item.id === 'MB-11') {
      return this.createDressingUnit(item);
    }

    // Specialized Storeroom Steel Shelving Racks (with Organizer Storage Bins)
    if (item.id === 'STO-01' || item.id === 'STO-02') {
      return this.createStorageRack(item);
    }

    // Multi-part Windows (Sliding Aluminum Frame, Granite Sill, Glass & Exterior MS Safety Grill) & Louvered Ventilators
    if (item.type === 'window' || item.type === 'ventilator') {
      return this.createWindowAssembly(item);
    }

    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin; // Spec Z -> Three.js Y
    const sizeZ = ymax - ymin; // Spec Y -> Three.js Z

    const geo = new THREE.BoxGeometry(sizeX, sizeY, sizeZ);
    const mat = this.materials.get(item.material);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData = item;

    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = - (ymin + ymax) / 2;

    mesh.position.set(posX, posY, posZ);

    // Cast shadows only on substantial opaque furniture/doors/vehicles (avoid EdgesGeometry bloat)
    const isGlass = item.material && item.material.includes('GLASS');
    if (!isGlass && item.category !== 'lighting' && item.category !== 'electrical') {
      mesh.receiveShadow = true;
      if (item.category === 'furniture' || item.category === 'doors' || item.category === 'vehicles') {
        const isTiny = (sizeX <= 0.085 * s && sizeZ <= 0.085 * s) || (sizeX <= 0.085 * s && sizeY <= 0.085 * s) || (sizeY <= 0.085 * s && sizeZ <= 0.085 * s);
        if (!isTiny) {
          mesh.castShadow = true;
        }
      }
    }

    return mesh;
  }

  createCeilingFan(spec) {
    const s = WORLD_SCALE;
    const root = new THREE.Group();
    root.name = `Fan_${spec.id}`;
    root.userData = spec;

    const chromeMat = this.materials.get('M-CHROME');
    const brassMat = this.materials.get('M-BRASS');
    const bladeMat = this.materials.get('M-WOOD-DARK');

    // Support multi-floor: ceilZ is the unscaled spec Z of the ceiling underside.
    const ceilZ = (spec.ceilZ !== undefined) ? spec.ceilZ : 11.50;

    // 1. Slab Canopy — centred at ceilZ - 0.125
    const canopyGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.22, 16);
    const canopy = new THREE.Mesh(canopyGeo, chromeMat);
    canopy.position.set(0, ceilZ - 0.11, 0);
    root.add(canopy);

    // 2. Down-rod — from ceilZ - 0.75 to ceilZ - 0.22
    const rodGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.52, 12);
    const rod = new THREE.Mesh(rodGeo, chromeMat);
    rod.position.set(0, ceilZ - 0.48, 0);
    root.add(rod);

    // 3. Central Motor Hub with Brass Decorative Ring
    const hubGeo = new THREE.CylinderGeometry(0.32, 0.30, 0.16, 20);
    const hub = new THREE.Mesh(hubGeo, chromeMat);
    hub.position.set(0, ceilZ - 0.825, 0);
    root.add(hub);

    const collarGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.035, 20);
    const collar = new THREE.Mesh(collarGeo, brassMat);
    collar.position.set(0, ceilZ - 0.78, 0);
    root.add(collar);

    // 4. Rotating Blade Assembly — Aerodynamic wood blades + brass blade shanks
    const bladeAssembly = new THREE.Group();
    bladeAssembly.position.set(0, ceilZ - 0.875, 0);

    const bladeLength = 1.66;
    const bladeWidth = 0.42;
    const bladeThickness = 0.028;
    const bladeGeo = new RoundedBoxGeometry(bladeLength, bladeThickness, bladeWidth, 2, 0.01);
    const shankGeo = new THREE.BoxGeometry(0.32, 0.038, 0.10);

    for (let i = 0; i < 3; i++) {
      const angle = (i * 2 * Math.PI) / 3;
      const bladeHolder = new THREE.Group();
      bladeHolder.rotation.y = -angle;

      const shank = new THREE.Mesh(shankGeo, brassMat);
      shank.position.set(0.38, 0.01, 0);
      bladeHolder.add(shank);

      const bladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
      bladeMesh.position.set(0.30 + bladeLength / 2, 0, 0);
      bladeMesh.rotation.x = 0.08; // subtle fan blade pitch
      bladeMesh.castShadow = false;
      bladeHolder.add(bladeMesh);

      bladeAssembly.add(bladeHolder);
    }

    mergeGroupByMaterial(bladeAssembly);
    root.add(bladeAssembly);
    mergeGroupByMaterial(root, { excludeMeshes: new Set([bladeAssembly]) });

    root.scale.set(s, s, s);
    root.position.set(spec.cx, 0, -spec.cy_spec);

    return {
      id: spec.id,
      root: root,
      bladeGroup: bladeAssembly
    };
  }

  createCeilingLight(spec) {
    const { cx, cy_spec, sizeX, sizeY, id } = spec;
    const s = WORLD_SCALE;
    const ceilZ = (spec.ceilZ !== undefined) ? spec.ceilZ : 11.50;

    // Group: sleek anodized trim collar + glowing warm acrylic diffuser
    const panelGroup = new THREE.Group();
    panelGroup.name = `LightPanel_${id}`;
    panelGroup.userData = spec;
    const posY = (ceilZ - 0.025) * s;
    panelGroup.position.set(cx, posY, -cy_spec);

    const trimMat = this.materials.get('M-STEEL-SS');
    const bezelGeo = new THREE.BoxGeometry(sizeX + 0.08 * s, 0.038 * s, sizeY + 0.08 * s);
    const bezel = new THREE.Mesh(bezelGeo, trimMat);
    bezel.position.y = 0.008 * s;
    panelGroup.add(bezel);

    const panelHeight = 0.045 * s;
    const geo = new THREE.BoxGeometry(sizeX, panelHeight, sizeY);
    const mat = this.materials.get('M-LIGHT-PANEL');
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = false;
    panelGroup.add(mesh);

    // Calibrated Indian interior room color temperatures & physical intensities (decay=2)
    let color = 0xfff0d4; // Cozy warm bedrooms & living (3400K)
    let baseIntensity = 25.0;
    const uid = (id || '').toUpperCase();
    if (uid.includes('MD')) {
      color = 0xffdfa8; // Warm golden Mandir (3000K)
      baseIntensity = 24.0;
    } else if (uid.includes('KIT') || uid.includes('KF') || uid.includes('HALL')) {
      color = 0xfff8ec; // Neutral clean work light (4000K)
      baseIntensity = 24.0;
    } else if (uid.includes('WW') || uid.includes('EW') || uid.includes('B1') || uid.includes('B2') || uid.includes('GAR')) {
      color = 0xf5f9ff; // Clean bright washroom & utility light (4500K)
      baseIntensity = 21.0;
    }

    this.lightSources.push({
      id: id,
      floor: spec.floor,
      position: new THREE.Vector3(cx, (ceilZ - 0.45) * s, -cy_spec),
      color,
      baseIntensity,
      distance: 22 * s,
      decay: 2.0
    });

    return { mesh: panelGroup };
  }

  _isNodeVisibleInHierarchy(node) {
    let cur = node;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  }

  update(delta, cameraPos, tvGlowLight = null) {
    // 1. Rotate visible ceiling fan blades
    if (this.groups.fans.visible) {
      const spinSpeed = 3.2;
      for (let i = 0; i < this.fans.length; i++) {
        const fan = this.fans[i];
        if (fan.root.visible) {
          fan.bladeGroup.rotation.y += delta * spinSpeed;
        }
      }
    }

    // 2. Gentle organic flicker for visible Mandir oil lamp flames
    if (this.mandirFlames.length > 0) {
      this.mandirAnimTime += delta;
      for (let i = 0; i < this.mandirFlames.length; i++) {
        const f = this.mandirFlames[i];
        if (!this._isNodeVisibleInHierarchy(f)) continue;
        const flicker = 0.92 + 0.14 * Math.sin(this.mandirAnimTime * 9.5 + i * 2.1) * Math.cos(this.mandirAnimTime * 5.7 + i);
        f.scale.set(1, flicker, 1);
      }
    }

    // 3. Fixed-size 6-PointLight Pool Assignment (zero-alloc top-K scan, slots 0..4 rooms + slot 5 TV accent)
    if (cameraPos && this.lightSources.length > 0) {
      this.lightUpdateTimer += delta;
      if (this.lightUpdateTimer >= 0.08) {
        this.lightUpdateTimer = 0;

        const roomSlots = tvGlowLight ? this.maxActiveLights - 1 : this.maxActiveLights;
        const filter = this.currentFloorFilter;
        const checkFloor = Boolean(filter && filter !== 'all');
        const top = this._lightSlotsTemp;
        top.length = 0;

        for (let i = 0; i < this.lightSources.length; i++) {
          const src = this.lightSources[i];
          if (checkFloor && src.floor && src.floor !== filter) continue;
          const dSq = src.position.distanceToSquared(cameraPos);
          src._distSq = dSq;

          if (top.length < roomSlots || dSq < top[top.length - 1]._distSq) {
            let pos = top.length < roomSlots ? top.length : top.length - 1;
            while (pos > 0 && dSq < top[pos - 1]._distSq) {
              top[pos] = top[pos - 1];
              pos--;
            }
            top[pos] = src;
          }
        }

        const count = top.length;
        for (let i = 0; i < count; i++) {
          const src = top[i];
          const pl = this.lightPool[i];
          pl.position.copy(src.position);
          pl.color.set(src.color);
          pl.distance = src.distance;
          pl.decay = src.decay;
          const flick = src.flicker ? (0.94 + 0.10 * Math.sin(this.mandirAnimTime * 7.5)) : 1.0;
          pl.intensity = (src.baseIntensity ?? src.intensity ?? 22.0) * this.interiorLightMultiplier * flick;
          pl.visible = true;
        }
        for (let i = count; i < roomSlots; i++) {
          this.lightPool[i].intensity = 0;
        }

        if (tvGlowLight && this.lightPool[this.maxActiveLights - 1]) {
          const tvPl = this.lightPool[this.maxActiveLights - 1];
          tvPl.position.copy(tvGlowLight.position);
          tvPl.color.set(tvGlowLight.color);
          tvPl.distance = tvGlowLight.distance;
          tvPl.decay = tvGlowLight.decay;
          tvPl.intensity = tvGlowLight.intensity * Math.max(0.6, this.interiorLightMultiplier);
          tvPl.visible = true;
        }
      }
    }
  }

  setFloorFilter(filter) {
    this.currentFloorFilter = filter;
    this.lightUpdateTimer = 1.0;
    this.allFitoutObjects.forEach(obj => {
      const floor = obj.userData?.floor;
      if (!floor) return;
      if (filter === 'all') {
        obj.visible = true;
      } else {
        obj.visible = (floor === filter);
      }
    });
  }

  setFurnitureVisibility(visible) {
    this.furnitureVisible = visible;
    this.groups.furniture.visible = visible;
    this.groups.vehicles.visible = visible;
    this.groups.garden.visible = visible;
    this.groups.fans.visible = visible;
  }

  toggleFurniture() {
    this.setFurnitureVisibility(!this.furnitureVisible);
    return this.furnitureVisible;
  }

  setDoorsVisibility(visible) {
    this.groups.doors.visible = visible;
  }

  setWindowsVisibility(visible) {
    this.groups.windows.visible = visible;
  }

  setGatesVisibility(visible) {
    this.groups.gates.visible = visible;
  }

  setLightingVisibility(visible) {
    this.groups.lighting.visible = visible;
  }

  createWashingMachine(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin; // Spec Z -> 3js Y
    const sizeZ = ymax - ymin; // Spec Y -> 3js Z

    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);

    const group = new THREE.Group();
    group.name = 'WashingMachine_HW-06';
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const whiteMat = this.materials.get('M-SANITARY-WHITE');
    const chromeMat = this.materials.get('M-CHROME');
    const darkGreyMat = this.materials.get('M-STEEL-GREY');
    const ssMat = this.materials.get('M-STEEL-SS');

    // 1. Main Casing Body
    const bodyGeo = new THREE.BoxGeometry(sizeX * 0.98, sizeY * 0.88, sizeZ * 0.94);
    const body = new THREE.Mesh(bodyGeo, whiteMat);
    body.position.set(0, -sizeY * 0.03, sizeZ * 0.02);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // 2. Top Countertop / Lid (crisp top panel with slight bevel appearance)
    const topGeo = new THREE.BoxGeometry(sizeX, sizeY * 0.06, sizeZ);
    const top = new THREE.Mesh(topGeo, whiteMat);
    top.position.set(0, sizeY * 0.47, 0);
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);

    // 3. Bottom Recessed Plinth / Kickplate
    const plinthGeo = new THREE.BoxGeometry(sizeX * 0.96, sizeY * 0.08, sizeZ * 0.92);
    const plinth = new THREE.Mesh(plinthGeo, darkGreyMat);
    plinth.position.set(0, -sizeY * 0.45, -sizeZ * 0.02);
    plinth.receiveShadow = true;
    group.add(plinth);

    // Bottom service drain filter hatch (round cap on right bottom)
    const filterGeo = new THREE.CylinderGeometry(sizeX * 0.04, sizeX * 0.04, sizeZ * 0.02, 16);
    filterGeo.rotateX(Math.PI / 2);
    const filterCap = new THREE.Mesh(filterGeo, darkGreyMat);
    filterCap.position.set(sizeX * 0.32, -sizeY * 0.45, -sizeZ * 0.49);
    group.add(filterCap);

    // 4. Upper Control Fascia
    const fasciaGeo = new THREE.BoxGeometry(sizeX * 0.96, sizeY * 0.20, sizeZ * 0.02);
    const fasciaMat = this._sharedMat('wm_fascia', () => new THREE.MeshStandardMaterial({ color: 0x1c2024, roughness: 0.3, metalness: 0.3 }));
    const fascia = new THREE.Mesh(fasciaGeo, fasciaMat);
    fascia.position.set(0, sizeY * 0.33, -sizeZ * 0.485);
    group.add(fascia);

    // Detergent dispenser drawer (left)
    const drawerGeo = new THREE.BoxGeometry(sizeX * 0.30, sizeY * 0.14, sizeZ * 0.02);
    const drawer = new THREE.Mesh(drawerGeo, whiteMat);
    drawer.position.set(-sizeX * 0.30, sizeY * 0.33, -sizeZ * 0.495);
    group.add(drawer);
    const drawerHandleGeo = new THREE.BoxGeometry(sizeX * 0.18, sizeY * 0.02, sizeZ * 0.015);
    const drawerHandle = new THREE.Mesh(drawerHandleGeo, darkGreyMat);
    drawerHandle.position.set(-sizeX * 0.30, sizeY * 0.33 - sizeY * 0.045, -sizeZ * 0.505);
    group.add(drawerHandle);

    // Rotary cycle selector knob (center)
    const knobGeo = new THREE.CylinderGeometry(sizeX * 0.06, sizeX * 0.06, sizeZ * 0.03, 24);
    knobGeo.rotateX(Math.PI / 2);
    const knob = new THREE.Mesh(knobGeo, chromeMat);
    knob.position.set(0, sizeY * 0.33, -sizeZ * 0.50);
    group.add(knob);
    const pipGeo = new THREE.BoxGeometry(sizeX * 0.008, sizeY * 0.02, sizeZ * 0.01);
    const pipMat = this._sharedMat('wm_pip', () => new THREE.MeshBasicMaterial({ color: 0x00d2ff }));
    const pip = new THREE.Mesh(pipGeo, pipMat);
    pip.position.set(0, sizeY * 0.35, -sizeZ * 0.515);
    group.add(pip);

    // Digital LED display screen (right)
    const displayGeo = new THREE.BoxGeometry(sizeX * 0.28, sizeY * 0.12, sizeZ * 0.01);
    const displayMat = this._sharedMat('wm_display', () => new THREE.MeshStandardMaterial({
      color: 0x040e14,
      roughness: 0.1,
      emissive: 0x003b46,
      emissiveIntensity: 0.5
    }));
    const display = new THREE.Mesh(displayGeo, displayMat);
    display.position.set(sizeX * 0.30, sizeY * 0.34, -sizeZ * 0.495);
    group.add(display);

    // Glowing cyan readout segment
    const ledGeo = new THREE.PlaneGeometry(sizeX * 0.18, sizeY * 0.045);
    const ledMat = this._sharedMat('wm_led', () => new THREE.MeshBasicMaterial({ color: 0x00f0ff }));
    const led = new THREE.Mesh(ledGeo, ledMat);
    led.position.set(sizeX * 0.30, sizeY * 0.34, -sizeZ * 0.489);
    group.add(led);

    // 5. Front Porthole Door & Drum Assembly
    const doorY = -sizeY * 0.08;
    const doorZ = -sizeZ * 0.485;

    // Recessed drum cavity (interior cylinder visible through glass)
    const drumCavityGeo = new THREE.CylinderGeometry(sizeX * 0.28, sizeX * 0.28, sizeZ * 0.12, 28, 1, true);
    drumCavityGeo.rotateX(Math.PI / 2);
    const drumCavity = new THREE.Mesh(drumCavityGeo, ssMat);
    drumCavity.position.set(0, doorY, doorZ + sizeZ * 0.06);
    group.add(drumCavity);

    // Drum rear backplate
    const drumBackGeo = new THREE.CircleGeometry(sizeX * 0.28, 28);
    const drumBack = new THREE.Mesh(drumBackGeo, ssMat);
    drumBack.position.set(0, doorY, doorZ + sizeZ * 0.12);
    group.add(drumBack);

    // Outer door chrome bezel ring
    const bezelGeo = new THREE.TorusGeometry(sizeX * 0.30, sizeX * 0.035, 16, 36);
    const bezel = new THREE.Mesh(bezelGeo, chromeMat);
    bezel.position.set(0, doorY, doorZ - sizeZ * 0.01);
    bezel.castShadow = true;
    group.add(bezel);

    // Inner dark bezel ring
    const innerBezelGeo = new THREE.TorusGeometry(sizeX * 0.26, sizeX * 0.018, 12, 32);
    const innerBezel = new THREE.Mesh(innerBezelGeo, darkGreyMat);
    innerBezel.position.set(0, doorY, doorZ - sizeZ * 0.008);
    group.add(innerBezel);

    // Smoked dark curved porthole glass window
    const glassGeo = new THREE.CylinderGeometry(sizeX * 0.25, sizeX * 0.23, sizeZ * 0.02, 32);
    glassGeo.rotateX(Math.PI / 2);
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x141e24,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.78
    });
    const glass = new THREE.Mesh(glassGeo, glassMat);
    glass.position.set(0, doorY, doorZ - sizeZ * 0.005);
    group.add(glass);

    // Ergonomic door pull handle (on right side of door bezel)
    const handleGeo = new THREE.BoxGeometry(sizeX * 0.02, sizeY * 0.09, sizeZ * 0.03);
    const handle = new THREE.Mesh(handleGeo, darkGreyMat);
    handle.position.set(sizeX * 0.31, doorY, doorZ - sizeZ * 0.025);
    handle.castShadow = true;
    group.add(handle);

    // Door hinge block (on left side)
    const hingeGeo = new THREE.BoxGeometry(sizeX * 0.02, sizeY * 0.06, sizeZ * 0.02);
    const hinge = new THREE.Mesh(hingeGeo, chromeMat);
    hinge.position.set(-sizeX * 0.31, doorY, doorZ - sizeZ * 0.01);
    group.add(hinge);

    return group;
  }

  createRefrigerator(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin; // CAD Z -> Three.js Y
    const sizeZ = ymax - ymin; // CAD Y -> Three.js Z

    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);

    // KF-11 faces South (+Z in Three.js), KIT-11 faces North (-Z in Three.js)
    const frontDirZ = (item.id === 'KF-11') ? 1 : -1;

    const group = new THREE.Group();
    group.name = `Refrigerator_${item.id}`;
    group.position.set(posX, posY, posZ);

    // Premium appliance materials
    const bodyMat = this.materials.get('M-STEEL-SS') || new THREE.MeshStandardMaterial({
      color: 0xc4c7cb,
      metalness: 0.85,
      roughness: 0.22
    });
    const darkAccentMat = new THREE.MeshStandardMaterial({
      color: 0x1a1e22,
      roughness: 0.40,
      metalness: 0.20
    });
    const chromeMat = this.materials.get('M-CHROME') || new THREE.MeshStandardMaterial({
      color: 0xe8e8e8,
      metalness: 0.95,
      roughness: 0.10
    });
    const gasketMat = new THREE.MeshStandardMaterial({
      color: 0x111315,
      roughness: 0.80
    });

    // 1. Recessed Base Plinth with Leveling Feet
    const plinthH = sizeY * 0.04;
    const plinthGeo = new THREE.BoxGeometry(sizeX * 0.96, plinthH, sizeZ * 0.92);
    const plinth = new THREE.Mesh(plinthGeo, darkAccentMat);
    plinth.position.set(0, -sizeY / 2 + plinthH / 2, -frontDirZ * sizeZ * 0.02);
    plinth.receiveShadow = true;
    group.add(plinth);

    // Leveling feet
    [-sizeX * 0.40, sizeX * 0.40].forEach(fx => {
      const footGeo = new THREE.CylinderGeometry(sizeX * 0.035, sizeX * 0.035, plinthH * 0.6, 16);
      const foot = new THREE.Mesh(footGeo, chromeMat);
      foot.position.set(fx, -sizeY / 2 + plinthH * 0.3, frontDirZ * (sizeZ * 0.44));
      group.add(foot);
    });

    // 2. Main Casing Body
    const cabinetH = sizeY - plinthH;
    const cabinetD = sizeZ * 0.94;
    const cabinetY = -sizeY / 2 + plinthH + cabinetH / 2;
    const cabinetZ = -frontDirZ * (sizeZ - cabinetD) / 2;

    const cabinetGeo = new THREE.BoxGeometry(sizeX, cabinetH, cabinetD);
    const cabinet = new THREE.Mesh(cabinetGeo, bodyMat);
    cabinet.position.set(0, cabinetY, cabinetZ);
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    group.add(cabinet);

    // 3. Doors & Rubber Gasket
    const doorThick = sizeZ * 0.06;
    const doorW = sizeX * 0.99;
    const freezerH = cabinetH * 0.32;
    const fridgeH = cabinetH * 0.63;
    const gasketGapH = cabinetH * 0.015;

    const doorFrontZ = frontDirZ * (sizeZ / 2 - doorThick / 2);

    // Dark magnetic gasket shadow strip
    const gasketGeo = new THREE.BoxGeometry(doorW * 0.99, gasketGapH, doorThick * 0.9);
    const gasket = new THREE.Mesh(gasketGeo, gasketMat);
    const gasketY = -sizeY / 2 + plinthH + fridgeH + gasketGapH / 2;
    gasket.position.set(0, gasketY, doorFrontZ - frontDirZ * doorThick * 0.1);
    group.add(gasket);

    // Upper Freezer Door
    const freezerY = -sizeY / 2 + plinthH + fridgeH + gasketGapH + freezerH / 2;
    const freezerGeo = new THREE.BoxGeometry(doorW, freezerH, doorThick);
    const freezerDoor = new THREE.Mesh(freezerGeo, bodyMat);
    freezerDoor.position.set(0, freezerY, doorFrontZ);
    freezerDoor.castShadow = true;
    group.add(freezerDoor);

    // Lower Fridge Door
    const fridgeY = -sizeY / 2 + plinthH + fridgeH / 2;
    const fridgeGeo = new THREE.BoxGeometry(doorW, fridgeH, doorThick);
    const fridgeDoor = new THREE.Mesh(fridgeGeo, bodyMat);
    fridgeDoor.position.set(0, fridgeY, doorFrontZ);
    fridgeDoor.castShadow = true;
    group.add(fridgeDoor);

    // 4. Digital LED Control & Status Panel on Freezer Door
    const panelW = sizeX * 0.28;
    const panelH = freezerH * 0.28;
    const panelGeo = new THREE.BoxGeometry(panelW, panelH, doorThick * 0.12);
    const panelMat = new THREE.MeshStandardMaterial({
      color: 0x0a1015,
      roughness: 0.1,
      metalness: 0.6
    });
    const panel = new THREE.Mesh(panelGeo, panelMat);
    panel.position.set(0, freezerY + freezerH * 0.15, doorFrontZ + frontDirZ * (doorThick / 2 + doorThick * 0.04));
    group.add(panel);

    // Cyan LED display segments
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
    const ledGeo1 = new THREE.PlaneGeometry(panelW * 0.35, panelH * 0.12);
    const led1 = new THREE.Mesh(ledGeo1, ledMat);
    if (frontDirZ > 0) led1.rotation.y = 0;
    else led1.rotation.y = Math.PI;
    led1.position.set(-panelW * 0.20, freezerY + freezerH * 0.18, doorFrontZ + frontDirZ * (doorThick / 2 + doorThick * 0.11));
    group.add(led1);

    const ledGeo2 = new THREE.PlaneGeometry(panelW * 0.35, panelH * 0.12);
    const led2 = new THREE.Mesh(ledGeo2, ledMat);
    if (frontDirZ > 0) led2.rotation.y = 0;
    else led2.rotation.y = Math.PI;
    led2.position.set(panelW * 0.20, freezerY + freezerH * 0.18, doorFrontZ + frontDirZ * (doorThick / 2 + doorThick * 0.11));
    group.add(led2);

    // 5. Vertical Tubular Bar Handles with Standoffs
    const handleSideX = sizeX * 0.38; // right side of doors
    const handleRadius = sizeX * 0.015;
    const handleOutZ = doorFrontZ + frontDirZ * (doorThick / 2 + sizeZ * 0.04);
    const standoffD = sizeZ * 0.04;

    const addVerticalHandle = (centerY, barLen) => {
      const barGeo = new THREE.CylinderGeometry(handleRadius, handleRadius, barLen, 16);
      const bar = new THREE.Mesh(barGeo, chromeMat);
      bar.position.set(handleSideX, centerY, handleOutZ);
      bar.castShadow = true;
      group.add(bar);

      [-barLen * 0.42, barLen * 0.42].forEach(offsetY => {
        const postGeo = new THREE.CylinderGeometry(handleRadius * 0.8, handleRadius * 0.8, standoffD, 12);
        postGeo.rotateX(Math.PI / 2);
        const post = new THREE.Mesh(postGeo, chromeMat);
        post.position.set(handleSideX, centerY + offsetY, doorFrontZ + frontDirZ * (doorThick / 2 + standoffD / 2));
        group.add(post);
      });
    };

    addVerticalHandle(freezerY, freezerH * 0.55);
    addVerticalHandle(fridgeY + fridgeH * 0.12, fridgeH * 0.55);

    // Subtle Brand Emblem (metallic badge)
    const badgeGeo = new THREE.BoxGeometry(sizeX * 0.14, sizeY * 0.015, doorThick * 0.08);
    const badge = new THREE.Mesh(badgeGeo, chromeMat);
    badge.position.set(0, freezerY + freezerH * 0.40, doorFrontZ + frontDirZ * (doorThick / 2 + doorThick * 0.04));
    group.add(badge);

    return group;
  }

  createKitchenSink(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin; // CAD Z -> Three.js Y
    const sizeZ = ymax - ymin; // CAD Y -> Three.js Z

    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);

    const group = new THREE.Group();
    group.name = `KitchenSink_${item.id}`;
    group.position.set(posX, posY, posZ);

    const ssMat = this.materials.get('M-STEEL-SS') || new THREE.MeshStandardMaterial({
      color: 0xc8cbcf,
      metalness: 0.88,
      roughness: 0.22
    });
    const chromeMat = this.materials.get('M-CHROME') || new THREE.MeshStandardMaterial({
      color: 0xe8eaed,
      metalness: 0.95,
      roughness: 0.10
    });
    const darkHoleMat = new THREE.MeshStandardMaterial({
      color: 0x141618,
      roughness: 0.70
    });

    const minDim = Math.min(sizeX, sizeZ);
    const lipW = minDim * 0.085;
    const rimH = sizeY * 0.08;
    const wallT = minDim * 0.032;
    const innerH = sizeY - wallT;

    // 1. Perimeter Countertop Stainless Steel Flange (seals flush onto granite cutout with ZERO gaps)
    [-sizeZ / 2 + lipW / 2, sizeZ / 2 - lipW / 2].forEach(pz => {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(sizeX, rimH, lipW), ssMat);
      lip.position.set(0, sizeY / 2 - rimH / 2, pz);
      lip.castShadow = true;
      lip.receiveShadow = true;
      group.add(lip);
    });
    [-sizeX / 2 + lipW / 2, sizeX / 2 - lipW / 2].forEach(px => {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(lipW, rimH, sizeZ - lipW * 2), ssMat);
      lip.position.set(px, sizeY / 2 - rimH / 2, 0);
      lip.castShadow = true;
      lip.receiveShadow = true;
      group.add(lip);
    });

    // 2. Single Spacious Seamless Undermount Stainless Basin (NO partition in front of tap!)
    const inW = sizeX - lipW * 2;
    const inD = sizeZ - lipW * 2;

    // Basin bottom pan
    const bFloor = new THREE.Mesh(new THREE.BoxGeometry(inW + wallT * 2, wallT, inD + wallT * 2), ssMat);
    bFloor.position.set(0, -sizeY / 2 + wallT / 2, 0);
    bFloor.receiveShadow = true;
    group.add(bFloor);

    // 4 Seamless vertical inner steel walls meeting outer flange underside directly
    [-inD / 2 - wallT / 2, inD / 2 + wallT / 2].forEach(wz => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(inW + wallT * 2, innerH, wallT), ssMat);
      w.position.set(0, -wallT / 2, wz);
      w.receiveShadow = true;
      group.add(w);
    });
    [-inW / 2 - wallT / 2, inW / 2 + wallT / 2].forEach(wx => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(wallT, innerH, inD), ssMat);
      w.position.set(wx, -wallT / 2, 0);
      w.receiveShadow = true;
      group.add(w);
    });

    // 3. Central Stainless Basket Strainer aligned directly under faucet flow
    const drainR = Math.min(inW, inD) * 0.13;
    const drainBezel = new THREE.Mesh(
      new THREE.CylinderGeometry(drainR * 1.20, drainR * 1.25, wallT * 1.4, 24),
      chromeMat
    );
    drainBezel.position.set(0, -sizeY / 2 + wallT * 1.15, 0);
    group.add(drainBezel);

    const drainHole = new THREE.Mesh(
      new THREE.CylinderGeometry(drainR * 0.85, drainR * 0.78, wallT * 1.6, 20),
      darkHoleMat
    );
    drainHole.position.set(0, -sizeY / 2 + wallT * 1.22, 0);
    group.add(drainHole);

    const strainerKnob = new THREE.Mesh(
      new THREE.CylinderGeometry(drainR * 0.16, drainR * 0.16, wallT * 2.2, 12),
      chromeMat
    );
    strainerKnob.position.set(0, -sizeY / 2 + wallT * 1.8, 0);
    group.add(strainerKnob);

    return group;
  }

  createHallwayVanityCabinet(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin; // 12.0 -> 14.6 (2.6 ft)
    const sizeZ = ymax - ymin; // 3.00 -> 6.75 (3.75 ft)
    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);
    const s = WORLD_SCALE;

    const group = new THREE.Group();
    group.name = `HallwayVanityCabinet_${item.id}`;
    group.position.set(posX, posY, posZ);

    const lamMat = this.materials.get('M-LAMINATE-GREY');
    const chromeMat = this.materials.get('M-CHROME');

    // Bottom cabinet carcass below sink well (leaves upper sink bay open so HW-03 sits unobstructed)
    const lowerH = sizeY * 0.72; // 12.00 -> 13.87 (sink drops down to 14.00)
    const lowerBox = new THREE.Mesh(new THREE.BoxGeometry(sizeX, lowerH, sizeZ), lamMat);
    lowerBox.position.set(0, -sizeY / 2 + lowerH / 2, 0);
    lowerBox.castShadow = true;
    lowerBox.receiveShadow = true;
    group.add(lowerBox);

    // Side & front/rear upper carcass surrounds framing the basin bay (13.87 -> 14.60)
    const upperH = sizeY - lowerH;
    const upperY = sizeY / 2 - upperH / 2;
    // South & North flanking compartments (Y: 3.00..4.00 and 5.70..6.75 -> depth ~1.02 * s each)
    const sideZ = 1.02 * s;
    [-sizeZ / 2 + sideZ / 2, sizeZ / 2 - sideZ / 2].forEach(pz => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(sizeX, upperH, sideZ), lamMat);
      side.position.set(0, upperY, pz);
      side.castShadow = true;
      side.receiveShadow = true;
      group.add(side);
    });
    // West back apron & East top front apron rail flanking HW-03
    const bayZ = sizeZ - sideZ * 2;
    const rearApron = new THREE.Mesh(new THREE.BoxGeometry(0.24 * s, upperH, bayZ), lamMat);
    rearApron.position.set(-sizeX / 2 + 0.12 * s, upperY, 0);
    group.add(rearApron);
    const frontApron = new THREE.Mesh(new THREE.BoxGeometry(0.32 * s, upperH, bayZ), lamMat);
    frontApron.position.set(sizeX / 2 - 0.16 * s, upperY, 0);
    frontApron.castShadow = true;
    group.add(frontApron);

    // Subtle East-facing twin cabinet doors & chrome pulls
    [-sizeZ * 0.245, sizeZ * 0.245].forEach((dz, idx) => {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.04 * s, sizeY * 0.88, sizeZ * 0.46), lamMat);
      door.position.set(sizeX / 2 + 0.015 * s, 0, dz);
      door.castShadow = true;
      group.add(door);

      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * s, 0.018 * s, 0.42 * s, 8), chromeMat);
      handle.position.set(sizeX / 2 + 0.055 * s, 0.18 * s, dz + (idx === 0 ? 0.14 : -0.14) * s);
      group.add(handle);
    });

    return group;
  }

  createHallwayVanityTop(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin; // 2.075 * s
    const sizeY = zmax - zmin; // 0.15 * s
    const sizeZ = ymax - ymin; // 3.75 * s
    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);
    const s = WORLD_SCALE;

    const group = new THREE.Group();
    group.name = `HallwayVanityTop_${item.id}`;
    group.position.set(posX, posY, posZ);

    const graniteMat = this.materials.get('M-GRANITE-BLACK');

    // Extrude black granite slab with a fitted oval hole centered at HW-03 (X = 35.20, Y_cad = 4.85)
    // Relative to HW-02 center (X = 35.2875, Y_cad = 4.875) -> Three local x = -0.0875*s, z = +0.025*s
    const hw = sizeX * 0.5;
    const hd = sizeZ * 0.5;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -hd);
    shape.lineTo(hw, -hd);
    shape.lineTo(hw, hd);
    shape.lineTo(-hw, hd);
    shape.closePath();

    // Hole in Shape XY before rotatingX(-PI/2): local +X = Shape +X, local -Z = Shape +Y -> Shape y = -localZ
    const hole = new THREE.Path();
    const sinkRelX = (35.200 - 35.2875) * s;
    const sinkRelShapeY = -(4.875 - 4.850) * s;
    hole.absellipse(sinkRelX, sinkRelShapeY, 0.62 * s, 0.71 * s, 0, Math.PI * 2, true, 0);
    shape.holes.push(hole);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: sizeY,
      bevelEnabled: false,
      curveSegments: 32
    });
    geo.rotateX(-Math.PI / 2);
    const topMesh = new THREE.Mesh(geo, graniteMat);
    topMesh.position.y = -sizeY * 0.5;
    topMesh.castShadow = true;
    topMesh.receiveShadow = true;
    group.add(topMesh);

    return group;
  }

  createBathroomBasin(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin; // CAD Z -> Three.js Y
    const sizeZ = ymax - ymin; // CAD Y -> Three.js Z

    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);

    const s = WORLD_SCALE;
    const group = new THREE.Group();
    group.name = `BathroomBasin_${item.id}`;
    group.position.set(posX, posY, posZ);

    const ceramicMat = this.materials.get('M-SANITARY-WHITE');
    const chromeMat = this.materials.get('M-CHROME');

    const isVanity = item.id === 'HW-03';
    const bowlH = sizeY;

    // 1. Outward-winding closed LatheGeometry cross-section:
    // Ascending Y on outer shell -> OUTWARD normals (+r)
    // Descending Y on inner bowl -> INWARD-AND-UPWARD normals (-r, +y) facing viewer cleanly!
    const profile = [
      new THREE.Vector2(0.000, -bowlH * 0.50), // 0: outer bottom center
      new THREE.Vector2(0.220, -bowlH * 0.46), // 1: pedestal seat
      new THREE.Vector2(0.350, -bowlH * 0.30), // 2: lower apron
      new THREE.Vector2(0.440, -bowlH * 0.04), // 3: mid belly
      new THREE.Vector2(0.486,  bowlH * 0.22), // 4: upper wall
      new THREE.Vector2(0.500,  bowlH * 0.39), // 5: outer lip shoulder
      new THREE.Vector2(0.495,  bowlH * 0.48), // 6: outer rolled lip
      new THREE.Vector2(0.468,  bowlH * 0.50), // 7: top crest
      new THREE.Vector2(0.436,  bowlH * 0.48), // 8: inner rolled lip
      new THREE.Vector2(0.416,  bowlH * 0.37), // 9: inner top wall
      new THREE.Vector2(0.392,  bowlH * 0.13), // 10: inner steep wall
      new THREE.Vector2(0.336, -bowlH * 0.13), // 11: inner lower curve
      new THREE.Vector2(0.238, -bowlH * 0.28), // 12: inner floor transition
      new THREE.Vector2(0.112, -bowlH * 0.34), // 13: drain surround
      new THREE.Vector2(0.000, -bowlH * 0.35), // 14: inner drain center
    ];

    const latheGeo = new THREE.LatheGeometry(profile, 48);
    if (!isVanity) {
      // Sculpt seamlessly into a 1-piece D-shaped basin with an integrated rear tap rim (zero attached boxes!)
      const posAttr = latheGeo.getAttribute('position');
      const pCount = profile.length;
      for (let idx = 0; idx < posAttr.count; idx++) {
        const ringIdx = idx % pCount;
        let x = posAttr.getX(idx);
        let z = posAttr.getZ(idx);
        const r = Math.hypot(x, z);
        if (r > 1e-5) {
          const ux = x / r;
          const uz = z / r;
          if (ringIdx <= 7) {
            // Outer shell: smoothly hug rear wall (-Z) in rounded D-contour
            if (uz < 0) {
              const p = 3.2;
              const squircle = Math.min(1.18, Math.pow(Math.pow(Math.abs(ux), p) + Math.pow(Math.abs(uz), p), -1 / p));
              const rearWeight = Math.min(1, -uz * 1.4);
              const sFactor = 1.0 + (squircle - 1.0) * rearWeight;
              x *= sFactor;
              z *= sFactor;
            }
          } else {
            // Inner hollow bowl: softly shift cavity forward & flatten rear basin chord so
            // the ceramic rim itself forms an integrated smooth tap deck along -Z!
            z = z * 0.80 + 0.085 * (ringIdx <= 9 ? 1.0 : 0.9);
          }
        }
        posAttr.setXYZ(idx, x, posAttr.getY(idx), z);
      }
      posAttr.needsUpdate = true;
    }

    latheGeo.scale(isVanity ? sizeX : sizeX * 0.98, 1.0, isVanity ? sizeZ : sizeZ * 0.98);
    latheGeo.computeVertexNormals();

    const bowlMesh = new THREE.Mesh(latheGeo, ceramicMat);
    bowlMesh.position.set(0, isVanity ? 0.04 * s : 0, 0);
    bowlMesh.castShadow = true;
    bowlMesh.receiveShadow = true;
    group.add(bowlMesh);

    // Chrome Click-Clack Pop-Up Drain & Overflow Ring
    const drainY = (isVanity ? 0.04 * s : 0) - bowlH * 0.34;
    const drainZ = isVanity ? 0 : 0.075 * sizeZ;
    const drainR = Math.min(sizeX, sizeZ) * 0.072;

    const drainBezel = new THREE.Mesh(
      new THREE.CylinderGeometry(drainR * 1.32, drainR * 1.45, 0.015 * s, 20),
      chromeMat
    );
    drainBezel.position.set(0, drainY, drainZ);
    group.add(drainBezel);

    const drainCap = new THREE.Mesh(
      new THREE.CylinderGeometry(drainR * 0.92, drainR * 0.92, 0.022 * s, 20),
      chromeMat
    );
    drainCap.position.set(0, drainY + 0.010 * s, drainZ);
    group.add(drainCap);

    const overflow = new THREE.Mesh(
      new THREE.TorusGeometry(drainR * 0.42, 0.009 * s, 8, 16),
      chromeMat
    );
    if (isVanity) {
      overflow.rotation.y = Math.PI / 2;
      overflow.position.set(-sizeX * 0.398, bowlH * 0.22 + 0.04 * s, 0);
    } else {
      overflow.position.set(0, bowlH * 0.22, drainZ - sizeZ * 0.325);
    }
    group.add(overflow);

    return group;
  }

  createBasinPedestal(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin; // CAD Z -> Three.js Y
    const sizeZ = ymax - ymin; // CAD Y -> Three.js Z

    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);

    const group = new THREE.Group();
    group.name = `BasinPedestal_${item.id}`;
    group.position.set(posX, posY, posZ);

    const ceramicMat = this.materials.get('M-SANITARY-WHITE');

    // Sculpted continuous LatheGeometry pedestal (flared stepped base -> tapered entasis column -> capital cradle)
    const pedProfile = [
      new THREE.Vector2(0.000, -sizeY * 0.500),
      new THREE.Vector2(0.500, -sizeY * 0.500),
      new THREE.Vector2(0.500, -sizeY * 0.435),
      new THREE.Vector2(0.455, -sizeY * 0.390),
      new THREE.Vector2(0.395, -sizeY * 0.330),
      new THREE.Vector2(0.365, -sizeY * 0.180),
      new THREE.Vector2(0.355,  sizeY * 0.060),
      new THREE.Vector2(0.382,  sizeY * 0.300),
      new THREE.Vector2(0.430,  sizeY * 0.420),
      new THREE.Vector2(0.475,  sizeY * 0.470),
      new THREE.Vector2(0.475,  sizeY * 0.500),
      new THREE.Vector2(0.000,  sizeY * 0.500),
    ];
    const pedGeo = new THREE.LatheGeometry(pedProfile, 24);
    pedGeo.scale(sizeX, 1.0, sizeZ);
    pedGeo.computeVertexNormals();

    const pedMesh = new THREE.Mesh(pedGeo, ceramicMat);
    pedMesh.castShadow = true;
    pedMesh.receiveShadow = true;
    group.add(pedMesh);

    return group;
  }

  createDiningTable(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin;
    const sizeZ = ymax - ymin; // CAD Y -> Three.js Z

    const posX = (xmin + xmax) / 2;
    const isGF = item.id === 'DIN-01' || item.id === 'LOB-09';
    const floorY = (isGF ? 1.50 : 12.00) * WORLD_SCALE;
    const tableTopY = isGF ? (4.00 * WORLD_SCALE) : (14.50 * WORLD_SCALE);
    const totalH = tableTopY - floorY;
    const posY = floorY + totalH / 2;
    const posZ = -((ymin + ymax) / 2);

    const group = new THREE.Group();
    group.name = `DiningTable_${item.id}`;
    group.position.set(posX, posY, posZ);

    const woodMat = this.materials.get('M-WOOD-DARK');
    const brassMat = this.materials.get('M-BRASS');

    // 1. Polished Tabletop Slab with Beveled Underside Chamfer
    const topThick = totalH * 0.08;
    const topGeo = new THREE.BoxGeometry(sizeX, topThick, sizeZ);
    const topMesh = new THREE.Mesh(topGeo, woodMat);
    topMesh.position.set(0, totalH / 2 - topThick / 2, 0);
    topMesh.castShadow = true;
    topMesh.receiveShadow = true;
    group.add(topMesh);

    // 2. Recessed Perimeter Apron Sub-Frame
    const apronInset = sizeX * 0.06;
    const apronH = totalH * 0.16;
    const apronW = sizeX - apronInset * 2;
    const apronD = sizeZ - apronInset * 2;
    const apronThick = sizeX * 0.025;

    [-apronD / 2 + apronThick / 2, apronD / 2 - apronThick / 2].forEach(pz => {
      const railGeo = new THREE.BoxGeometry(apronW, apronH, apronThick);
      const railMesh = new THREE.Mesh(railGeo, woodMat);
      railMesh.position.set(0, totalH / 2 - topThick - apronH / 2, pz);
      railMesh.castShadow = true;
      group.add(railMesh);
    });
    [-apronW / 2 + apronThick / 2, apronW / 2 - apronThick / 2].forEach(px => {
      const railGeo = new THREE.BoxGeometry(apronThick, apronH, apronD - apronThick * 2);
      const railMesh = new THREE.Mesh(railGeo, woodMat);
      railMesh.position.set(px, totalH / 2 - topThick - apronH / 2, 0);
      railMesh.castShadow = true;
      group.add(railMesh);
    });

    // 3. Four Elegant Tapered Square Legs with Brass Ferrules
    const legTopW = sizeX * 0.055;
    const legBtmW = sizeX * 0.035;
    const legH = totalH - topThick;
    const legPosX = apronW / 2 - legTopW / 2;
    const legPosZ = apronD / 2 - legTopW / 2;

    [[-legPosX, -legPosZ], [legPosX, -legPosZ], [-legPosX, legPosZ], [legPosX, legPosZ]].forEach(([lx, lz]) => {
      const legGeo = new THREE.CylinderGeometry(legTopW * 0.6, legBtmW * 0.6, legH, 4);
      legGeo.rotateY(Math.PI / 4);
      const legMesh = new THREE.Mesh(legGeo, woodMat);
      legMesh.position.set(lx, totalH / 2 - topThick - legH / 2, lz);
      legMesh.castShadow = true;
      group.add(legMesh);

      const ferruleH = legH * 0.08;
      const ferruleGeo = new THREE.CylinderGeometry(legBtmW * 0.65, legBtmW * 0.62, ferruleH, 16);
      const ferruleMesh = new THREE.Mesh(ferruleGeo, brassMat);
      ferruleMesh.position.set(lx, -totalH / 2 + ferruleH / 2, lz);
      group.add(ferruleMesh);
    });

    // Subtle table runner & hammered brass fruit bowl centerpiece
    const s = WORLD_SCALE;
    const runnerMat = this.materials.get('M-CARPET-RED');
    const runner = new THREE.Mesh(new THREE.BoxGeometry(sizeX * 0.66, 0.012 * s, sizeZ * 0.24), runnerMat);
    runner.position.set(0, totalH / 2 + 0.006 * s, 0);
    group.add(runner);

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42 * s, 0.22 * s, 0.14 * s, 16), brassMat);
    bowl.position.set(0, totalH / 2 + 0.08 * s, 0);
    group.add(bowl);

    return group;
  }

  createDiningChair(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin;
    const sizeZ = ymax - ymin; // CAD Y -> Three.js Z

    const s = WORLD_SCALE;
    const floorY = zmin; // Floor elevation (1.50*s on GF, 12.00*s on 1F)

    // Standard ergonomic dining chair dimensions:
    // Seat cushion height: 1.45 ft (17.4 inches) above floor
    // Total chair height: 2.90 ft (34.8 inches) to top of backrest crest
    const totalH = 2.90 * s;
    const seatElev = 1.45 * s;
    const posX = (xmin + xmax) / 2;
    const posY = floorY + totalH / 2;
    const posZ = -((ymin + ymax) / 2);

    const group = new THREE.Group();
    group.name = `DiningChair_${item.id}`;
    group.position.set(posX, posY, posZ);

    const woodMat = this.materials.get('M-WOOD-DARK');
    const cushionMat = this._sharedMat('chair_cushion', () => new THREE.MeshStandardMaterial({
      color: 0xefeae1,
      roughness: 0.75,
      metalness: 0.02
    }));
    const brassMat = this.materials.get('M-BRASS');

    let backrestSide = '-Z';
    if (
      item.id === 'LOB-14' ||
      item.id === 'LOB-15' ||
      item.id === 'DIN-06' ||
      item.id === 'DIN-07' ||
      item.id === 'LB-18' ||
      item.id === 'LB-19'
    ) {
      backrestSide = '-Z'; // North chairs face South (+Z)
    } else if (
      item.id === 'LOB-16' ||
      item.id === 'LOB-17' ||
      item.id === 'DIN-08' ||
      item.id === 'DIN-09' ||
      item.id === 'LB-16' ||
      item.id === 'LB-17'
    ) {
      backrestSide = '+Z'; // South chairs face North (-Z)
    } else if (item.id === 'LB-14') {
      backrestSide = '-X'; // West chair faces East (+X)
    } else if (item.id === 'LB-15') {
      backrestSide = '+X'; // East chair faces West (-X)
    }

    const cushionH = 0.09 * s;
    const seatFrameH = 0.07 * s;
    const legH = seatElev - cushionH;
    const legW = sizeX * 0.08;

    // 1. Four Tapered Wooden Legs with Brass Glides
    const lx = sizeX / 2 - legW;
    const lz = sizeZ / 2 - legW;
    const legGeo = new THREE.CylinderGeometry(legW * 0.45, legW * 0.30, legH, 8);
    const glideGeo = new THREE.CylinderGeometry(legW * 0.32, legW * 0.32, legH * 0.06, 12);
    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([px, pz]) => {
      const legMesh = new THREE.Mesh(legGeo, woodMat);
      legMesh.position.set(px, -totalH / 2 + legH / 2, pz);
      legMesh.castShadow = true;
      group.add(legMesh);

      const glideMesh = new THREE.Mesh(glideGeo, brassMat);
      glideMesh.position.set(px, -totalH / 2 + legH * 0.03, pz);
      group.add(glideMesh);
    });

    // Leg Stretchers
    const stretcherGeo = new THREE.BoxGeometry(sizeX * 0.70, legW * 0.5, legW * 0.4);
    [-lz, lz].forEach(pz => {
      const rMesh = new THREE.Mesh(stretcherGeo, woodMat);
      rMesh.position.set(0, -totalH / 2 + legH * 0.40, pz);
      group.add(rMesh);
    });

    // 2. Seat Frame & Padded Cushion (Top surface sits at seatElev = 1.45*s above floor)
    const seatGeo = new THREE.BoxGeometry(sizeX * 0.94, seatFrameH, sizeZ * 0.94);
    const seatMesh = new THREE.Mesh(seatGeo, woodMat);
    seatMesh.position.set(0, -totalH / 2 + legH - seatFrameH / 2, 0);
    seatMesh.castShadow = true;
    group.add(seatMesh);

    const cushionGeo = new THREE.BoxGeometry(sizeX * 0.92, cushionH, sizeZ * 0.92);
    const cushionMesh = new THREE.Mesh(cushionGeo, cushionMat);
    cushionMesh.position.set(0, -totalH / 2 + legH + cushionH / 2, 0);
    cushionMesh.castShadow = true;
    cushionMesh.receiveShadow = true;
    group.add(cushionMesh);

    // 3. Ergonomic Backrest
    const backH = totalH - seatElev;
    const backThick = sizeX * 0.08;
    const backY = -totalH / 2 + seatElev + backH / 2;

    if (backrestSide === '-Z' || backrestSide === '+Z') {
      const bz = (backrestSide === '-Z') ? (-sizeZ / 2 + backThick / 2) : (sizeZ / 2 - backThick / 2);

      [-sizeX / 2 + backThick / 2, sizeX / 2 - backThick / 2].forEach(bx => {
        const stileGeo = new THREE.BoxGeometry(backThick, backH, backThick);
        const stileMesh = new THREE.Mesh(stileGeo, woodMat);
        stileMesh.position.set(bx, backY, bz);
        stileMesh.castShadow = true;
        group.add(stileMesh);
      });

      const crestGeo = new THREE.BoxGeometry(sizeX * 0.94, backH * 0.22, backThick * 1.1);
      const crestMesh = new THREE.Mesh(crestGeo, woodMat);
      crestMesh.position.set(0, -totalH / 2 + seatElev + backH - backH * 0.11, bz);
      crestMesh.castShadow = true;
      group.add(crestMesh);

      [-sizeX * 0.20, 0, sizeX * 0.20].forEach(sx => {
        const slatGeo = new THREE.BoxGeometry(sizeX * 0.05, backH * 0.65, backThick * 0.5);
        const slatMesh = new THREE.Mesh(slatGeo, woodMat);
        slatMesh.position.set(sx, backY - backH * 0.06, bz);
        group.add(slatMesh);
      });
    } else {
      const bx = (backrestSide === '-X') ? (-sizeX / 2 + backThick / 2) : (sizeX / 2 - backThick / 2);

      [-sizeZ / 2 + backThick / 2, sizeZ / 2 - backThick / 2].forEach(bz => {
        const stileGeo = new THREE.BoxGeometry(backThick, backH, backThick);
        const stileMesh = new THREE.Mesh(stileGeo, woodMat);
        stileMesh.position.set(bx, backY, bz);
        stileMesh.castShadow = true;
        group.add(stileMesh);
      });

      const crestGeo = new THREE.BoxGeometry(backThick * 1.1, backH * 0.22, sizeZ * 0.94);
      const crestMesh = new THREE.Mesh(crestGeo, woodMat);
      crestMesh.position.set(bx, -totalH / 2 + seatElev + backH - backH * 0.11, 0);
      crestMesh.castShadow = true;
      group.add(crestMesh);

      [-sizeZ * 0.20, 0, sizeZ * 0.20].forEach(sz => {
        const slatGeo = new THREE.BoxGeometry(backThick * 0.5, backH * 0.65, sizeZ * 0.05);
        const slatMesh = new THREE.Mesh(slatGeo, woodMat);
        slatMesh.position.set(bx, backY - backH * 0.06, sz);
        group.add(slatMesh);
      });
    }

    return group;
  }

  createCoffeeTable(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin; // CAD Z -> Three.js Y
    const sizeZ = ymax - ymin; // CAD Y -> Three.js Z

    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);

    const group = new THREE.Group();
    group.name = `CoffeeTable_${item.id}`;
    group.position.set(posX, posY, posZ);

    const woodMat = this.materials.get('M-WOOD-DARK');
    const glassMat = this.materials.get('M-GLASS');
    const brassMat = this.materials.get('M-BRASS');

    // 1. Upper Tabletop with Inset Glass Panel
    const topThick = sizeY * 0.07;
    const frameW = sizeX * 0.08;
    [-sizeZ / 2 + frameW / 2, sizeZ / 2 - frameW / 2].forEach(pz => {
      const fGeo = new THREE.BoxGeometry(sizeX, topThick, frameW);
      const fMesh = new THREE.Mesh(fGeo, woodMat);
      fMesh.position.set(0, sizeY / 2 - topThick / 2, pz);
      fMesh.castShadow = true;
      group.add(fMesh);
    });
    [-sizeX / 2 + frameW / 2, sizeX / 2 - frameW / 2].forEach(px => {
      const fGeo = new THREE.BoxGeometry(frameW, topThick, sizeZ - frameW * 2);
      const fMesh = new THREE.Mesh(fGeo, woodMat);
      fMesh.position.set(px, sizeY / 2 - topThick / 2, 0);
      fMesh.castShadow = true;
      group.add(fMesh);
    });

    const glassGeo = new THREE.BoxGeometry(sizeX - frameW * 1.9, topThick * 0.7, sizeZ - frameW * 1.9);
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.position.set(0, sizeY / 2 - topThick / 2, 0);
    group.add(glassMesh);

    // 2. Lower Open Magazine / Storage Shelf Tier
    const shelfY = -sizeY * 0.15;
    const shelfGeo = new THREE.BoxGeometry(sizeX * 0.88, topThick * 0.8, sizeZ * 0.88);
    const shelfMesh = new THREE.Mesh(shelfGeo, woodMat);
    shelfMesh.position.set(0, shelfY, 0);
    shelfMesh.receiveShadow = true;
    group.add(shelfMesh);

    // 3. Four Tapered Legs with Brass Feet
    const legTopW = sizeX * 0.045;
    const legBtmW = sizeX * 0.025;
    const legH = sizeY - topThick;
    const lx = sizeX / 2 - frameW * 1.1;
    const lz = sizeZ / 2 - frameW * 1.1;

    [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([px, pz]) => {
      const legGeo = new THREE.CylinderGeometry(legTopW * 0.5, legBtmW * 0.5, legH, 12);
      const legMesh = new THREE.Mesh(legGeo, woodMat);
      legMesh.position.set(px, -topThick / 2, pz);
      legMesh.castShadow = true;
      group.add(legMesh);

      const footGeo = new THREE.CylinderGeometry(legBtmW * 0.6, legBtmW * 0.6, legH * 0.10, 12);
      const footMesh = new THREE.Mesh(footGeo, brassMat);
      footMesh.position.set(px, -sizeY / 2 + legH * 0.05, pz);
      group.add(footMesh);
    });

    // Subtle brass & ceramic chai serving tray on tabletop + woven Jaipur dhurrie rug beneath
    const s = WORLD_SCALE;
    const ceramicMat = this.materials.get('M-TERRACOTTA');
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.75 * s, 0.04 * s, 0.50 * s), woodMat);
    tray.position.set(0, sizeY / 2 + 0.02 * s, 0);
    group.add(tray);

    [-0.18 * s, 0.18 * s].forEach(cx => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * s, 0.065 * s, 0.14 * s, 10), ceramicMat);
      cup.position.set(cx, sizeY / 2 + 0.11 * s, 0);
      group.add(cup);
    });

    const rugMat = this.materials.get('M-RUG-DHURRIE');
    const rug = new THREE.Mesh(new THREE.BoxGeometry(sizeX * 2.35, 0.032 * s, sizeZ * 2.05), rugMat);
    rug.position.set(0, -sizeY / 2 + 0.022 * s, 0);
    rug.receiveShadow = true;
    group.add(rug);

    return group;
  }

  createStudyChair(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin;
    const sizeY = (15.200 - 12.000) * WORLD_SCALE;
    const sizeZ = ymax - ymin;

    const posX = (xmin + xmax) / 2;
    const posY = (12.000 * WORLD_SCALE) + sizeY / 2;
    const posZ = -((ymin + ymax) / 2);

    const group = new THREE.Group();
    group.name = `StudyChair_${item.id}`;
    group.position.set(posX, posY, posZ);

    const chromeMat = this.materials.get('M-CHROME') || new THREE.MeshStandardMaterial({
      color: 0xdde0e3,
      metalness: 0.92,
      roughness: 0.15
    });
    const cushionMat = new THREE.MeshStandardMaterial({
      color: 0x263238,
      roughness: 0.60
    });

    const seatRelY = (1.60 * WORLD_SCALE) - sizeY / 2;

    // 1. Chrome Star Base
    const legRadius = Math.min(sizeX, sizeZ) * 0.44;
    [0, (Math.PI * 2) / 4, (Math.PI * 2) / 2, (Math.PI * 3) / 2].forEach(angle => {
      const legGeo = new THREE.BoxGeometry(legRadius, sizeX * 0.03, sizeX * 0.04);
      const legMesh = new THREE.Mesh(legGeo, chromeMat);
      legMesh.position.set(Math.cos(angle) * (legRadius / 2), -sizeY / 2 + sizeX * 0.03, Math.sin(angle) * (legRadius / 2));
      legMesh.rotation.y = -angle;
      group.add(legMesh);
    });

    const colGeo = new THREE.CylinderGeometry(sizeX * 0.04, sizeX * 0.05, 1.40 * WORLD_SCALE, 16);
    const colMesh = new THREE.Mesh(colGeo, chromeMat);
    colMesh.position.set(0, -sizeY / 2 + (1.40 * WORLD_SCALE) / 2, 0);
    group.add(colMesh);

    // 2. Sculpted Bucket Seat Cushion
    const seatGeo = new THREE.BoxGeometry(sizeX * 0.88, sizeX * 0.09, sizeZ * 0.88);
    const seatMesh = new THREE.Mesh(seatGeo, cushionMat);
    seatMesh.position.set(0, seatRelY, 0);
    seatMesh.castShadow = true;
    group.add(seatMesh);

    // 3. Ergonomic Contoured Backrest (on +X side so seated user faces -X toward study desk CH-08)
    const backH = sizeY - (seatRelY + sizeY / 2);
    const backThick = sizeX * 0.065;
    const backGeo = new THREE.BoxGeometry(backThick, backH * 0.85, sizeZ * 0.82);
    const backMesh = new THREE.Mesh(backGeo, cushionMat);
    backMesh.position.set(sizeX * 0.38, seatRelY + backH * 0.50, 0);
    backMesh.castShadow = true;
    group.add(backMesh);

    const lumbarMesh = new THREE.Mesh(
      new THREE.BoxGeometry(sizeX * 0.06, backH * 0.28, sizeZ * 0.72),
      cushionMat
    );
    lumbarMesh.position.set(sizeX * 0.34, seatRelY + backH * 0.28, 0);
    group.add(lumbarMesh);

    const spineGeo = new THREE.CylinderGeometry(sizeX * 0.025, sizeX * 0.025, backH * 0.90, 12);
    const spineMesh = new THREE.Mesh(spineGeo, chromeMat);
    spineMesh.position.set(sizeX * 0.42, seatRelY + backH * 0.45, 0);
    group.add(spineMesh);

    // Ergonomic Armrests opening forward (-X) toward the study desk
    [-1, 1].forEach(side => {
      const armSupport = new THREE.Mesh(
        new THREE.BoxGeometry(sizeX * 0.06, backH * 0.34, sizeZ * 0.05),
        chromeMat
      );
      armSupport.position.set(sizeX * 0.06, seatRelY + backH * 0.17, side * sizeZ * 0.42);
      group.add(armSupport);

      const armPad = new THREE.Mesh(
        new THREE.BoxGeometry(sizeX * 0.52, sizeY * 0.025, sizeZ * 0.11),
        cushionMat
      );
      armPad.position.set(sizeX * 0.04, seatRelY + backH * 0.34, side * sizeZ * 0.42);
      group.add(armPad);
    });

    return group;
  }

  createTelevision(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin; // CAD Z -> Three.js Y
    const sizeZ = ymax - ymin; // CAD Y -> Three.js Z

    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);

    const s = WORLD_SCALE;
    const group = new THREE.Group();
    group.name = `Television_${item.id}`;
    group.position.set(posX, posY, posZ);

    const metalFrameMat = this._sharedMat('tv_frame', () => new THREE.MeshStandardMaterial({
      color: 0x141416,
      metalness: 0.85,
      roughness: 0.25
    }));
    const chassisMat = this._sharedMat('tv_chassis', () => new THREE.MeshStandardMaterial({
      color: 0x1c1c1f,
      metalness: 0.30,
      roughness: 0.65
    }));
    const oledGlassMat = this._sharedMat('tv_oled', () => new THREE.MeshPhysicalMaterial({
      color: 0x07090d,
      roughness: 0.04,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04
    }));
    const speakerMat = this._sharedMat('tv_speaker', () => new THREE.MeshStandardMaterial({
      color: 0x18181c,
      roughness: 0.70
    }));
    const chromeMat = this.materials.get('M-CHROME');
    const ledMat = this._sharedMat('tv_led', () => new THREE.MeshBasicMaterial({
      color: 0x00e5ff
    }));

    // 1. Heavy-duty Dual-Arm Articulating Wall Mount (Back at +sizeX / 2 against East wall)
    const wallPlateGeo = new THREE.BoxGeometry(0.015 * s, sizeY * 0.40, sizeZ * 0.35);
    const wallPlate = new THREE.Mesh(wallPlateGeo, chassisMat);
    wallPlate.position.set(sizeX / 2 - 0.01 * s, 0, 0);
    group.add(wallPlate);

    const armGeo = new THREE.BoxGeometry(sizeX * 0.50, 0.035 * s, 0.035 * s);
    [-sizeZ * 0.10, sizeZ * 0.10].forEach(az => {
      const armMesh = new THREE.Mesh(armGeo, chassisMat);
      armMesh.position.set(sizeX * 0.20, 0, az);
      group.add(armMesh);
    });

    // 2. Tapered Rear Electronics Pack (Chassis)
    const rearChassisGeo = new THREE.BoxGeometry(sizeX * 0.45, sizeY * 0.60, sizeZ * 0.65);
    const rearChassis = new THREE.Mesh(rearChassisGeo, chassisMat);
    rearChassis.position.set(sizeX * 0.05, -sizeY * 0.05, 0);
    group.add(rearChassis);

    // 3. Ultra-Slim Bezel Display Panel
    const panelThick = 0.025 * s;
    const panelPosX = -sizeX / 2 + panelThick / 2;

    const bezelGeo = new THREE.BoxGeometry(panelThick, sizeY, sizeZ);
    const bezelMesh = new THREE.Mesh(bezelGeo, metalFrameMat);
    bezelMesh.position.set(panelPosX, 0, 0);
    bezelMesh.castShadow = true;
    group.add(bezelMesh);

    // 4. Glossy Deep OLED Screen (Facing West into the room, -X)
    const screenBorder = 0.02 * s;
    const screenH = sizeY - screenBorder * 2;
    const screenW = sizeZ - screenBorder * 2;
    const screenGeo = new THREE.PlaneGeometry(screenW, screenH);
    screenGeo.rotateY(-Math.PI / 2);
    const screenMesh = new THREE.Mesh(screenGeo, oledGlassMat);
    screenMesh.name = `TVScreen_${item.id}`;
    screenMesh.position.set(panelPosX - panelThick / 2 - 0.003 * s, 0, 0);
    group.add(screenMesh);

    // 5. Integrated Bottom Soundbar / Speaker Grille
    const barH = 0.035 * s;
    const soundbarGeo = new THREE.BoxGeometry(panelThick * 1.1, barH, sizeZ * 0.98);
    const soundbarMesh = new THREE.Mesh(soundbarGeo, speakerMat);
    soundbarMesh.name = `TVSoundbar_${item.id}`;
    soundbarMesh.position.set(panelPosX, -sizeY / 2 + barH / 2, 0);
    group.add(soundbarMesh);

    // 6. Chrome Brand Badge
    const badgeGeo = new THREE.BoxGeometry(0.004 * s, 0.012 * s, 0.07 * s);
    const badgeMesh = new THREE.Mesh(badgeGeo, chromeMat);
    badgeMesh.position.set(panelPosX - panelThick / 2 - 0.003 * s, -sizeY / 2 + barH / 2, 0);
    group.add(badgeMesh);

    // 7. Glowing Standby LED Pip (Cyan)
    const ledGeo = new THREE.SphereGeometry(0.006 * s, 8, 8);
    const ledMesh = new THREE.Mesh(ledGeo, ledMat);
    ledMesh.name = `TVLED_${item.id}`;
    ledMesh.position.set(panelPosX - panelThick / 2 - 0.003 * s, -sizeY / 2 + barH / 2, sizeZ / 2 - 0.06 * s);
    group.add(ledMesh);

    group.userData = {
      isTV: true,
      tvId: item.id,
      floor: item.floor || (item.id === 'LOB-08' ? 'ground_floor' : 'first_floor'),
      screenMesh,
      soundbarMesh,
      ledMesh
    };
    if (!this.televisions) this.televisions = [];
    this.televisions.push(group);

    return group;
  }

  createTVCabinet(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin; // Depth across room (X: ~1.25 ft)
    const sizeY = zmax - zmin; // Height (Y: ~1.30 ft)
    const sizeZ = ymax - ymin; // Width along wall (Z: ~4.00 ft)

    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);

    const s = WORLD_SCALE;
    const group = new THREE.Group();
    group.name = `TVCabinet_${item.id}`;
    group.position.set(posX, posY, posZ);

    const woodMat = this.materials.get('M-LAMINATE-WALNUT');
    const darkWoodMat = this.materials.get('M-WOOD-DARK');
    const brassMat = this.materials.get('M-BRASS');
    const consoleAccMat = this._sharedMat('console_acc', () => new THREE.MeshStandardMaterial({
      color: 0x161618,
      roughness: 0.35,
      metalness: 0.40
    }));
    const ledMat = this._sharedMat('console_led', () => new THREE.MeshBasicMaterial({
      color: 0x00ff88
    }));

    const legH = sizeY * 0.24;
    const bodyH = sizeY - legH;
    const bodyY = -sizeY / 2 + legH + bodyH / 2;
    const wallThick = 0.035 * s;

    // 1. Four Tapered Mid-Century Legs with Brass Ferrules
    const legTopW = 0.05 * s;
    const legBtmW = 0.03 * s;
    const legPosX = sizeX / 2 - legTopW * 1.5;
    const legPosZ = sizeZ / 2 - legTopW * 1.5;

    [[-legPosX, -legPosZ], [legPosX, -legPosZ], [-legPosX, legPosZ], [legPosX, legPosZ]].forEach(([lx, lz]) => {
      const legGeo = new THREE.CylinderGeometry(legTopW * 0.5, legBtmW * 0.5, legH, 8);
      const legMesh = new THREE.Mesh(legGeo, darkWoodMat);
      legMesh.position.set(lx, -sizeY / 2 + legH / 2, lz);
      legMesh.castShadow = true;
      group.add(legMesh);

      const ferruleH = legH * 0.25;
      const ferruleGeo = new THREE.CylinderGeometry(legBtmW * 0.55, legBtmW * 0.52, ferruleH, 16);
      const ferruleMesh = new THREE.Mesh(ferruleGeo, brassMat);
      ferruleMesh.position.set(lx, -sizeY / 2 + ferruleH / 2, lz);
      group.add(ferruleMesh);
    });

    // Lower Leg Cross-Stretchers
    [-legPosZ, legPosZ].forEach(lz => {
      const railGeo = new THREE.BoxGeometry(sizeX * 0.65, 0.025 * s, 0.025 * s);
      const railMesh = new THREE.Mesh(railGeo, darkWoodMat);
      railMesh.position.set(0, -sizeY / 2 + legH * 0.55, lz);
      group.add(railMesh);
    });

    // 2. Beveled Top Worktop Slab with Front Overhang
    const topOverhang = 0.025 * s;
    const topThick = 0.04 * s;
    const topGeo = new THREE.BoxGeometry(sizeX + topOverhang, topThick, sizeZ + 0.02 * s);
    const topMesh = new THREE.Mesh(topGeo, woodMat);
    topMesh.position.set(-topOverhang / 2, sizeY / 2 - topThick / 2, 0);
    topMesh.castShadow = true;
    topMesh.receiveShadow = true;
    group.add(topMesh);

    // 3. Bottom Base Panel
    const btmGeo = new THREE.BoxGeometry(sizeX, wallThick, sizeZ);
    const btmMesh = new THREE.Mesh(btmGeo, woodMat);
    btmMesh.position.set(0, -sizeY / 2 + legH + wallThick / 2, 0);
    btmMesh.receiveShadow = true;
    group.add(btmMesh);

    // 4. Back Panel (East wall, +sizeX / 2)
    const backGeo = new THREE.BoxGeometry(wallThick, bodyH - topThick - wallThick, sizeZ);
    const backMesh = new THREE.Mesh(backGeo, darkWoodMat);
    backMesh.position.set(sizeX / 2 - wallThick / 2, bodyY, 0);
    group.add(backMesh);

    // 5. Left & Right Exterior End Panels (along Z)
    [-sizeZ / 2 + wallThick / 2, sizeZ / 2 - wallThick / 2].forEach(pz => {
      const sideGeo = new THREE.BoxGeometry(sizeX, bodyH - topThick - wallThick, wallThick);
      const sideMesh = new THREE.Mesh(sideGeo, woodMat);
      sideMesh.position.set(0, bodyY, pz);
      sideMesh.castShadow = true;
      group.add(sideMesh);
    });

    // 6. Partition Layout (Left & Right Drawer Bays + Center Open AV Cubby)
    const centerW = sizeZ * 0.40;
    const sideW = (sizeZ - centerW - wallThick * 4) / 2;

    // Vertical Bay Dividers
    [-centerW / 2 - wallThick / 2, centerW / 2 + wallThick / 2].forEach(divZ => {
      const divGeo = new THREE.BoxGeometry(sizeX - wallThick, bodyH - topThick - wallThick, wallThick);
      const divMesh = new THREE.Mesh(divGeo, woodMat);
      divMesh.position.set(-wallThick / 2, bodyY, divZ);
      group.add(divMesh);
    });

    // Center Open AV Component Divider Shelf
    const shelfGeo = new THREE.BoxGeometry(sizeX - wallThick * 1.5, wallThick * 0.7, centerW);
    const shelfMesh = new THREE.Mesh(shelfGeo, darkWoodMat);
    shelfMesh.position.set(-wallThick / 2, bodyY, 0);
    group.add(shelfMesh);

    // Center Back Cable Pass-Through Port
    const portGeo = new THREE.CylinderGeometry(0.04 * s, 0.04 * s, wallThick * 1.2, 16);
    portGeo.rotateZ(Math.PI / 2);
    const portMesh = new THREE.Mesh(portGeo, consoleAccMat);
    portMesh.position.set(sizeX / 2 - wallThick / 2, bodyY + bodyH * 0.16, 0);
    group.add(portMesh);

    // Sleek 4K Media Streaming Console Box on lower shelf
    const mediaBoxGeo = new THREE.BoxGeometry(sizeX * 0.35, 0.035 * s, 0.32 * s);
    const mediaBox = new THREE.Mesh(mediaBoxGeo, consoleAccMat);
    mediaBox.position.set(-sizeX * 0.15, bodyY + wallThick * 0.5 + 0.0175 * s, 0);
    group.add(mediaBox);

    const boxLedGeo = new THREE.SphereGeometry(0.005 * s, 8, 8);
    const boxLed = new THREE.Mesh(boxLedGeo, ledMat);
    boxLed.position.set(-sizeX * 0.15 - (sizeX * 0.35) / 2, bodyY + wallThick * 0.5 + 0.0175 * s, 0.12 * s);
    group.add(boxLed);

    // Left & Right Drawer Fronts with Horizontal Brushed Brass Handles
    [-centerW / 2 - wallThick - sideW / 2, centerW / 2 + wallThick + sideW / 2].forEach(pz => {
      const drawerGeo = new THREE.BoxGeometry(wallThick, bodyH - topThick - wallThick * 1.4, sideW * 0.96);
      const drawerMesh = new THREE.Mesh(drawerGeo, woodMat);
      drawerMesh.position.set(-sizeX / 2 + wallThick / 2, bodyY, pz);
      drawerMesh.castShadow = true;
      group.add(drawerMesh);

      // Fluted accent trim on drawer face
      const trimGeo = new THREE.BoxGeometry(0.008 * s, (bodyH - topThick) * 0.85, sideW * 0.88);
      const trimMesh = new THREE.Mesh(trimGeo, darkWoodMat);
      trimMesh.position.set(-sizeX / 2 - 0.004 * s, bodyY, pz);
      group.add(trimMesh);

      // Horizontal brushed brass pull bar
      const handleBarGeo = new THREE.BoxGeometry(0.02 * s, 0.02 * s, sideW * 0.45);
      const handleMesh = new THREE.Mesh(handleBarGeo, brassMat);
      handleMesh.position.set(-sizeX / 2 - 0.025 * s, bodyY, pz);
      handleMesh.castShadow = true;
      group.add(handleMesh);
      const standoffGeo = new THREE.BoxGeometry(0.02 * s, 0.015 * s, 0.015 * s);
      [-sideW * 0.16, sideW * 0.16].forEach(oz => {
        const standoff = new THREE.Mesh(standoffGeo, brassMat);
        standoff.position.set(-sizeX / 2 - 0.015 * s, bodyY, pz + oz);
        group.add(standoff);
      });
    });

    return group;
  }

  createMandirShrine(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin; // CAD Z -> Three.js Y
    const sizeZ = ymax - ymin; // CAD Y -> Three.js Z

    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);

    const s = WORLD_SCALE;
    const group = new THREE.Group();
    group.name = `MandirShrine_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    // Materials: Traditional Rich Teak Wood, Dark Rosewood & Polished Temple Brass
    const teakMat = this._sharedMat('mandir_teak', () => new THREE.MeshStandardMaterial({
      color: 0x482410,
      roughness: 0.52,
      metalness: 0.04
    }));
    const darkTeakMat = this._sharedMat('mandir_dark_teak', () => new THREE.MeshStandardMaterial({
      color: 0x2e1407,
      roughness: 0.62,
      metalness: 0.03
    }));
    const goldMat = this._sharedMat('mandir_gold', () => new THREE.MeshStandardMaterial({
      color: 0xdfaa33,
      roughness: 0.22,
      metalness: 0.88
    }));
    const brassMat = this.materials.get('M-BRASS') || goldMat;

    // Load Holy Mandir Image Texture (/images/mandir.jpg)
    const textureLoader = new THREE.TextureLoader();
    const photoTexture = textureLoader.load('/images/mandir.jpg?v=2', () => {
      photoMat.needsUpdate = true;
    });
    photoTexture.colorSpace = THREE.SRGBColorSpace;

    const photoMat = new THREE.MeshStandardMaterial({
      map: photoTexture,
      roughness: 0.28,
      metalness: 0.04,
      side: THREE.DoubleSide
    });

    // 1. Holy Photo with exact aspect ratio (4166 : 2136 = 1.9503745)
    // Width = 4.40 ft * s. Height = (4.40 / (4166 / 2136)) * s = 2.256001 * s.
    const photoAspectRatio = 4166 / 2136;
    const photoWidth = 4.40 * s;
    const photoHeight = photoWidth / photoAspectRatio;

    // Base of the shrine rests on marble platform at local Y = -sizeY / 2
    const baseBottomY = -sizeY / 2;

    // Main carved wooden plinth (Chowki)
    const plinthHeight = 0.24 * s;
    const plinthGeo = new THREE.BoxGeometry(sizeX * 0.98, plinthHeight, sizeZ * 0.96);
    const plinthMesh = new THREE.Mesh(plinthGeo, teakMat);
    plinthMesh.position.set(0, baseBottomY + plinthHeight / 2, 0);
    plinthMesh.castShadow = true;
    plinthMesh.receiveShadow = true;
    group.add(plinthMesh);

    // Gold molding trim around plinth
    const plinthTrimGeo = new THREE.BoxGeometry(sizeX * 0.99, 0.035 * s, sizeZ * 0.97);
    const plinthTrim = new THREE.Mesh(plinthTrimGeo, goldMat);
    plinthTrim.position.set(0, baseBottomY + plinthHeight - 0.0175 * s, 0);
    group.add(plinthTrim);

    // Inner sanctum step (Asana / pedestal step for photo)
    const stepHeight = 0.09 * s;
    const stepGeo = new THREE.BoxGeometry(photoWidth + 0.20 * s, stepHeight, sizeZ * 0.50);
    const stepMesh = new THREE.Mesh(stepGeo, darkTeakMat);
    const stepTopY = baseBottomY + plinthHeight + stepHeight;
    stepMesh.position.set(0, baseBottomY + plinthHeight + stepHeight / 2, 0);
    stepMesh.castShadow = true;
    stepMesh.receiveShadow = true;
    group.add(stepMesh);

    // Backboard panel (Prabhavali backing board against East wall)
    const backZ = sizeZ / 2 - 0.04 * s;
    const backHeight = photoHeight + 0.65 * s;
    const backGeo = new THREE.BoxGeometry(sizeX * 0.96, backHeight, 0.06 * s);
    const backMesh = new THREE.Mesh(backGeo, teakMat);
    const backCenterY = stepTopY + backHeight / 2 - 0.05 * s;
    backMesh.position.set(0, backCenterY, backZ);
    backMesh.castShadow = true;
    group.add(backMesh);

    // Position of the photo:
    // Sits upright directly on the step (bottom at stepTopY)
    const photoCenterY = stepTopY + photoHeight / 2;
    const photoZ = backZ - 0.04 * s; // Mounted just in front of backboard

    // Custom BufferGeometry with normal (0, 0, -1) facing devotee looking towards East wall
    const hw = photoWidth / 2;
    const hh = photoHeight / 2;
    const photoGeo = new THREE.BufferGeometry();
    const positions = new Float32Array([
      -hw,  hh, 0, // 0: Top-Left
       hw,  hh, 0, // 1: Top-Right
      -hw, -hh, 0, // 2: Bottom-Left
       hw, -hh, 0  // 3: Bottom-Right
    ]);
    const uvs = new Float32Array([
      1, 1, // 0: (-hw,+hh) is viewer's screen right when looking towards +Z South wall
      0, 1, // 1: (+hw,+hh) is viewer's screen left
      1, 0, // 2: (-hw,-hh)
      0, 0  // 3: (+hw,-hh)
    ]);
    const indices = [0, 1, 2, 1, 3, 2];
    photoGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    photoGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    photoGeo.setIndex(indices);
    photoGeo.computeVertexNormals();

    const photoMesh = new THREE.Mesh(photoGeo, photoMat);
    photoMesh.position.set(0, photoCenterY, photoZ);
    group.add(photoMesh);

    // Ornate Gold Beveled Picture Frame around Photo
    const frameThick = 0.055 * s;
    const frameDepth = 0.045 * s;
    const framePosZ = photoZ - frameDepth / 2;

    // Top Frame Rail
    const topRailGeo = new THREE.BoxGeometry(photoWidth + frameThick * 2, frameThick, frameDepth);
    const topRail = new THREE.Mesh(topRailGeo, goldMat);
    topRail.position.set(0, photoCenterY + hh + frameThick / 2, framePosZ);
    topRail.castShadow = true;
    group.add(topRail);

    // Bottom Frame Rail
    const botRailGeo = new THREE.BoxGeometry(photoWidth + frameThick * 2, frameThick, frameDepth);
    const botRail = new THREE.Mesh(botRailGeo, goldMat);
    botRail.position.set(0, photoCenterY - hh - frameThick / 2, framePosZ);
    botRail.castShadow = true;
    group.add(botRail);

    // Left Frame Stile
    const leftStileGeo = new THREE.BoxGeometry(frameThick, photoHeight, frameDepth);
    const leftStile = new THREE.Mesh(leftStileGeo, goldMat);
    leftStile.position.set(-hw - frameThick / 2, photoCenterY, framePosZ);
    leftStile.castShadow = true;
    group.add(leftStile);

    // Right Frame Stile
    const rightStileGeo = new THREE.BoxGeometry(frameThick, photoHeight, frameDepth);
    const rightStile = new THREE.Mesh(rightStileGeo, goldMat);
    rightStile.position.set(hw + frameThick / 2, photoCenterY, framePosZ);
    rightStile.castShadow = true;
    group.add(rightStile);

    // Fluted Carved Wooden Side Pillars (Left and Right)
    const pillarXOffset = hw + frameThick + 0.11 * s;
    const pillarZ = photoZ - 0.08 * s;
    const pillarHeight = photoHeight + frameThick * 2 + 0.10 * s;
    [-pillarXOffset, pillarXOffset].forEach(px => {
      // Square Plinth Base
      const colBaseGeo = new THREE.BoxGeometry(0.18 * s, 0.12 * s, 0.18 * s);
      const colBase = new THREE.Mesh(colBaseGeo, teakMat);
      colBase.position.set(px, stepTopY + 0.06 * s, pillarZ);
      colBase.castShadow = true;
      group.add(colBase);

      const colBaseTrimGeo = new THREE.BoxGeometry(0.19 * s, 0.02 * s, 0.19 * s);
      const colBaseTrim = new THREE.Mesh(colBaseTrimGeo, goldMat);
      colBaseTrim.position.set(px, stepTopY + 0.12 * s, pillarZ);
      group.add(colBaseTrim);

      // Fluted Cylindrical Shaft
      const shaftHeight = pillarHeight - 0.28 * s;
      const shaftGeo = new THREE.CylinderGeometry(0.055 * s, 0.065 * s, shaftHeight, 16);
      const shaft = new THREE.Mesh(shaftGeo, teakMat);
      shaft.position.set(px, stepTopY + 0.13 * s + shaftHeight / 2, pillarZ);
      shaft.castShadow = true;
      group.add(shaft);

      // Bell Capital & Abacus
      const capGeo = new THREE.CylinderGeometry(0.085 * s, 0.055 * s, 0.09 * s, 16);
      const cap = new THREE.Mesh(capGeo, goldMat);
      cap.position.set(px, stepTopY + 0.13 * s + shaftHeight + 0.045 * s, pillarZ);
      cap.castShadow = true;
      group.add(cap);

      // Corner Kalash finial above pillar
      const cornerKalashGeo = new THREE.ConeGeometry(0.045 * s, 0.16 * s, 12);
      const cornerKalash = new THREE.Mesh(cornerKalashGeo, goldMat);
      cornerKalash.position.set(px, stepTopY + pillarHeight + 0.18 * s, pillarZ);
      group.add(cornerKalash);
    });

    // Temple Architrave / Torana Beam across the top
    const beamY = photoCenterY + hh + frameThick + 0.09 * s;
    const beamGeo = new THREE.BoxGeometry(sizeX * 0.98, 0.14 * s, 0.28 * s);
    const beamMesh = new THREE.Mesh(beamGeo, teakMat);
    beamMesh.position.set(0, beamY, pillarZ);
    beamMesh.castShadow = true;
    group.add(beamMesh);

    // Decorative Gold Inlay Band across Architrave
    const beamBandGeo = new THREE.BoxGeometry(sizeX * 0.99, 0.03 * s, 0.29 * s);
    const beamBand = new THREE.Mesh(beamBandGeo, goldMat);
    beamBand.position.set(0, beamY, pillarZ);
    group.add(beamBand);

    // Tiered Temple Shikhara (Gopuram / Crown)
    // Tier 1: Lower Cornice
    const tier1H = 0.16 * s;
    const tier1Y = beamY + 0.07 * s + tier1H / 2;
    const tier1Geo = new THREE.BoxGeometry(sizeX * 0.86, tier1H, 0.32 * s);
    const tier1Mesh = new THREE.Mesh(tier1Geo, darkTeakMat);
    tier1Mesh.position.set(0, tier1Y, pillarZ);
    tier1Mesh.castShadow = true;
    group.add(tier1Mesh);

    // Tier 2: Middle Pyramid Canopy
    const tier2H = 0.16 * s;
    const tier2Y = tier1Y + tier1H / 2 + tier2H / 2;
    const tier2Geo = new THREE.BoxGeometry(sizeX * 0.62, tier2H, 0.26 * s);
    const tier2Mesh = new THREE.Mesh(tier2Geo, teakMat);
    tier2Mesh.position.set(0, tier2Y, pillarZ);
    tier2Mesh.castShadow = true;
    group.add(tier2Mesh);

    // Tier 3: Upper Crest
    const tier3H = 0.12 * s;
    const tier3Y = tier2Y + tier2H / 2 + tier3H / 2;
    const tier3Geo = new THREE.BoxGeometry(sizeX * 0.38, tier3H, 0.20 * s);
    const tier3Mesh = new THREE.Mesh(tier3Geo, darkTeakMat);
    tier3Mesh.position.set(0, tier3Y, pillarZ);
    tier3Mesh.castShadow = true;
    group.add(tier3Mesh);

    // Central Sacred Golden Kalash Finial (Pot + Spire)
    const kalashBaseY = tier3Y + tier3H / 2;
    const kalashPotGeo = new THREE.SphereGeometry(0.09 * s, 16, 12);
    const kalashPot = new THREE.Mesh(kalashPotGeo, goldMat);
    kalashPot.position.set(0, kalashBaseY + 0.09 * s, pillarZ);
    group.add(kalashPot);

    const kalashSpireGeo = new THREE.ConeGeometry(0.05 * s, 0.22 * s, 16);
    const kalashSpire = new THREE.Mesh(kalashSpireGeo, goldMat);
    kalashSpire.position.set(0, kalashBaseY + 0.18 * s + 0.11 * s, pillarZ);
    group.add(kalashSpire);

    // Sanctum Devotional Accessories on the Altar Step (in front of the photo)
    const accZ = photoZ - 0.22 * s;

    // 1. Brass Puja Bell (Ghanti)
    const bellDomeGeo = new THREE.CylinderGeometry(0.015 * s, 0.05 * s, 0.06 * s, 12);
    const bellDome = new THREE.Mesh(bellDomeGeo, brassMat);
    const bellY = stepTopY + 0.03 * s;
    bellDome.position.set(-photoWidth * 0.28, bellY, accZ);
    group.add(bellDome);

    const bellHandleGeo = new THREE.CylinderGeometry(0.01 * s, 0.01 * s, 0.07 * s, 8);
    const bellHandle = new THREE.Mesh(bellHandleGeo, brassMat);
    bellHandle.position.set(-photoWidth * 0.28, bellY + 0.06 * s, accZ);
    group.add(bellHandle);

    // 2. Brass Incense Burner (Agarbatti stand)
    const incenseBaseGeo = new THREE.CylinderGeometry(0.04 * s, 0.05 * s, 0.025 * s, 12);
    const incenseBase = new THREE.Mesh(incenseBaseGeo, brassMat);
    incenseBase.position.set(-photoWidth * 0.15, stepTopY + 0.0125 * s, accZ);
    group.add(incenseBase);

    // Incense sticks
    [-0.015 * s, 0, 0.015 * s].forEach((ox, idx) => {
      const stickGeo = new THREE.CylinderGeometry(0.003 * s, 0.003 * s, 0.12 * s, 6);
      const stickMat = new THREE.MeshStandardMaterial({ color: 0x3d2b1f, roughness: 0.9 });
      const stick = new THREE.Mesh(stickGeo, stickMat);
      stick.position.set(-photoWidth * 0.15 + ox, stepTopY + 0.07 * s, accZ);
      stick.rotation.z = (idx - 1) * 0.12;
      group.add(stick);

      // Glowing tip
      const tipGeo = new THREE.SphereGeometry(0.004 * s, 6, 6);
      const tipMat = new THREE.MeshStandardMaterial({ color: 0xff3300, emissive: 0xff2200, emissiveIntensity: 2.0 });
      const tip = new THREE.Mesh(tipGeo, tipMat);
      tip.position.set(-photoWidth * 0.15 + ox + (idx - 1) * 0.015 * s, stepTopY + 0.13 * s, accZ);
      group.add(tip);
    });

    // 3. Brass Prasad / Offering Thali in Center
    const thaliGeo = new THREE.CylinderGeometry(0.14 * s, 0.12 * s, 0.02 * s, 20);
    const thali = new THREE.Mesh(thaliGeo, goldMat);
    thali.position.set(0, stepTopY + 0.01 * s, accZ);
    group.add(thali);

    // Offerings inside thali
    const sweetMat = new THREE.MeshStandardMaterial({ color: 0xff9900, roughness: 0.8 });
    [
      [0, 0.02 * s, 0],
      [-0.03 * s, 0.02 * s, -0.02 * s],
      [0.03 * s, 0.02 * s, -0.02 * s],
      [0, 0.02 * s, 0.03 * s]
    ].forEach(([sx, sy, sz]) => {
      const sweetGeo = new THREE.SphereGeometry(0.018 * s, 8, 8);
      const sweet = new THREE.Mesh(sweetGeo, sweetMat);
      sweet.position.set(sx, stepTopY + sy, accZ + sz);
      group.add(sweet);
    });

    // 4. Brass Aarti Diya with sacred flame
    const aartiGeo = new THREE.CylinderGeometry(0.045 * s, 0.03 * s, 0.035 * s, 12);
    const aarti = new THREE.Mesh(aartiGeo, brassMat);
    aarti.position.set(photoWidth * 0.20, stepTopY + 0.0175 * s, accZ);
    group.add(aarti);

    const flameMat = this._sharedMat('mandir_flame', () => new THREE.MeshStandardMaterial({
      color: 0xffe680,
      emissive: 0xff5500,
      emissiveIntensity: 3.0
    }));
    const flameGeo = new THREE.ConeGeometry(0.022 * s, 0.065 * s, 8);
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(photoWidth * 0.20, stepTopY + 0.065 * s, accZ);
    group.add(flame);
    this.mandirFlames.push(flame);

    // Traditional hanging brass temple bell (Ghanti) in center
    const hangBellY = beamY - 0.24 * s;
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * s, 0.012 * s, 0.22 * s, 6), brassMat);
    chain.position.set(0, hangBellY + 0.11 * s, accZ);
    group.add(chain);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * s, 0.11 * s, 0.16 * s, 12), brassMat);
    bell.position.set(0, hangBellY - 0.06 * s, accZ);
    group.add(bell);

    // Register Mandir devotional glow in fixed 6-light pool (zero extra PointLight shader cost)
    this.lightSources.push({
      id: 'MANDIR-SANCTUM-GLOW',
      floor: item.floor || 'first_floor',
      position: new THREE.Vector3(posX, posY + photoCenterY + 0.35 * s, posZ + photoZ - 0.8 * s),
      color: 0xffc66e,
      baseIntensity: 18.0,
      distance: 14 * s,
      decay: 2.0,
      flicker: true
    });

    return group;
  }

  createMandirPlatform(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin; // CAD Z -> Three.js Y
    const sizeZ = ymax - ymin; // CAD Y -> Three.js Z

    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);

    const s = WORLD_SCALE;
    const group = new THREE.Group();
    group.name = `MandirPlatform_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const marbleMat = this.materials.get('M-MARBLE-WHITE');
    const brassMat = this.materials.get('M-BRASS');

    // Base platform body
    const slabHeight = 0.08 * s;
    const baseHeight = sizeY - slabHeight;
    const baseGeo = new THREE.BoxGeometry(sizeX * 0.98, baseHeight, sizeZ * 0.98);
    const baseMesh = new THREE.Mesh(baseGeo, marbleMat);
    baseMesh.position.set(0, -slabHeight / 2, 0);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    group.add(baseMesh);

    // Top marble slab with chamfered brass front trim line
    const slabGeo = new THREE.BoxGeometry(sizeX, slabHeight, sizeZ);
    const slabMesh = new THREE.Mesh(slabGeo, marbleMat);
    slabMesh.position.set(0, sizeY / 2 - slabHeight / 2, 0);
    slabMesh.castShadow = true;
    slabMesh.receiveShadow = true;
    group.add(slabMesh);

    const trimGeo = new THREE.BoxGeometry(sizeX * 1.002, 0.02 * s, 0.02 * s);
    const trim = new THREE.Mesh(trimGeo, brassMat);
    trim.position.set(0, sizeY / 2 - slabHeight * 0.4, -sizeZ / 2 - 0.004 * s);
    group.add(trim);

    return group;
  }

  createBrassDiya(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin; // CAD Z -> Three.js Y
    const sizeZ = ymax - ymin; // CAD Y -> Three.js Z

    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);

    const s = WORLD_SCALE;
    const group = new THREE.Group();
    group.name = `BrassDiya_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const brassMat = this.materials.get('M-BRASS') || new THREE.MeshStandardMaterial({
      color: 0xdfaa33,
      roughness: 0.22,
      metalness: 0.88
    });
    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xffe680,
      emissive: 0xff6600,
      emissiveIntensity: 2.5
    });

    const baseRadius = 0.16 * s;
    const baseHeight = 0.06 * s;
    const baseGeo = new THREE.CylinderGeometry(baseRadius * 0.7, baseRadius, baseHeight, 16);
    const baseMesh = new THREE.Mesh(baseGeo, brassMat);
    baseMesh.position.set(0, -sizeY / 2 + baseHeight / 2, 0);
    baseMesh.castShadow = true;
    group.add(baseMesh);

    // Stem
    const stemHeight = sizeY * 0.65;
    const stemGeo = new THREE.CylinderGeometry(0.025 * s, 0.035 * s, stemHeight, 12);
    const stemMesh = new THREE.Mesh(stemGeo, brassMat);
    stemMesh.position.set(0, -sizeY / 2 + baseHeight + stemHeight / 2, 0);
    stemMesh.castShadow = true;
    group.add(stemMesh);

    // Oil cup / bowl (Katori)
    const cupRadius = 0.14 * s;
    const cupHeight = 0.06 * s;
    const cupGeo = new THREE.CylinderGeometry(cupRadius, cupRadius * 0.4, cupHeight, 16);
    const cupMesh = new THREE.Mesh(cupGeo, brassMat);
    const cupPosY = -sizeY / 2 + baseHeight + stemHeight;
    cupMesh.position.set(0, cupPosY, 0);
    cupMesh.castShadow = true;
    group.add(cupMesh);

    // Small brass peacock / kalash finial in center
    const finialGeo = new THREE.ConeGeometry(0.03 * s, 0.10 * s, 8);
    const finialMesh = new THREE.Mesh(finialGeo, brassMat);
    finialMesh.position.set(0, cupPosY + cupHeight / 2 + 0.05 * s, 0);
    group.add(finialMesh);

    // Flame wick with warm glow (animated gently in update())
    const flameGeo = new THREE.ConeGeometry(0.025 * s, 0.07 * s, 8);
    const flameMesh = new THREE.Mesh(flameGeo, flameMat);
    flameMesh.position.set(0, cupPosY + cupHeight / 2 + 0.08 * s, cupRadius * 0.6);
    group.add(flameMesh);
    this.mandirFlames.push(flameMesh);

    return group;
  }

  createWaterTank(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);
    const height = zmax - zmin;
    const radius = Math.min(xmax - xmin, ymax - ymin) / 2;
    const s = WORLD_SCALE;

    const group = new THREE.Group();
    group.name = `WaterTank_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const tankMat = this.materials.get('M-WATER-TANK') || new THREE.MeshStandardMaterial({
      color: 0x1a1c1e,
      roughness: 0.35,
      metalness: 0.15
    });
    const pipeMat = this.materials.get('M-PVC-PIPE') || new THREE.MeshStandardMaterial({
      color: 0xe0e2e5,
      roughness: 0.35
    });

    // Main Cylindrical Body
    const mainBodyHeight = height * 0.82;
    const tankGeo = new THREE.CylinderGeometry(radius, radius, mainBodyHeight, 32);
    const tankMesh = new THREE.Mesh(tankGeo, tankMat);
    tankMesh.position.set(0, -height / 2 + mainBodyHeight / 2, 0);
    tankMesh.castShadow = true;
    tankMesh.receiveShadow = true;
    group.add(tankMesh);

    // Reinforcing Rib Rings (Sintex style)
    const ribCount = 4;
    for (let i = 1; i <= ribCount; i++) {
      const ribY = -height / 2 + (mainBodyHeight / (ribCount + 1)) * i;
      const ribGeo = new THREE.TorusGeometry(radius + 0.02 * s, 0.04 * s, 8, 32);
      ribGeo.rotateX(Math.PI / 2);
      const ribMesh = new THREE.Mesh(ribGeo, tankMat);
      ribMesh.position.set(0, ribY, 0);
      group.add(ribMesh);
    }

    // Tapered Frustum Top Shoulder (supports inspection lid solidly)
    const domeHeight = height * 0.14;
    const domeGeo = new THREE.CylinderGeometry(radius * 0.52, radius, domeHeight, 32);
    const domeMesh = new THREE.Mesh(domeGeo, tankMat);
    domeMesh.position.set(0, -height / 2 + mainBodyHeight + domeHeight / 2, 0);
    domeMesh.castShadow = true;
    group.add(domeMesh);

    // Threaded Inspection Lid / Cap seated flush on neck shoulder
    const lidRadius = radius * 0.48;
    const lidHeight = height * 0.05;
    const lidGeo = new THREE.CylinderGeometry(lidRadius, lidRadius * 1.05, lidHeight, 24);
    const lidMesh = new THREE.Mesh(lidGeo, tankMat);
    lidMesh.position.set(0, -height / 2 + mainBodyHeight + domeHeight + lidHeight / 2, 0);
    lidMesh.castShadow = true;
    group.add(lidMesh);

    // Overflow / Air Vent Pipe Fitting
    const ventGeo = new THREE.CylinderGeometry(0.04 * s, 0.04 * s, 0.35 * s, 8);
    const ventMesh = new THREE.Mesh(ventGeo, pipeMat);
    ventMesh.position.set(radius * 0.7, -height / 2 + mainBodyHeight + 0.1 * s, 0);
    group.add(ventMesh);

    return group;
  }

  createGymTreadmill(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin;
    const sizeZ = ymax - ymin;
    const s = WORLD_SCALE;

    const group = new THREE.Group();
    group.name = `GymTreadmill_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.36, metalness: 0.72 });
    const chromeMat = this.materials.get('M-CHROME');
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xd9483b, roughness: 0.42, metalness: 0.25 });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.88, metalness: 0.05 });

    // Custom Canvas Telemetry Console Screen
    let screenTex = null;
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = '#07131f';
      g.fillRect(0, 0, 256, 128);
      g.strokeStyle = '#1e6b9e';
      g.lineWidth = 3;
      g.strokeRect(4, 4, 248, 120);
      g.fillStyle = '#38bdf8';
      g.font = 'bold 26px monospace';
      g.fillText('8.5 KM/H', 16, 40);
      g.fillStyle = '#4ade80';
      g.font = 'bold 18px monospace';
      g.fillText('HR 128  CAL 214', 16, 70);
      g.fillStyle = '#f59e0b';
      for (let i = 0; i < 12; i++) {
        const bh = 12 + Math.round(Math.sin(i * 0.55) * 10 + 10);
        g.fillRect(16 + i * 18, 114 - bh, 12, bh);
      }
      screenTex = new THREE.CanvasTexture(c);
      screenTex.colorSpace = THREE.SRGBColorSpace;
    }
    const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, color: screenTex ? 0xffffff : 0x103a5e });

    // Heavy Cushioned Base Deck & Side Footrest Rails
    const deckH = 0.28 * s;
    const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(sizeX * 0.94, deckH, sizeZ * 0.86), frameMat);
    deckMesh.position.set(0, -sizeY / 2 + deckH / 2 + 0.04 * s, -sizeZ * 0.05);
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    group.add(deckMesh);

    [-1, 1].forEach(side => {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 0.06 * s, sizeZ * 0.84), accentMat);
      trim.position.set(side * sizeX * 0.44, -sizeY / 2 + deckH + 0.04 * s, -sizeZ * 0.05);
      group.add(trim);
    });

    // Running Belt with subtle traction slat stripes
    const beltMesh = new THREE.Mesh(new THREE.BoxGeometry(sizeX * 0.72, 0.03 * s, sizeZ * 0.76), beltMat);
    beltMesh.position.set(0, -sizeY / 2 + deckH + 0.045 * s, -sizeZ * 0.05);
    beltMesh.receiveShadow = true;
    group.add(beltMesh);

    // Front Shrouded Motor Cowling
    const motorMesh = new THREE.Mesh(new THREE.BoxGeometry(sizeX * 0.96, 0.58 * s, sizeZ * 0.24), frameMat);
    motorMesh.position.set(0, -sizeY / 2 + 0.30 * s, sizeZ * 0.37);
    motorMesh.castShadow = true;
    group.add(motorMesh);

    // Swept Uprights & Ergonomic Pulse-Sensor Handlebars
    const uprightGeo = new THREE.CylinderGeometry(0.048 * s, 0.055 * s, sizeY * 0.86, 12);
    [-1, 1].forEach(side => {
      const up = new THREE.Mesh(uprightGeo, frameMat);
      up.position.set(side * sizeX * 0.43, 0, sizeZ * 0.29);
      up.rotation.x = -0.18;
      up.castShadow = true;
      group.add(up);

      const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * s, 0.03 * s, sizeZ * 0.28, 10), beltMat);
      handleBar.rotation.x = Math.PI / 2 - 0.12;
      handleBar.position.set(side * sizeX * 0.43, sizeY * 0.22, sizeZ * 0.14);
      group.add(handleBar);

      const pulseBand = new THREE.Mesh(new THREE.CylinderGeometry(0.033 * s, 0.033 * s, 0.14 * s, 10), chromeMat);
      pulseBand.rotation.x = Math.PI / 2 - 0.12;
      pulseBand.position.set(side * sizeX * 0.43, sizeY * 0.20, sizeZ * 0.07);
      group.add(pulseBand);
    });

    // Angled Console Deck, Telemetry LCD, Cup Holders & Safety Clip
    const consoleMesh = new THREE.Mesh(new THREE.BoxGeometry(sizeX * 0.92, 0.18 * s, 0.56 * s), frameMat);
    consoleMesh.position.set(0, sizeY / 2 - 0.18 * s, sizeZ * 0.32);
    consoleMesh.rotation.x = -0.52;
    consoleMesh.castShadow = true;
    group.add(consoleMesh);

    const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(sizeX * 0.54, 0.30 * s), screenMat);
    screenMesh.position.set(0, sizeY / 2 - 0.10 * s, sizeZ * 0.28);
    screenMesh.rotation.x = -Math.PI / 2 + 1.05;
    group.add(screenMesh);

    [-1, 1].forEach(side => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.075 * s, 0.065 * s, 0.12 * s, 12), beltMat);
      cup.position.set(side * sizeX * 0.36, sizeY / 2 - 0.16 * s, sizeZ * 0.26);
      group.add(cup);
    });

    return group;
  }

  createGymBench(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin;
    const sizeZ = ymax - ymin;
    const s = WORLD_SCALE;

    const group = new THREE.Group();
    group.name = `GymBench_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const steelMat = this._sharedMat('gym_steel', () => new THREE.MeshStandardMaterial({ color: 0x262b34, roughness: 0.36, metalness: 0.78 }));
    const chromeMat = this.materials.get('M-CHROME');
    const leatherMat = this._sharedMat('gym_leather', () => new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.62, metalness: 0.06 }));
    const stitchMat = this._sharedMat('gym_red', () => new THREE.MeshStandardMaterial({ color: 0xc93b2b, roughness: 0.45 }));

    // Heavy wide floor stabilizers with rubber feet
    [-sizeZ * 0.38, sizeZ * 0.38].forEach(pz => {
      const baseBar = new THREE.Mesh(new THREE.BoxGeometry(sizeX * 0.76, 0.07 * s, 0.14 * s), steelMat);
      baseBar.position.set(0, -sizeY / 2 + 0.035 * s, pz);
      baseBar.castShadow = true;
      group.add(baseBar);

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11 * s, sizeY * 0.78, 0.11 * s), steelMat);
      post.position.set(0, -sizeY * 0.09, pz);
      post.castShadow = true;
      group.add(post);
    });

    // Main Structural Spine & Chrome Ratchet Ladder
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 0.10 * s, sizeZ * 0.86), steelMat);
    spine.position.set(0, sizeY / 2 - 0.24 * s, 0);
    group.add(spine);

    const ratchet = new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, 0.04 * s, sizeZ * 0.35), chromeMat);
    ratchet.position.set(0, sizeY / 2 - 0.17 * s, sizeZ * 0.12);
    group.add(ratchet);

    // Padded Seat Cushion + Red Racing Piping Edge
    const seatPad = new THREE.Mesh(new THREE.BoxGeometry(sizeX * 0.72, 0.14 * s, sizeZ * 0.28), leatherMat);
    seatPad.position.set(0, sizeY / 2 - 0.09 * s, -sizeZ * 0.29);
    seatPad.castShadow = true;
    group.add(seatPad);

    // Tapered Backrest Pad (Inclined for dumbbell press) + Shoulder Trim Stripe
    const backGroup = new THREE.Group();
    backGroup.position.set(0, sizeY / 2 - 0.02 * s, sizeZ * 0.18);
    backGroup.rotation.x = -0.24;
    const backPad = new THREE.Mesh(new THREE.BoxGeometry(sizeX * 0.68, 0.14 * s, sizeZ * 0.56), leatherMat);
    backPad.castShadow = true;
    backGroup.add(backPad);
    const piping = new THREE.Mesh(new THREE.BoxGeometry(sizeX * 0.70, 0.03 * s, sizeZ * 0.54), stitchMat);
    piping.position.y = -0.04 * s;
    backGroup.add(piping);
    group.add(backGroup);

    // Dual Foam Ankle Roller Pads at front stabilizer
    const rollerRod = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * s, 0.025 * s, sizeX * 0.78, 10), chromeMat);
    rollerRod.rotation.z = Math.PI / 2;
    rollerRod.position.set(0, 0.06 * s, -sizeZ * 0.43);
    group.add(rollerRod);
    [-sizeX * 0.24, sizeX * 0.24].forEach(rx => {
      const foam = new THREE.Mesh(new THREE.CylinderGeometry(0.085 * s, 0.085 * s, 0.24 * s, 14), leatherMat);
      foam.rotation.z = Math.PI / 2;
      foam.position.set(rx, 0.06 * s, -sizeZ * 0.43);
      group.add(foam);
    });

    return group;
  }

  createDumbbellRack(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin;
    const sizeZ = ymax - ymin;
    const s = WORLD_SCALE;

    const group = new THREE.Group();
    group.name = `DumbbellRack_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const steelMat = this._sharedMat('gym_steel', () => new THREE.MeshStandardMaterial({ color: 0x262b34, roughness: 0.36, metalness: 0.78 }));
    const weightMat = this.materials.get('M-TYRE-BLACK');
    const chromeMat = this.materials.get('M-CHROME');
    const ringMat = this._sharedMat('gym_red', () => new THREE.MeshStandardMaterial({ color: 0xc93b2b, roughness: 0.45 }));

    // Heavy twin A-frame uprights & floor footplates
    [-sizeZ * 0.46, sizeZ * 0.46].forEach(sz => {
      const upright = new THREE.Mesh(new THREE.BoxGeometry(sizeX * 0.22, sizeY * 0.96, 0.09 * s), steelMat);
      upright.position.set(0, 0, sz);
      upright.castShadow = true;
      group.add(upright);

      const foot = new THREE.Mesh(new THREE.BoxGeometry(sizeX * 0.88, 0.06 * s, 0.16 * s), steelMat);
      foot.position.set(0, -sizeY / 2 + 0.03 * s, sz);
      group.add(foot);
    });

    // Three progressive angled saddle shelves + Hex rubber dumbbells
    const shelfGeo = new THREE.BoxGeometry(sizeX * 0.78, 0.05 * s, sizeZ * 0.94);
    const handleGeo = new THREE.CylinderGeometry(0.022 * s, 0.022 * s, sizeX * 0.48, 8);
    handleGeo.rotateZ(Math.PI / 2);

    for (let tier = 0; tier < 3; tier++) {
      const tierY = -sizeY * 0.30 + tier * (sizeY * 0.30);
      const shelfMesh = new THREE.Mesh(shelfGeo, steelMat);
      shelfMesh.position.set(0, tierY, 0);
      shelfMesh.rotation.z = -0.18;
      shelfMesh.castShadow = true;
      group.add(shelfMesh);

      const numPairs = 5;
      for (let p = 0; p < numPairs; p++) {
        const dZ = -sizeZ * 0.38 + (p / (numPairs - 1)) * (sizeZ * 0.76);
        const handle = new THREE.Mesh(handleGeo, chromeMat);
        handle.position.set(0, tierY + 0.09 * s, dZ);
        group.add(handle);

        // Hexagonal rubber heads (6-sided cylinder!)
        const wRadius = (0.075 + (2 - tier) * 0.025 + p * 0.008) * s;
        const wThick = 0.065 * s;
        const hexGeo = new THREE.CylinderGeometry(wRadius, wRadius, wThick, 6);
        hexGeo.rotateZ(Math.PI / 2);
        const accentGeo = new THREE.TorusGeometry(wRadius * 0.65, 0.008 * s, 6, 12);

        [-sizeX * 0.20, sizeX * 0.20].forEach(hx => {
          const head = new THREE.Mesh(hexGeo, weightMat);
          head.position.set(hx, tierY + 0.09 * s, dZ);
          head.castShadow = true;
          group.add(head);

          const accent = new THREE.Mesh(accentGeo, ringMat);
          accent.rotation.y = Math.PI / 2;
          accent.position.set(hx + (hx < 0 ? -wThick * 0.52 : wThick * 0.52), tierY + 0.09 * s, dZ);
          group.add(accent);
        });
      }
    }

    return group;
  }

  createYogaMat(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin;
    const sizeZ = ymax - ymin;
    const s = WORLD_SCALE;

    const group = new THREE.Group();
    group.name = `YogaMat_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const mat = this.materials.get(item.material) || this._sharedMat('yoga_fallback', () => new THREE.MeshStandardMaterial({
      color: 0x5c3877,
      roughness: 0.92
    }));
    const trimMat = this._sharedMat('yoga_trim', () => new THREE.MeshStandardMaterial({ color: 0xf1e6d2, roughness: 0.85 }));
    const corkMat = this._sharedMat('yoga_cork', () => new THREE.MeshStandardMaterial({ color: 0xc2935b, roughness: 0.88 }));
    const bolsterMat = this._sharedMat('yoga_bolster', () => new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.9 }));

    // Woven textured mat body with subtle alignment border stripe
    const matMesh = new THREE.Mesh(new THREE.BoxGeometry(sizeX, sizeY, sizeZ), mat);
    matMesh.receiveShadow = true;
    matMesh.castShadow = true;
    group.add(matMesh);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05 * s, sizeY + 0.004 * s, sizeZ * 0.88), trimMat);
    stripe.position.y = 0.002 * s;
    group.add(stripe);

    // Rolled cylinder cushion bolster at scenic North window end (-Z = +Y_cad side)
    const bolster = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.18 * s, sizeX * 0.72, 16), bolsterMat);
    bolster.rotation.z = Math.PI / 2;
    bolster.position.set(0, sizeY / 2 + 0.17 * s, -sizeZ * 0.38);
    bolster.castShadow = true;
    group.add(bolster);

    // Twin natural cork yoga blocks stacked neatly beside rear corner
    const blockGeo = new THREE.BoxGeometry(0.45 * s, 0.16 * s, 0.28 * s);
    const blk1 = new THREE.Mesh(blockGeo, corkMat);
    blk1.position.set(sizeX * 0.34, sizeY / 2 + 0.08 * s, -sizeZ * 0.42);
    blk1.castShadow = true;
    group.add(blk1);
    const blk2 = new THREE.Mesh(blockGeo, corkMat);
    blk2.position.set(sizeX * 0.34, sizeY / 2 + 0.24 * s, -sizeZ * 0.42);
    blk2.rotation.y = 0.18;
    blk2.castShadow = true;
    group.add(blk2);

    return group;
  }

  createFlowerPot(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin; // CAD Z -> Three Y (pot + plant height)
    const sizeZ = ymax - ymin;
    const s = WORLD_SCALE;

    const group = new THREE.Group();
    group.name = `FlowerPot_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const potStyle = item.potStyle || 'round_terracotta'; // 'round_terracotta', 'cylinder_ceramic', 'tall_fluted', 'square_stone', 'trough_planter'
    const plantType = item.plantType || 'roses'; // 'roses', 'marigold', 'lavender', 'white_lilies', 'palm_greenery', 'flowering_bush'

    const potMat = this.materials.get(item.material) || this.materials.get('M-POT-TERRACOTTA');
    const soilMat = this.materials.get('M-POT-SOIL');
    const leafMat = this.materials.get('M-PLANT-LUSH');
    const flowerMat = this.materials.get(item.flowerMaterial) || this.materials.get('M-FLOWER-ROSE');

    const potHeight = sizeY * 0.45;
    const potBaseY = -sizeY / 2;

    // 1. Pot Vessel Geometry based on style
    if (potStyle === 'trough_planter') {
      // Long rectangular trough planter box
      const troughGeo = new THREE.BoxGeometry(sizeX, potHeight, sizeZ);
      const troughMesh = new THREE.Mesh(troughGeo, potMat);
      troughMesh.position.set(0, potBaseY + potHeight / 2, 0);
      troughMesh.castShadow = true;
      group.add(troughMesh);

      const soilGeo = new THREE.BoxGeometry(sizeX * 0.92, 0.05 * s, sizeZ * 0.90);
      const soilMesh = new THREE.Mesh(soilGeo, soilMat);
      soilMesh.position.set(0, potBaseY + potHeight - 0.02 * s, 0);
      group.add(soilMesh);
    } else if (potStyle === 'square_stone') {
      // Modern tapered square stone pot
      const topW = Math.min(sizeX, sizeZ) * 0.9;
      const btmW = topW * 0.72;
      const sqGeo = new THREE.CylinderGeometry(topW * 0.65, btmW * 0.65, potHeight, 4);
      sqGeo.rotateY(Math.PI / 4);
      const sqMesh = new THREE.Mesh(sqGeo, potMat);
      sqMesh.position.set(0, potBaseY + potHeight / 2, 0);
      sqMesh.castShadow = true;
      group.add(sqMesh);

      const soilGeo = new THREE.CylinderGeometry(topW * 0.60, topW * 0.58, 0.05 * s, 4);
      soilGeo.rotateY(Math.PI / 4);
      const soilMesh = new THREE.Mesh(soilGeo, soilMat);
      soilMesh.position.set(0, potBaseY + potHeight - 0.02 * s, 0);
      group.add(soilMesh);
    } else if (potStyle === 'tall_fluted') {
      // Tall fluted urn pot
      const rTop = Math.min(sizeX, sizeZ) * 0.45;
      const rBtm = rTop * 0.65;
      const urnGeo = new THREE.CylinderGeometry(rTop, rBtm, potHeight, 18);
      const urnMesh = new THREE.Mesh(urnGeo, potMat);
      urnMesh.position.set(0, potBaseY + potHeight / 2, 0);
      urnMesh.castShadow = true;
      group.add(urnMesh);

      // Decorative rim
      const rimGeo = new THREE.TorusGeometry(rTop * 1.02, 0.03 * s, 8, 18);
      rimGeo.rotateX(Math.PI / 2);
      const rimMesh = new THREE.Mesh(rimGeo, potMat);
      rimMesh.position.set(0, potBaseY + potHeight, 0);
      group.add(rimMesh);

      const soilMesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop * 0.92, rTop * 0.90, 0.05 * s, 16), soilMat);
      soilMesh.position.set(0, potBaseY + potHeight - 0.02 * s, 0);
      group.add(soilMesh);
    } else {
      // Classic round tapered terracotta or ceramic pot with rim
      const rTop = Math.min(sizeX, sizeZ) * 0.45;
      const rBtm = rTop * 0.68;
      const potGeo = new THREE.CylinderGeometry(rTop, rBtm, potHeight, 20);
      const potMesh = new THREE.Mesh(potGeo, potMat);
      potMesh.position.set(0, potBaseY + potHeight / 2, 0);
      potMesh.castShadow = true;
      group.add(potMesh);

      // Top outer rim collar
      const rimHeight = potHeight * 0.18;
      const rimGeo = new THREE.CylinderGeometry(rTop * 1.08, rTop * 1.04, rimHeight, 20);
      const rimMesh = new THREE.Mesh(rimGeo, potMat);
      rimMesh.position.set(0, potBaseY + potHeight - rimHeight / 2, 0);
      group.add(rimMesh);

      const soilMesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop * 0.94, rTop * 0.92, 0.05 * s, 18), soilMat);
      soilMesh.position.set(0, potBaseY + potHeight - 0.03 * s, 0);
      group.add(soilMesh);
    }

    // 2. Lush Foliage Leaves / Bush
    const plantBaseY = potBaseY + potHeight;
    const plantHeight = sizeY - potHeight;

    if (plantType === 'palm_greenery') {
      // Fan palm fronds / tropical foliage
      const stemGeo = new THREE.CylinderGeometry(0.02 * s, 0.03 * s, plantHeight * 0.7, 8);
      const stem = new THREE.Mesh(stemGeo, leafMat);
      stem.position.set(0, plantBaseY + plantHeight * 0.35, 0);
      group.add(stem);

      const numLeaves = 7;
      for (let l = 0; l < numLeaves; l++) {
        const ang = (l / numLeaves) * Math.PI * 2;
        const leafMesh = new THREE.Mesh(new THREE.ConeGeometry(0.18 * s, plantHeight * 0.65, 5), leafMat);
        leafMesh.position.set(Math.cos(ang) * 0.22 * s, plantBaseY + plantHeight * 0.65, Math.sin(ang) * 0.22 * s);
        leafMesh.rotation.z = Math.cos(ang) * 0.55;
        leafMesh.rotation.x = Math.sin(ang) * 0.55;
        leafMesh.castShadow = true;
        group.add(leafMesh);
      }
    } else if (potStyle === 'trough_planter') {
      // Full-length flowering hedge row distributed along long trough axis (X or Z)
      const alongZ = sizeZ >= sizeX;
      const span = alongZ ? sizeZ * 0.78 : sizeX * 0.78;
      const shrubs = 4;
      for (let k = 0; k < shrubs; k++) {
        const off = ((k / (shrubs - 1)) - 0.5) * span;
        const fMesh = new THREE.Mesh(
          new THREE.DodecahedronGeometry(plantHeight * (k % 2 === 0 ? 0.38 : 0.34), 1),
          leafMat
        );
        fMesh.position.set(alongZ ? 0 : off, plantBaseY + plantHeight * 0.42, alongZ ? off : 0);
        fMesh.castShadow = true;
        group.add(fMesh);
      }
      const numFlowers = 9;
      for (let f = 0; f < numFlowers; f++) {
        const off = ((f / (numFlowers - 1)) - 0.5) * span;
        const sideJ = (f % 2 === 0 ? 0.14 : -0.14) * s;
        const px = alongZ ? sideJ : off;
        const py = plantBaseY + plantHeight * (0.68 + (f % 3) * 0.08);
        const pz = alongZ ? off : sideJ;

        const petalGeo = new THREE.SphereGeometry(0.095 * s, 6, 6);
        petalGeo.scale(1.2, 0.45, 1.2);
        const petalMesh = new THREE.Mesh(petalGeo, flowerMat);
        petalMesh.position.set(px, py, pz);
        group.add(petalMesh);

        const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.038 * s, 6, 6), this.materials.get('M-FLOWER-YELLOW'));
        coreMesh.position.set(px, py + 0.03 * s, pz);
        group.add(coreMesh);
      }
    } else {
      // Flowering bush / bouquet
      const foliageGeo = new THREE.DodecahedronGeometry(plantHeight * 0.42, 1);
      const foliageMesh = new THREE.Mesh(foliageGeo, leafMat);
      foliageMesh.scale.set(1.1, 0.95, 1.1);
      foliageMesh.position.set(0, plantBaseY + plantHeight * 0.45, 0);
      foliageMesh.castShadow = true;
      group.add(foliageMesh);

      const numFlowers = 5;
      for (let f = 0; f < numFlowers; f++) {
        const theta = (f / numFlowers) * Math.PI * 2;
        const rad = plantHeight * 0.35;
        const px = Math.cos(theta) * rad * 0.85;
        const py = plantBaseY + plantHeight * 0.60 + Math.sin(f * 2) * 0.10 * s;
        const pz = Math.sin(theta) * rad * 0.85;

        const petalGeo = new THREE.SphereGeometry(0.08 * s, 6, 6);
        petalGeo.scale(1.2, 0.4, 1.2);
        const petalMesh = new THREE.Mesh(petalGeo, flowerMat);
        petalMesh.position.set(px, py, pz);
        group.add(petalMesh);

        const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.035 * s, 6, 6), this.materials.get('M-FLOWER-YELLOW'));
        coreMesh.position.set(px, py + 0.03 * s, pz);
        group.add(coreMesh);
      }
    }

    return group;
  }

  createGymVentilator(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin;
    const sizeZ = ymax - ymin;
    const s = WORLD_SCALE;

    const group = new THREE.Group();
    group.name = `GymVentilator_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const housingMat = this.materials.get('M-STEEL-GREY') || this.materials.get('M-STEEL-SS');
    const cowlMat = this.materials.get('M-STEEL-SS');
    const bladeMat = this.materials.get('M-ALU-FRAME');
    const shroudMat = this._sharedMat('ventilator_shroud', () => {
      const m = housingMat.clone();
      m.side = THREE.DoubleSide;
      return m;
    });

    // Hollow 4-bar mounting perimeter sleeve so louvers & blades remain visible inside
    const isXAligned = sizeX > sizeZ; // Wall runs along X vs along Y
    const sleeveT = 0.08 * s;
    const spanW = isXAligned ? sizeX : sizeZ;
    const depthD = isXAligned ? sizeZ : sizeX;
    const addSleeveBar = (w, h, lx, ly) => {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(isXAligned ? w : depthD, h, isXAligned ? depthD : w),
        housingMat
      );
      bar.position.set(isXAligned ? lx : 0, ly, isXAligned ? 0 : lx);
      bar.castShadow = true;
      bar.receiveShadow = true;
      group.add(bar);
    };
    addSleeveBar(spanW, sleeveT, 0, sizeY / 2 - sleeveT / 2);
    addSleeveBar(spanW, sleeveT, 0, -sizeY / 2 + sleeveT / 2);
    addSleeveBar(sleeveT, sizeY - sleeveT * 2, -spanW / 2 + sleeveT / 2, 0);
    addSleeveBar(sleeveT, sizeY - sleeveT * 2, spanW / 2 - sleeveT / 2, 0);

    // Weather louvers / slats across the vent opening
    const louverCount = 5;
    const louverLen = Math.max(0.2 * s, spanW - sleeveT * 2.2);
    const louverThick = 0.035 * s;
    const louverWidth = Math.min(0.22 * s, depthD * 0.65);

    for (let i = 0; i < louverCount; i++) {
      const ly = -sizeY / 2 + sleeveT + ((sizeY - sleeveT * 2) / (louverCount + 1)) * (i + 1);
      const louverGeo = isXAligned
        ? new THREE.BoxGeometry(louverLen, louverThick, louverWidth)
        : new THREE.BoxGeometry(louverWidth, louverThick, louverLen);
      const louverMesh = new THREE.Mesh(louverGeo, cowlMat);
      louverMesh.position.set(0, ly, 0);
      louverMesh.rotation.x = isXAligned ? 0.35 : 0;
      louverMesh.rotation.z = isXAligned ? 0 : 0.35;
      louverMesh.castShadow = true;
      group.add(louverMesh);
    }

    // Open-ended circular exhaust shroud cowl exposing central hub & blades
    const fanRadius = Math.min(spanW - sleeveT * 2, sizeY - sleeveT * 2) * 0.44;
    const cowlDepth = depthD * 0.72;
    const cowlGeo = new THREE.CylinderGeometry(fanRadius, fanRadius, cowlDepth, 24, 1, true);
    if (isXAligned) {
      cowlGeo.rotateX(Math.PI / 2);
    } else {
      cowlGeo.rotateZ(Math.PI / 2);
    }
    const cowlMesh = new THREE.Mesh(cowlGeo, shroudMat);
    group.add(cowlMesh);

    // Fan Hub and 4 aerodynamic blades
    const fanBladesGroup = new THREE.Group();
    fanBladesGroup.name = 'GymFanBlades';
    const hubGeo = new THREE.CylinderGeometry(fanRadius * 0.28, fanRadius * 0.28, 0.12 * s, 16);
    if (isXAligned) hubGeo.rotateX(Math.PI / 2);
    else hubGeo.rotateZ(Math.PI / 2);
    const hubMesh = new THREE.Mesh(hubGeo, bladeMat);
    fanBladesGroup.add(hubMesh);

    const bladeLen = fanRadius * 0.72;
    const bGeo = new THREE.BoxGeometry(
      isXAligned ? bladeLen : 0.04 * s,
      bladeLen,
      isXAligned ? 0.04 * s : bladeLen
    );
    for (let b = 0; b < 4; b++) {
      const angle = (b * Math.PI) / 2;
      const bMesh = new THREE.Mesh(bGeo, bladeMat);
      if (isXAligned) {
        bMesh.position.set(Math.cos(angle) * (bladeLen / 2), Math.sin(angle) * (bladeLen / 2), 0);
        bMesh.rotation.z = angle + 0.25;
      } else {
        bMesh.position.set(0, Math.sin(angle) * (bladeLen / 2), Math.cos(angle) * (bladeLen / 2));
        bMesh.rotation.x = angle + 0.25;
      }
      fanBladesGroup.add(bMesh);
    }
    group.add(fanBladesGroup);

    // Architectural edge accent for crisp definition
    const outlineTmpGeo = new THREE.BoxGeometry(sizeX, sizeY, sizeZ);
    const edgeGeo = new THREE.EdgesGeometry(outlineTmpGeo);
    outlineTmpGeo.dispose();
    const edgeMat = this.materials.getEdgeMaterial();
    const edgeMesh = new THREE.LineSegments(edgeGeo, edgeMat);
    group.add(edgeMesh);

    return group;
  }

  createRoofTurbineVent(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);
    const height = zmax - zmin;
    const radius = Math.min(xmax - xmin, ymax - ymin) / 2;
    const s = WORLD_SCALE;

    const group = new THREE.Group();
    group.name = `RoofTurbine_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const ssMat = this.materials.get('M-STEEL-SS');
    const baseMat = this.materials.get('M-STEEL-GREY');

    // 1. Flanged Base Throat / Duct Pipe
    const pipeHeight = height * 0.38;
    const pipeGeo = new THREE.CylinderGeometry(radius * 0.60, radius * 0.72, pipeHeight, 20);
    const pipeMesh = new THREE.Mesh(pipeGeo, baseMat);
    pipeMesh.position.set(0, -height / 2 + pipeHeight / 2, 0);
    pipeMesh.castShadow = true;
    group.add(pipeMesh);

    // Base flashing plate
    const basePlateGeo = new THREE.BoxGeometry(radius * 1.8, 0.06 * s, radius * 1.8);
    const basePlateMesh = new THREE.Mesh(basePlateGeo, baseMat);
    basePlateMesh.position.set(0, -height / 2 + 0.03 * s, 0);
    group.add(basePlateMesh);

    // 2. Rotary Spherical / Bulbous Turbine Head (ribbed fins)
    const turbineY = -height / 2 + pipeHeight + (height - pipeHeight) * 0.45;
    const bulbGeo = new THREE.SphereGeometry(radius * 0.88, 16, 12);
    bulbGeo.scale(1.0, 0.78, 1.0);
    const bulbMesh = new THREE.Mesh(bulbGeo, ssMat);
    bulbMesh.position.set(0, turbineY, 0);
    bulbMesh.castShadow = true;
    group.add(bulbMesh);

    // Turbine curved vanes
    const vaneCount = 12;
    for (let v = 0; v < vaneCount; v++) {
      const angle = (v * 2 * Math.PI) / vaneCount;
      const vaneGeo = new THREE.BoxGeometry(0.04 * s, (height - pipeHeight) * 0.65, radius * 0.35);
      const vaneMesh = new THREE.Mesh(vaneGeo, ssMat);
      vaneMesh.position.set(Math.cos(angle) * radius * 0.75, turbineY, Math.sin(angle) * radius * 0.75);
      vaneMesh.rotation.y = -angle + 0.45;
      vaneMesh.castShadow = true;
      group.add(vaneMesh);
    }

    // Top Aerodynamic Cap
    const capGeo = new THREE.ConeGeometry(radius * 0.50, height * 0.16, 16);
    const capMesh = new THREE.Mesh(capGeo, ssMat);
    capMesh.position.set(0, -height / 2 + height - height * 0.08, 0);
    capMesh.castShadow = true;
    group.add(capMesh);

    return group;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // INDIAN CRAFT FURNITURE, WINDOW GRILLS, BATHROOM FIXTURES & STAGING BUILDERS
  // ═══════════════════════════════════════════════════════════════════════════

  _boundsFromItem(item) {
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    return {
      sizeX: xmax - xmin,
      sizeY: zmax - zmin,
      sizeZ: ymax - ymin,
      posX: (xmin + xmax) / 2,
      posY: (zmin + zmax) / 2,
      posZ: -(ymin + ymax) / 2,
      raw: [xmin, xmax, ymin, ymax, zmin, zmax]
    };
  }

  createWindowAssembly(item) {
    const s = WORLD_SCALE;
    const { sizeX, sizeY, sizeZ, posX, posY, posZ, raw } = this._boundsFromItem(item);
    const isWallAlongY = sizeX < sizeZ;
    const span = isWallAlongY ? sizeZ : sizeX;
    const depth = isWallAlongY ? sizeX : sizeZ;

    const group = new THREE.Group();
    group.name = `WindowAssembly_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const aluMat = this.materials.get('M-ALU-FRAME');
    const glassMat = this.materials.get('M-GLASS');
    const graniteMat = this.materials.get('M-GRANITE-STEP');
    const grillMat = this.materials.get('M-GRILL-MS');

    const frameBar = 0.08 * s;
    const frameDepth = Math.min(depth * 0.72, 0.28 * s);
    const makeBox = (w, h, d, mat, x, y, z, shadow = false) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(isWallAlongY ? d : w, h, isWallAlongY ? w : d),
        mat
      );
      m.position.set(isWallAlongY ? z : x, y, isWallAlongY ? x : z);
      m.castShadow = shadow;
      m.receiveShadow = true;
      group.add(m);
      return m;
    };

    // 4-sided anodized dark bronze aluminum outer frame (skip when separate FRM items define TER-GYM framing)
    if (!item.id.startsWith('TER-GYM')) {
      makeBox(span, frameBar, frameDepth, aluMat, 0, sizeY / 2 - frameBar / 2, 0, true);
      makeBox(span, frameBar, frameDepth, aluMat, 0, -sizeY / 2 + frameBar / 2, 0, true);
      makeBox(frameBar, sizeY - frameBar * 2, frameDepth, aluMat, -span / 2 + frameBar / 2, 0, 0, true);
      makeBox(frameBar, sizeY - frameBar * 2, frameDepth, aluMat, span / 2 - frameBar / 2, 0, 0, true);
    }

    if (item.type === 'ventilator') {
      // Tilted frosted glass louver blades (3..5 blades) + steel bird guard rails
      const blades = Math.max(3, Math.round(sizeY / (0.35 * s)));
      const stepY = (sizeY - frameBar * 2.2) / blades;
      for (let i = 0; i < blades; i++) {
        const ly = -sizeY / 2 + frameBar * 1.1 + (i + 0.5) * stepY;
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(
            isWallAlongY ? frameDepth * 0.75 : span - frameBar * 2,
            0.025 * s,
            isWallAlongY ? span - frameBar * 2 : frameDepth * 0.75
          ),
          glassMat
        );
        blade.position.set(0, ly, 0);
        if (isWallAlongY) blade.rotation.z = 0.42;
        else blade.rotation.x = 0.42;
        group.add(blade);
      }
    } else {
      // 1. Honed Black Granite Interior Window Sill Ledge
      if (!item.id.startsWith('TER-GYM')) {
        makeBox(span * 1.02, 0.055 * s, Math.max(depth, 0.38 * s), graniteMat, 0, -sizeY / 2 + 0.025 * s, 0, false);
      }

      // 2. Dual staggered sliding clear glass sashes + center interlock stile
      const innerH = sizeY - frameBar * 2;
      const sashW = (span - frameBar * 2) * 0.52;
      [-1, 1].forEach(side => {
        const sashX = side * ((span - frameBar * 2) * 0.24);
        const sashZ = side * (frameDepth * 0.14);
        const pane = makeBox(sashW, innerH, 0.02 * s, glassMat, sashX, 0, sashZ, false);
        pane.castShadow = false;
      });
      if (!item.id.startsWith('TER-GYM')) {
        makeBox(0.05 * s, innerH, frameDepth * 0.55, aluMat, 0, 0, 0, false);
      }

      // 3. Classic Indian Mild-Steel Exterior Safety Grill (for GF & 1F house windows)
      if (!item.id.startsWith('TER-GYM')) {
        const grillZ = (raw[2] < 2.0 * s || raw[0] < 4.0 * s)
          ? (isWallAlongY ? -depth * 0.34 : depth * 0.34)
          : (isWallAlongY ? depth * 0.34 : -depth * 0.34);
        const barThick = 0.024 * s;
        const vBars = Math.max(4, Math.floor(span / (0.62 * s)));
        for (let i = 1; i < vBars; i++) {
          const x = -span / 2 + (span * i) / vBars;
          makeBox(barThick, innerH, barThick, grillMat, x, 0, grillZ, false);
        }
        const hBars = Math.max(2, Math.floor(sizeY / (0.95 * s)));
        for (let j = 1; j < hBars; j++) {
          const y = -sizeY / 2 + (sizeY * j) / hBars;
          makeBox(span - frameBar * 1.6, barThick, barThick, grillMat, 0, y, grillZ, false);
        }
      }
    }

    return group;
  }

  createBedComponent(item) {
    const s = WORLD_SCALE;
    const { sizeX, sizeY, sizeZ, posX, posY, posZ } = this._boundsFromItem(item);
    const group = new THREE.Group();
    group.name = `BedPart_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const partCode = item.id.slice(-2);
    const isChildEastBed = item.id.startsWith('CH-');
    const woodMat = this.materials.get('M-WOOD-DARK');
    const teakMat = this.materials.get('M-DOOR-TEAK');
    const brassMat = this.materials.get('M-BRASS');
    const fabricMat = this.materials.get('M-FABRIC-BEIGE');
    const quiltMat = this.materials.get('M-BED-QUILT');
    const whiteMat = this.materials.get('M-FABRIC-WHITE');

    if (partCode === '01') {
      // Raised Burma teak bedstead frame with corner legs + brass ferrules
      const legH = Math.min(sizeY * 0.42, 0.42 * s);
      const railH = sizeY - legH;
      const apron = new THREE.Mesh(new RoundedBoxGeometry(sizeX, railH, sizeZ, 2, 0.03 * s), woodMat);
      apron.position.y = sizeY / 2 - railH / 2;
      apron.castShadow = true;
      apron.receiveShadow = true;
      group.add(apron);

      const legR = 0.12 * s;
      const lx = sizeX / 2 - 0.18 * s;
      const lz = sizeZ / 2 - 0.18 * s;
      const legGeo = new THREE.CylinderGeometry(legR, legR * 0.72, legH, 10);
      const collarGeo = new THREE.CylinderGeometry(legR * 0.78, legR * 0.74, legH * 0.25, 10);
      [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => {
        const leg = new THREE.Mesh(legGeo, teakMat);
        leg.position.set(x, -sizeY / 2 + legH / 2, z);
        leg.castShadow = true;
        group.add(leg);
        const cap = new THREE.Mesh(collarGeo, brassMat);
        cap.position.set(x, -sizeY / 2 + legH * 0.125, z);
        group.add(cap);
      });
    } else if (partCode === '02') {
      // Plush rounded tufted mattress + folded Jaipuri cotton block-print quilt throw over foot 58%
      const matGeo = new RoundedBoxGeometry(sizeX, sizeY, sizeZ, 3, Math.min(sizeY * 0.22, 0.14 * s));
      const mattress = new THREE.Mesh(matGeo, fabricMat);
      mattress.castShadow = true;
      mattress.receiveShadow = true;
      group.add(mattress);

      const qX = isChildEastBed ? sizeX * 0.56 : sizeX * 1.035;
      const qZ = isChildEastBed ? sizeZ * 1.035 : sizeZ * 0.56;
      const qH = 0.08 * s;
      const quiltGeo = new RoundedBoxGeometry(qX, sizeY * 0.52 + qH, qZ, 2, 0.04 * s);
      const quilt = new THREE.Mesh(quiltGeo, quiltMat);
      quilt.position.set(
        isChildEastBed ? -sizeX * 0.22 : 0,
        sizeY * 0.28,
        isChildEastBed ? 0 : sizeZ * 0.22
      );
      quilt.receiveShadow = true;
      group.add(quilt);
    } else if (partCode === '03') {
      // Paneled teak headboard frame + upholstered padded cushion inset + horizontal brass trim
      const hb = new THREE.Mesh(new RoundedBoxGeometry(sizeX, sizeY, sizeZ, 2, 0.03 * s), woodMat);
      hb.castShadow = true;
      hb.receiveShadow = true;
      group.add(hb);

      const padW = isChildEastBed ? sizeX * 0.25 : sizeX * 0.88;
      const padD = isChildEastBed ? sizeZ * 0.88 : sizeZ * 0.25;
      const pad = new THREE.Mesh(new RoundedBoxGeometry(padW, sizeY * 0.62, padD, 2, 0.03 * s), fabricMat);
      pad.position.set(
        isChildEastBed ? -sizeX * 0.44 : 0,
        sizeY * 0.10,
        isChildEastBed ? 0 : sizeZ * 0.44
      );
      group.add(pad);

      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(isChildEastBed ? 0.02 * s : sizeX * 0.92, 0.03 * s, isChildEastBed ? sizeZ * 0.92 : 0.02 * s),
        brassMat
      );
      strip.position.set(isChildEastBed ? -sizeX * 0.50 : 0, sizeY * 0.43, isChildEastBed ? 0 : sizeZ * 0.50);
      group.add(strip);
    } else {
      // Plump rounded sleeping pillow + smaller ethnic terracotta accent pillow
      const rad = Math.min(sizeX, sizeY, sizeZ) * 0.36;
      const pillow = new THREE.Mesh(new RoundedBoxGeometry(sizeX, sizeY, sizeZ, 3, rad), whiteMat);
      pillow.castShadow = true;
      pillow.receiveShadow = true;
      group.add(pillow);

      const bolsterMat = new THREE.MeshStandardMaterial({ color: 0xa64830, roughness: 0.85 });
      const bW = isChildEastBed ? sizeX * 0.55 : sizeX * 0.65;
      const bD = isChildEastBed ? sizeZ * 0.65 : sizeZ * 0.55;
      const bolster = new THREE.Mesh(new RoundedBoxGeometry(bW, sizeY * 0.85, bD, 2, rad * 0.7), bolsterMat);
      bolster.position.set(
        isChildEastBed ? -sizeX * 0.52 : 0,
        sizeY * 0.20,
        isChildEastBed ? 0 : sizeZ * 0.52
      );
      if (isChildEastBed) bolster.rotation.z = 0.28;
      else bolster.rotation.x = -0.28;
      group.add(bolster);
    }

    return group;
  }

  createSofaComponent(item) {
    const s = WORLD_SCALE;
    const { sizeX, sizeY, sizeZ, posX, posY, posZ } = this._boundsFromItem(item);
    const group = new THREE.Group();
    group.name = `SofaPart_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const partCode = item.id.slice(-2);
    const fabricMat = this.materials.get(item.material) || this.materials.get('M-FABRIC-GREY');
    const teakMat = this.materials.get('M-DOOR-TEAK');
    const accentColors = [0xa8432b, 0x1e6b68];

    if (partCode === '01') {
      // Teak plinth sofa base + 4 tapered wooden legs
      const legH = Math.min(sizeY * 0.35, 0.24 * s);
      const deckH = sizeY - legH;
      const deck = new THREE.Mesh(new RoundedBoxGeometry(sizeX, deckH, sizeZ, 2, 0.04 * s), teakMat);
      deck.position.y = sizeY / 2 - deckH / 2;
      deck.castShadow = true;
      deck.receiveShadow = true;
      group.add(deck);

      const legGeo = new THREE.CylinderGeometry(0.08 * s, 0.045 * s, legH, 8);
      const lx = sizeX / 2 - 0.16 * s;
      const lz = sizeZ / 2 - 0.16 * s;
      [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => {
        const leg = new THREE.Mesh(legGeo, teakMat);
        leg.position.set(x, -sizeY / 2 + legH / 2, z);
        leg.castShadow = true;
        group.add(leg);
      });
    } else if (partCode === '02') {
      // 3 distinct tailored seat cushions with stitched corner bolsters
      const count = 3;
      const gap = 0.04 * s;
      const cushLen = (sizeZ - gap * (count - 1)) / count;
      const cushGeo = new RoundedBoxGeometry(sizeX, sizeY, cushLen, 3, Math.min(sizeY * 0.28, 0.12 * s));
      for (let i = 0; i < count; i++) {
        const cz = -sizeZ / 2 + cushLen / 2 + i * (cushLen + gap);
        const cush = new THREE.Mesh(cushGeo, fabricMat);
        cush.position.set(0, 0, cz);
        cush.castShadow = true;
        cush.receiveShadow = true;
        group.add(cush);
      }

      // Two vibrant ethnic handloom throw pillows in the North & South sofa corners
      [-1, 1].forEach((side, idx) => {
        const pMat = new THREE.MeshStandardMaterial({ color: accentColors[idx], roughness: 0.88 });
        const pGeo = new RoundedBoxGeometry(0.32 * s, 0.92 * s, 0.92 * s, 2, 0.10 * s);
        const pillow = new THREE.Mesh(pGeo, pMat);
        pillow.position.set(-sizeX * 0.26, sizeY / 2 + 0.36 * s, side * (sizeZ * 0.36));
        pillow.rotation.z = -0.26;
        pillow.rotation.y = side * 0.32;
        pillow.castShadow = true;
        group.add(pillow);
      });
    } else {
      // Tufted backrest / chamfered rounded armrest
      const r = Math.min(sizeX, sizeY, sizeZ) * 0.18;
      const part = new THREE.Mesh(new RoundedBoxGeometry(sizeX, sizeY, sizeZ, 2, r), fabricMat);
      part.castShadow = true;
      part.receiveShadow = true;
      group.add(part);
    }

    return group;
  }

  createGasHob(item) {
    const s = WORLD_SCALE;
    const { sizeX, sizeY, sizeZ, posX, posY, posZ } = this._boundsFromItem(item);
    const group = new THREE.Group();
    group.name = `GasHob_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const glassMat = this.materials.get('M-GLASS-BLACK');
    const castIronMat = this.materials.get('M-GRILL-MS');
    const brassMat = this.materials.get('M-BRASS');
    const ssMat = this.materials.get('M-STEEL-SS');

    // Toughened black glass frame
    const base = new THREE.Mesh(new RoundedBoxGeometry(sizeX, sizeY * 0.8, sizeZ, 2, 0.02 * s), glassMat);
    base.receiveShadow = true;
    group.add(base);

    // 4 Brass burners + cast-iron pan trivets
    const bxOff = sizeX * 0.24;
    const bzOff = sizeZ * 0.23;
    const burnerGeo = new THREE.CylinderGeometry(0.14 * s, 0.16 * s, 0.04 * s, 16);
    const trivetGeo = new THREE.TorusGeometry(0.24 * s, 0.022 * s, 6, 16);
    trivetGeo.rotateX(Math.PI / 2);

    [[-bxOff, -bzOff], [bxOff, -bzOff], [-bxOff, bzOff], [bxOff, bzOff]].forEach(([bx, bz], idx) => {
      const b = new THREE.Mesh(burnerGeo, brassMat);
      b.position.set(bx, sizeY * 0.55, bz);
      group.add(b);
      const t = new THREE.Mesh(trivetGeo, castIronMat);
      t.position.set(bx, sizeY * 0.72, bz);
      group.add(t);

      // Stainless steel Indian pressure cooker / handi pot on rear-left burner
      if (idx === 0) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26 * s, 0.24 * s, 0.36 * s, 16), ssMat);
        pot.position.set(bx, sizeY * 0.72 + 0.18 * s, bz);
        pot.castShadow = true;
        group.add(pot);
        const whistle = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * s, 0.04 * s, 0.08 * s, 10), castIronMat);
        whistle.position.set(bx, sizeY * 0.72 + 0.40 * s, bz);
        group.add(whistle);
      }
    });

    // 4 Rotary control knobs along front edge
    const knobGeo = new THREE.CylinderGeometry(0.045 * s, 0.05 * s, 0.045 * s, 12);
    for (let k = 0; k < 4; k++) {
      const kx = -sizeX * 0.30 + (sizeX * 0.60 * k) / 3;
      const knob = new THREE.Mesh(knobGeo, ssMat);
      knob.position.set(kx, sizeY * 0.52, -sizeZ * 0.43);
      group.add(knob);
    }

    return group;
  }

  createMirrorAssembly(item) {
    const s = WORLD_SCALE;
    const { sizeX, sizeY, sizeZ, posX, posY, posZ } = this._boundsFromItem(item);
    const group = new THREE.Group();
    group.name = `MirrorAssembly_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const mirrorMat = this.materials.get('M-MIRROR');
    const bezelMat = this.materials.get('M-STEEL-SS');
    const glowMat = this._sharedMat('mirror_halo', () => new THREE.MeshBasicMaterial({ color: 0xffdfb0 }));

    const thinX = sizeX < sizeZ;
    const span = thinX ? sizeZ : sizeX;
    const depth = thinX ? sizeX : sizeZ;

    // Warm LED halo backlight behind mirror + crisp slim metallic bezel + glass mirror face
    const halo = new THREE.Mesh(
      new THREE.BoxGeometry(thinX ? depth * 0.45 : span * 1.03, sizeY * 1.03, thinX ? span * 1.03 : depth * 0.45),
      glowMat
    );
    group.add(halo);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(sizeX * 0.92, sizeY, sizeZ * 0.92),
      bezelMat
    );
    group.add(frame);

    const inset = 0.08 * s;
    const mirror = new THREE.Mesh(
      new THREE.BoxGeometry(
        thinX ? depth + 0.01 * s : span - inset,
        sizeY - inset,
        thinX ? span - inset : depth + 0.01 * s
      ),
      mirrorMat
    );
    group.add(mirror);

    return group;
  }

  createGeyserUnit(item) {
    const s = WORLD_SCALE;
    const { sizeX, sizeY, sizeZ, posX, posY, posZ } = this._boundsFromItem(item);
    const group = new THREE.Group();
    group.name = `Geyser_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const bodyMat = this.materials.get('M-SANITARY-WHITE');
    const trimMat = this.materials.get('M-ALU-FRAME');
    const chromeMat = this.materials.get('M-CHROME');

    const radius = Math.min(sizeX, sizeZ) * 0.48;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, sizeY * 0.92, 18), bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Orient status LEDs toward room interior (+X when mounted on West wall in EW/B2)
    if (item.id === 'EW-05' || item.id === 'B2-05') {
      group.rotation.y = Math.PI / 2;
    }

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.01, radius * 1.01, sizeY * 0.10, 18), trimMat);
    cap.position.y = -sizeY * 0.42;
    group.add(cap);

    // Status LED indicators (Red & Green power indicators)
    const ledGeo = new THREE.SphereGeometry(0.025 * s, 8, 8);
    const redLedMat = this._sharedMat('geyser_red', () => new THREE.MeshBasicMaterial({ color: 0xff4422 }));
    const greenLedMat = this._sharedMat('geyser_green', () => new THREE.MeshBasicMaterial({ color: 0x22ee77 }));
    const redLed = new THREE.Mesh(ledGeo, redLedMat);
    redLed.position.set(-0.08 * s, -sizeY * 0.25, radius * 0.96);
    const greenLed = new THREE.Mesh(ledGeo, greenLedMat);
    greenLed.position.set(0.08 * s, -sizeY * 0.25, radius * 0.96);
    group.add(redLed, greenLed);

    // Cold/Hot bottom chrome flex pipe stubs
    const pipeGeo = new THREE.CylinderGeometry(0.025 * s, 0.025 * s, 0.26 * s, 8);
    [-0.14 * s, 0.14 * s].forEach(px => {
      const pipe = new THREE.Mesh(pipeGeo, chromeMat);
      pipe.position.set(px, -sizeY / 2 - 0.08 * s, 0);
      group.add(pipe);
    });

    return group;
  }

  createShowerHead(item) {
    const s = WORLD_SCALE;
    const { sizeX, sizeY, sizeZ, posX, posY, posZ } = this._boundsFromItem(item);
    const group = new THREE.Group();
    group.name = `ShowerHead_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const chromeMat = this.materials.get('M-CHROME');
    const nozzleMat = this.materials.get('M-STEEL-SS');
    const rad = Math.min(sizeX, sizeZ) * 0.52;

    const disc = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.85, rad, 0.05 * s, 20), chromeMat);
    disc.castShadow = true;
    group.add(disc);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.90, rad * 0.90, 0.012 * s, 20), nozzleMat);
    plate.position.y = -0.026 * s;
    group.add(plate);

    return group;
  }

  createBookshelf(item) {
    const s = WORLD_SCALE;
    const { sizeX, sizeY, sizeZ, posX, posY, posZ } = this._boundsFromItem(item);
    const group = new THREE.Group();
    group.name = `Bookshelf_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const woodMat = this.materials.get('M-WOOD-DARK');
    const wallT = 0.06 * s;

    // Back panel + side uprights (open toward West -X in Child Bedroom)
    const back = new THREE.Mesh(new THREE.BoxGeometry(wallT, sizeY, sizeZ), woodMat);
    back.position.set(sizeX / 2 - wallT / 2, 0, 0);
    back.castShadow = true;
    group.add(back);

    [-sizeZ / 2 + wallT / 2, sizeZ / 2 - wallT / 2].forEach(pz => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(sizeX, sizeY, wallT), woodMat);
      side.position.set(0, 0, pz);
      side.castShadow = true;
      group.add(side);
    });

    const tiers = 5;
    const bookColors = [0xc0392b, 0x2980b9, 0xd4ac0d, 0x27ae60, 0x8e44ad, 0xd35400];
    const bookMats = bookColors.map((c, idx) => this._sharedMat(`book_${idx}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 })));
    const shelfGeo = new THREE.BoxGeometry(sizeX - wallT, wallT, sizeZ - wallT * 2);

    for (let t = 0; t <= tiers; t++) {
      const sy = -sizeY / 2 + wallT / 2 + ((sizeY - wallT) * t) / tiers;
      const shelf = new THREE.Mesh(shelfGeo, woodMat);
      shelf.position.set(-wallT / 2, sy, 0);
      shelf.receiveShadow = true;
      group.add(shelf);

      if (t < tiers - 1) {
        const books = 7 + (t % 3);
        let cursorZ = -sizeZ * 0.40;
        for (let b = 0; b < books && cursorZ < sizeZ * 0.36; b++) {
          const bThick = (0.07 + ((b + t) % 3) * 0.025) * s;
          const bH = (0.62 + ((b * 3 + t) % 4) * 0.07) * s;
          const book = new THREE.Mesh(new THREE.BoxGeometry(sizeX * 0.68, bH, bThick), bookMats[(b + t) % bookMats.length]);
          book.position.set(0, sy + wallT / 2 + bH / 2, cursorZ + bThick / 2);
          group.add(book);
          cursorZ += bThick + 0.025 * s;
        }
      }
    }

    return group;
  }

  createUpperCabinet(item) {
    const s = WORLD_SCALE;
    const { sizeX, sizeY, sizeZ, posX, posY, posZ } = this._boundsFromItem(item);
    const group = new THREE.Group();
    group.name = `UpperCabinet_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const cabMat = this.materials.get('M-LAMINATE-GREY');
    const trimMat = this.materials.get('M-STEEL-SS');
    const body = new THREE.Mesh(new THREE.BoxGeometry(sizeX, sizeY, sizeZ), cabMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const isEastFacing = sizeX < sizeZ;
    const span = isEastFacing ? sizeZ : sizeX;
    const faceSign = 1; // Kitchen West walls face +X (East), South walls face -Z (North)
    const leafW = span * 0.46;
    const barW = 0.07 * s;
    const relief = 0.015 * s;

    // Two sleek vertical shutter frames + brushed steel vertical handles
    [-span * 0.25, span * 0.25].forEach((offset, idx) => {
      const fPos = isEastFacing
        ? [sizeX / 2 + relief / 2, 0, offset]
        : [offset, 0, -sizeZ / 2 - relief / 2];

      const handle = new THREE.Mesh(
        new THREE.BoxGeometry(isEastFacing ? 0.03 * s : 0.025 * s, 0.42 * s, isEastFacing ? 0.025 * s : 0.03 * s),
        trimMat
      );
      const hShift = (idx === 0 ? 1 : -1) * (leafW * 0.35);
      handle.position.set(
        isEastFacing ? sizeX / 2 + 0.03 * s : offset + hShift,
        -sizeY * 0.15,
        isEastFacing ? offset + hShift : -sizeZ / 2 - 0.03 * s
      );
      group.add(handle);

      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(
          isEastFacing ? relief : leafW,
          sizeY * 0.90,
          isEastFacing ? leafW : relief
        ),
        this.materials.get('M-DADO-CERAMIC')
      );
      frame.position.set(fPos[0], fPos[1], fPos[2]);
      group.add(frame);

      const inner = new THREE.Mesh(
        new THREE.BoxGeometry(
          isEastFacing ? relief * 1.2 : leafW - barW * 2,
          sizeY * 0.90 - barW * 2,
          isEastFacing ? leafW - barW * 2 : relief * 1.2
        ),
        cabMat
      );
      inner.position.set(fPos[0], fPos[1], fPos[2]);
      group.add(inner);
    });

    return group;
  }

  createStudyDeskTop(item) {
    const s = WORLD_SCALE;
    const { sizeX, sizeY, sizeZ, posX, posY, posZ } = this._boundsFromItem(item);
    const group = new THREE.Group();
    group.name = `StudyDesk_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const woodMat = this.materials.get('M-WOOD-DARK');
    const laptopMat = this.materials.get('M-ALU-FRAME');
    const screenMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const brassMat = this.materials.get('M-BRASS');

    const top = new THREE.Mesh(new RoundedBoxGeometry(sizeX, sizeY, sizeZ, 2, 0.02 * s), woodMat);
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);

    // Slim open laptop + notebook + study desk lamp on tabletop
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.75 * s, 0.03 * s, 1.05 * s), laptopMat);
    base.position.set(-0.08 * s, sizeY / 2 + 0.015 * s, 0);
    group.add(base);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.02 * s, 0.65 * s, 1.05 * s), laptopMat);
    lid.position.set(-0.44 * s, sizeY / 2 + 0.32 * s, 0);
    lid.rotation.z = 0.20;
    group.add(lid);

    const disp = new THREE.Mesh(new THREE.BoxGeometry(0.012 * s, 0.58 * s, 0.96 * s), screenMat);
    disp.position.set(-0.428 * s, sizeY / 2 + 0.32 * s, 0);
    disp.rotation.z = 0.20;
    group.add(disp);

    // Desk lamp in South corner
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.22 * s, 0.05 * s, 12), brassMat);
    lampBase.position.set(-0.35 * s, sizeY / 2 + 0.025 * s, sizeZ * 0.35);
    group.add(lampBase);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02 * s, 0.02 * s, 0.72 * s, 8), brassMat);
    stem.position.set(-0.35 * s, sizeY / 2 + 0.38 * s, sizeZ * 0.35);
    group.add(stem);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22 * s, 0.28 * s, 12, 1, true), this.materials.get('M-FABRIC-BEIGE'));
    shade.position.set(-0.22 * s, sizeY / 2 + 0.76 * s, sizeZ * 0.35);
    shade.rotation.z = -0.35;
    group.add(shade);

    return group;
  }

  createDressingUnit(item) {
    const s = WORLD_SCALE;
    const { sizeX, sizeY, sizeZ, posX, posY, posZ } = this._boundsFromItem(item);
    const group = new THREE.Group();
    group.name = `DressingUnit_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const walnutMat = this.materials.get('M-LAMINATE-WALNUT');
    const woodMat = this.materials.get('M-WOOD-DARK');
    const fabricMat = this.materials.get('M-FABRIC-BEIGE');
    const brassMat = this.materials.get('M-BRASS');

    if (item.id === 'MB-11') {
      // Cushioned dressing stool
      const seatH = sizeY * 0.26;
      const cush = new THREE.Mesh(new RoundedBoxGeometry(sizeX, seatH, sizeZ, 2, 0.05 * s), fabricMat);
      cush.position.y = sizeY / 2 - seatH / 2;
      cush.castShadow = true;
      group.add(cush);

      const legH = sizeY - seatH;
      const legGeo = new THREE.CylinderGeometry(0.06 * s, 0.045 * s, legH, 8);
      const lx = sizeX * 0.38;
      const lz = sizeZ * 0.38;
      [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(([x, z]) => {
        const l = new THREE.Mesh(legGeo, woodMat);
        l.position.set(x, -sizeY / 2 + legH / 2, z);
        l.castShadow = true;
        group.add(l);
      });
    } else {
      // Dressing table carcass with recessed drawer faces + brass pulls + vanity tray
      const top = new THREE.Mesh(new RoundedBoxGeometry(sizeX, 0.14 * s, sizeZ, 2, 0.02 * s), woodMat);
      top.position.y = sizeY / 2 - 0.07 * s;
      top.castShadow = true;
      group.add(top);

      const bodyH = sizeY - 0.42 * s;
      const body = new THREE.Mesh(new RoundedBoxGeometry(sizeX * 0.94, bodyH, sizeZ * 0.94, 2, 0.02 * s), walnutMat);
      body.position.y = sizeY / 2 - 0.14 * s - bodyH / 2;
      body.castShadow = true;
      group.add(body);

      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.50 * s, 0.03 * s, 0.85 * s), brassMat);
      tray.position.set(0, sizeY / 2 + 0.015 * s, -0.45 * s);
      group.add(tray);
    }

    return group;
  }

  createStorageRack(item) {
    const s = WORLD_SCALE;
    const { sizeX, sizeY, sizeZ, posX, posY, posZ } = this._boundsFromItem(item);
    const group = new THREE.Group();
    group.name = `StorageRack_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const steelMat = this.materials.get('M-STEEL-GREY');
    const postGeo = new THREE.BoxGeometry(0.08 * s, sizeY, 0.08 * s);
    const px = sizeX / 2 - 0.05 * s;
    const pz = sizeZ / 2 - 0.05 * s;
    [[-px, -pz], [px, -pz], [-px, pz], [px, pz]].forEach(([x, z]) => {
      const p = new THREE.Mesh(postGeo, steelMat);
      p.position.set(x, 0, z);
      p.castShadow = true;
      group.add(p);
    });

    const binMats = [0x3b6998, 0xc27d38, 0x5c7c64].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 }));
    const tiers = 4;
    const shelfGeo = new THREE.BoxGeometry(sizeX, 0.05 * s, sizeZ);
    for (let t = 0; t <= tiers; t++) {
      const sy = -sizeY / 2 + 0.18 * s + ((sizeY - 0.24 * s) * t) / tiers;
      const shelf = new THREE.Mesh(shelfGeo, steelMat);
      shelf.position.set(0, sy, 0);
      shelf.receiveShadow = true;
      group.add(shelf);

      if (t < tiers) {
        const binW = Math.min(sizeX * 0.72, 1.15 * s);
        const binD = Math.min(sizeZ * 0.72, 1.35 * s);
        const binH = 0.52 * s;
        const bin = new THREE.Mesh(new RoundedBoxGeometry(binW, binH, binD, 2, 0.03 * s), binMats[t % binMats.length]);
        bin.position.set(0, sy + 0.025 * s + binH / 2, (t % 2 === 0 ? -1 : 1) * Math.min(sizeZ, sizeX) * 0.18);
        group.add(bin);
      }
    }

    return group;
  }

  /**
   * Builds non-blocking authentic Indian cultural & architectural showcase props:
   * - Entrance Marigold + Mango-leaf Toran above D7
   * - Framed Indian Canvas Wall Paintings in clear interior spots
   * - Sandstone Tulsi Vrindavan planter + terracotta blossoms in Ground West Garden Z2
   */
  _buildIndianShowcaseAccents() {
    const s = WORLD_SCALE;
    const texGen = this.materials.getTextureGenerator();
    const brassMat = this.materials.get('M-BRASS');
    const woodMat = this.materials.get('M-WOOD-DARK');
    const marigoldMat = this.materials.get('M-MARIGOLD');
    const leafMat = this.materials.get('M-PLANT-LUSH');
    const stoneMat = this.materials.get('M-CEMENT-PAINT');

    // 1. Marigold & Mango-leaf Toran Festoon above D7 Main East Entrance
    const toranGroup = new THREE.Group();
    toranGroup.name = 'Toran_D7_Entrance';
    toranGroup.userData = { floor: 'ground_floor' };
    const d7X = 30.125 * s;
    const d7Y = 8.32 * s;
    const d7Z = 0.79 * s;
    const marigoldGeo = new THREE.SphereGeometry(0.085 * s, 8, 8);
    const leafGeo = new THREE.ConeGeometry(0.055 * s, 0.20 * s, 5);

    const garlandSpan = 2.65 * s;
    const beads = 15;
    for (let i = 0; i < beads; i++) {
      const frac = i / (beads - 1) - 0.5;
      const x = d7X + frac * garlandSpan;
      const sag = Math.cos(frac * Math.PI) * 0.22 * s;
      const y = d7Y - sag;

      const lf = new THREE.Mesh(leafGeo, leafMat);
      lf.rotation.x = Math.PI;
      lf.position.set(x, y - 0.04 * s, d7Z);
      toranGroup.add(lf);

      if (i % 2 === 0) {
        const fl = new THREE.Mesh(marigoldGeo, marigoldMat);
        fl.position.set(x, y - 0.14 * s, d7Z);
        toranGroup.add(fl);
      }
    }
    // Auspicious brass nameplate next to D7
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.55 * s, 0.28 * s, 0.02 * s), brassMat);
    plaque.position.set(32.15 * s, 6.20 * s, 0.77 * s);
    toranGroup.add(plaque);
    this._addStaticToBatch('doors', 'ground_floor', toranGroup);

    // 2. Ground West Garden (Z2) — Carved Sandstone Tulsi Vrindavan Planter (North corner, non-blocking)
    const tulsiGroup = new THREE.Group();
    tulsiGroup.name = 'Garden_Tulsi_Vrindavan';
    tulsiGroup.userData = { floor: 'ground_floor' };
    tulsiGroup.position.set(1.625 * s, 0.025 * s, -22.10 * s);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.55 * s, 0.38 * s, 1.55 * s), stoneMat);
    plinth.position.y = 0.19 * s;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    tulsiGroup.add(plinth);

    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.05 * s, 1.05 * s, 1.05 * s), this.materials.get('M-TERRACOTTA'));
    pillar.position.y = 0.90 * s;
    pillar.castShadow = true;
    tulsiGroup.add(pillar);

    const crown = new THREE.Mesh(new THREE.BoxGeometry(1.32 * s, 0.24 * s, 1.32 * s), stoneMat);
    crown.position.y = 1.54 * s;
    crown.castShadow = true;
    tulsiGroup.add(crown);

    const soil = new THREE.Mesh(new THREE.BoxGeometry(1.00 * s, 0.06 * s, 1.00 * s), this.materials.get('M-POT-SOIL'));
    soil.position.y = 1.67 * s;
    tulsiGroup.add(soil);

    // Sacred Tulsi foliage cluster (multi-layered natural foliage tufts & holy Manjari blooms)
    const bushGeo = new THREE.DodecahedronGeometry(0.18 * s, 1);
    const spireMat = new THREE.MeshStandardMaterial({ color: 0x6b4c7a, roughness: 0.75 });
    const spireGeo = new THREE.ConeGeometry(0.025 * s, 0.16 * s, 5);
    [
      [0, 1.94 * s, 0, 1.15],
      [-0.22 * s, 1.85 * s, 0.16 * s, 0.90],
      [0.20 * s, 1.86 * s, -0.15 * s, 0.95],
      [-0.14 * s, 1.83 * s, -0.22 * s, 0.85],
      [0.18 * s, 1.84 * s, 0.20 * s, 0.88]
    ].forEach(([bx, by, bz, sc], idx) => {
      const tuft = new THREE.Mesh(bushGeo, leafMat);
      tuft.position.set(bx, by, bz);
      tuft.scale.setScalar(sc);
      tuft.rotation.set(idx * 0.4, idx * 1.1, idx * 0.3);
      tuft.castShadow = true;
      tulsiGroup.add(tuft);

      if (idx < 3) {
        const manjari = new THREE.Mesh(spireGeo, spireMat);
        manjari.position.set(bx * 0.8, by + 0.18 * s, bz * 0.8);
        tulsiGroup.add(manjari);
      }
    });

    // Little terracotta glowing diya in Tulsi Vrindavan niche (South front face)
    const diyaBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * s, 0.05 * s, 0.06 * s, 10), this.materials.get('M-TERRACOTTA'));
    diyaBowl.position.set(0, 1.15 * s, 0.58 * s);
    tulsiGroup.add(diyaBowl);
    const diyaFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.028 * s, 0.08 * s, 6),
      this._sharedMat('tulsi_flame', () => new THREE.MeshBasicMaterial({ color: 0xffb347 }))
    );
    diyaFlame.position.set(0, 1.21 * s, 0.58 * s);
    tulsiGroup.add(diyaFlame);
    this.mandirFlames.push(diyaFlame);

    this._addStaticToBatch('garden', 'ground_floor', tulsiGroup);

    // 3. Framed Indian Canvas Artworks inset cleanly on clear walls
    const artworks = [
      {
        floor: 'ground_floor',
        pos: [13.605 * s, 6.20 * s, -12.00 * s],
        rotY: -Math.PI / 2,
        w: 2.30 * s,
        h: 1.75 * s,
        variant: 0
      },
      {
        floor: 'first_floor',
        pos: [14.020 * s, 16.90 * s, -5.80 * s],
        rotY: Math.PI / 2,
        w: 2.40 * s,
        h: 1.85 * s,
        variant: 1
      },
      {
        floor: 'first_floor',
        pos: [34.270 * s, 16.85 * s, -11.80 * s],
        rotY: Math.PI / 2,
        w: 2.20 * s,
        h: 1.65 * s,
        variant: 2
      }
    ];

    artworks.forEach(art => {
      const artGroup = new THREE.Group();
      artGroup.position.set(art.pos[0], art.pos[1], art.pos[2]);
      artGroup.rotation.y = art.rotY;
      artGroup.userData = { floor: art.floor };

      const frame = new THREE.Mesh(new THREE.BoxGeometry(art.w, art.h, 0.04 * s), woodMat);
      frame.castShadow = false;
      artGroup.add(frame);

      const artTex = texGen ? texGen.getArtworkTexture(art.variant) : null;
      const canvasMat = new THREE.MeshStandardMaterial({
        map: artTex,
        color: artTex ? 0xffffff : 0xdcb888,
        roughness: 0.72
      });
      const canvas = new THREE.Mesh(new THREE.PlaneGeometry(art.w - 0.14 * s, art.h - 0.14 * s), canvasMat);
      canvas.position.z = 0.023 * s;
      artGroup.add(canvas);

      this._addStaticToBatch('furniture', art.floor || 'first_floor', artGroup);
    });

    // 4. Terrace Gym & Yoga Studio Boutique Interior Styling
    this._buildGymStudioUpgrade();
  }

  _buildGymStudioUpgrade() {
    const s = WORLD_SCALE;
    const g = new THREE.Group();
    g.name = 'GymStudioInteriorUpgrade';
    g.userData = { floor: 'first_floor' };

    const teakMat = this.materials.get('M-WOOD-DARK');
    const walnutMat = this.materials.get('M-LAMINATE-WALNUT') || this.materials.get('M-WOOD-DARK');
    const chromeMat = this.materials.get('M-CHROME');
    const steelMat = this._sharedMat('gym_steel', () => new THREE.MeshStandardMaterial({ color: 0x262b34, roughness: 0.36, metalness: 0.78 }));
    const rubberMat = this.materials.get('M-TYRE-BLACK');
    const ceramicMat = this.materials.get('M-SANITARY-WHITE');
    const leafMat = this.materials.get('M-PLANT-LUSH');
    const potMat = this.materials.get('M-POT-CERAMIC-WHITE');
    const soilMat = this.materials.get('M-POT-SOIL');
    const redMat = this._sharedMat('gym_red', () => new THREE.MeshStandardMaterial({ color: 0xc93b2b, roughness: 0.45 }));
    const brassMat = this.materials.get('M-BRASS');

    // A. Floor Zoning: Teak Timber Yoga Wellness Deck (Y: 13.8..23.2, top Z = 22.580*s flush under yoga mats & planter)
    const yogaFloor = new THREE.Mesh(
      new THREE.BoxGeometry(13.80 * s, 0.016 * s, 9.40 * s),
      teakMat
    );
    yogaFloor.position.set(7.00 * s, 22.572 * s, -18.50 * s);
    yogaFloor.receiveShadow = true;
    g.add(yogaFloor);

    const dividerStrip = new THREE.Mesh(
      new THREE.BoxGeometry(13.80 * s, 0.018 * s, 0.14 * s),
      brassMat
    );
    dividerStrip.position.set(7.00 * s, 22.573 * s, -13.73 * s);
    g.add(dividerStrip);

    // B. Acoustic Warm Teak Wall Slats on South Wall flanking mirror + Mirror Brass Trim + Yoga Stretching Barre
    for (let i = 0; i < 6; i++) {
      const syS = 0.25 + i * 0.44;
      const slatS = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 8.6 * s, 0.18 * s), teakMat);
      slatS.position.set(0.04 * s, 26.95 * s, -syS * s);
      g.add(slatS);

      const syN = 20.35 + i * 0.48;
      const slatN = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 8.6 * s, 0.18 * s), teakMat);
      slatN.position.set(0.04 * s, 26.95 * s, -syN * s);
      g.add(slatN);
    }

    // Mirror vertical satin aluminum trims & yoga chrome stretching barre (X = 0.28, Y = 14.5..19.8, Z = 25.8)
    [-3.02, -20.02].forEach(zPos => {
      const trimV = new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, 6.04 * s, 0.07 * s), chromeMat);
      trimV.position.set(0.07 * s, 26.0 * s, zPos * s);
      g.add(trimV);
    });
    const barre = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * s, 0.055 * s, 5.4 * s, 12), chromeMat);
    barre.rotation.x = Math.PI / 2;
    barre.position.set(0.32 * s, 25.85 * s, -17.2 * s);
    g.add(barre);
    [-14.8, -17.2, -19.6].forEach(bz => {
      const brk = new THREE.Mesh(new THREE.BoxGeometry(0.32 * s, 0.06 * s, 0.06 * s), chromeMat);
      brk.position.set(0.16 * s, 25.85 * s, bz * s);
      g.add(brk);
    });

    // C. Stationary Spin Bike inside Workout Zone (X: 9.2..11.2, Y: 7.4..9.4, clear of door & bench!)
    const bikeGroup = new THREE.Group();
    bikeGroup.position.set(9.90 * s, 22.58 * s, -8.30 * s);
    const bikeBase1 = new THREE.Mesh(new THREE.BoxGeometry(1.55 * s, 0.08 * s, 0.14 * s), steelMat);
    bikeBase1.position.set(0, 0.04 * s, -0.68 * s);
    bikeGroup.add(bikeBase1);
    const bikeBase2 = new THREE.Mesh(new THREE.BoxGeometry(1.55 * s, 0.08 * s, 0.14 * s), steelMat);
    bikeBase2.position.set(0, 0.04 * s, 0.68 * s);
    bikeGroup.add(bikeBase2);
    const keel = new THREE.Mesh(new THREE.BoxGeometry(0.16 * s, 0.12 * s, 1.50 * s), steelMat);
    keel.position.set(0, 0.12 * s, 0);
    bikeGroup.add(keel);
    const flywheel = new THREE.Mesh(new THREE.CylinderGeometry(0.68 * s, 0.68 * s, 0.14 * s, 24), chromeMat);
    flywheel.rotation.z = Math.PI / 2;
    flywheel.position.set(0, 1.05 * s, 0.62 * s);
    flywheel.castShadow = true;
    bikeGroup.add(flywheel);
    const seatPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * s, 0.055 * s, 1.65 * s, 10), chromeMat);
    seatPost.rotation.x = 0.22;
    seatPost.position.set(0, 1.00 * s, -0.52 * s);
    bikeGroup.add(seatPost);
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.42 * s, 0.14 * s, 0.62 * s), rubberMat);
    saddle.position.set(0, 1.85 * s, -0.68 * s);
    bikeGroup.add(saddle);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * s, 0.06 * s, 2.05 * s, 10), steelMat);
    stem.rotation.x = -0.22;
    stem.position.set(0, 1.15 * s, 0.42 * s);
    bikeGroup.add(stem);
    const handleT = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.04 * s, 1.25 * s, 10), rubberMat);
    handleT.rotation.z = Math.PI / 2;
    handleT.position.set(0, 2.18 * s, 0.20 * s);
    bikeGroup.add(handleT);
    g.add(bikeGroup);

    // D. Olympic Kettlebell & Barbell Weight Tree Tower (X: 9.8..11.2, Y: 1.5..3.5, East Workout Corner)
    const treeX = 10.20 * s;
    const treeZ = -2.20 * s;
    const treePole = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * s, 0.10 * s, 3.40 * s, 12), steelMat);
    treePole.position.set(treeX, 24.28 * s, treeZ);
    treePole.castShadow = true;
    g.add(treePole);
    const treeFoot = new THREE.Mesh(new THREE.BoxGeometry(1.4 * s, 0.08 * s, 1.4 * s), steelMat);
    treeFoot.position.set(treeX, 22.62 * s, treeZ);
    g.add(treeFoot);
    [0.95, 1.95, 2.85].forEach((py, idx) => {
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.04 * s, 1.15 * s, 10), chromeMat);
      peg.rotation.z = Math.PI / 2;
      peg.position.set(treeX, (22.58 + py) * s, treeZ);
      g.add(peg);
      const pr = (0.48 - idx * 0.10) * s;
      [-0.42, 0.42].forEach(px => {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, 0.10 * s, 20), idx === 1 ? redMat : rubberMat);
        plate.rotation.z = Math.PI / 2;
        plate.position.set(treeX + px * s, (22.58 + py) * s, treeZ);
        plate.castShadow = true;
        g.add(plate);
      });
    });

    // E. Yoga Wall Inspiration Framed Print & Meditation Wellness Towel Console (North Wall Yoga half: Y = 15.2..22.5)
    const frameW = 2.60 * s;
    const frameH = 1.90 * s;
    const yogaArtFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, frameH, frameW), walnutMat);
    yogaArtFrame.position.set(13.94 * s, 26.85 * s, -18.50 * s);
    g.add(yogaArtFrame);

    const texGen = this.materials.getTextureGenerator();
    const artTex = texGen ? texGen.getArtworkTexture(1) : null;
    const artCanvas = new THREE.Mesh(
      new THREE.PlaneGeometry(frameW - 0.16 * s, frameH - 0.16 * s),
      new THREE.MeshStandardMaterial({ map: artTex, color: artTex ? 0xffffff : 0xe8d5b7, roughness: 0.75 })
    );
    artCanvas.rotation.y = -Math.PI / 2;
    artCanvas.position.set(13.905 * s, 26.85 * s, -18.50 * s);
    g.add(artCanvas);

    // Sleek Wellness Console Table (X: 12.1..13.8, Y: 16.5..20.5) with rolled spa towels & hydration bottle jug
    const consoleTable = new THREE.Mesh(new THREE.BoxGeometry(1.45 * s, 0.10 * s, 3.80 * s), walnutMat);
    consoleTable.position.set(13.15 * s, 25.00 * s, -18.50 * s);
    consoleTable.castShadow = true;
    g.add(consoleTable);
    [-1.65, 1.65].forEach(lz => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(1.30 * s, 2.40 * s, 0.10 * s), steelMat);
      leg.position.set(13.15 * s, 23.78 * s, (-18.50 + lz) * s);
      g.add(leg);
    });
    // Rolled spa towels + Water dispenser + Brass bowl
    const tMat = this._sharedMat('spa_towel', () => new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 0.9 }));
    for (let t = 0; t < 4; t++) {
      const towel = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.14 * s, 0.90 * s, 12), tMat);
      towel.rotation.z = Math.PI / 2;
      towel.position.set(13.15 * s, 25.19 * s + (t === 3 ? 0.24 * s : 0), (-19.65 + (t % 3) * 0.34) * s);
      g.add(towel);
    }
    const bottleTank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32 * s, 0.32 * s, 0.95 * s, 16),
      this._sharedMat('water_bottle', () => new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.72, roughness: 0.15 }))
    );
    bottleTank.position.set(13.15 * s, 25.55 * s, -17.30 * s);
    g.add(bottleTank);

    // F. Lush Corner Bamboo / Areca Palm Planter at SW Yoga Window Corner (X: 1.35, Y: 21.80)
    const plantGroup = new THREE.Group();
    plantGroup.position.set(1.35 * s, 22.60 * s, -21.85 * s);
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.55 * s, 0.38 * s, 1.35 * s, 18), potMat);
    vase.position.y = 0.675 * s;
    vase.castShadow = true;
    plantGroup.add(vase);
    const dirt = new THREE.Mesh(new THREE.CylinderGeometry(0.50 * s, 0.50 * s, 0.08 * s, 16), soilMat);
    dirt.position.y = 1.30 * s;
    plantGroup.add(dirt);
    for (let k = 0; k < 7; k++) {
      const ang = (k / 7) * Math.PI * 2;
      const frondH = (1.5 + (k % 3) * 0.45) * s;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.28 * s, frondH, 6), leafMat);
      frond.position.set(Math.cos(ang) * 0.35 * s, 1.45 * s + frondH * 0.42, Math.sin(ang) * 0.35 * s);
      frond.rotation.z = -Math.cos(ang) * 0.35;
      frond.rotation.x = Math.sin(ang) * 0.35;
      plantGroup.add(frond);
    }
    g.add(plantGroup);

    this._addStaticToBatch('furniture', 'first_floor', g);

    // 5. Flanking Architectural Gate Piers for 7.8 ft tall Main Gate & Terrace Garden Lounge
    this._buildMainGatePiers();
    this._buildTerraceGardenUpgrade();
  }

  createGymSlidingDoorPanel(item) {
    const s = WORLD_SCALE;
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin; // thickness (~0.10*s)
    const sizeY = zmax - zmin; // height (~6.76*s)
    const sizeZ = ymax - ymin; // width (~1.90*s)
    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);

    const group = new THREE.Group();
    group.name = `GymSlidingDoor_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const aluMat = this.materials.get('M-ALU-FRAME') || new THREE.MeshStandardMaterial({ color: 0x303640, metalness: 0.72, roughness: 0.34 });
    const glassMat = this.materials.get('M-GLASS-CLEAR') || this.materials.get('M-GLASS');
    const ssMat = this.materials.get('M-STEEL-SS');

    const stileW = 0.14 * s;
    const railH = 0.18 * s;
    const frameD = Math.max(sizeX, 0.10 * s);

    // 4-sided Aluminum Perimeter Sash Frame around Glass Leaf
    [-sizeZ / 2 + stileW / 2, sizeZ / 2 - stileW / 2].forEach(pz => {
      const stile = new THREE.Mesh(new THREE.BoxGeometry(frameD, sizeY, stileW), aluMat);
      stile.position.set(0, 0, pz);
      stile.castShadow = true;
      group.add(stile);
    });
    [-sizeY / 2 + railH / 2, sizeY / 2 - railH / 2].forEach((py, idx) => {
      const h = idx === 0 ? railH * 1.4 : railH;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(frameD, h, sizeZ - stileW * 2), aluMat);
      rail.position.set(0, idx === 0 ? -sizeY / 2 + h / 2 : py, 0);
      rail.castShadow = true;
      group.add(rail);
    });

    // Clear Tempered Safety Glass Inset Pane + subtle mid safety transom bar
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(frameD * 0.25, sizeY - railH * 2.4, sizeZ - stileW * 2),
      glassMat
    );
    glass.position.y = railH * 0.2;
    group.add(glass);

    // Continuous brushed aluminum floor threshold guide track spanning full doorway (Y = 10.20..14.30) attached to fixed panel
    if (item.id === 'TER-GYM-DR-GLZ-FIX') {
      const trackLen = 4.10 * s;
      const track = new THREE.Mesh(new THREE.BoxGeometry(0.44 * s, 0.045 * s, trackLen), aluMat);
      track.position.set(0.05 * s, -sizeY / 2 - 0.015 * s, -1.025 * s);
      group.add(track);
    }

    return group;
  }

  createGymTransomWindow(item) {
    const s = WORLD_SCALE;
    const [xmin, xmax, ymin, ymax, zmin, zmax] = item.box;
    const sizeX = xmax - xmin;
    const sizeY = zmax - zmin;
    const sizeZ = ymax - ymin;
    const posX = (xmin + xmax) / 2;
    const posY = (zmin + zmax) / 2;
    const posZ = -((ymin + ymax) / 2);

    const group = new THREE.Group();
    group.name = `GymTransom_${item.id}`;
    group.position.set(posX, posY, posZ);
    group.userData = item;

    const aluMat = this.materials.get('M-ALU-FRAME') || new THREE.MeshStandardMaterial({ color: 0x303640, metalness: 0.72, roughness: 0.34 });
    const glassMat = this.materials.get('M-GLASS-CLEAR') || this.materials.get('M-GLASS');

    const bar = 0.08 * s;
    const d = Math.min(sizeX, 0.16 * s);

    // Perimeter dark aluminum transom frame + twin vertical mullions aligning with door below
    [-sizeZ / 2 + bar / 2, 0, sizeZ / 2 - bar / 2].forEach(mz => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(d, sizeY, bar), aluMat);
      m.position.set(0, 0, mz);
      group.add(m);
    });
    [-sizeY / 2 + bar / 2, sizeY / 2 - bar / 2].forEach(my => {
      const r = new THREE.Mesh(new THREE.BoxGeometry(d, bar, sizeZ - bar * 2), aluMat);
      r.position.set(0, my, 0);
      group.add(r);
    });

    const pane = new THREE.Mesh(new THREE.BoxGeometry(d * 0.28, sizeY - bar * 2, sizeZ - bar * 2), glassMat);
    group.add(pane);

    return group;
  }

  _buildMainGatePiers() {
    const s = WORLD_SCALE;
    const g = new THREE.Group();
    g.name = 'MainGateEntrancePiers';
    g.userData = { floor: 'ground_floor' };

    const stoneMat = this._sharedMat('pier_stone', () => new THREE.MeshStandardMaterial({ color: 0x4b535e, roughness: 0.72, metalness: 0.12 }));
    const trimMat = this._sharedMat('stone_trim', () => new THREE.MeshStandardMaterial({ color: 0xcab596, roughness: 0.80, metalness: 0.05 }));
    const brassMat = this.materials.get('M-BRASS');
    const lanternMat = this._sharedMat('lantern_glow', () => new THREE.MeshBasicMaterial({ color: 0xffe4a8 }));

    // Matched proud charcoal-stone entrance piers framing G1 (Y: 0.0..7.5, H: 8.25 ft) + upright brass coach lanterns
    const pierGeo = new THREE.BoxGeometry(1.04 * s, 8.25 * s, 0.92 * s);
    const capGeo = new THREE.BoxGeometry(1.22 * s, 0.24 * s, 1.06 * s);

    [
      { zCenter: -7.96 * s }, // North pier (Y: 7.50..8.42)
      { zCenter: 0.46 * s }   // South pier (Y: -0.92..0.00)
    ].forEach(({ zCenter }) => {
      const pier = new THREE.Mesh(pierGeo, stoneMat);
      pier.position.set(-0.54 * s, 4.125 * s, zCenter);
      pier.castShadow = true;
      pier.receiveShadow = true;
      g.add(pier);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.12 * s, 0.90 * s, 0.98 * s), trimMat);
      plinth.position.set(-0.54 * s, 0.45 * s, zCenter);
      plinth.receiveShadow = true;
      g.add(plinth);

      const cap = new THREE.Mesh(capGeo, trimMat);
      cap.position.set(-0.55 * s, 8.37 * s, zCenter);
      cap.castShadow = true;
      g.add(cap);

      // Upright Brass Coach Lantern seated cleanly on front pier cap (X = -0.92, clear of W-EXT-S-P1 at X = -0.75)
      const lx = -0.92 * s;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.22 * s, 0.14 * s, 12), brassMat);
      base.position.set(lx, 8.56 * s, zCenter);
      const globe = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.14 * s, 0.34 * s, 12), lanternMat);
      globe.position.set(lx, 8.79 * s, zCenter);
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.26 * s, 0.18 * s, 12), brassMat);
      hood.position.set(lx, 9.04 * s, zCenter);
      g.add(base, globe, hood);
    });

    this._addStaticToBatch('garden', 'ground_floor', g);
  }

  _buildTerraceGardenUpgrade() {
    const s = WORLD_SCALE;
    const g = new THREE.Group();
    g.name = 'TerraceGardenUpgrade';
    g.userData = { floor: 'first_floor' };

    const zFl = 22.50 * s;
    const turfMat = this._sharedMat('terrace_turf', () => new THREE.MeshStandardMaterial({ color: 0x3b7a3d, roughness: 0.92, metalness: 0.02 }));
    const stoneTrimMat = this._sharedMat('stone_trim', () => new THREE.MeshStandardMaterial({ color: 0xcab596, roughness: 0.80, metalness: 0.05 }));
    const teakMat = this.materials.get('M-WOOD-DARK');
    const steelMat = this._sharedMat('gym_steel', () => new THREE.MeshStandardMaterial({ color: 0x262b34, roughness: 0.36, metalness: 0.78 }));
    const cushionMat = this._sharedMat('terrace_cushion', () => new THREE.MeshStandardMaterial({ color: 0xf4eee4, roughness: 0.88 }));
    const pillowMat = this._sharedMat('terrace_pillow', () => new THREE.MeshStandardMaterial({ color: 0xd96b27, roughness: 0.85 }));
    const brickMat = this.materials.get('M-POT-TERRACOTTA');
    const leafMat = this.materials.get('M-PLANT-LUSH');
    const roseMat = this.materials.get('M-FLOWER-ROSE');
    const marigoldMat = this.materials.get('M-FLOWER-YELLOW');
    const violetMat = this.materials.get('M-FLOWER-VIOLET');
    const whiteFlowerMat = this.materials.get('M-FLOWER-WHITE');
    const soilMat = this.materials.get('M-POT-SOIL');
    const brassMat = this.materials.get('M-BRASS');
    const glowMat = this._sharedMat('terrace_glow', () => new THREE.MeshBasicMaterial({ color: 0xffe099 }));

    // Helper: Curbed Turf Lawn Patch
    const addLawnBed = (x1, x2, y1, y2) => {
      const w = (x2 - x1) * s;
      const d = (y2 - y1) * s;
      const cx = ((x1 + x2) * 0.5) * s;
      const cz = -((y1 + y2) * 0.5) * s;

      const curb = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36 * s, 0.08 * s, d + 0.36 * s), stoneTrimMat);
      curb.position.set(cx, zFl + 0.04 * s, cz);
      curb.receiveShadow = true;
      g.add(curb);

      const turf = new THREE.Mesh(new THREE.BoxGeometry(w, 0.10 * s, d), turfMat);
      turf.position.set(cx, zFl + 0.05 * s, cz);
      turf.receiveShadow = true;
      g.add(turf);
    };

    // 1. NORTH-WEST PERGOLA LOUNGE LAWN (X: 18.4..25.4, Y: 14.2..22.8 — clear of ladder & Gym walkway!)
    addLawnBed(18.5, 25.3, 14.4, 22.7);

    // Teak & Charcoal Pergola Frame (X: 18.9..24.9, Y: 14.9..22.1, Z: 22.58..30.3)
    const pX1 = 18.9 * s, pX2 = 24.9 * s;
    const pZ1 = -14.9 * s, pZ2 = -22.1 * s;
    const pH = 7.75 * s;
    const postGeo = new THREE.BoxGeometry(0.28 * s, pH, 0.28 * s);
    [[pX1, pZ1], [pX2, pZ1], [pX1, pZ2], [pX2, pZ2]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(postGeo, steelMat);
      post.position.set(px, zFl + 0.08 * s + pH * 0.5, pz);
      post.castShadow = true;
      g.add(post);
    });

    // Main outer pergola headers + 7 overhead teak slatted rafters + warm cafe string bulbs
    const topY = zFl + 0.08 * s + pH;
    const beamZGeo = new THREE.BoxGeometry(0.26 * s, 0.32 * s, 7.6 * s);
    [pX1, pX2].forEach(px => {
      const bz = new THREE.Mesh(beamZGeo, teakMat);
      bz.position.set(px, topY + 0.16 * s, (pZ1 + pZ2) * 0.5);
      bz.castShadow = true;
      g.add(bz);
    });
    const slatGeo = new THREE.BoxGeometry(6.5 * s, 0.22 * s, 0.18 * s);
    for (let i = 0; i < 8; i++) {
      const sz = THREE.MathUtils.lerp(pZ1 + 0.2 * s, pZ2 - 0.2 * s, i / 7);
      const slat = new THREE.Mesh(slatGeo, teakMat);
      slat.position.set((pX1 + pX2) * 0.5, topY + 0.32 * s, sz);
      slat.castShadow = true;
      g.add(slat);

      if (i % 2 === 1) {
        [-1.8 * s, 1.8 * s].forEach(bx => {
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.095 * s, 8, 8), glowMat);
          bulb.position.set((pX1 + pX2) * 0.5 + bx, topY + 0.14 * s, sz);
          g.add(bulb);
        });
      }
    }

    // Teak Garden Lounge Sofa + Side Lounger + Coffee Table with Chai Service
    const addLoungeSofa = (sx, sz, w, d, rotY = 0) => {
      const sg = new THREE.Group();
      sg.position.set(sx * s, zFl + 0.10 * s, -sz * s);
      sg.rotation.y = rotY;
      const base = new THREE.Mesh(new THREE.BoxGeometry(w * s, 0.48 * s, d * s), teakMat);
      base.position.y = 0.32 * s;
      base.castShadow = true;
      sg.add(base);
      const seat = new THREE.Mesh(new THREE.BoxGeometry((w - 0.2) * s, 0.34 * s, (d - 0.15) * s), cushionMat);
      seat.position.y = 0.72 * s;
      seat.castShadow = true;
      sg.add(seat);
      const backFrame = new THREE.Mesh(new THREE.BoxGeometry(w * s, 1.35 * s, 0.22 * s), teakMat);
      backFrame.position.set(0, 1.05 * s, -d * 0.44 * s);
      sg.add(backFrame);
      const backCush = new THREE.Mesh(new THREE.BoxGeometry((w - 0.3) * s, 0.90 * s, 0.30 * s), cushionMat);
      backCush.position.set(0, 1.25 * s, -d * 0.28 * s);
      sg.add(backCush);
      [-w * 0.34, w * 0.34].forEach(px => {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.65 * s, 0.55 * s, 0.24 * s), pillowMat);
        pil.position.set(px * s, 1.15 * s, -d * 0.12 * s);
        pil.rotation.x = -0.2;
        sg.add(pil);
      });
      g.add(sg);
    };
    addLoungeSofa(22.1, 21.1, 4.4, 1.9, 0);              // North sofa facing South across terrace
    addLoungeSofa(19.9, 17.6, 3.2, 1.8, Math.PI / 2);    // West lounger facing East

    // Low Teak Coffee Table with Brass Chai Tray & Miniature Terracotta Planter
    const tblTop = new THREE.Mesh(new THREE.BoxGeometry(2.3 * s, 0.12 * s, 1.5 * s), teakMat);
    tblTop.position.set(22.3 * s, zFl + 1.08 * s, -17.9 * s);
    tblTop.castShadow = true;
    g.add(tblTop);
    [-0.95, 0.95].forEach(lx => {
      [-0.58, 0.58].forEach(lz => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 0.95 * s, 0.12 * s), steelMat);
        leg.position.set((22.3 + lx) * s, zFl + 0.58 * s, (-17.9 + lz) * s);
        g.add(leg);
      });
    });
    const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.45 * s, 0.42 * s, 0.05 * s, 16), brassMat);
    tray.position.set(22.3 * s, zFl + 1.16 * s, -17.9 * s);
    g.add(tray);

    // 2. EAST-CENTER TERRACE MANICURED LAWN SANCTUARY (X: 31.5..38.3, Y: 15.0..22.5)
    addLawnBed(31.5, 38.3, 15.0, 22.5);

    // 4 Blooming Corner Shrub Mounds inside the Lawn Bed
    [
      [32.2, 15.7, marigoldMat],
      [37.6, 15.7, roseMat],
      [32.2, 21.8, violetMat],
      [37.6, 21.8, whiteFlowerMat]
    ].forEach(([bx, by, fMat]) => {
      const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68 * s, 1), leafMat);
      mound.position.set(bx * s, zFl + 0.48 * s, -by * s);
      mound.scale.set(1.1, 0.8, 1.1);
      mound.castShadow = true;
      g.add(mound);
      for (let f = 0; f < 5; f++) {
        const a = (f / 5) * Math.PI * 2;
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.11 * s, 6, 6), fMat);
        fl.position.set(
          (bx + Math.cos(a) * 0.42) * s,
          zFl + (0.72 + (f % 2) * 0.14) * s,
          -(by + Math.sin(a) * 0.42) * s
        );
        g.add(fl);
      }
    });

    // 3. SOUTH PARAPET STEPPED TERRACOTTA GARDEN BED + TRELLIS (X: 31.2..45.2, Y: 0.35..2.05)
    const bedW = 14.0 * s;
    const bedD = 1.65 * s;
    const bedX = 38.2 * s;
    const bedZ = -1.20 * s;
    const planterBox = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.95 * s, bedD), brickMat);
    planterBox.position.set(bedX, zFl + 0.475 * s, bedZ);
    planterBox.castShadow = true;
    planterBox.receiveShadow = true;
    g.add(planterBox);
    const bedSoil = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.24 * s, 0.08 * s, bedD - 0.24 * s), soilMat);
    bedSoil.position.set(bedX, zFl + 0.94 * s, bedZ);
    g.add(bedSoil);

    // Dense alternating bougainvillea / jasmine hedge & blossoms along South raised bed
    const flowerCycle = [roseMat, marigoldMat, violetMat, whiteFlowerMat];
    for (let i = 0; i < 11; i++) {
      const px = (31.9 + i * 1.26) * s;
      const sh = new THREE.Mesh(new THREE.DodecahedronGeometry((0.55 + (i % 2) * 0.12) * s, 1), leafMat);
      sh.position.set(px, zFl + 1.32 * s, bedZ);
      sh.castShadow = true;
      g.add(sh);

      const fm = flowerCycle[i % flowerCycle.length];
      [-0.28 * s, 0.28 * s].forEach((ox, idx) => {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.11 * s, 6, 6), fm);
        fl.position.set(px + ox * 0.7, zFl + (1.62 + idx * 0.14) * s, bedZ + (idx === 0 ? -0.22 : 0.22) * s);
        g.add(fl);
      });
    }

    // 4. SANDSTONE STEPPING PAVERS (Connecting Gym Doorway <-> Pergola <-> Stair Promenade <-> Garden)
    const paverGeo = new THREE.CylinderGeometry(0.58 * s, 0.62 * s, 0.06 * s, 12);
    const pavers = [
      [15.8, 13.0], [17.5, 13.2], [19.4, 13.3], [21.3, 13.4], [23.2, 13.4], [25.2, 13.4],
      [27.2, 13.4], [29.2, 13.4], [31.2, 13.4], [33.2, 13.5], [35.2, 13.6], [37.2, 13.6]
    ];
    pavers.forEach(([px, py]) => {
      const pv = new THREE.Mesh(paverGeo, stoneTrimMat);
      pv.position.set(px * s, zFl + 0.03 * s, -py * s);
      pv.receiveShadow = true;
      g.add(pv);
    });

    // 5. FOUR BRASS GARDEN PATHWAY BOLLARDS
    [[18.2, 14.05], [24.9, 14.05], [31.2, 14.55], [38.6, 14.55]].forEach(([lx, ly]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * s, 0.10 * s, 1.25 * s, 10), steelMat);
      post.position.set(lx * s, zFl + 0.625 * s, -ly * s);
      post.castShadow = true;
      g.add(post);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * s, 0.095 * s, 0.24 * s, 10), glowMat);
      lamp.position.set(lx * s, zFl + 1.32 * s, -ly * s);
      g.add(lamp);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.14 * s, 0.10 * s, 10), brassMat);
      cap.position.set(lx * s, zFl + 1.48 * s, -ly * s);
      g.add(cap);
    });

    this._addStaticToBatch('garden', 'first_floor', g);
  }

  getTelevisions() {
    return this.televisions || [];
  }

  getRoot() {
    return this.rootGroup;
  }
}
