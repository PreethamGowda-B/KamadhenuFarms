import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

export interface PBRTextureSet {
  diffuse: THREE.Texture;
  normal?: THREE.Texture;
  roughness?: THREE.Texture;
  ao?: THREE.Texture;
}

export class AssetLoader {
  private static gltfLoader = new GLTFLoader();
  private static rgbeLoader = new RGBELoader();
  private static texLoader = new THREE.TextureLoader();

  private static modelCache: Map<string, THREE.Group> = new Map();
  private static textureCache: Map<string, THREE.Texture> = new Map();
  private static hdriCache: THREE.Texture | null = null;

  /**
   * Load and cache HDRI environment map
   */
  public static loadHDRI(
    url: string,
    renderer: THREE.WebGLRenderer,
    onLoaded: (envMap: THREE.Texture) => void
  ): void {
    if (this.hdriCache) {
      onLoaded(this.hdriCache);
      return;
    }

    this.rgbeLoader.load(
      url,
      (texture) => {
        texture.mapping = THREE.EquirectangularReflectionMapping;
        this.hdriCache = texture;
        onLoaded(texture);
      },
      undefined,
      (err) => {
        console.warn('Failed to load HDRI, falling back to procedural sky:', err);
      }
    );
  }

  /**
   * Load and clone GLTF/GLB 3D model
   */
  public static loadGLTF(url: string): Promise<THREE.Group> {
    if (this.modelCache.has(url)) {
      return Promise.resolve(this.modelCache.get(url)!.clone());
    }

    return new Promise((resolve, reject) => {
      this.gltfLoader.load(
        url,
        (gltf) => {
          // Enable shadow casting & receiving on all meshes
          gltf.scene.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              mesh.castShadow = true;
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
  }

  /**
   * Load a full PBR texture set (diffuse, normal, roughness)
   */
  public static loadPBRTextureSet(
    diffuseUrl: string,
    normalUrl?: string,
    roughnessUrl?: string,
    repeatX: number = 4,
    repeatY: number = 4
  ): PBRTextureSet {
    const diff = this.loadTexture(diffuseUrl, repeatX, repeatY);
    diff.colorSpace = THREE.SRGBColorSpace;

    const result: PBRTextureSet = { diffuse: diff };

    if (normalUrl) {
      result.normal = this.loadTexture(normalUrl, repeatX, repeatY);
    }
    if (roughnessUrl) {
      result.roughness = this.loadTexture(roughnessUrl, repeatX, repeatY);
    }

    return result;
  }

  /**
   * Helper to load and repeat textures
   */
  public static loadTexture(url: string, repeatX = 1, repeatY = 1): THREE.Texture {
    if (this.textureCache.has(url)) {
      const tex = this.textureCache.get(url)!;
      return tex;
    }

    const tex = this.texLoader.load(url);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    this.textureCache.set(url, tex);
    return tex;
  }

  /**
   * Dispose cached textures and models
   */
  public static dispose(): void {
    this.modelCache.clear();
    this.textureCache.forEach((tex) => tex.dispose());
    this.textureCache.clear();
    if (this.hdriCache) {
      this.hdriCache.dispose();
      this.hdriCache = null;
    }
  }
}
