import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

export interface PBRTextureSet {
  diffuse: THREE.Texture;
  normal?: THREE.Texture;
  roughness?: THREE.Texture;
  ao?: THREE.Texture;
}

export class AssetLoader {
  private static gltfLoader = (() => {
    const loader = new GLTFLoader();
    if (typeof window !== 'undefined') {
      loader.setMeshoptDecoder(MeshoptDecoder);
    }
    return loader;
  })();
  private static rgbeLoader = new RGBELoader();
  private static texLoader = new THREE.TextureLoader();

  private static modelCache: Map<string, THREE.Group> = new Map();
  private static rawGltfCache: Map<string, GLTF> = new Map();
  private static textureCache: Map<string, THREE.Texture> = new Map();
  private static texturePendingClones: Map<string, THREE.Texture[]> = new Map();
  private static pendingPromises: Set<Promise<unknown>> = new Set();
  private static pmremEnvCache: THREE.Texture | null = null;
  private static equirectSkyCache: THREE.Texture | null = null;

  private static track<T>(promise: Promise<T>): Promise<T> {
    this.pendingPromises.add(promise);
    promise.finally(() => this.pendingPromises.delete(promise));
    return promise;
  }

  /**
   * Resolves once all currently queued GLTF/HDRI loads complete (or after timeoutMs)
   */
  public static async waitForPending(timeoutMs: number = 4000): Promise<void> {
    if (this.pendingPromises.size === 0) return;
    const all = Promise.allSettled(Array.from(this.pendingPromises));
    await Promise.race([
      all,
      new Promise<void>((resolve) => setTimeout(resolve, timeoutMs))
    ]);
  }

  /**
   * Load HDRI and pre-filter with PMREMGenerator for physically accurate IBL reflections
   */
  public static loadHDRI(
    url: string,
    renderer: THREE.WebGLRenderer,
    onLoaded: (envMap: THREE.Texture, backgroundMap: THREE.Texture) => void
  ): void {
    if (this.pmremEnvCache && this.equirectSkyCache) {
      onLoaded(this.pmremEnvCache, this.equirectSkyCache);
      return;
    }

    const p = new Promise<void>((resolve) => {
      this.rgbeLoader.load(
        url,
        (texture) => {
          texture.mapping = THREE.EquirectangularReflectionMapping;
          const pmremGenerator = new THREE.PMREMGenerator(renderer);
          pmremGenerator.compileEquirectangularShader();
          const renderTarget = pmremGenerator.fromEquirectangular(texture);
          pmremGenerator.dispose();

          this.equirectSkyCache = texture;
          this.pmremEnvCache = renderTarget.texture;
          onLoaded(this.pmremEnvCache, this.equirectSkyCache);
          resolve();
        },
        undefined,
        (err) => {
          console.warn('Failed to load HDRI:', err);
          resolve();
        }
      );
    });
    this.track(p);
  }

  /**
   * Load full GLTF (including animations) for rigged characters
   */
  public static loadFullGLTF(url: string, progressive: boolean = false): Promise<GLTF> {
    if (this.rawGltfCache.has(url)) {
      return Promise.resolve(this.rawGltfCache.get(url)!);
    }
    const p = new Promise<GLTF>((resolve, reject) => {
      this.gltfLoader.load(
        url,
        (gltf) => {
          this.rawGltfCache.set(url, gltf);
          resolve(gltf);
        },
        undefined,
        (err) => reject(err)
      );
    });
    return progressive ? p : this.track(p);
  }

  /**
   * Load and clone static GLTF/GLB 3D prop or foliage model.
   * Pass progressive = true for distant landscape props so splash dismisses faster.
   */
  public static loadGLTF(url: string, progressive: boolean = false, castShadow: boolean = false): Promise<THREE.Group> {
    if (this.modelCache.has(url)) {
      return Promise.resolve(this.modelCache.get(url)!.clone());
    }

    const p = new Promise<THREE.Group>((resolve, reject) => {
      this.gltfLoader.load(
        url,
        (gltf) => {
          gltf.scene.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              mesh.castShadow = castShadow;
              mesh.receiveShadow = true;
            }
          });

          this.modelCache.set(url, gltf.scene);
          resolve(gltf.scene.clone());
        },
        undefined,
        (err) => {
          console.warn(`Failed to load GLTF at ${url}:`, err);
          reject(err);
        }
      );
    });
    return progressive ? p : this.track(p);
  }

  /**
   * Normalize a loaded GLTF model so its bottom rests at y=0 and height matches targetHeight
   */
  public static normalizeToHeight(obj: THREE.Object3D, targetHeight: number): void {
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 0.0001) {
      const scale = targetHeight / size.y;
      obj.scale.multiplyScalar(scale);
    }
    obj.updateMatrixWorld(true);
    const postBox = new THREE.Box3().setFromObject(obj);
    obj.position.y -= postBox.min.y;
  }

  /**
   * Load a full PBR texture set (diffuse, normal, roughness, optional ao)
   */
  public static loadPBRTextureSet(
    diffuseUrl: string,
    normalUrl?: string,
    roughnessUrl?: string,
    repeatX: number = 4,
    repeatY: number = 4,
    aoUrl?: string
  ): PBRTextureSet {
    const diff = this.loadTexture(diffuseUrl, repeatX, repeatY, true);
    const result: PBRTextureSet = { diffuse: diff };

    if (normalUrl) {
      result.normal = this.loadTexture(normalUrl, repeatX, repeatY, false);
    }
    if (roughnessUrl) {
      result.roughness = this.loadTexture(roughnessUrl, repeatX, repeatY, false);
    }
    if (aoUrl) {
      result.ao = this.loadTexture(aoUrl, repeatX, repeatY, false);
    }

    return result;
  }

  /**
   * Load and cache repeated textures (unique repeat settings get cloned texture handles)
   */
  public static loadTexture(
    url: string,
    repeatX = 1,
    repeatY = 1,
    isSRGB = false
  ): THREE.Texture {
    const cacheKey = `${url}::${repeatX}x${repeatY}`;
    if (this.textureCache.has(cacheKey)) {
      return this.textureCache.get(cacheKey)!;
    }

    const baseKey = `${url}::base`;
    let baseTex = this.textureCache.get(baseKey);

    if (!baseTex) {
      this.texturePendingClones.set(baseKey, []);
      baseTex = this.texLoader.load(url, () => {
        const waiting = this.texturePendingClones.get(baseKey) || [];
        waiting.forEach((c) => {
          c.needsUpdate = true;
        });
        this.texturePendingClones.delete(baseKey);
      });
      baseTex.wrapS = THREE.RepeatWrapping;
      baseTex.wrapT = THREE.RepeatWrapping;
      if (isSRGB) baseTex.colorSpace = THREE.SRGBColorSpace;
      this.textureCache.set(baseKey, baseTex);
    }

    const tex = baseTex.clone();
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
    if (tex.image) {
      tex.needsUpdate = true;
    } else {
      const waiting = this.texturePendingClones.get(baseKey);
      if (waiting) waiting.push(tex);
    }
    this.textureCache.set(cacheKey, tex);
    return tex;
  }

  public static dispose(): void {
    this.modelCache.clear();
    this.rawGltfCache.clear();
    this.textureCache.forEach((tex) => tex.dispose());
    this.textureCache.clear();
    if (this.pmremEnvCache) {
      this.pmremEnvCache.dispose();
      this.pmremEnvCache = null;
    }
    if (this.equirectSkyCache) {
      this.equirectSkyCache.dispose();
      this.equirectSkyCache = null;
    }
  }
}
