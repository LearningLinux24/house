# Indian Residential House 3D & Banaras (*Pakka Mahal*) Simulation

A modular, interactive **Three.js (`r187+`) + Vite 6** 1:1 architectural walkthrough and neighborhood simulation (`WORLD_SCALE = 1.35`), combining a complete three-level East-facing residence (Ground Floor, First Floor, Open Terrace, Gym & Yoga Studio, and Water Tank Deck) with a continuous stone-gali **Banaras (*Pakka Mahal*)** urban exterior and stepped East Ganga Ghats.

---

## 🎮 Controls & Keyboard Shortcuts

### First-Person Exploration Mode

| Key / Action | Action Description |
| :--- | :--- |
| <kbd>W</kbd> / <kbd>↑</kbd> | Move Forward (also climbs up rungs when facing the roof ladder, or descends into top ladder gap) |
| <kbd>S</kbd> / <kbd>↓</kbd> | Move Backward |
| <kbd>A</kbd> / <kbd>←</kbd> | Strafe Left |
| <kbd>D</kbd> / <kbd>→</kbd> | Strafe Right |
| <kbd>Shift</kbd> (Hold) | Sprint |
| <kbd>Space</kbd> | Jump (`15.0 * WORLD_SCALE` impulse, ~`2.45 ft` apex: clears the `1.5 ft` low gym tank roof wall while blocked by `3.0–3.5 ft` terrace parapets & balcony railings) |
| <kbd>E</kbd> / **Click** | **Interact** (Doors, Gates, Garage Shutter, Sinks, Showers, Beds, Seating, Toilets, Curtains, Storage, TVs, Ladder, SUV) |
| **Mouse Move** | Look Around (Yaw & Pitch) |
| **Left Click** | Lock pointer & explore (or interact when cursor unlocked in Dollhouse) |
| <kbd>Esc</kbd> | Close Keybinds screen / release pointer lock |

### View, Atmosphere & Layer Hotkeys

> Note: Press <kbd>?</kbd> or <kbd>/</kbd> anytime on desktop to open `#keybinds-modal`. While driving, <kbd>C</kbd>/<kbd>5</kbd>/<kbd>P</kbd>, <kbd>L</kbd>, and <kbd>H</kbd> switch to vehicle camera, headlights, and horn respectively.

| Shortcut | Function | Description |
| :--- | :--- | :--- |
| <kbd>V</kbd> | **Toggle Camera View** | Switch between **First-Person Walk** and **Dollhouse Orbit View** (auto-hides surrounding exterior in Dollhouse and restores it on return to Walk) |
| <kbd>5</kbd> or <kbd>P</kbd> | **Cycle POV Perspective** | Cycle between **First-Person**, **Third-Person (Back)**, and **Third-Person (Front)** avatar views |
| <kbd>1</kbd> | **Isolate Ground Floor** | Isolate Ground Floor & intermediate slab cut in Dollhouse overview |
| <kbd>2</kbd> | **Isolate First Floor** | Isolate First Floor & terrace cut in Dollhouse overview |
| <kbd>3</kbd> or <kbd>0</kbd> | **Show Both Floors** | Display the complete multi-storey building in Dollhouse overview |
| <kbd>C</kbd> | **Toggle Roof Layer** | Show/hide roof slab and terrace parapets |
| <kbd>X</kbd> | **Toggle Exterior** | Show/hide the surrounding **Banaras (*Pakka Mahal*)** neighborhood & exterior colliders (revealing the isolated hero plinth) |
| <kbd>F</kbd> | **Toggle Furniture** | Show/hide interior fitout (furniture, appliances, fixtures, doors, fans) |
| <kbd>L</kbd> | **Toggle Room Labels** | Show/hide 3D floating room badges (OFF by default; lazily generated on first toggle) |
| <kbd>H</kbd> | **Toggle Interaction Prompts** | Show/hide the HUD `[E]` interaction prompt without hiding room labels |
| <kbd>T</kbd> | **Cycle Time of Day** | Cycle atmosphere lighting presets: **Golden Morning** -> **Crisp Daylight** -> **Evening Warm Showcase** |
| <kbd>B</kbd> | **Toggle Cinema Glow** | Toggle `UnrealBloomPass` post-processing (`OFF` by default so desktop/iGPU runs native WebGL2 MSAA) |
| <kbd>R</kbd> | **Reset Spawn** | Teleport back to Entrance Gate Landing (`G1`) |
| <kbd>?</kbd> / <kbd>/</kbd> | **Keyboard Help** | Toggle the keyboard shortcuts modal |

