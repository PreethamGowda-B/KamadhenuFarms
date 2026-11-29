import * as THREE from 'three';

export interface CinematicChapter {
  id: string;
  title: string;
  subtitle: string;
  narration: string;
  tRange: [number, number]; // 0 to 1 normalized range along spline
  targetPos: THREE.Vector3;
  targetFov?: number;
}

export class CinematicDirector {
  private camera: THREE.PerspectiveCamera;
  private pathCurve: THREE.CatmullRomCurve3;
  private lookAtCurve: THREE.CatmullRomCurve3;
  private isPlaying: boolean = false;
  private progress: number = 0; // 0 to 1
  private duration: number = 55; // 55 seconds complete journey
  private currentChapterIndex: number = 0;
  private onChapterChange: (chapter: CinematicChapter, progress: number) => void;
  private onComplete: () => void;

  private defaultFov: number = 60;

  public chapters: CinematicChapter[] = [
    {
      id: 'entrance',
      title: 'Kamadhenu Heritage Farm',
      subtitle: 'Bangalore South, Karnataka • Est. 2016',
      narration:
        'Welcome to Kamadhenu Honey Farms. Since 2016, we harvest 100% pure, unheated, unprocessed raw honey directly from pesticide-free apiaries.',
      tRange: [0.0, 0.22],
      targetPos: new THREE.Vector3(0, 1.5, 5),
      targetFov: 62
    },
    {
      id: 'apiary',
      title: 'Langstroth Apiary & Pollination Sanctuary',
      subtitle: 'Living Bee Colonies & Wildflower Forage',
      narration:
        'Our native Apis cerana and mellifera colonies thrive among flowering acacia and wildflowers, yielding nutrient-rich nectar packed with natural pollen.',
      tRange: [0.22, 0.45],
      targetPos: new THREE.Vector3(-24, 1.4, -6),
      targetFov: 52
    },
    {
      id: 'extraction',
      title: 'Centrifugal Cold Extraction',
      subtitle: 'Food-Grade Stainless Centrifuges',
      narration:
        'Frames are uncapped by hand and spun in high-precision radial extractors without any heat, protecting delicate invertase enzymes and bio-actives.',
      tRange: [0.45, 0.68],
      targetPos: new THREE.Vector3(12, 1.6, -10),
      targetFov: 50
    },
    {
      id: 'packaging',
      title: 'Hygienic Cold Settling & Bottling',
      subtitle: 'Gravity Clarification & Glass Packaging',
      narration:
        'Honey passes through dual micro-mesh strainers and settles naturally before being bottled into sterilised glass jars at origin.',
      tRange: [0.68, 0.86],
      targetPos: new THREE.Vector3(30, 1.4, -8),
      targetFov: 48
    },
    {
      id: 'showroom',
      title: 'Artisanal Honey Tasting Pavilion',
      subtitle: 'Raw Honey • Dry Fruits • Honeycomb Jars',
      narration:
        'Explore our harvest: Pure Raw Honey, Crunchy Dry Fruits Honey, and living Bee-Crafted Combs. Pick up any jar to add directly to your order!',
      tRange: [0.86, 1.0],
      targetPos: new THREE.Vector3(0, 1.8, 24),
      targetFov: 44
    }
  ];

