import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
import { AssetLoader } from './AssetLoader';
import { SoundEffects } from './SoundEffects';
import { InteractionSystem, InteractableObject } from './InteractionSystem';
import { WorldEnvironment, FarmZoneId } from './WorldEnvironment';
import { BeekeepingZone } from './BeekeepingZone';
import { ExtractionZone } from './ExtractionZone';
import { PackagingZone } from './PackagingZone';
import { ProductShowroomZone } from './ProductShowroomZone';
import { StaffNPCSystem } from './StaffNPCSystem';
import { CharacterController, WorldCollider } from './CharacterController';
import { CinematicDirector, CinematicChapter } from './CinematicDirector';

export interface EngineConfig {
  canvas: HTMLCanvasElement;
  onHoverPrompt: (target: InteractableObject | null) => void;
  onSelectProduct: (productId: 'p1' | 'p2' | 'p3' | 'p4') => void;
  onZoneChange?: (zone: FarmZoneId) => void;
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

  public sound: SoundEffects;
  public interaction: InteractionSystem;
  public environment: WorldEnvironment;
  public beekeepingZone: BeekeepingZone;
  public extractionZone: ExtractionZone;
  public packagingZone: PackagingZone;
  public showroomZone: ProductShowroomZone;
  public staffNPCs: StaffNPCSystem;
  public character: CharacterController;
  public cinematic: CinematicDirector;

  private mode: EngineMode = 'interactive';
  private animationFrameId: number | null = null;
  private isDisposed = false;
  private activeZone: FarmZoneId = 'entrance';
  private onZoneChangeCallback?: (zone: FarmZoneId) => void;

  private handleResizeBound: () => void;
  private resizeObserver: ResizeObserver | null = null;
  private handlePointerDownBound: (e: PointerEvent) => void;
  private handlePointerUpBound: (e: PointerEvent) => void;
  private pointerDownPos = { x: 0, y: 0 };