### Dollhouse / Orbit Camera Controls

| Mouse Action | Effect |
| :--- | :--- |
| **Left Click + Drag** | Orbit / rotate camera around the house |
| **Left Click on Interactive Object** | Single depth-sorted raycast click to open/close doors, gates, `G2` garage shutter, curtains, storage, sinks/showers, TVs, toilet lids, or enter/exit the SUV |
| **Right Click + Drag** | Pan camera |
| **Scroll Wheel** | Zoom in / out |

### 🚗 Vehicle Driving Controls (Indian RHD Luxury SUV)

| Shortcut | Action | Description |
| :--- | :--- | :--- |
| <kbd>E</kbd> | **Enter / Exit Car** | Approach the right-hand driver door (`[E] Enter Car`) or click in Dollhouse; press <kbd>E</kbd> while inside to park and step out beside the driver's door |
| <kbd>W</kbd> / <kbd>↑</kbd> | **Accelerate Forward** | Forward acceleration with 4-wheel spin and speed-modulated RPM audio |
| <kbd>S</kbd> / <kbd>↓</kbd> | **Brake / Reverse** | Decelerate / reverse |
| <kbd>A</kbd> / <kbd>D</kbd> or <kbd>←</kbd> / <kbd>→</kbd> | **Steer** | Smooth front-wheel & cockpit steering wheel articulation with self-centering return |
| <kbd>Space</kbd> | **Handbrake** | Immediate braking |
| <kbd>C</kbd>, <kbd>5</kbd>, or <kbd>P</kbd> | **Toggle Camera POV** | Switch between **Cockpit Driver View** (right-hand seat, open pillar cabin, mouse freelook) and **Third-Person Chase Cam** |
| <kbd>L</kbd> | **Toggle Headlights** | Toggle dual projector LED headlights & `SpotLight` beams |
| <kbd>H</kbd> | **Honk Horn** | Play synthesized dual-tone horn |
| <kbd>G</kbd> | **Garage Shutter Remote** | Open/close the motorized sectional overhead garage door `G2` remotely |

### 📱 Context-Adaptive Mobile Touch UI (`TouchControls`)

Touch hardware (`(pointer: coarse)` + touch capability) activates a landscape-enforced game HUD (`TouchControls.js`) that hides the desktop keybinds modal/reticle prompt and adapts controls across five gameplay modes:

* **Walk Mode**: Floating/docked left analog thumbstick (`RUN` sprint toggle), right-screen swipe-to-look, `JUMP` and `POV` buttons, plus a floating contextual interact card (`Tap to Interact`) with subsystem-specific icons when targeting an object.
* **Drive Mode**: Dual slide-capable steering paddles with steering fill indicator, `GAS` & `REV` pedals, `P` handbrake, digital speedometer & `P`/`D`/`R` gear badge, plus quick pills for horn, headlights, garage shutter remote, camera (`HOOD`/`CHASE`), and `EXIT`.
* **Dollhouse Mode**: Full-screen 1-finger orbit & 2-finger pinch-zoom/pan, direct tap raycasting onto doors/car/TV, and a bottom dock (`All` / `GF` / `1F`, `Roof`, `Fitout`, `Labels`, `Walk`).
* **Seated / Sleeping Mode**: Free swipe look with `Stand Up` / `Wake Up` button, plus a dedicated `Flush` button when seated on a toilet.
* **Ladder Mode**: Holdable `UP` and `DOWN` climb pads plus an `AUTO` direction toggle when on the Gym water-tank ladder.
* **Top Bar & Explorer Drawer (`Menu`)**: Instant buttons for `Dollhouse`/`Walk`, `Morning`/`Noon`/`Sunset` lighting cycle, `Map` minimap toggle, and a slide-over drawer with scene toggles (**Roof**, **Exterior**, **Furniture**, **Labels**, **Glow**, **Garage Door**, **Reset to Gate**) and quick teleports across every GF, 1F, and Terrace zone.

---

## 🏛️ Key Architecture & Features

