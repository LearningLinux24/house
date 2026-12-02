import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export class SceneManager {
  constructor(containerElement) {
    this.container = containerElement;

    // 1. Scene
    this.scene = new THREE.Scene();

    // 2. Camera: 64° vertical FOV gives natural architectural proportions without corner fisheye distortion
    this.camera = new THREE.PerspectiveCamera(
      64,
      window.innerWidth / window.innerHeight,
      0.15,
      1200
    );

    // 3. Renderer (Native WebGL2 hardware MSAA default for butter-smooth Firefox / Intel iGPU FPS)
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    // Shadow configuration (PCFShadowMap is standard in Three r187+; updated on demand)
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    // PBR Color grading & tone mapping (AgX preserves warm highlight detail without orange washout)
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.container.appendChild(this.renderer.domElement);

    // IBL & Optional Post-Processing state
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremGenerator.compileEquirectangularShader();
    this.outdoorEnvRT = null;
    this.interiorEnvRT = null;

    this.postFXEnabled = false;
    this.composer = null;
    this.bloomPass = null;

    // Window resize binding
    this._onResize = () => this.onWindowResize();
    window.addEventListener('resize', this._onResize);
  }

  /**
   * Generates a cached warm architectural room cubemap once for indoor mirrors,
   * chrome taps, glazed dado tiles, and kitchen granite so indoor surfaces
   * never reflect blue outdoor sky.
   */
  initInteriorEnvironment() {
    if (this.interiorEnvRT) return this.interiorEnvRT.texture;

    const roomScene = new THREE.Scene();
    roomScene.background = new THREE.Color('#d8ccb8');

    // High-contrast interior studio box: warm walls, dark wainscoting lower band,
    // cool skylight catchlight window & bright warm ceiling diffusers so mirrors/chrome shine
    const boxMat = new THREE.MeshBasicMaterial({ color: '#ddd0bc', side: THREE.BackSide });
    const box = new THREE.Mesh(new THREE.BoxGeometry(24, 14, 24), boxMat);
    roomScene.add(box);

    const lowerMat = new THREE.MeshBasicMaterial({ color: '#3b332b', side: THREE.BackSide });
    const lowerBand = new THREE.Mesh(new THREE.BoxGeometry(23.8, 5.0, 23.8), lowerMat);
    lowerBand.position.y = -4.3;
    roomScene.add(lowerBand);

    const floorBounce = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshBasicMaterial({ color: '#a8967c' })
    );
    floorBounce.rotation.x = -Math.PI / 2;
    floorBounce.position.y = -6.9;
    roomScene.add(floorBounce);

    const panelGeo = new THREE.PlaneGeometry(4.2, 4.2);
    const panelMat = new THREE.MeshBasicMaterial({ color: '#fff7e8' });
    panelMat.color.multiplyScalar(4.4);
    [[-5, -5], [5, -5], [-5, 5], [5, 5]].forEach(([px, pz]) => {
      const p = new THREE.Mesh(panelGeo, panelMat);
      p.rotation.x = Math.PI / 2;
      p.position.set(px, 6.85, pz);
      roomScene.add(p);
    });

    // Cool sky-toned window reflection panes for crisp catchlights in vanity mirrors & taps
    const winGeo = new THREE.PlaneGeometry(6, 5);
    const winMat = new THREE.MeshBasicMaterial({ color: '#cbe6ff' });
    winMat.color.multiplyScalar(2.6);
    const win1 = new THREE.Mesh(winGeo, winMat);
    win1.position.set(0, 0.8, -11.8);
    roomScene.add(win1);

    const win2 = new THREE.Mesh(winGeo, winMat);
    win2.rotation.y = -Math.PI / 2;
    win2.position.set(11.8, 0.8, 0);
    roomScene.add(win2);

    this.interiorEnvRT = this.pmremGenerator.fromScene(roomScene, 0.04);

    // Clean up temporary geometry/materials immediately
    box.geometry.dispose();
    boxMat.dispose();
    lowerBand.geometry.dispose();
    lowerMat.dispose();
    floorBounce.geometry.dispose();
    floorBounce.material.dispose();
    panelGeo.dispose();
    panelMat.dispose();
    winGeo.dispose();
    winMat.dispose();

    return this.interiorEnvRT.texture;
  }

  getInteriorEnvMap() {
    return this.interiorEnvRT ? this.interiorEnvRT.texture : this.initInteriorEnvironment();
  }

  /**
   * Bakes outdoor sky + ground bounce into `scene.environment` for exterior glass,
   * steel railings, water, and SUV paint reflections (0 ms/frame runtime cost).
   */
  updateOutdoorEnvironment(skyConfig, groundColorHex = '#6c7c58', intensity = 0.72) {
    if (!skyConfig) return;

    const envScene = new THREE.Scene();

    // Clone sky dome parameters without harsh solar disc artifacting
    if (skyConfig.skyMesh) {
      const skyClone = skyConfig.skyMesh.clone();
      skyClone.material = skyConfig.skyMesh.material.clone();
      if (skyClone.material.uniforms?.showSunDisc) {
        skyClone.material.uniforms.showSunDisc.value = 0.0;
      }
      envScene.add(skyClone);
    } else {
      envScene.background = new THREE.Color(skyConfig.fallbackSky || '#8ec5eb');
    }

    const groundDisc = new THREE.Mesh(
      new THREE.CircleGeometry(900, 24),
      new THREE.MeshBasicMaterial({ color: groundColorHex })
    );
    groundDisc.rotation.x = -Math.PI / 2;
    groundDisc.position.y = -2;
    envScene.add(groundDisc);

    const nextRT = this.pmremGenerator.fromScene(envScene, 0.04);
    if (this.outdoorEnvRT) {
      this.outdoorEnvRT.dispose();
    }
    this.outdoorEnvRT = nextRT;
    this.scene.environment = nextRT.texture;
    this.scene.environmentIntensity = intensity;

    // Clean temporary bake resources
    groundDisc.geometry.dispose();
    groundDisc.material.dispose();
    if (skyConfig.skyMesh) {
      envScene.children.forEach(c => {
        if (c !== groundDisc && c.material) c.material.dispose();
      });
    }
  }

  setExposure(exposure) {
    this.renderer.toneMappingExposure = exposure;
  }

  _ensureComposer() {
    if (this.composer) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const fxDpr = Math.min(window.devicePixelRatio || 1, 1.25);
    // Lightweight HalfFloat target without expensive 4x resolve keeps Firefox iGPU responsive when toggled ON
    const rt = new THREE.WebGLRenderTarget(Math.floor(w * fxDpr), Math.floor(h * fxDpr), {
      type: THREE.HalfFloatType,
      samples: 0
    });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.setPixelRatio(fxDpr);
    this.composer.setSize(w, h);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const halfW = Math.max(1, Math.floor(w * fxDpr * 0.5));
    const halfH = Math.max(1, Math.floor(h * fxDpr * 0.5));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(halfW, halfH),
      0.22,
      0.42,
      0.90
    );
    this.composer.addPass(this.bloomPass);
    // Keep bloom pyramid at 0.5x pixel-scaled resolution (addPass calls full-res setSize internally)
    this.bloomPass.setSize(halfW, halfH);
    this.composer.addPass(new OutputPass());
  }

  requestShadowUpdate() {
    this.renderer.shadowMap.needsUpdate = true;
  }

  setPostFXEnabled(enabled) {
    this.postFXEnabled = !!enabled;
    if (this.postFXEnabled) {
      this._ensureComposer();
    }
    return this.postFXEnabled;
  }

  togglePostFX() {
    return this.setPostFXEnabled(!this.postFXEnabled);
  }

  /**
   * Pre-compiles shader programs at startup behind the loading overlay to prevent
   * Firefox WebGL compilation hitches when turning corners into new rooms.
   */
  warmupShaders() {
    try {
      this.renderer.compile(this.scene, this.camera);
      this.renderer.shadowMap.needsUpdate = true;
    } catch {
      // Safe fallback if a shader variant defers compile until first draw
    }
  }

  onWindowResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w <= 0 || h <= 0) return;

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    const targetPR = Math.min(window.devicePixelRatio || 1, 1.5);
    if (this.renderer.getPixelRatio() !== targetPR) {
      this.renderer.setPixelRatio(targetPR);
    }
    this.renderer.setSize(w, h);

    if (this.composer) {
      const fxDpr = Math.min(window.devicePixelRatio || 1, 1.25);
      this.composer._pixelRatio = fxDpr;
      this.composer.setSize(w, h);
      if (this.bloomPass) {
        this.bloomPass.setSize(
          Math.max(1, Math.floor(w * fxDpr * 0.5)),
          Math.max(1, Math.floor(h * fxDpr * 0.5))
        );
      }
    }
  }

  render() {
    if (this.postFXEnabled && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
