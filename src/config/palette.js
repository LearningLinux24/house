/**
 * Architectural Materials & Color Palette
 * Sources:
 * - ground_floor_3d_simulation_specification.md (Section 13.10)
 * - ground_floor_3d_fitout_and_interior_specification.md (Section 7.2)
 */

export const PALETTE = {
  // --- Structural & Architectural Finishes ---
  wall_ext: {
    color: '#EDE3CF',
    roughness: 0.90,
    metalness: 0.0,
    textureKey: 'stuccoPlaster',
    tileRepeatFt: 8,
    bumpScale: 0.014,
    envMapIntensity: 0.35
  },
  wall_int: {
    color: '#F5EFE2',
    roughness: 0.86,
    metalness: 0.0,
    textureKey: 'interiorPaint',
    tileRepeatFt: 8,
    noBump: true,
    envMapIntensity: 0.30
  },
  lintel: {
    color: '#F5EFE2',
    roughness: 0.86,
    metalness: 0.0,
    textureKey: 'interiorPaint',
    tileRepeatFt: 8,
    noBump: true,
    envMapIntensity: 0.30
  },
  plinth: {
    color: '#CFC7B6',
    roughness: 0.72,
    metalness: 0.0,
    textureKey: 'stuccoPlaster',
    tileRepeatFt: 8,
    bumpScale: 0.012,
    envMapIntensity: 0.35
  },
  step: {
    color: '#232426',
    roughness: 0.22,
    metalness: 0.04,
    textureKey: 'blackGranite',
    tileRepeatFt: 4,
    interiorEnv: true,
    envMapIntensity: 0.85
  },
  tread: {
    color: '#232426',
    roughness: 0.22,
    metalness: 0.04,
    textureKey: 'blackGranite',
    tileRepeatFt: 4,
    interiorEnv: true,
    envMapIntensity: 0.85
  },
  ground: {
    color: '#7E8675',
    roughness: 0.68,
    metalness: 0.0,
    textureKey: 'kotaStone',
    tileRepeatFt: 6,
    bumpScale: 0.016
  },
  garage: {
    color: '#7E8675',
    roughness: 0.65,
    metalness: 0.0,
    textureKey: 'kotaStone',
    tileRepeatFt: 6,
    bumpScale: 0.016
  },
  slab: {
    color: '#F4EDE0',
    roughness: 0.88,
    metalness: 0.0,
    textureKey: 'stuccoPlaster',
    tileRepeatFt: 8,
    bumpScale: 0.010,
    envMapIntensity: 0.35
  },
  duct: {
    color: '#F5EFE2',
    roughness: 0.86,
    metalness: 0.0,
    textureKey: 'interiorPaint',
    tileRepeatFt: 8,
    noBump: true,
    envMapIntensity: 0.30
  },
  duct_cap: {
    color: '#222222',
    roughness: 0.45,
    metalness: 0.6,
    envMapIntensity: 0.9
  },
  grass: {
    color: '#4F7A32',
    roughness: 0.92,
    metalness: 0.0,
    textureKey: 'lushGrass',
    tileRepeatFt: 6,
    bumpScale: 0.035,
    envMapIntensity: 0.25
  },

  // --- Doors & Woodwork ---
  'M-DOOR-TEAK': {
    color: '#9C6330',
    roughness: 0.44,
    metalness: 0.02,
    textureKey: 'woodTeak',
    bumpScale: 0.015,
    interiorEnv: true,
    envMapIntensity: 0.65
  },
  'M-DOOR-PVC': {
    color: '#ECE9DF',
    roughness: 0.38,
    metalness: 0.0,
    interiorEnv: true,
    envMapIntensity: 0.50
  },
  'M-FRAME-WOOD': {
    color: '#6B4322',
    roughness: 0.50,
    metalness: 0.02,
    textureKey: 'woodDark',
    bumpScale: 0.012,
    interiorEnv: true,
    envMapIntensity: 0.55
  },

  // --- Windows, Glazing & Openings ---
  'M-ALU-FRAME': {
    color: '#34383D',
    roughness: 0.32,
    metalness: 0.82,
    envMapIntensity: 1.05
  },
  'M-GLASS': {
    color: '#E4F2F7',
    roughness: 0.04,
    metalness: 0.05,
    transparent: true,
    opacity: 0.22,
    physical: true,
    clearcoat: 1.0,
    ior: 1.5,
    envMapIntensity: 1.45
  },
  'M-GLASS-CLEAR': {
    color: '#F2FAFC',
    roughness: 0.03,
    metalness: 0.04,
    transparent: true,
    opacity: 0.16,
    physical: true,
    clearcoat: 1.0,
    ior: 1.5,
    envMapIntensity: 1.50
  },
  'M-GRILL-MS': {
    color: '#1F2124',
    roughness: 0.42,
    metalness: 0.65,
    envMapIntensity: 0.85
  },

  // --- Gates ---
  'M-GATE-MS': {
    color: '#22262B',
    roughness: 0.38,
    metalness: 0.72,
    envMapIntensity: 0.95
  },

  // --- Furniture & Millwork ---
  'M-WOOD-DARK': {
    color: '#633F24',
    roughness: 0.44,
    metalness: 0.02,
    textureKey: 'woodDark',
    bumpScale: 0.012,
    interiorEnv: true,
    envMapIntensity: 0.65
  },
  'M-LAMINATE-WALNUT': {
    color: '#7A5438',
    roughness: 0.36,
    metalness: 0.02,
    textureKey: 'woodWalnut',
    bumpScale: 0.010,
    interiorEnv: true,
    envMapIntensity: 0.75
  },
  'M-LAMINATE-GREY': {
    color: '#8C8F92',
    roughness: 0.38,
    metalness: 0.05,
    interiorEnv: true,
    envMapIntensity: 0.55
  },
  'M-FABRIC-GREY': {
    color: '#7F8488',
    roughness: 0.92,
    metalness: 0.0,
    textureKey: 'fabricWeave',
    bumpScale: 0.015,
    envMapIntensity: 0.25
  },
  'M-FABRIC-BEIGE': {
    color: '#DECDB0',
    roughness: 0.92,
    metalness: 0.0,
    textureKey: 'fabricWeave',
    bumpScale: 0.015,
    envMapIntensity: 0.25
  },
  'M-FABRIC-WHITE': {
    color: '#F5F2EB',
    roughness: 0.90,
    metalness: 0.0,
    textureKey: 'fabricWeave',
    bumpScale: 0.012,
    envMapIntensity: 0.25
  },
  'M-FABRIC-CURTAIN': {
    color: '#7F9477',
    roughness: 0.92,
    metalness: 0.0,
    textureKey: 'curtainFabric',
    bumpScale: 0.016,
    envMapIntensity: 0.25
  },

  // --- Sanitaryware & Metals ---
  'M-SANITARY-WHITE': {
    color: '#F9F8F5',
    roughness: 0.09,
    metalness: 0.0,
    interiorEnv: true,
    envMapIntensity: 1.1
  },
  'M-MIRROR': {
    color: '#D4E6F0',
    roughness: 0.015,
    metalness: 0.94,
    textureKey: 'mirrorSheen',
    interiorEnv: true,
    envMapIntensity: 1.55
  },
  'M-CHROME': {
    color: '#D5D9DC',
    roughness: 0.12,
    metalness: 1.0,
    interiorEnv: true,
    envMapIntensity: 1.25
  },
  'M-STEEL-SS': {
    color: '#C2C7CC',
    roughness: 0.26,
    metalness: 0.92,
    textureKey: 'brushedMetal',
    interiorEnv: true,
    envMapIntensity: 1.1
  },
  'M-STEEL-GREY': {
    color: '#757B80',
    roughness: 0.45,
    metalness: 0.58,
    envMapIntensity: 0.8
  },
  'M-GLASS-BLACK': {
    color: '#101214',
    roughness: 0.06,
    metalness: 0.05,
    emissive: '#081220',
    emissiveIntensity: 0.25,
    interiorEnv: true,
    envMapIntensity: 1.15
  },
  'M-GRANITE-BLACK': {
    color: '#1E1F22',
    roughness: 0.14,
    metalness: 0.04,
    textureKey: 'blackGranite',
    tileRepeatFt: 4,
    interiorEnv: true,
    envMapIntensity: 1.0
  },
  'M-GRANITE-STEP': {
    color: '#252629',
    roughness: 0.22,
    metalness: 0.04,
    textureKey: 'blackGranite',
    tileRepeatFt: 4,
    envMapIntensity: 0.90
  },

  // --- Vehicles ---
  'M-CAR-SILVER': {
    color: '#B9BDC2',
    roughness: 0.22,
    metalness: 0.65,
    envMapIntensity: 1.2
  },
  'M-SCOOTER-RED': {
    color: '#A42A24',
    roughness: 0.30,
    metalness: 0.35,
    envMapIntensity: 1.0
  },
  'M-TYRE-BLACK': {
    color: '#1A1A1A',
    roughness: 0.85,
    metalness: 0.0,
    textureKey: 'carTread',
    bumpScale: 0.022
  },

  // --- Garden ---
  'M-CEMENT-PAINT': {
    color: '#EBE5D8',
    roughness: 0.85,
    metalness: 0.0,
    textureKey: 'stuccoPlaster',
    tileRepeatFt: 4,
    bumpScale: 0.012
  },
  'M-TERRACOTTA': {
    color: '#BA6B40',
    roughness: 0.78,
    metalness: 0.0,
    bumpScale: 0.015
  },

  // --- Electrical & Lighting ---
  'M-LIGHT-PANEL': {
    color: '#FFFFFF',
    roughness: 0.18,
    metalness: 0.0,
    emissive: '#FFF5E4',
    emissiveIntensity: 1.15
  },
  'M-SWITCHBOARD': {
    color: '#F4F4F6',
    roughness: 0.28,
    metalness: 0.05
  },
  'M-DB-BOX': {
    color: '#4A5056',
    roughness: 0.40,
    metalness: 0.6
  },

  // --- First Floor Structural ---
  floor_plate: {
    color: '#D7CFBE',
    roughness: 0.86,
    metalness: 0.0,
    textureKey: 'stuccoPlaster',
    tileRepeatFt: 8,
    bumpScale: 0.01
  },
  fixture: {
    color: '#8C8F92',
    roughness: 0.55,
    metalness: 0.0
  },
  shaft: {
    color: '#c0392b',
    roughness: 0.70,
    metalness: 0.05
  },

  // --- Flooring & Tiles ---
  'M-VIT-FLOOR': {
    color: '#E5DDD0',
    roughness: 0.22,
    metalness: 0.0,
    textureKey: 'vitrifiedTile',
    tileRepeatFt: 4,
    noBump: true,
    interiorEnv: true,
    envMapIntensity: 0.82
  },
  'M-ANTISKID': {
    color: '#C7BFB0',
    roughness: 0.68,
    metalness: 0.0,
    textureKey: 'antiskidTile',
    tileRepeatFt: 4,
    bumpScale: 0.016,
    envMapIntensity: 0.45
  },
  'M-DADO-CERAMIC': {
    color: '#F4F1EA',
    roughness: 0.14,
    metalness: 0.0,
    textureKey: 'dadoCeramic',
    tileRepeatFt: 3,
    bumpScale: 0.006,
    interiorEnv: true,
    envMapIntensity: 0.90
  },
  'M-DADO-BORDER': {
    color: '#F2EBE0',
    roughness: 0.18,
    metalness: 0.05,
    textureKey: 'dadoBorder',
    tileRepeatFt: 2,
    interiorEnv: true,
    envMapIntensity: 0.85
  },
  'M-KOTA': {
    color: '#848C7B',
    roughness: 0.58,
    metalness: 0.0,
    textureKey: 'kotaStone',
    tileRepeatFt: 4,
    bumpScale: 0.014,
    envMapIntensity: 0.50
  },
  'M-TERRACE-TILE': {
    color: '#C78A68',
    roughness: 0.76,
    metalness: 0.0,
    textureKey: 'terraceTile',
    tileRepeatFt: 4,
    bumpScale: 0.018,
    envMapIntensity: 0.42
  },

  // --- First floor additional & Indian Showcase materials ---
  'M-MARBLE-WHITE': {
    color: '#F8F5EE',
    roughness: 0.16,
    metalness: 0.0,
    textureKey: 'makranaMarble',
    tileRepeatFt: 4,
    noBump: true,
    interiorEnv: true,
    envMapIntensity: 0.90
  },
  'M-CARPET-RED': {
    color: '#9B282E',
    roughness: 0.95,
    metalness: 0.0,
    textureKey: 'mandirAsan',
    envMapIntensity: 0.2
  },
  'M-RUG-DHURRIE': {
    color: '#E6DBC6',
    roughness: 0.92,
    metalness: 0.0,
    textureKey: 'dhurrieRug',
    bumpScale: 0.018,
    polygonOffsetFactor: -4,
    envMapIntensity: 0.25
  },
  'M-BED-QUILT': {
    color: '#F6F0E4',
    roughness: 0.88,
    metalness: 0.0,
    textureKey: 'jaipuriQuilt',
    bumpScale: 0.016,
    envMapIntensity: 0.25
  },
  'M-BRASS': {
    color: '#D4A843',
    roughness: 0.24,
    metalness: 1.0,
    interiorEnv: true,
    envMapIntensity: 1.25
  },
  'M-MARIGOLD': {
    color: '#F59E0B',
    roughness: 0.60,
    metalness: 0.0
  },
  'M-EXT-PLASTER': {
    color: '#EDE3CF',
    roughness: 0.90,
    metalness: 0.0,
    textureKey: 'stuccoPlaster',
    tileRepeatFt: 8,
    bumpScale: 0.014
  },

  // --- Banaras Exterior Heritage Materials (shared 512px triplets) ---
  'M-BNR-STONE': {
    color: '#D8B98E',
    roughness: 0.88,
    metalness: 0.0,
    textureKey: 'chunarSandstone',
    keepTint: true,
    bumpScale: 0.020,
    envMapIntensity: 0.30
  },
  'M-BNR-STONE-WARM': {
    color: '#C78A58',
    roughness: 0.86,
    metalness: 0.0,
    textureKey: 'chunarSandstone',
    keepTint: true,
    bumpScale: 0.022,
    envMapIntensity: 0.30
  },
  'M-BNR-STONE-DARK': {
    color: '#8E7962',
    roughness: 0.92,
    metalness: 0.0,
    textureKey: 'chunarSandstone',
    keepTint: true,
    bumpScale: 0.022,
    envMapIntensity: 0.25
  },
  'M-BNR-PAVER': {
    color: '#C9BFA9',
    roughness: 0.82,
    metalness: 0.0,
    textureKey: 'galiFlagstone',
    keepTint: true,
    bumpScale: 0.020,
    envMapIntensity: 0.28
  },
  'M-BNR-WALL-CREAM': {
    color: '#EFE3C8',
    roughness: 0.92,
    metalness: 0.0,
    textureKey: 'banarasLimeWall',
    keepTint: true,
    bumpScale: 0.014,
    envMapIntensity: 0.28
  },
  'M-BNR-WALL-OCHRE': {
    color: '#DFAD68',
    roughness: 0.91,
    metalness: 0.0,
    textureKey: 'banarasLimeWall',
    keepTint: true,
    bumpScale: 0.014,
    envMapIntensity: 0.28
  },
  'M-BNR-WALL-GERUA': {
    color: '#C96D4B',
    roughness: 0.90,
    metalness: 0.0,
    textureKey: 'banarasLimeWall',
    keepTint: true,
    bumpScale: 0.015,
    envMapIntensity: 0.28
  },
  'M-BNR-WALL-ROSE': {
    color: '#CFA192',
    roughness: 0.92,
    metalness: 0.0,
    textureKey: 'banarasLimeWall',
    keepTint: true,
    bumpScale: 0.014,
    envMapIntensity: 0.28
  },
  'M-BNR-WALL-BLUE': {
    color: '#7A9CB5',
    roughness: 0.91,
    metalness: 0.0,
    textureKey: 'banarasLimeWall',
    keepTint: true,
    bumpScale: 0.014,
    envMapIntensity: 0.28
  },
  'M-BNR-WALL-SAGE': {
    color: '#9BB09A',
    roughness: 0.92,
    metalness: 0.0,
    textureKey: 'banarasLimeWall',
    keepTint: true,
    bumpScale: 0.014,
    envMapIntensity: 0.28
  },
  'M-BNR-WALL-INST': {
    color: '#FFFFFF',
    roughness: 0.91,
    metalness: 0.0,
    textureKey: 'banarasLimeWall',
    keepTint: true,
    bumpScale: 0.012,
    envMapIntensity: 0.28
  },
  'M-BNR-TIMBER': {
    color: '#6E4528',
    roughness: 0.72,
    metalness: 0.02,
    textureKey: 'carvedTimberJaali',
    keepTint: true,
    bumpScale: 0.020,
    envMapIntensity: 0.35
  },
  'M-BNR-TEAL-WOOD': {
    color: '#2A6266',
    roughness: 0.68,
    metalness: 0.04,
    textureKey: 'carvedTimberJaali',
    keepTint: true,
    bumpScale: 0.018,
    envMapIntensity: 0.38
  },
  'M-BNR-SINDOOR': {
    color: '#E04B20',
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.25
  },
  'M-BNR-SAFFRON': {
    color: '#F97316',
    roughness: 0.74,
    metalness: 0.0,
    envMapIntensity: 0.30
  },
  'M-BNR-WIN-LIT': {
    color: '#222834',
    roughness: 0.25,
    metalness: 0.15,
    emissive: '#ffb85c',
    emissiveIntensity: 0.22,
    envMapIntensity: 0.90
  },
  'M-BNR-DIYA-GLOW': {
    color: '#ffe0a3',
    roughness: 0.30,
    metalness: 0.0,
    emissive: '#ff9633',
    emissiveIntensity: 0.85
  },
  'M-BNR-GANGA': {
    color: '#124E66',
    roughness: 0.62,
    metalness: 0.04,
    envMapIntensity: 0.20
  },
  'M-PAINT-INT': {
    color: '#F5EFE2',
    roughness: 0.86,
    metalness: 0.0,
    textureKey: 'interiorPaint',
    tileRepeatFt: 8,
    noBump: true,
    envMapIntensity: 0.30
  },
  'M-GYM-RUBBER': {
    color: '#1C1D1F',
    roughness: 0.85,
    metalness: 0.05
  },
  'M-YOGA-MAT-PURPLE': {
    color: '#5C3877',
    roughness: 0.90,
    metalness: 0.0
  },
  'M-YOGA-MAT-TEAL': {
    color: '#2A7B88',
    roughness: 0.90,
    metalness: 0.0
  },
  'M-WATER-TANK': {
    color: '#1A1C1E',
    roughness: 0.36,
    metalness: 0.15,
    envMapIntensity: 0.8
  },
  'M-PVC-PIPE': {
    color: '#E0E2E5',
    roughness: 0.35,
    metalness: 0.05
  },
  'M-POT-CERAMIC-WHITE': {
    color: '#F8F9FA',
    roughness: 0.22,
    metalness: 0.0,
    envMapIntensity: 0.85
  },
  'M-POT-TERRACOTTA': {
    color: '#C86432',
    roughness: 0.75,
    metalness: 0.0
  },
  'M-POT-CERAMIC-TEAL': {
    color: '#1D7874',
    roughness: 0.20,
    metalness: 0.05,
    envMapIntensity: 0.85
  },
  'M-POT-GREY-STONE': {
    color: '#5C5F64',
    roughness: 0.85,
    metalness: 0.0
  },
  'M-POT-GOLD-TRIM': {
    color: '#D4AF37',
    roughness: 0.30,
    metalness: 0.85,
    envMapIntensity: 1.1
  },
  'M-POT-SOIL': {
    color: '#38281B',
    roughness: 0.95,
    metalness: 0.0
  },
  'M-PLANT-LUSH': {
    color: '#2D6A28',
    roughness: 0.65,
    metalness: 0.0
  },
  'M-PLANT-OLIVE': {
    color: '#4B5E2F',
    roughness: 0.70,
    metalness: 0.0
  },
  'M-FLOWER-ROSE': {
    color: '#E63946',
    roughness: 0.50,
    metalness: 0.0
  },
  'M-FLOWER-YELLOW': {
    color: '#FFB703',
    roughness: 0.45,
    metalness: 0.0
  },
  'M-FLOWER-VIOLET': {
    color: '#8338EC',
    roughness: 0.50,
    metalness: 0.0
  },
  'M-FLOWER-WHITE': {
    color: '#FDFBF7',
    roughness: 0.40,
    metalness: 0.0
  },

  // --- Edge Outlines ---
  edge_outline: {
    color: '#383632',
    opacity: 0.14
  }
};