### 1. Three-Level East-Facing Residence (CAD 1:1 Layout)
* **Ground Floor (`1.50 ft` plinth, `ST-EXT-S1..S3` granite entrance stairs, sloped garage drive)**: Main pedestrian boundary gate `G1`, West Garden, Entrance Porch, Bedroom, Kitchen, Central Dining/Living Lobby, North & South Washrooms, Storeroom, Staircase Bay, and `15' × 15'` Garage.
* **First Floor (`12.00 ft`)**: Master Bedroom, Kitchen, South & East Balconies (`3.5 ft` railings), Lobby & Dining, West Gallery with walkable stainless-steel central shaft floor/ceiling gratings (`GR-CL-*`), Bathrooms 1 & 2, Child Bedroom, and Vastu-aligned East-facing Mandir with animated glowing *diya* flames.
* **Open Terrace, Gym/Yoga Studio & Water Tank Roof (`22.50 ft` -> `32.00 ft`)**:
  * Terracotta-tiled terrace with wooden pergola lounge seating and `TER-POT-*` ceramic/stone garden planters.
  * Enclosed **Terrace Gym & Yoga Studio (`F15`)** featuring an interactive sliding glass patio door (`TER-GYM-DR-GLZ-SLD`), twin indoor/outdoor AC units, ventilator fans, treadmill, weight bench, dumbbell rack, wall mirror, and yoga mats on a teak deck.
  * **Water-Tank Roof (`32.00 ft`)**: Climbable vertical ladder (`TER-GYM-LADDER-*`) with `[E]` prompt, walk-onto-rungs entry, `[E]` or walk-into-gap auto-descent, and low `1.5 ft` perimeter roof parapet walls (`TER-GYM-PAR-*`) clearable with a normal jump while `3.25 ft` main terrace parapets (`TER-PAR-*`) keep the player safely inside the terrace.

### 2. Banaras (*Pakka Mahal*) Exterior & East Ganga Ghats (`BanarasNeighborhood.js`)
* **Zero Concrete/Asphalt Roads — Continuous Flagstone *Galis***: All exterior lanes use continuous `galiFlagstone` stone paving (`M-BNR-PAVER`) and stone courtyard/apron geometry with varied widths—tight `11.5–13.5 ft` single-car drivable Mohalla *galis* alongside `5.5–8 ft` pedestrian-only alleys guarded by carved Chunar sandstone bollards (`BNR-BOLLARD-*`).
* **Batched Heritage Fabric & Landmarks**:
  * Irregular multi-story sandstone and lime-washed *havelis* merged into material/shadow chunks (`west`, `rear`, `east`, `acrossW`, `acrossE`, `enclosureWS`, `enclosureNE`), cantilevered upper floors, bridged overhead *chhatta* rooms, and an arched Chunar stone *Mohalla Phatak*.
  * Instanced facade details (`InstancedMesh` pools for brackets, *jharokhas*, upper shutters, lit evening windows, curved cast-iron lanterns, and rooftop water tanks) plus a single batched `THREE.LineSegments` mesh for sagging overhead cables (excluding Hero Plot airspace).
  * Corner **Shivalaya Mandir** (`X = +15s, Z = +25s`) with *Nagara Shikhara*, golden *kalash*, saffron flag, *Nandi*, and hanging brass bell; **Sacred Peepal Chabutra** in `G1` Chowk; sindoor corner wall shrines; *Chai*, *Paan*, *Silk*, and *Phool* stalls; streetlife cows, auto-rickshaws, fruit *thelas*, and bicycles (with non-essential micro-props trimmed automatically on touch devices).
