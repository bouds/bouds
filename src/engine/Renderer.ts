import * as THREE from 'three';

export class GameRenderer {
  public renderer: THREE.WebGLRenderer;
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;

  // Dedicated depth-cleared viewmodel layer so FPS weapons never clip into walls
  public viewmodelScene: THREE.Scene;
  public viewmodelCamera: THREE.PerspectiveCamera;

  private shockAmount = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = false;

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      console.warn('[GameRenderer] WebGL context lost — awaiting restore');
    });

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      72,
      window.innerWidth / window.innerHeight,
      0.15,
      320
    );

    this.viewmodelScene = new THREE.Scene();
    this.viewmodelCamera = new THREE.PerspectiveCamera(
      58,
      window.innerWidth / window.innerHeight,
      0.015,
      4.5
    );
    this.viewmodelScene.add(this.viewmodelCamera);

    window.addEventListener('resize', this.onResize);
  }

  public addShock(intensity: number): void {
    this.shockAmount = Math.min(1.0, this.shockAmount + intensity);
  }

  private onResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.viewmodelCamera.aspect = w / h;
    this.viewmodelCamera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public render(dt: number, _elapsedTime: number, adsFactor = 0): void {
    this.shockAmount = Math.max(0, this.shockAmount - dt * 2.4);
    this.renderer.toneMappingExposure = 1.12 + this.shockAmount * 0.14 - adsFactor * 0.03;

    this.renderer.clear(true, true, false);
    this.renderer.render(this.scene, this.camera);

    if (this.viewmodelScene.visible) {
      this.renderer.clearDepth();
      this.renderer.render(this.viewmodelScene, this.viewmodelCamera);
    }
  }
}