  constructor(
    camera: THREE.PerspectiveCamera,
    onChapterChange: (chapter: CinematicChapter, progress: number) => void,
    onComplete: () => void
  ) {
    this.camera = camera;
    this.onChapterChange = onChapterChange;
    this.onComplete = onComplete;

    // Define 3D flight camera path
    const cameraWaypoints = [
      new THREE.Vector3(0, 5.0, -18),     // High aerial approaching Welcome Arch
      new THREE.Vector3(0, 2.8, -7),      // Passing through Entrance Arch
      new THREE.Vector3(-10, 3.2, -7),    // Banking toward Apiary
      new THREE.Vector3(-22, 2.2, -6),    // Gliding along Beehives
      new THREE.Vector3(-25, 1.8, -10),   // Close inspection of active hive
      new THREE.Vector3(-8, 3.5, -9),     // Flying toward Honey House
      new THREE.Vector3(11, 2.5, -10),    // Entering Extraction Room
      new THREE.Vector3(13, 1.8, -9.5),   // Close orbit of stainless extractor
      new THREE.Vector3(22, 2.8, -9),     // Moving to Packaging Station
      new THREE.Vector3(30, 2.2, -7),     // Packaging line & settling tank
      new THREE.Vector3(20, 3.8, 8),      // Sweeping high curve toward Showroom
      new THREE.Vector3(0, 3.5, 16),      // Entering Grand Pavilion
      new THREE.Vector3(0, 2.2, 21),      // Low hero glide across display pedestals
      new THREE.Vector3(0, 2.0, 22.5)     // Final rest facing the products
    ];

    // Camera lookAt focal points
    const lookAtWaypoints = [
      new THREE.Vector3(0, 1.8, 0),       // Facing arch
      new THREE.Vector3(0, 1.5, 8),       // Looking down path
      new THREE.Vector3(-24, 1.2, -8),    // Looking at apiary
      new THREE.Vector3(-24, 1.0, -8),    // Looking at hives
      new THREE.Vector3(-24, 1.1, -8),    // Looking at bee swarm
      new THREE.Vector3(12, 1.6, -10),    // Looking at extraction building
      new THREE.Vector3(12, 1.4, -10),    // Looking at extractor crank
      new THREE.Vector3(12, 1.2, -10),    // Looking at honey gate
      new THREE.Vector3(30, 1.4, -8),     // Looking at packaging table
      new THREE.Vector3(30, 1.2, -8),     // Looking at jars
      new THREE.Vector3(0, 1.8, 24),      // Looking at showroom
      new THREE.Vector3(0, 1.6, 24),      // Looking at products
      new THREE.Vector3(0, 1.5, 24),      // Focus on product pedestals
      new THREE.Vector3(0, 1.5, 24.5)     // Close hero focus
    ];

    this.pathCurve = new THREE.CatmullRomCurve3(cameraWaypoints, false, 'catmullrom', 0.4);
    this.lookAtCurve = new THREE.CatmullRomCurve3(lookAtWaypoints, false, 'catmullrom', 0.4);
  }

  public start() {
    this.defaultFov = this.camera.fov;
    this.isPlaying = true;
    this.progress = 0;
    this.currentChapterIndex = 0;
    this.updateCamera();
    this.notifyChapter();
  }

  public pause() {
    this.isPlaying = false;
  }

  public resume() {
    this.isPlaying = true;
  }

  public togglePlay(): boolean {
    this.isPlaying = !this.isPlaying;
    return this.isPlaying;
  }

  public stop() {
    this.isPlaying = false;
    this.progress = 0;
    this.camera.fov = this.defaultFov;
    this.camera.updateProjectionMatrix();
  }

  public jumpToChapter(index: number) {
    if (index >= 0 && index < this.chapters.length) {
      this.currentChapterIndex = index;
      this.progress = this.chapters[index].tRange[0];
      this.updateCamera();
      this.notifyChapter();
    }
  }

  public nextChapter() {
    if (this.currentChapterIndex < this.chapters.length - 1) {
      this.jumpToChapter(this.currentChapterIndex + 1);
    }
  }

  public prevChapter() {
    if (this.currentChapterIndex > 0) {
      this.jumpToChapter(this.currentChapterIndex - 1);
    }
  }

  public update(delta: number) {
    if (!this.isPlaying) return;

    this.progress += delta / this.duration;

    if (this.progress >= 1.0) {
      this.progress = 1.0;
      this.isPlaying = false;
      this.updateCamera();
      this.camera.fov = this.defaultFov;
      this.camera.updateProjectionMatrix();
      this.onComplete();
      return;
    }

    // Check if chapter changed
    const currentChapter = this.chapters[this.currentChapterIndex];
    if (
      this.progress > currentChapter.tRange[1] &&
      this.currentChapterIndex < this.chapters.length - 1
    ) {
      this.currentChapterIndex++;
      this.notifyChapter();
    }

    this.updateCamera();
  }

  private updateCamera() {
    const camPos = this.pathCurve.getPoint(this.progress);
    const lookAtPos = this.lookAtCurve.getPoint(this.progress);

    this.camera.position.copy(camPos);
    this.camera.lookAt(lookAtPos);

    // Smooth FOV interpolation based on active chapter
    const currentChapter = this.chapters[this.currentChapterIndex];
    const targetFov = currentChapter?.targetFov ?? this.defaultFov;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 0.05);
      this.camera.updateProjectionMatrix();
    }
  }

  private notifyChapter() {
    const chapter = this.chapters[this.currentChapterIndex];
    if (chapter) {
      this.onChapterChange(chapter, this.progress);
    }
  }

  public getProgress(): number {
    return this.progress;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public getCurrentChapter(): CinematicChapter {
    return this.chapters[this.currentChapterIndex];
  }
}