* **4-Side Enclosed Horizon & Ganga Riverfront**:
  * Unbroken multi-story perimeter *havelis* enclosing West, Rear, and North horizons (without invisible perimeter blockers in front of open neighborhood cross-alleys, so movement stops naturally against real visible building walls).
  * Stepped East Chunar sandstone **Ganga Ghats** descending (`0.0 -> -1.4 -> -2.8 * s`) flanked by visible sandstone wing bastion walls (`BNR-GHAT-WALL-S` / `BNR-GHAT-WALL-N`), octagonal Chhatri pavilions, reed umbrellas, moored wooden *Bajra*/*Dinghi* boats, deep blue-teal **River Ganga (`M-BNR-GANGA`)**, opposite sandy *Reti* bank, and `BNR-RIVER-WATER-BARRIER` keeping pedestrians safely at the water's edge.
* **Isolation & Toggle Support (`[X]` / Dollhouse)**: Toggling exterior OFF (`X` or Mobile Drawer) or entering Dollhouse view hides `Banaras_Surrounding_Exterior`, disables all `isExterior` colliders + ghat step offsets, and reveals `Hero_Isolation_Ground` cleanly beneath the residence.

### 3. Interactive Subsystems & Physics
* **Doors, Perimeter Gate & Overhead Garage Door (`DoorManager`)**:
  * 15 swinging doors (`D1`–`D7`, `DF1`–`DF8`), dual-leaf steel perimeter gate `G1`, sliding glass gym patio door `TER-GYM-DR-GLZ-SLD`, and animated **5-panel sectional overhead garage door `G2`** tracking along vertical & ceiling guide rails with torsion drum rotation, dynamic colliders, and Web Audio latch/motor sound.
* **8 Sinks & 4 Rain Showers (`SinkManager`)**: Dual-basin kitchen sinks (`KIT-05`, `KF-05`), hollow ceramic vanity/pedestal washbasins with overflow/strainer trim, and 4 overhead bathroom rain showers with mixer levers, animated water streams/ripples, and Web Audio water synthesis.
* **Beds, Seating & Toilets (`FurnitureManager`)**: 3 sleeping beds, 2 sofas, dining & study chairs (`standPoint` collision-safe dismount), and 4 articulated-lid toilets with animated swirling water & flush audio; actively disables an occupied item's collider during sitting/sleeping.
* **55" Smart TVs (`TVManager`)**:
  * Dedicated video folders: `public/videos/gf-tv/` (`LOB-08`) and `public/videos/1f-tv/` (`LB-08`).
  * Automatically serves latest `.mp4` via `/api/tv-videos` in Vite dev/preview or static `public/videos/manifest.json` (generated by `vite.config.js`) in production builds, falling back cleanly to a `"Nothing to play"` canvas texture when empty.
  * Deferred `<video>` creation (only attached on power-on so idle load stays light) and directional 3D `PositionalAudio` with 12% inter-floor acoustic muffling across concrete slabs.
* **Curtains & Multi-Tier Storage (`CurtainManager`, `StorageManager`)**: Gathered window drapes across primary rooms; interactive wardrobes (`WARDROBE-*`), South Hallway 3-tier almirah (`POR-01`), kitchen wall & base cupboards, 3-tier kitchen/garage tool drawer chests (`GAR-03`), and bedside nightstand drawers.
* **Drivable Luxury RHD SUV (`VehicleManager`)**: Open-pillar 4x4 shell, RHD steering & seats, round halo LED headlights, bicycle turning physics, 4-corner SAT OBB collision against hero structures, neighborhood *havelis*, and bollards, plus procedural engine/horn audio.
* **Collision & Physics (`CollisionSystem`, `Player`)**: Multi-floor elevation disambiguation (GF/1F/Terrace/Gym Roof/stepped Ghats), `96` interior obstacle colliders, substepped anti-tunneling horizontal slide resolution, stepable beds/tables/sofas/counters, stair/balcony rail colliders, and ledge-drop gravity checks.

### 4. Rendering & Performance Architecture
* **PBR Material & Procedural Texture Pipeline (`TextureGenerator`, `Materials`, `palette.js`)**: Cached `512×512` procedural triplets (`albedo`, `roughnessMap`, `bumpMap`) covering vitrified tiles, anti-skid tiles, dado ceramics, terracotta terrace tiles, Makrana marble, Kota stone, black granite, Chunar sandstone, limewash plaster, gali flagstones, timber *jaali*, wood grains, fabrics, grass, and brushed steel.
* **Render & Shader Optimizations (`SceneManager`, `FitoutBuilder`, `GeometryBatcher`, `Lighting`)**:
  * Indexed geometry merging per material and shadow flag via `mergeGroupByMaterial`.
  * `Environment` sky dome with cached outdoor & interior studio PMREM IBL (`THREE.AgXToneMapping`).
  * Fixed **6-light active interior `PointLight` pool** (kept permanently active without visibility toggling to prevent WebGL shader recompilation spikes).
  * On-demand sun shadow map updates (`shadowMap.autoUpdate = false`, dirtied only on preset changes, floor filters, teleports, and interactive doors/curtains/lights) + `1536×1536` focused shadow frustum.
  * Startup `renderer.compile()` shader warmup behind `#loading-screen` and lazy sprite generation in `RoomLabelsManager`.

---

## 📁 Project Structure

```text
house/
├── index.html                   # App shell, HUD, keybinds modal (#keybinds-modal), loading & start screens
├── package.json                 # Three.js ^0.187.0 & Vite ^6.4.1 dependencies and scripts
├── vite.config.js               # Vite config + tv-videos-api plugin & public/videos/manifest.json generator
├── run.sh                       # Quick dev server launcher (npm run dev)
├── styles/
│   └── main.css                 # Glassmorphic desktop HUD, keybinds modal & mobile game UI stylesheets
├── public/
│   ├── images/                  # Static image assets
│   └── videos/                  # GF (gf-tv/) & 1F (1f-tv/) MP4 folders + generated manifest.json
└── src/
    ├── main.js                  # Application bootstrap
    ├── config/
    │   ├── constants.js         # WORLD_SCALE (1.35), plot bounds, PLAYER_CONFIG physics & coordinate mappers
    │   └── palette.js           # PBR material definitions & Banaras exterior palette entries
    ├── controls/
    │   └── TouchControls.js     # Context-adaptive 5-mode mobile game UI & Explorer drawer
    ├── core/
    │   ├── Engine.js            # Main loop, prompt arbiter, subsystem orchestration & exterior/UI sync
    │   ├── SceneManager.js      # WebGL2 renderer, AgX tone mapping, cached IBL, EffectComposer & shader warmup
    │   └── Lighting.js          # Three lighting presets (Golden Morning, Crisp Daylight, Evening Warm Showcase)
    ├── camera/
    │   └── CameraController.js  # PointerLock First/Third-Person POV + Dollhouse OrbitControls + camera boom clamp
    ├── data/
    │   ├── groundFloorData.js   # GF CAD solids, D7 entrance stairs, garage bay, stair rails & teleports
    │   ├── groundFloorFitout.js # GF furniture, doors, windows, kitchen fitout, fans & lights
    │   ├── firstFloorData.js    # 1F + Terrace + Gym/Yoga Studio + Tank Roof solids, zones & teleports
    │   ├── firstFloorFitout.js  # 1F + Terrace pergola, garden planters, gym gear, ladder, tanks & shaft grills
    │   ├── interiorColliders.js # 96 scaled interior obstacle colliders (including stepable items)
    │   └── index.js             # Scales CAD datasets by WORLD_SCALE and merges floor colliders
    ├── player/
    │   ├── Player.js            # Movement kinematics, ladder state machine, jump/gravity & surface snapping
    │   ├── PlayerAvatar.js      # Articulated 3D character mesh for 3rd-person, seated & sleeping views
    │   ├── CollisionSystem.js   # Multi-tier floor/ghat elevation sampling & circle/OBB wall collision
    │   └── InputManager.js      # Debounced keyboard bindings, movement keys & touch analog vector state
    ├── ui/
    │   └── UIManager.js         # Live HUD card, cached 2D floor plan minimap, compass heading, modals & toasts
    └── world/
        ├── Environment.js           # Sky dome, FogExp2, hero threshold aprons & toggleable exterior container
        ├── BanarasNeighborhood.js   # Stone galis, heritage havelis, landmarks, props, 4-side enclosure & Ganga Ghats
        ├── GeometryBatcher.js       # Material/shadow-grouped BufferGeometry merging helper
        ├── TextureGenerator.js      # Deterministic 512x512 procedural PBR texture triplet factory
        ├── Materials.js             # Material registry wiring TextureGenerator & interior IBL
        ├── HouseBuilder.js          # CAD architectural wall, slab, stair, balcony & parapet mesh builder
        ├── FitoutBuilder.js         # Fitout builder, fan rotation & fixed 6-light interior pool
        ├── DoorManager.js           # Swinging doors, G1 dual gate, Gym sliding door & sectional overhead G2
        ├── SinkManager.js           # 8 sinks/washbasins & 4 rain showers with water animations & audio
        ├── FurnitureManager.js      # Interactive beds, sofas, chairs & lidded flushing toilets
        ├── CurtainManager.js        # Animated gathered window drapes & slide audio
        ├── StorageManager.js        # Interactive wardrobes, almirahs, kitchen cupboards & 3-tier drawer chests
        ├── TVManager.js             # Smart TVs with lazy video playback, standby fallback & 3D positional audio
        ├── VehicleManager.js        # Drivable Luxury RHD SUV with 4-corner SAT collision & audio
        └── RoomLabels.js            # Lazy-built 3D billboard canvas sprites for room labels
```

---

## 🚀 Running the Project

* **Development Server** (`http://localhost:3000`):
  ```bash
  npm run dev
  # or
  ./run.sh
  ```

* **Production Build & Preview**:
  ```bash
  npm run build
  npm run preview
  ```
