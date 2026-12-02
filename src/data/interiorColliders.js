/**
 * Interior Furniture Colliders
 * Comprehensive physical collision bounds for all interior objects across
 * the ground and first floors (tables, chairs, cabinets, sinks, toilets,
 * beds, sofas, nightstands, desks, and vehicles).
 *
 * Each box is specified in canonical CAD feet [xmin, xmax, ymin, ymax, zmin, zmax].
 * - isStepable: true allows jumping and standing on top of the surface without getting ejected.
 * - Walkway insets (0.05 - 0.20 ft) on open sides ensure smooth navigation through corridors.
 */

export const INTERIOR_COLLIDERS = [
  // =========================================================================
  // 1. GROUND FLOOR · BEDROOM
  // =========================================================================
  {
    id: 'COL-BED-08',
    fitoutId: 'BED-08',
    name: 'Master Bedroom Wardrobe',
    floor: 'ground_floor',
    box: [3.750, 9.600, 7.875, 9.700, 1.500, 8.500],
    type: 'interior_furniture',
    isStepable: false // tall wardrobe
  },
  {
    id: 'COL-BED-01',
    fitoutId: 'BED-01',
    name: 'Master Bedroom Queen Bed',
    floor: 'ground_floor',
    // Inset slightly on walking sides; top surface at 3.20 ft allows jumping/standing on bed
    box: [5.500, 10.250, 12.500, 18.875, 1.500, 3.200],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-BED-06',
    fitoutId: 'BED-06',
    name: 'Bedside Nightstand West',
    floor: 'ground_floor',
    box: [3.750, 5.250, 17.375, 18.875, 1.500, 3.250],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-BED-07',
    fitoutId: 'BED-07',
    name: 'Bedside Nightstand East',
    floor: 'ground_floor',
    box: [10.500, 12.000, 17.375, 18.875, 1.500, 3.250],
    type: 'interior_furniture',
    isStepable: true
  },

  // =========================================================================
  // 2. GROUND FLOOR · WEST & EAST WASHROOMS (TOILETS & SINKS)
  // =========================================================================
  {
    id: 'COL-WW-01',
    fitoutId: 'WW-01',
    name: 'West Washroom Toilet',
    floor: 'ground_floor',
    box: [8.000, 9.250, 21.000, 23.250, 1.500, 2.900],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-WW-02',
    fitoutId: 'WW-02',
    name: 'West Washroom Basin & Pedestal',
    floor: 'ground_floor',
    box: [10.000, 11.750, 21.950, 23.250, 1.500, 4.250],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-EW-01',
    fitoutId: 'EW-01',
    name: 'East Washroom Toilet',
    floor: 'ground_floor',
    box: [36.750, 38.000, 21.000, 23.250, 1.500, 2.900],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-EW-02',
    fitoutId: 'EW-02',
    name: 'East Washroom Basin & Pedestal',
    floor: 'ground_floor',
    box: [39.400, 41.150, 21.950, 23.250, 1.500, 4.250],
    type: 'interior_furniture',
    isStepable: true
  },

  // =========================================================================
  // 3. GROUND FLOOR · KITCHEN (COUNTERS, SINKS, CUPBOARDS, FRIDGE)
  // =========================================================================
  {
    id: 'COL-KIT-01',
    fitoutId: 'KIT-01',
    name: 'Kitchen Base Cabinet South',
    floor: 'ground_floor',
    box: [14.000, 24.000, 4.375, 6.200, 1.500, 4.250],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-KIT-03',
    fitoutId: 'KIT-03',
    name: 'Kitchen Base Cabinet West',
    floor: 'ground_floor',
    box: [14.000, 15.850, 6.375, 11.375, 1.500, 4.250],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-KIT-11',
    fitoutId: 'KIT-11',
    name: 'Kitchen Refrigerator',
    floor: 'ground_floor',
    box: [24.250, 25.950, 4.375, 6.300, 1.500, 7.000],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-KIT-08',
    fitoutId: 'KIT-08',
    name: 'Kitchen Wall Cabinet West',
    floor: 'ground_floor',
    box: [14.000, 15.000, 6.500, 11.000, 6.250, 8.500],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-KIT-09',
    fitoutId: 'KIT-09',
    name: 'Kitchen Wall Cupboard SW',
    floor: 'ground_floor',
    box: [14.000, 16.250, 4.375, 5.375, 6.250, 8.500],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-KIT-10',
    fitoutId: 'KIT-10',
    name: 'Kitchen Wall Cupboard SE',
    floor: 'ground_floor',
    box: [22.750, 24.000, 4.375, 5.375, 6.250, 8.500],
    type: 'interior_furniture',
    isStepable: false
  },

  // =========================================================================
  // 4. GROUND FLOOR · LIVING & DINING (SOFA, TABLES, CHAIRS, CONSOLE)
  // =========================================================================
  {
    id: 'COL-LOB-01',
    fitoutId: 'LOB-01',
    name: 'Living Room Sofa',
    floor: 'ground_floor',
    box: [16.350, 18.900, 19.100, 23.200, 1.500, 3.300],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-LOB-06',
    fitoutId: 'LOB-06',
    name: 'Living Centre Coffee Table',
    floor: 'ground_floor',
    box: [20.600, 22.400, 20.300, 22.100, 1.500, 2.800],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-LOB-07',
    fitoutId: 'LOB-07',
    name: 'TV Console Unit',
    floor: 'ground_floor',
    box: [24.800, 25.950, 19.150, 23.050, 1.500, 2.800],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-LOB-09',
    fitoutId: 'LOB-09',
    name: 'Dining Table',
    floor: 'ground_floor',
    box: [17.650, 21.350, 12.650, 14.850, 1.500, 4.000],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-LOB-14',
    fitoutId: 'LOB-14',
    name: 'Dining Chair North Left',
    floor: 'ground_floor',
    box: [17.850, 19.150, 14.600, 15.900, 1.500, 3.100],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-LOB-15',
    fitoutId: 'LOB-15',
    name: 'Dining Chair North Right',
    floor: 'ground_floor',
    box: [19.850, 21.150, 14.600, 15.900, 1.500, 3.100],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-LOB-16',
    fitoutId: 'LOB-16',
    name: 'Dining Chair South Left',
    floor: 'ground_floor',
    box: [17.850, 19.150, 11.850, 13.150, 1.500, 3.100],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-LOB-17',
    fitoutId: 'LOB-17',
    name: 'Dining Chair South Right',
    floor: 'ground_floor',
    box: [19.850, 21.150, 11.850, 13.150, 1.500, 3.100],
    type: 'interior_furniture',
    isStepable: true
  },

  // =========================================================================
  // 5. GROUND FLOOR · STOREROOM, PORCH & GARAGE CAR
  // =========================================================================
  {
    id: 'COL-STO-01',
    fitoutId: 'STO-01',
    name: 'Storeroom Steel Rack North',
    floor: 'ground_floor',
    box: [42.100, 49.200, 21.800, 23.250, 1.500, 7.000],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-STO-02',
    fitoutId: 'STO-02',
    name: 'Storeroom Steel Rack East',
    floor: 'ground_floor',
    box: [47.800, 49.250, 15.500, 21.700, 1.500, 7.000],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-POR-01',
    fitoutId: 'POR-01',
    name: 'South Hallway 3-Tier Almirah',
    floor: 'ground_floor',
    box: [8.000, 11.000, 0.000, 1.200, 1.500, 4.500],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-GAR-03',
    fitoutId: 'GAR-03',
    name: 'Garage 3-Tier Tool Chest',
    floor: 'ground_floor',
    box: [34.500, 37.000, 3.500, 6.500, 0.000, 3.200],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-GAR-01',
    fitoutId: 'GAR-01',
    name: 'Garage Hatchback Car',
    floor: 'ground_floor',
    box: [40.200, 45.550, 1.100, 13.400, 0.000, 4.500],
    type: 'interior_furniture',
    isStepable: true
  },

  // =========================================================================
  // 6. FIRST FLOOR · MASTER BEDROOM
  // =========================================================================
  {
    id: 'COL-MB-08',
    fitoutId: 'MB-08',
    name: '1F Master Wardrobe',
    floor: 'first_floor',
    box: [3.450, 10.250, 11.750, 13.650, 12.000, 19.000],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-MB-01',
    fitoutId: 'MB-01',
    name: '1F Master King Bed',
    floor: 'first_floor',
    box: [4.150, 9.850, 16.900, 23.250, 12.000, 13.800],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-MB-06',
    fitoutId: 'MB-06',
    name: '1F Master Bedside Nightstand West',
    floor: 'first_floor',
    box: [2.500, 4.000, 21.750, 23.250, 12.000, 13.750],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-MB-07',
    fitoutId: 'MB-07',
    name: '1F Master Bedside Nightstand East',
    floor: 'first_floor',
    box: [10.000, 11.500, 21.750, 23.250, 12.000, 13.750],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-MB-09',
    fitoutId: 'MB-09',
    name: '1F Master Dressing Table',
    floor: 'first_floor',
    box: [0.000, 1.450, 20.100, 23.200, 12.000, 14.500],
    type: 'interior_furniture',
    isStepable: true
  },

  // =========================================================================
  // 7. FIRST FLOOR · KITCHEN (CABINETS, SINKS, FRIDGE)
  // =========================================================================
  {
    id: 'COL-KF-01',
    fitoutId: 'KF-01',
    name: '1F Kitchen Base Cabinet West Leg',
    floor: 'first_floor',
    box: [3.625, 5.500, 4.375, 11.375, 12.000, 14.600],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-KF-03',
    fitoutId: 'KF-03',
    name: '1F Kitchen Base Cabinet South Leg',
    floor: 'first_floor',
    box: [3.625, 11.000, 4.375, 6.500, 12.000, 14.600],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-KF-11',
    fitoutId: 'KF-11',
    name: '1F Refrigerator',
    floor: 'first_floor',
    box: [5.950, 7.650, 9.450, 11.375, 12.000, 17.500],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-KF-08',
    fitoutId: 'KF-08',
    name: '1F Kitchen Wall Cabinet South West',
    floor: 'first_floor',
    box: [3.625, 6.900, 4.375, 5.375, 18.250, 20.500],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-KF-09',
    fitoutId: 'KF-09',
    name: '1F Kitchen Wall Cabinet South East',
    floor: 'first_floor',
    box: [9.750, 11.000, 4.375, 5.375, 18.250, 20.500],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-KF-10',
    fitoutId: 'KF-10',
    name: '1F Kitchen Wall Cabinet West North',
    floor: 'first_floor',
    box: [3.625, 4.625, 10.000, 11.375, 18.250, 20.500],
    type: 'interior_furniture',
    isStepable: false
  },

  // =========================================================================
  // 8. FIRST FLOOR · LOBBY LIVING & DINING (SOFA, TABLES, 6 CHAIRS, TV UNIT)
  // =========================================================================
  {
    id: 'COL-LB-01',
    fitoutId: 'LB-01',
    name: '1F Lobby Sofa',
    floor: 'first_floor',
    box: [16.900, 19.450, 3.600, 9.900, 12.000, 14.800],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-LB-06',
    fitoutId: 'LB-06',
    name: '1F Lobby Coffee Table',
    floor: 'first_floor',
    box: [20.800, 22.800, 5.500, 8.000, 12.000, 13.400],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-LB-07',
    fitoutId: 'LB-07',
    name: '1F TV Console Unit',
    floor: 'first_floor',
    box: [24.750, 26.000, 4.000, 8.000, 12.000, 13.300],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-LB-09',
    fitoutId: 'LB-09',
    name: '1F Dining Table',
    floor: 'first_floor',
    box: [17.650, 22.350, 12.150, 14.850, 12.000, 14.500],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-LB-14',
    fitoutId: 'LB-14',
    name: '1F Dining Chair West End',
    floor: 'first_floor',
    box: [16.100, 17.600, 12.850, 14.150, 12.000, 13.600],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-LB-15',
    fitoutId: 'LB-15',
    name: '1F Dining Chair East End',
    floor: 'first_floor',
    box: [22.400, 23.900, 12.850, 14.150, 12.000, 13.600],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-LB-16',
    fitoutId: 'LB-16',
    name: '1F Dining Chair South Left',
    floor: 'first_floor',
    box: [18.100, 19.400, 10.850, 12.150, 12.000, 13.600],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-LB-17',
    fitoutId: 'LB-17',
    name: '1F Dining Chair South Right',
    floor: 'first_floor',
    box: [20.600, 21.900, 10.850, 12.150, 12.000, 13.600],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-LB-18',
    fitoutId: 'LB-18',
    name: '1F Dining Chair North Left',
    floor: 'first_floor',
    box: [18.100, 19.400, 14.850, 15.900, 12.000, 13.600],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-LB-19',
    fitoutId: 'LB-19',
    name: '1F Dining Chair North Right',
    floor: 'first_floor',
    box: [20.600, 21.900, 14.850, 15.900, 12.000, 13.600],
    type: 'interior_furniture',
    isStepable: true
  },

  // =========================================================================
  // 9. FIRST FLOOR · BATHROOMS & HANDWASH NICHE (TOILETS & SINKS)
  // =========================================================================
  {
    id: 'COL-HW-01',
    fitoutId: 'HW-01',
    name: '1F Handwash Vanity Base & Basin',
    floor: 'first_floor',
    box: [34.250, 36.150, 3.000, 6.750, 12.000, 14.750],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-HW-06',
    fitoutId: 'HW-06',
    name: '1F Washing Machine',
    floor: 'first_floor',
    box: [37.875, 39.875, 0.000, 2.000, 12.000, 15.000],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-NB-01',
    fitoutId: 'NB-01',
    name: '1F West Gallery Basin & Pedestal',
    floor: 'first_floor',
    box: [14.750, 16.500, 21.950, 23.250, 12.000, 14.750],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-B1-01',
    fitoutId: 'B1-01',
    name: '1F Bathroom 1 Toilet',
    floor: 'first_floor',
    box: [21.000, 22.250, 21.000, 23.250, 12.000, 13.400],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-B1-02',
    fitoutId: 'B1-02',
    name: '1F Bathroom 1 Basin & Pedestal',
    floor: 'first_floor',
    box: [18.000, 19.750, 21.950, 23.250, 12.000, 14.750],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-B2-01',
    fitoutId: 'B2-01',
    name: '1F Bathroom 2 Toilet',
    floor: 'first_floor',
    box: [35.400, 36.650, 21.000, 23.250, 12.000, 13.400],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-B2-02',
    fitoutId: 'B2-02',
    name: '1F Bathroom 2 Basin & Pedestal',
    floor: 'first_floor',
    box: [38.000, 39.750, 21.950, 23.250, 12.000, 14.750],
    type: 'interior_furniture',
    isStepable: true
  },

  // =========================================================================
  // 10. FIRST FLOOR · CHILD BEDROOM (WARDROBE, BED, DESK, CHAIR, NIGHTSTANDS)
  // =========================================================================
  {
    id: 'COL-CH-07',
    fitoutId: 'CH-07',
    name: '1F Child Wardrobe',
    floor: 'first_floor',
    box: [44.600, 48.500, 9.375, 11.250, 12.000, 19.000],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-CH-01',
    fitoutId: 'CH-01',
    name: '1F Child Single Bed',
    floor: 'first_floor',
    box: [42.950, 49.250, 13.600, 17.400, 12.000, 13.600],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-CH-05',
    fitoutId: 'CH-05',
    name: '1F Child Bedside Nightstand South',
    floor: 'first_floor',
    box: [47.750, 49.250, 12.000, 13.500, 12.000, 13.600],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-CH-06',
    fitoutId: 'CH-06',
    name: '1F Child Bedside Nightstand North',
    floor: 'first_floor',
    box: [47.750, 49.250, 17.500, 19.000, 12.000, 13.600],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-CH-08',
    fitoutId: 'CH-08',
    name: '1F Child Study Desk',
    floor: 'first_floor',
    box: [40.250, 42.150, 19.100, 22.900, 12.000, 14.500],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-CH-11',
    fitoutId: 'CH-11',
    name: '1F Child Study Chair',
    floor: 'first_floor',
    box: [42.350, 43.650, 20.100, 21.400, 12.000, 13.600],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-CH-13',
    fitoutId: 'CH-13',
    name: '1F Child Bookshelf',
    floor: 'first_floor',
    box: [48.250, 49.250, 20.000, 23.000, 12.000, 18.000],
    type: 'interior_furniture',
    isStepable: false
  },

  // =========================================================================
  // 11. FIRST FLOOR · MANDIR / PRAYER ROOM
  // =========================================================================
  {
    id: 'COL-MD-01',
    fitoutId: 'MD-01',
    name: '1F Mandir Marble Platform',
    floor: 'first_floor',
    box: [42.150, 47.350, 0.000, 2.000, 12.000, 13.800],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-MD-02',
    fitoutId: 'MD-02',
    name: '1F Mandir Wooden Temple Unit',
    floor: 'first_floor',
    box: [42.350, 47.150, 0.000, 1.200, 13.800, 18.200],
    type: 'interior_furniture',
    isStepable: false
  },

  // =========================================================================
  // 12. TERRACE · GYM & YOGA ROOM + WATER TANK + LADDER
  // =========================================================================
  {
    id: 'COL-TER-GYM-BENCH',
    fitoutId: 'TER-GYM-BENCH',
    name: 'Terrace Gym Weight Bench',
    floor: 'first_floor',
    box: [5.500, 7.800, 2.500, 7.000, 22.580, 24.200],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-TER-GYM-TREADMILL',
    fitoutId: 'TER-GYM-TREADMILL',
    name: 'Terrace Gym Treadmill',
    floor: 'first_floor',
    box: [2.000, 4.200, 1.500, 6.800, 22.580, 26.200],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-TER-GYM-DBRACK',
    fitoutId: 'TER-GYM-DBRACK',
    name: 'Terrace Gym Dumbbell Rack',
    floor: 'first_floor',
    box: [12.000, 13.500, 1.500, 6.500, 22.580, 25.500],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-WATER-TANK',
    fitoutId: 'TER-WATER-TANK',
    name: 'Terrace Rooftop Water Tank',
    floor: 'first_floor',
    box: [4.500, 9.000, 8.500, 13.000, 32.600, 37.600],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-TER-GYM-DR-FIX',
    fitoutId: 'TER-GYM-DR-GLZ-FIX',
    name: 'Terrace Gym Fixed Glass Panel & North Jamb',
    floor: 'first_floor',
    box: [13.970, 14.530, 10.000, 12.250, 22.500, 29.350],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-GYM-DR-FRM-R',
    fitoutId: 'TER-GYM-DR-FRM-R',
    name: 'Terrace Gym Door South Jamb',
    floor: 'first_floor',
    box: [13.970, 14.530, 14.300, 14.500, 22.500, 29.500],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-GYM-LADDER',
    fitoutId: 'TER-GYM-LADDER-RAIL-L',
    name: 'Terrace Gym Roof Straight Ladder',
    floor: 'first_floor',
    box: [14.500, 15.200, 17.500, 19.500, 22.500, 35.500],
    type: 'interior_furniture',
    isStepable: true
  },

  // North Terrace Planter Box Colliders
  {
    id: 'COL-TER-POT-TR-1',
    fitoutId: 'TER-POT-TR-1',
    name: 'North Terrace Planter Box 1',
    floor: 'first_floor',
    box: [47.600, 48.600, 2.500, 6.500, 22.500, 23.800],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-TER-POT-TR-2',
    fitoutId: 'TER-POT-TR-2',
    name: 'North Terrace Planter Box 2',
    floor: 'first_floor',
    box: [47.600, 48.600, 7.500, 11.500, 22.500, 23.800],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-TER-POT-TR-3',
    fitoutId: 'TER-POT-TR-3',
    name: 'North Terrace Planter Box 3',
    floor: 'first_floor',
    box: [47.600, 48.600, 12.500, 16.500, 22.500, 23.800],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-TER-POT-TR-4',
    fitoutId: 'TER-POT-TR-4',
    name: 'North Terrace Planter Box 4',
    floor: 'first_floor',
    box: [47.600, 48.600, 17.500, 21.500, 22.500, 23.800],
    type: 'interior_furniture',
    isStepable: false
  },

  // Terrace Glazed Windows, Studio Equipment & Garden Upgrade Colliders
  {
    id: 'COL-TER-GYM-WIN-E-GLZ',
    fitoutId: 'TER-GYM-WIN-E-GLZ',
    name: 'Terrace Gym East Glazed Window',
    floor: 'first_floor',
    box: [3.500, 10.500, -0.450, -0.350, 25.500, 29.500],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-GYM-WIN-W-GLZ',
    fitoutId: 'TER-GYM-WIN-W-GLZ',
    name: 'Terrace Gym West Glazed Window',
    floor: 'first_floor',
    box: [3.500, 10.500, 23.550, 23.650, 25.500, 29.500],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-GYM-BIKE',
    name: 'Terrace Gym Stationary Spin Bike',
    floor: 'first_floor',
    box: [9.120, 10.680, 7.450, 9.150, 22.580, 24.800],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-GYM-WEIGHT-TREE',
    name: 'Terrace Gym Weight Tree Tower',
    floor: 'first_floor',
    box: [9.500, 10.900, 1.500, 2.900, 22.580, 26.000],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-GYM-CONSOLE',
    name: 'Terrace Yoga Wellness Console',
    floor: 'first_floor',
    box: [12.420, 13.880, 16.600, 20.400, 22.580, 26.000],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-GYM-PLANT',
    name: 'Terrace Yoga Corner Palm Planter',
    floor: 'first_floor',
    box: [0.800, 1.900, 21.300, 22.400, 22.580, 25.500],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-POT-URN-1',
    fitoutId: 'TER-POT-URN-1',
    name: 'Terrace North-West Corner Tall Urn',
    floor: 'first_floor',
    box: [46.500, 48.500, 22.000, 23.500, 22.500, 25.700],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-POT-URN-2',
    fitoutId: 'TER-POT-URN-2',
    name: 'Terrace North-East Corner Tall Urn',
    floor: 'first_floor',
    box: [46.500, 48.500, 0.200, 1.800, 22.500, 25.700],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-POT-SQ-1',
    fitoutId: 'TER-POT-SQ-1',
    name: 'Modern Square Stone Planter 1',
    floor: 'first_floor',
    box: [43.500, 45.200, 4.000, 5.700, 22.500, 26.100],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-POT-SQ-2',
    fitoutId: 'TER-POT-SQ-2',
    name: 'Modern Square Stone Planter 2',
    floor: 'first_floor',
    box: [43.500, 45.200, 8.500, 10.200, 22.500, 25.300],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-POT-SQ-3',
    fitoutId: 'TER-POT-SQ-3',
    name: 'Modern Square Stone Planter 3',
    floor: 'first_floor',
    box: [43.500, 45.200, 13.500, 15.200, 22.500, 25.300],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-POT-SQ-4',
    fitoutId: 'TER-POT-SQ-4',
    name: 'Modern Square Stone Planter 4',
    floor: 'first_floor',
    box: [43.500, 45.200, 18.000, 19.700, 22.500, 26.100],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-POT-RD-1',
    fitoutId: 'TER-POT-RD-1',
    name: 'Terracotta Round Pot 1',
    floor: 'first_floor',
    box: [39.500, 41.000, 3.000, 4.500, 22.500, 24.700],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-POT-RD-2',
    fitoutId: 'TER-POT-RD-2',
    name: 'Terracotta Round Pot 2',
    floor: 'first_floor',
    box: [39.500, 41.000, 6.000, 7.500, 22.500, 24.700],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-POT-RD-3',
    fitoutId: 'TER-POT-RD-3',
    name: 'Terracotta Round Pot 3',
    floor: 'first_floor',
    box: [39.500, 41.000, 11.000, 12.500, 22.500, 24.700],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-POT-RD-4',
    fitoutId: 'TER-POT-RD-4',
    name: 'Terracotta Round Pot 4',
    floor: 'first_floor',
    box: [39.500, 41.000, 16.500, 18.000, 22.500, 24.700],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-POT-RD-5',
    fitoutId: 'TER-POT-RD-5',
    name: 'Terracotta Round Pot 5',
    floor: 'first_floor',
    box: [39.500, 41.000, 19.500, 21.000, 22.500, 24.700],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-SOUTH-BED',
    name: 'Terrace South Terracotta Hedge Planter',
    floor: 'first_floor',
    box: [31.200, 45.200, 0.375, 2.025, 22.500, 24.400],
    type: 'interior_furniture',
    isStepable: false
  },
  {
    id: 'COL-TER-PERGOLA-SOFA-N',
    name: 'Terrace Pergola North Lounge Sofa',
    floor: 'first_floor',
    box: [19.900, 24.300, 20.150, 22.050, 22.580, 24.300],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-TER-PERGOLA-SOFA-W',
    name: 'Terrace Pergola West Lounge Sofa',
    floor: 'first_floor',
    box: [19.000, 20.800, 16.000, 19.200, 22.580, 24.300],
    type: 'interior_furniture',
    isStepable: true
  },
  {
    id: 'COL-TER-PERGOLA-TABLE',
    name: 'Terrace Pergola Coffee Table',
    floor: 'first_floor',
    box: [21.150, 23.450, 17.150, 18.650, 22.580, 23.800],
    type: 'interior_furniture',
    isStepable: true
  }
];
