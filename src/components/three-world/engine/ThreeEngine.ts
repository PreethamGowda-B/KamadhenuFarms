import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
import { AssetLoader } from './AssetLoader';
import { SoundEffects } from './SoundEffects';
import { InteractionSystem, InteractableObject } from './InteractionSystem';
import { WorldEnvironment } from './WorldEnvironment';
import { BeekeepingZone } from './BeekeepingZone';
import { ExtractionZone } from './ExtractionZone';
import { PackagingZone } from './PackagingZone';
import { ProductShowroomZone } from './ProductShowroomZone';
import { CharacterController, WorldCollider } from './CharacterController';
import { CinematicDirector, CinematicChapter } from './CinematicDirector';

export interface EngineConfig {
  canvas: HTMLCanvasElement;
  onHoverPrompt: (target: InteractableObject | null) => void;
  onSelectProduct: (productId: 'p1' | 'p2' | 'p3' | 'p4') => void;
  onCinematicChapter: (chapter: CinematicChapter, progress: number) => void;
  onCinematicComplete: () => void;
}

export type EngineMode = 'interactive' | 'cinematic';

export class ThreeEngine {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock: THREE.Clock;

  // Subsystems
  public sound: SoundEffects;
  public interaction: InteractionSystem;
  public environment: WorldEnvironment;
  public beekeepingZone: BeekeepingZone;
  public extractionZone: ExtractionZone;
  public packagingZone: PackagingZone;
  public showroomZone: ProductShowroomZone;
  public character: CharacterController;
  public cinematic: CinematicDirector;

  private mode: EngineMode = 'interactive';
  private animationFrameId: number | null = null;
  private isDisposed: boolean = false;
  private handleResizeBound: () => void;

  constructor(config: EngineConfig) {
    this.canvas = config.canvas;
    this.clock = new THREE.Clock();

    // 1. Renderer Setup
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: typeof window !== 'undefined' ? window.devicePixelRatio <= 1.5 : true,
      powerPreference: 'high-performance'
    });
    const width = this.canvas.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280);
    const height = this.canvas.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 720);
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 1, 2.0));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // 2. Scene & Camera
    this.scene = new THREE.Scene();
    const aspect = width / height;
    this.camera = new THREE.PerspectiveCamera(55, aspect, 0.1, 450);

    // Physical Image-Based Environment Lighting (Poly Haven CC0)
    AssetLoader.loadHDRI('/textures/farm_sky_1k.hdr', this.renderer, (envMap) => {
      if (this.isDisposed) return;
      this.scene.environment = envMap;
      this.scene.background = envMap;
    });

    // 3. Audio & Sound
    this.sound = new SoundEffects();

    // 4. Interaction System
    this.interaction = new InteractionSystem(this.scene, this.camera, this.sound);
    this.interaction.onPromptChange = config.onHoverPrompt;
    this.interaction.onProductInspect = config.onSelectProduct;

    // 5. Environment & Natural Elements
    this.environment = new WorldEnvironment();
    this.scene.add(this.environment.group);

    // 6. Progressive Farm Zones
    this.beekeepingZone = new BeekeepingZone(this.interaction, this.sound);
    this.scene.add(this.beekeepingZone.group);

    this.extractionZone = new ExtractionZone(this.interaction, this.sound);
    this.scene.add(this.extractionZone.group);

    this.packagingZone = new PackagingZone(this.interaction, this.sound);
    this.scene.add(this.packagingZone.group);

    this.showroomZone = new ProductShowroomZone(
      this.interaction,
      this.sound,
      config.onSelectProduct
    );
    this.scene.add(this.showroomZone.group);

    // 7. Aggregate Colliders across all zones
    const allColliders: WorldCollider[] = [
      ...this.environment.colliders,
      ...this.beekeepingZone.colliders,
      ...this.extractionZone.colliders,
      ...this.packagingZone.colliders,
      ...this.showroomZone.colliders
    ];

    // 8. Character & Camera Locomotion
    this.character = new CharacterController(this.camera, this.sound);
    this.character.colliders = allColliders;
    this.scene.add(this.character.mesh);

    // 9. Cinematic Walkthrough Director
    this.cinematic = new CinematicDirector(
      this.camera,
      config.onCinematicChapter,
      config.onCinematicComplete
    );

    // Handle Window Resize
    this.handleResizeBound = this.handleResize.bind(this);
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.handleResizeBound);
    }

    // Start Rendering Loop
    this.startLoop();
  }

  private handleResize() {
    if (this.isDisposed || !this.renderer) return;
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private startLoop() {
    const animate = () => {
      if (this.isDisposed) return;
      this.animationFrameId = requestAnimationFrame(animate);

      const delta = Math.min(this.clock.getDelta(), 0.1);

      // Mode-specific updates
      if (this.mode === 'interactive') {
        this.character.update(delta);
        this.interaction.update(this.character.position, this.character.isFirstPerson);
      } else if (this.mode === 'cinematic') {
        this.cinematic.update(delta);
      }

      // Zone updates
      this.beekeepingZone.update(delta, this.camera.position);
      this.extractionZone.update(delta);
      this.packagingZone.update(delta);
      this.showroomZone.update(delta);

      this.renderer.render(this.scene, this.camera);
    };

    this.animationFrameId = requestAnimationFrame(animate);
  }

  public setMode(mode: EngineMode) {
    this.mode = mode;
    if (mode === 'cinematic') {
      this.cinematic.start();
    } else {
      this.cinematic.stop();
      this.character.update(0);
    }
  }

  public getMode(): EngineMode {
    return this.mode;
  }

  public setQuality(level: 'high' | 'medium' | 'low') {
    if (level === 'low') {
      this.renderer.shadowMap.enabled = false;
      this.renderer.setPixelRatio(1.0);
    } else if (level === 'medium') {
      this.renderer.shadowMap.enabled = true;
      this.renderer.setPixelRatio(1.25);
    } else {
      this.renderer.shadowMap.enabled = true;
      this.renderer.setPixelRatio(Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 1, 2.0));
    }
  }

  /**
   * Complete memory lifecycle disposal:
   * Frees geometries, materials, textures, audio contexts, and DOM listeners
   */
  public dispose() {
    this.isDisposed = true;

    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleResizeBound);
    }

    // Dispose Controllers
    this.character.dispose();
    this.interaction.dispose();
    this.sound.dispose();
    TextureGenerator.dispose();
    AssetLoader.dispose();

    // Deep scene graph resource disposal
    this.scene.traverse((object: THREE.Object3D) => {
      if ((object as THREE.Mesh).isMesh) {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();

        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((mat) => {
            this.disposeMaterial(mat);
          });
        } else if (mesh.material) {
          this.disposeMaterial(mesh.material);
        }
      }
    });

    this.renderer.dispose();
    this.renderer.forceContextLoss();

    const gl = this.canvas.getContext('webgl2') || this.canvas.getContext('webgl');
    if (gl) {
      const loseContext = gl.getExtension('WEBGL_lose_context');
      if (loseContext) loseContext.loseContext();
    }
  }

  private disposeMaterial(material: THREE.Material) {
    material.dispose();
    for (const key of Object.keys(material)) {
      const val = (material as any)[key];
      if (val && val.isTexture) {
        val.dispose();
      }
    }
  }
}
