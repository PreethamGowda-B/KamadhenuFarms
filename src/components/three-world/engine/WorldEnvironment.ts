import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
import { AssetLoader } from './AssetLoader';
import { WorldCollider } from './CharacterController';

export class WorldEnvironment {
  public group = new THREE.Group();
  public colliders: WorldCollider[] = [];
  private pollenParticles: THREE.Points | null = null;
  private pollenGeo: THREE.BufferGeometry | null = null;

  constructor() {
    this.buildAtmosphereAndLighting();
    this.buildTerrain();
    this.buildFlagstonePathways();
    this.buildTimberEntranceArch();
    this.buildRusticFences();
    this.buildAcaciaAndNeemTrees();
    this.buildFloraAndWildflowers();
    this.buildFloatingPollenAtmosphere();
  }

  private buildAtmosphereAndLighting(): void {
    // 1. Warm Golden Hour Sunlight (Bangalore South countryside)
    const sunLight = new THREE.DirectionalLight(0xfff3d6, 2.4);
    sunLight.position.set(35, 48, -25);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 160;
    sunLight.shadow.bias = -0.0003;
    sunLight.shadow.radius = 2.2;

    const d = 42;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    this.group.add(sunLight);

    // 2. Sky Hemisphere Light (Blue-gold ambient scattering)
    const hemiLight = new THREE.HemisphereLight(0xecf8ff, 0x6e5233, 0.85);
    hemiLight.position.set(0, 50, 0);
    this.group.add(hemiLight);

    // 3. Subtle Warm Ambient Fill
    const ambientLight = new THREE.AmbientLight(0xffecd1, 0.45);
    this.group.add(ambientLight);

    // 4. Horizon Sky Dome Gradient
    const skyGeo = new THREE.SphereGeometry(220, 32, 24);
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 16;
    skyCanvas.height = 512;
    const sCtx = skyCanvas.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createLinearGradient(0, 0, 0, 512);
      grad.addColorStop(0, '#4a82b8');   // Zenith clear blue
      grad.addColorStop(0.55, '#a2c4e3'); // Mid sky
      grad.addColorStop(0.78, '#f7dfb8'); // Golden horizon haze
      grad.addColorStop(1, '#ebd0a2');   // Warm earth glow
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 16, 512);
    }
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.group.add(skyMesh);
  }

  private buildTerrain(): void {
    // Photorealistic grass and loam soil PBR material (Poly Haven CC0)
    const grassPBR = AssetLoader.loadPBRTextureSet(
      '/textures/aerial_grass_rock/aerial_grass_rock_diff_1k.jpg',
      '/textures/aerial_grass_rock/aerial_grass_rock_nor_1k.jpg',
      '/textures/aerial_grass_rock/aerial_grass_rock_rough_1k.jpg',
      16,
      16
    );

    const terrainGeo = new THREE.PlaneGeometry(120, 120, 64, 64);
    terrainGeo.rotateX(-Math.PI / 2);

    // Natural multi-octave rolling countryside elevation
    const pos = terrainGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dist = Math.sqrt(x * x + z * z);

      // Keep central walkway smooth and level
      const pathDist = Math.abs(x);
      const isPath = pathDist < 3.2 && z > -25 && z < 32;

      let elevation = 0;
      if (!isPath) {
        elevation += Math.sin(x * 0.08) * Math.cos(z * 0.08) * 0.55;
        elevation += Math.sin(x * 0.18 + 1.2) * Math.cos(z * 0.14) * 0.25;
        // Subtle hillocks rising towards farm boundaries
        if (dist > 28) {
          elevation += Math.pow((dist - 28) / 18, 1.6) * 1.8;
        }
      }
      pos.setY(i, elevation);
    }
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: grassPBR.diffuse,
      normalMap: grassPBR.normal,
      roughnessMap: grassPBR.roughness,
      roughness: 0.82,
      metalness: 0.02
    });

    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.group.add(terrainMesh);
  }

  private buildFlagstonePathways(): void {
    // Real chiseled cobblestone PBR material (Poly Haven CC0)
    const pathPBR = AssetLoader.loadPBRTextureSet(
      '/textures/cobblestone_large_01/cobblestone_large_01_diff_1k.jpg',
      '/textures/cobblestone_large_01/cobblestone_large_01_nor_1k.jpg',
      '/textures/cobblestone_large_01/cobblestone_large_01_rough_1k.jpg',
      3,
      14
    );

    // Main entrance-to-showroom arterial promenade
    const pathGeo = new THREE.PlaneGeometry(4.8, 54, 16, 32);
    pathGeo.rotateX(-Math.PI / 2);

    const pMat = new THREE.MeshStandardMaterial({
      map: pathPBR.diffuse,
      normalMap: pathPBR.normal,
      roughnessMap: pathPBR.roughness,
      roughness: 0.72,
      metalness: 0.05
    });

    const mainPath = new THREE.Mesh(pathGeo, pMat);
    mainPath.position.set(0, 0.04, 3);
    mainPath.receiveShadow = true;
    this.group.add(mainPath);

    // Branch pathway to Apiary (left)
    const leftBranchGeo = new THREE.PlaneGeometry(3.6, 20);
    leftBranchGeo.rotateX(-Math.PI / 2);
    const leftBranch = new THREE.Mesh(leftBranchGeo, pMat);
    leftBranch.position.set(-10, 0.04, 0);
    leftBranch.rotation.y = Math.PI / 3.2;
    leftBranch.receiveShadow = true;
    this.group.add(leftBranch);

    // Branch pathway to Honey House & Packaging (right)
    const rightBranchGeo = new THREE.PlaneGeometry(3.6, 26);
    rightBranchGeo.rotateX(-Math.PI / 2);
    const rightBranch = new THREE.Mesh(rightBranchGeo, pMat);
    rightBranch.position.set(16, 0.04, -4);
    rightBranch.rotation.y = -Math.PI / 3.5;
    rightBranch.receiveShadow = true;
    this.group.add(rightBranch);

    // 3D Flowering Gazania Plants along the promenade borders
    if (typeof window !== 'undefined') {
      AssetLoader.loadGLTF('/models/flower_gazania/flower_gazania.gltf')
        .then((flower) => {
          flower.scale.set(0.75, 0.75, 0.75);
          const flowerPositions = [
            [-2.6, -14], [2.6, -14],
            [-2.6, -8], [2.6, -8],
            [-2.6, -2], [2.6, -2],
            [-2.6, 6], [2.6, 6],
            [-2.6, 12], [2.6, 12]
          ];
          flowerPositions.forEach(([fx, fz]) => {
            const fl = flower.clone();
            fl.position.set(fx, 0.02, fz);
            this.group.add(fl);
          });
        })
        .catch(() => {});
    }
  }

  private buildTimberEntranceArch(): void {
    const woodPBR = AssetLoader.loadPBRTextureSet(
      '/textures/brown_planks_08/brown_planks_08_diff_1k.jpg',
      '/textures/brown_planks_08/brown_planks_08_nor_1k.jpg',
      '/textures/brown_planks_08/brown_planks_08_rough_1k.jpg',
      2,
      6
    );

    const timberMat = new THREE.MeshStandardMaterial({
      map: woodPBR.diffuse,
      normalMap: woodPBR.normal,
      roughnessMap: woodPBR.roughness,
      roughness: 0.72,
      metalness: 0.04
    });

    const archGroup = new THREE.Group();
    archGroup.position.set(0, 0, -18);

    // 1. Heavy Stone Plinth Footings
    const plinthGeo = new THREE.BoxGeometry(1.2, 0.6, 1.2);
    const plinthMat = new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.9 });
    [-3.2, 3.2].forEach((x) => {
      const plinth = new THREE.Mesh(plinthGeo, plinthMat);
      plinth.position.set(x, 0.3, 0);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      archGroup.add(plinth);
    });

    // 2. Solid Carved Timber Pillars (Mortise & Tenon Architecture)
    const pillarGeo = new THREE.BoxGeometry(0.55, 4.6, 0.55);
    [-3.2, 3.2].forEach((x) => {
      const pillar = new THREE.Mesh(pillarGeo, timberMat);
      pillar.position.set(x, 2.6, 0);
      pillar.castShadow = true;
      archGroup.add(pillar);

      // Decorative carved wooden brackets
      const bracketGeo = new THREE.BoxGeometry(0.35, 0.7, 0.35);
      const bracket = new THREE.Mesh(bracketGeo, timberMat);
      bracket.position.set(x > 0 ? x - 0.45 : x + 0.45, 4.4, 0);
      bracket.rotation.z = x > 0 ? -Math.PI / 4 : Math.PI / 4;
      archGroup.add(bracket);
    });

    // 3. Massive Horizontal Crossbeam
    const beamGeo = new THREE.BoxGeometry(8.2, 0.55, 0.65);
    const crossbeam = new THREE.Mesh(beamGeo, timberMat);
    crossbeam.position.set(0, 4.7, 0);
    crossbeam.castShadow = true;
    archGroup.add(crossbeam);

    // 4. Traditional Terracotta Tiled Roof Eave Overhang
    const roofBaseGeo = new THREE.BoxGeometry(9.0, 0.15, 1.4);
    const roofBase = new THREE.Mesh(roofBaseGeo, timberMat);
    roofBase.position.set(0, 5.0, 0);
    archGroup.add(roofBase);

    const tileGeo = new THREE.ConeGeometry(5.2, 1.1, 4);
    const tileMat = new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.85 }); // Clay terracotta
    const tileRoof = new THREE.Mesh(tileGeo, tileMat);
    tileRoof.position.set(0, 5.5, 0);
    tileRoof.rotation.y = Math.PI / 4;
    tileRoof.scale.set(1.3, 0.8, 0.6);
    tileRoof.castShadow = true;
    archGroup.add(tileRoof);

    // 5. High-Resolution Heritage Signboard with Gold Leaf Embossing
    const signGeo = new THREE.BoxGeometry(5.8, 1.1, 0.12);
    const signTex = TextureGenerator.createProductLabelTexture('KAMADHENU HONEY FARMS', 'PURE RAW APIARY • EST. 2016');
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.35, metalness: 0.15 });
    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(0, 4.0, 0.28);
    sign.castShadow = true;
    archGroup.add(sign);

    // 6. Photorealistic 3D Brass Diya Lanterns (Poly Haven CC0)
    if (typeof window !== 'undefined') {
      AssetLoader.loadGLTF('/models/brass_diya_lantern/brass_diya_lantern.gltf')
        .then((lantern) => {
          lantern.scale.set(0.65, 0.65, 0.65);
          [-2.4, 2.4].forEach((lx) => {
            const lClone = lantern.clone();
            lClone.position.set(lx, 3.2, 0.35);
            archGroup.add(lClone);

            const light = new THREE.PointLight(0xffb703, 2.2, 8);
            light.position.set(lx, 3.0, 0.45);
            archGroup.add(light);
          });
        })
        .catch(() => {});
    }

    this.group.add(archGroup);

    // Add entrance collider
    this.colliders.push({
      min: new THREE.Vector3(-4.0, 0, -19.0),
      max: new THREE.Vector3(-2.4, 5.0, -17.0)
    });
    this.colliders.push({
      min: new THREE.Vector3(2.4, 0, -19.0),
      max: new THREE.Vector3(4.0, 5.0, -17.0)
    });
  }

  private buildRusticFences(): void {
    const cedarTex = TextureGenerator.createWoodTexture('cedar');
    const postMat = new THREE.MeshStandardMaterial({ map: cedarTex, roughness: 0.8 });
    const railMat = new THREE.MeshStandardMaterial({ map: cedarTex, roughness: 0.75 });

    const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.4, 8);
    const railGeo = new THREE.BoxGeometry(3.6, 0.1, 0.05);

    const fenceLines = [
      { startX: -3.6, startZ: -18, endX: -26, endZ: -18 },
      { startX: 3.6, startZ: -18, endX: 26, endZ: -18 }
    ];

    fenceLines.forEach((line) => {
      const len = Math.abs(line.endX - line.startX);
      const count = Math.floor(len / 3.4);
      const dir = Math.sign(line.endX - line.startX);

      for (let i = 0; i <= count; i++) {
        const x = line.startX + i * 3.4 * dir;
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(x, 0.7, line.startZ);
        post.castShadow = true;
        this.group.add(post);

        if (i < count) {
          const railTop = new THREE.Mesh(railGeo, railMat);
          railTop.position.set(x + 1.7 * dir, 1.05, line.startZ);
          railTop.castShadow = true;
          this.group.add(railTop);

          const railBottom = new THREE.Mesh(railGeo, railMat);
          railBottom.position.set(x + 1.7 * dir, 0.55, line.startZ);
          railBottom.castShadow = true;
          this.group.add(railBottom);
        }
      }
    });

    // Fence colliders
    this.colliders.push({
      min: new THREE.Vector3(-26, 0, -18.6),
      max: new THREE.Vector3(-3.6, 1.6, -17.4)
    });
    this.colliders.push({
      min: new THREE.Vector3(3.6, 0, -18.6),
      max: new THREE.Vector3(26, 1.6, -17.4)
    });
  }

  private buildAcaciaAndNeemTrees(): void {
    const barkTex = TextureGenerator.createBarkTexture();
    const trunkMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.9 });

    const foliageMat1 = new THREE.MeshStandardMaterial({
      color: '#3f6212',
      roughness: 0.75,
      metalness: 0.05
    });
    const foliageMat2 = new THREE.MeshStandardMaterial({
      color: '#4d7c0f',
      roughness: 0.7,
      metalness: 0.05
    });
    const blossomMat = new THREE.MeshStandardMaterial({
      color: '#facc15', // Acacia golden flower sprays
      roughness: 0.6
    });

    const treePositions = [
      [-14, 0, -12],
      [-22, 0, 10],
      [-18, 0, 22],
      [14, 0, 12],
      [22, 0, 20],
      [24, 0, -14],
      [-8, 0, -22],
      [8, 0, -22]
    ];

    treePositions.forEach(([tx, ty, tz], idx) => {
      const treeGroup = new THREE.Group();
      treeGroup.position.set(tx, ty, tz);

      // 1. Multi-branching Gnarled Trunk
      const trunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 3.4, 12);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.7;
      trunk.castShadow = true;
      treeGroup.add(trunk);

      // Primary boughs
      for (let b = 0; b < 3; b++) {
        const bAngle = (b * Math.PI * 2) / 3 + idx;
        const boughGeo = new THREE.CylinderGeometry(0.18, 0.28, 2.2, 8);
        const bough = new THREE.Mesh(boughGeo, trunkMat);
        bough.position.set(Math.cos(bAngle) * 0.45, 3.0, Math.sin(bAngle) * 0.45);
        bough.rotation.z = Math.cos(bAngle) * 0.45;
        bough.rotation.x = Math.sin(bAngle) * 0.45;
        bough.castShadow = true;
        treeGroup.add(bough);

        // Volumetric Tiered Acacia Canopy Clusters
        const clusterGeo = new THREE.SphereGeometry(1.6 + (b % 2) * 0.4, 12, 10);
        clusterGeo.scale(1.4, 0.65, 1.3);
        const cluster = new THREE.Mesh(clusterGeo, b % 2 === 0 ? foliageMat1 : foliageMat2);
        cluster.position.set(Math.cos(bAngle) * 1.8, 4.2 + (b % 2) * 0.6, Math.sin(bAngle) * 1.8);
        cluster.castShadow = true;
        treeGroup.add(cluster);

        // Golden blossom clusters on the canopy
        const blossom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55), blossomMat);
        blossom.position.set(Math.cos(bAngle) * 2.0, 4.6 + (b % 2) * 0.5, Math.sin(bAngle) * 2.0);
        treeGroup.add(blossom);
      }

      this.group.add(treeGroup);

      // Tree Trunk Colliders
      this.colliders.push({
        min: new THREE.Vector3(tx - 0.7, 0, tz - 0.7),
        max: new THREE.Vector3(tx + 0.7, 4.0, tz + 0.7)
      });
    });
  }

  private buildFloraAndWildflowers(): void {
    // Clustered flowering shrubs (Lantana, wild lavender, honey flora)
    const shrubMat = new THREE.MeshStandardMaterial({ color: '#365314', roughness: 0.8 });
    const flowerMatYellow = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.5 });
    const flowerMatPurple = new THREE.MeshStandardMaterial({ color: '#a855f7', roughness: 0.5 });

    for (let i = 0; i < 28; i++) {
      const angle = (i * Math.PI * 2) / 28;
      const radius = 10 + (i % 6) * 3;
      const sx = Math.cos(angle) * radius + (Math.sin(i * 3) * 2);
      const sz = Math.sin(angle) * radius;

      // Don't place on walkway
      if (Math.abs(sx) < 3.2 && sz > -20 && sz < 30) continue;

      const shrubGroup = new THREE.Group();
      shrubGroup.position.set(sx, 0.35, sz);

      const bushGeo = new THREE.SphereGeometry(0.8, 8, 8);
      bushGeo.scale(1.2, 0.65, 1.1);
      const bush = new THREE.Mesh(bushGeo, shrubMat);
      shrubGroup.add(bush);

      // Flowering blossoms
      const flMat = i % 2 === 0 ? flowerMatYellow : flowerMatPurple;
      for (let f = 0; f < 5; f++) {
        const fl = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18), flMat);
        fl.position.set((Math.random() - 0.5) * 1.1, 0.4 + Math.random() * 0.3, (Math.random() - 0.5) * 1.1);
        shrubGroup.add(fl);
      }

      this.group.add(shrubGroup);
    }
  }

  private buildFloatingPollenAtmosphere(): void {
    // Sunlit pollen & honey dust motes
    const count = 400;
    this.pollenGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 60;
      positions[i * 3 + 1] = 0.5 + Math.random() * 6.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }

    this.pollenGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const pollenMat = new THREE.PointsMaterial({
      color: 0xffe066,
      size: 0.08,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending
    });

    this.pollenParticles = new THREE.Points(this.pollenGeo, pollenMat);
    this.group.add(this.pollenParticles);
  }

  public update(delta: number): void {
    // Gentle drifting of sunlit pollen particles
    if (this.pollenGeo) {
      const pos = this.pollenGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - delta * 0.08;
        let x = pos.getX(i) + Math.sin(performance.now() * 0.001 + i) * delta * 0.04;
        if (y < 0.2) y = 6.5;
        pos.setY(i, y);
        pos.setX(i, x);
      }
      pos.needsUpdate = true;
    }
  }
}