  constructor(config: EngineConfig) {
    this.canvas = config.canvas;
    this.clock = new THREE.Clock();
    this.onZoneChangeCallback = config.onZoneChange;

    const isMobileViewport = typeof window !== 'undefined' ? window.innerWidth < 768 : false;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio : 1;
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !isMobileViewport && dpr <= 1.25,
      powerPreference: 'high-performance'
    });
    const width = this.canvas.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280);
    const height = this.canvas.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 720);
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(dpr, isMobileViewport ? 1.15 : 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xe4cb9f, 0.0048);

    const aspect = width / height;
    this.camera = new THREE.PerspectiveCamera(54, aspect, 0.1, 450);

    AssetLoader.loadHDRI('/textures/grasslands_sunset_2k.hdr', this.renderer, (envMap, bgMap) => {
      if (this.isDisposed) return;
      this.scene.environment = envMap;
      this.scene.environmentIntensity = 0.85;
      this.scene.background = bgMap;
      this.scene.backgroundBlurriness = 0.04;
    });

    this.sound = new SoundEffects();

    this.interaction = new InteractionSystem(this.scene, this.camera, this.sound);
    this.interaction.onPromptChange = config.onHoverPrompt;
    this.interaction.onProductInspect = config.onSelectProduct;

    this.environment = new WorldEnvironment(this.interaction, (zone) => this.navigateToZone(zone));
    this.scene.add(this.environment.group);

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

    this.staffNPCs = new StaffNPCSystem(this.interaction, this.sound, {
      onWelcomeHost: () => this.navigateToZone('apiary'),
      onExtractionGuide: () => this.extractionZone.spinExtractor(),
      onPackagingAssistant: () => this.packagingZone.triggerHoneyFill(),
      onShowroomAssistant: () => config.onSelectProduct('p1')
    });
    this.scene.add(this.staffNPCs.group);

    const allColliders: WorldCollider[] = [
      ...this.environment.colliders,
      ...this.beekeepingZone.colliders,
      ...this.extractionZone.colliders,
      ...this.packagingZone.colliders,
      ...this.showroomZone.colliders,
      ...this.staffNPCs.colliders
    ];

    this.character = new CharacterController(this.camera, this.sound);
    this.character.colliders = allColliders;
    this.scene.add(this.character.mesh);

    this.cinematic = new CinematicDirector(
      this.camera,
      config.onCinematicChapter,
      config.onCinematicComplete
    );

    this.handleResizeBound = this.handleResize.bind(this);
    this.handlePointerDownBound = (e: PointerEvent) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    this.handlePointerUpBound = (e: PointerEvent) => {
      if (this.mode !== 'interactive') return;
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (dist < 7) {
        const hit = this.interaction.handlePointerClick(
          e.clientX,
          e.clientY,
          this.canvas,
          this.character.handsAnchor
        );
        if (hit) this.character.playInspectGesture();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.handleResizeBound);
    }
    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.canvas.parentElement);
    }
    this.canvas.addEventListener('pointerdown', this.handlePointerDownBound);
    this.canvas.addEventListener('pointerup', this.handlePointerUpBound);

    this.character.update(0.016);
    this.startLoop();
  }

  public navigateToZone(zone: FarmZoneId): void {
    if (this.mode !== 'interactive') {
      this.setMode('interactive');
    }

    const targets: Record<FarmZoneId, { pos: THREE.Vector3; yaw: number; dist: number; pitch?: number }> = {
      entrance: { pos: new THREE.Vector3(0, 0, -12.6), yaw: 0, dist: 11.4, pitch: 0.06 },
      apiary: { pos: new THREE.Vector3(-16, 0, 5.2), yaw: Math.PI, dist: 4.8 },
      extraction: { pos: new THREE.Vector3(11.4, 0, -1.2), yaw: Math.PI * 0.5, dist: 4.5 },
      packaging: { pos: new THREE.Vector3(24.5, 0, 11.4), yaw: Math.PI * 0.78, dist: 4.5 },
      showroom: { pos: new THREE.Vector3(0, 0, 18.8), yaw: 0, dist: 4.6 }
    };

    const target = targets[zone];
    if (target) {
      this.character.teleportTo(target.pos, target.yaw, target.dist);
      if (target.pitch !== undefined) {
        this.character.cameraPitch = target.pitch;
        this.character.update(0.016);
      }
      this.sound.playInteractChime('open');
      this.setActiveZone(zone);
    }
  }

  private detectCurrentZone(pos: THREE.Vector3): FarmZoneId {
    if (pos.z > 13.5 && Math.abs(pos.x) < 12) return 'showroom';
    if (pos.x < -7.5 && pos.z > -12 && pos.z < 10) return 'apiary';
    if (pos.x > 19 && pos.z >= 3.5) return 'packaging';
    if (pos.x > 8.5 && pos.z < 4) return 'extraction';
    return 'entrance';
  }

  private setActiveZone(zone: FarmZoneId): void {
    if (this.activeZone !== zone) {
      this.activeZone = zone;
      this.onZoneChangeCallback?.(zone);
    }
  }

  private handleResize(): void {
    if (this.isDisposed || !this.renderer) return;
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private startLoop(): void {
    const animate = () => {
      if (this.isDisposed) return;
      this.animationFrameId = requestAnimationFrame(animate);

      const delta = Math.min(this.clock.getDelta(), 0.1);

      if (this.mode === 'interactive') {
        this.character.update(delta);
        this.interaction.update(this.character.position, this.character.isFirstPerson);
        this.setActiveZone(this.detectCurrentZone(this.character.position));
      } else if (this.mode === 'cinematic') {
        this.cinematic.update(delta);
      }

      this.environment.update(delta);
      this.beekeepingZone.update(delta, this.camera.position);
      this.extractionZone.update(delta);
      this.packagingZone.update(delta);
      this.showroomZone.update(delta);
      this.staffNPCs.update(delta, this.camera.position);

      this.renderer.render(this.scene, this.camera);
    };

    this.animationFrameId = requestAnimationFrame(animate);
  }

  public setMode(mode: EngineMode): void {
    this.mode = mode;
    if (mode === 'cinematic') {
      this.cinematic.start();
    } else {
      this.cinematic.stop();
      this.character.update(0.016);
    }
  }

  public getMode(): EngineMode {
    return this.mode;
  }

  public setQuality(level: 'high' | 'medium' | 'low'): void {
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

  public dispose(): void {
    this.isDisposed = true;

    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleResizeBound);
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.canvas.removeEventListener('pointerdown', this.handlePointerDownBound);
    this.canvas.removeEventListener('pointerup', this.handlePointerUpBound);

    this.character.dispose();
    this.staffNPCs.dispose();
    this.interaction.dispose();
    this.sound.dispose();
    TextureGenerator.dispose();
    AssetLoader.dispose();

    this.scene.traverse((object: THREE.Object3D) => {
      if ((object as THREE.Mesh).isMesh) {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((mat) => this.disposeMaterial(mat));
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

  private disposeMaterial(material: THREE.Material): void {
    material.dispose();
    for (const key of Object.keys(material)) {
      const val = (material as unknown as Record<string, unknown>)[key];
      if (val && (val as THREE.Texture).isTexture) {
        (val as THREE.Texture).dispose();
      }
    }
  }
}
