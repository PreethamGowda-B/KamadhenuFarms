import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
import { WorldCollider } from './CharacterController';

export class WorldEnvironment {
  public group = new THREE.Group();
  public colliders: WorldCollider[] = [];

  constructor() {
    this.buildTerrain();
    this.buildPathways();
    this.buildFarmEntrance();
    this.buildFences();
    this.buildFloraAndTrees();
    this.buildLighting();
  }

  private buildTerrain(): void {
    const grassTex = TextureGenerator.createGrassTexture();
    grassTex.repeat.set(24, 24);

    const terrainGeo = new THREE.PlaneGeometry(90, 90, 48, 48);
    terrainGeo.rotateX(-Math.PI / 2);

    // Subtle gentle rolling terrain height displacement
    const pos = terrainGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      // Gentle slope upwards towards edges
      const dist = Math.sqrt(x * x + z * z);
      const roll = Math.sin(x * 0.12) * Math.cos(z * 0.12) * 0.45;
      const edgeRise = dist > 25 ? Math.pow((dist - 25) / 15, 1.8) * 1.5 : 0;
      pos.setY(i, roll + edgeRise);
    }
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      roughness: 0.9,
      metalness: 0.05,
    });

    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.group.add(terrainMesh);
  }

  private buildPathways(): void {
    const cobbleTex = TextureGenerator.createCobblestoneTexture();
    cobbleTex.repeat.set(2, 28);

    const pathMat = new THREE.MeshStandardMaterial({
      map: cobbleTex,
      roughness: 0.8,
      metalness: 0.1,
    });

    // Central main spine path from entrance (z:18) to showroom/packaging (z:-24)
    const spineGeo = new THREE.PlaneGeometry(3.2, 44);
    spineGeo.rotateX(-Math.PI / 2);
    const spine = new THREE.Mesh(spineGeo, pathMat);
    spine.position.set(0, 0.02, -2);
    spine.receiveShadow = true;
    this.group.add(spine);

    // Lateral path to Beekeeping apiary (left, x:-16)
    const apiaryPathGeo = new THREE.PlaneGeometry(16, 2.6);
    apiaryPathGeo.rotateX(-Math.PI / 2);
    const apiaryPath = new THREE.Mesh(apiaryPathGeo, pathMat);
    apiaryPath.position.set(-8, 0.025, 0);
    apiaryPath.receiveShadow = true;
    this.group.add(apiaryPath);

    // Lateral path to Extraction room (right, x:16)
    const extractPathGeo = new THREE.PlaneGeometry(16, 2.6);
    extractPathGeo.rotateX(-Math.PI / 2);
    const extractPath = new THREE.Mesh(extractPathGeo, pathMat);
    extractPath.position.set(8, 0.025, 0);
    extractPath.receiveShadow = true;
    this.group.add(extractPath);

    // Branch to Packaging & Showroom
    const rearBranchGeo = new THREE.PlaneGeometry(28, 2.6);
    rearBranchGeo.rotateX(-Math.PI / 2);
    const rearBranch = new THREE.Mesh(rearBranchGeo, pathMat);
    rearBranch.position.set(0, 0.025, -18);
    rearBranch.receiveShadow = true;
    this.group.add(rearBranch);
  }

  private buildFarmEntrance(): void {
    const woodTex = TextureGenerator.createWoodTexture('oak');
    const woodMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.65,
    });

    // Grand Entrance Archway
    const pillarGeo = new THREE.BoxGeometry(0.7, 4.6, 0.7);
    const leftPillar = new THREE.Mesh(pillarGeo, woodMat);
    leftPillar.position.set(-3.2, 2.3, 16);
    leftPillar.castShadow = true;
    leftPillar.receiveShadow = true;
    this.group.add(leftPillar);
    this.colliders.push({
      min: new THREE.Vector3(-3.6, 0, 15.6),
      max: new THREE.Vector3(-2.8, 5, 16.4),
    });

    const rightPillar = new THREE.Mesh(pillarGeo, woodMat);
    rightPillar.position.set(3.2, 2.3, 16);
    rightPillar.castShadow = true;
    rightPillar.receiveShadow = true;
    this.group.add(rightPillar);
    this.colliders.push({
      min: new THREE.Vector3(2.8, 0, 15.6),
      max: new THREE.Vector3(3.6, 5, 16.4),
    });

    // Crossbeam
    const beamGeo = new THREE.BoxGeometry(7.6, 0.6, 0.8);
    const beam = new THREE.Mesh(beamGeo, woodMat);
    beam.position.set(0, 4.3, 16);
    beam.castShadow = true;
    this.group.add(beam);

    // Carved Brand Signboard
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 1024;
    signCanvas.height = 256;
    const ctx = signCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#2d1804';
      ctx.fillRect(0, 0, 1024, 256);

      // Gold border
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 8;
      ctx.strokeRect(16, 16, 992, 224);

      // Brand text
      ctx.fillStyle = '#fce5a2';
      ctx.font = 'bold 52px serif';
      ctx.textAlign = 'center';
      ctx.fillText('KAMADHENU HONEY FARMS', 512, 105);

      ctx.font = 'italic 32px serif';
      ctx.fillStyle = '#e8b84d';
      ctx.fillText('Pure & Natural Farm Harvest · Est. 2016 · Taverekere, Bangalore', 512, 165);
    }
    const signTex = new THREE.CanvasTexture(signCanvas);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.4,
      metalness: 0.1,
    });
    const signMesh = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.4, 0.12), signMat);
    signMesh.position.set(0, 3.4, 16);
    signMesh.castShadow = true;
    this.group.add(signMesh);

    // Welcome planters on both sides of entrance
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#7a7672', roughness: 0.8 });
    const potGeo = new THREE.CylinderGeometry(0.7, 0.5, 0.9, 12);
    const leftPot = new THREE.Mesh(potGeo, stoneMat);
    leftPot.position.set(-2.2, 0.45, 15);
    this.group.add(leftPot);

    const rightPot = new THREE.Mesh(potGeo, stoneMat);
    rightPot.position.set(2.2, 0.45, 15);
    this.group.add(rightPot);
  }

  private buildFences(): void {
    const woodTex = TextureGenerator.createWoodTexture('cedar');
    const fenceMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.7 });

    const postGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.3, 8);
    const railGeo = new THREE.BoxGeometry(3.0, 0.1, 0.06);

    const buildFenceSegment = (start: THREE.Vector3, end: THREE.Vector3) => {
      const dist = start.distanceTo(end);
      const steps = Math.floor(dist / 3.0);
      const dir = end.clone().sub(start).normalize();

      for (let i = 0; i <= steps; i++) {
        const p = start.clone().add(dir.clone().multiplyScalar(i * 3.0));
        const post = new THREE.Mesh(postGeo, fenceMat);
        post.position.set(p.x, 0.65, p.z);
        post.castShadow = true;
        this.group.add(post);

        if (i < steps) {
          const rail1 = new THREE.Mesh(railGeo, fenceMat);
          const rail2 = new THREE.Mesh(railGeo, fenceMat);
          const mid = p.clone().add(dir.clone().multiplyScalar(1.5));
          const angle = Math.atan2(dir.x, dir.z);

          rail1.position.set(mid.x, 0.85, mid.z);
          rail1.rotation.y = angle + Math.PI / 2;
          rail2.position.set(mid.x, 0.45, mid.z);
          rail2.rotation.y = angle + Math.PI / 2;
          this.group.add(rail1);
          this.group.add(rail2);
        }
      }

      // Add box collider along fence line
      this.colliders.push({
        min: new THREE.Vector3(
          Math.min(start.x, end.x) - 0.4,
          0,
          Math.min(start.z, end.z) - 0.4
        ),
        max: new THREE.Vector3(
          Math.max(start.x, end.x) + 0.4,
          2.0,
          Math.max(start.z, end.z) + 0.4
        ),
      });
    };

    // Front fences on left and right of gate
    buildFenceSegment(new THREE.Vector3(-3.2, 0, 16), new THREE.Vector3(-35, 0, 16));
    buildFenceSegment(new THREE.Vector3(3.2, 0, 16), new THREE.Vector3(35, 0, 16));

    // Outer boundary fences
    buildFenceSegment(new THREE.Vector3(-35, 0, 16), new THREE.Vector3(-35, 0, -38));
    buildFenceSegment(new THREE.Vector3(35, 0, 16), new THREE.Vector3(35, 0, -38));
    buildFenceSegment(new THREE.Vector3(-35, 0, -38), new THREE.Vector3(35, 0, -38));
  }

  private buildFloraAndTrees(): void {
    const barkTex = TextureGenerator.createBarkTexture();
    const trunkMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.85 });

    // Leaf materials with warm golden blossoms
    const foliageMat = new THREE.MeshStandardMaterial({
      color: '#386b2b',
      roughness: 0.8,
    });
    const blossomMat = new THREE.MeshStandardMaterial({
      color: '#fff1a8', // Golden yellow acacia blossoms
      roughness: 0.6,
    });

    const createTree = (x: number, z: number, scale = 1.0) => {
      const tree = new THREE.Group();

      // Trunk
      const trunkGeo = new THREE.CylinderGeometry(0.28 * scale, 0.42 * scale, 3.8 * scale, 8);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.9 * scale;
      trunk.castShadow = true;
      tree.add(trunk);

      // Foliage blobs (cloud-like organic canopy)
      const offsets = [
        [0, 3.8, 0, 1.8],
        [-0.8, 3.4, 0.6, 1.4],
        [0.8, 3.5, -0.5, 1.4],
        [0, 4.4, 0.3, 1.3],
      ];
      offsets.forEach(([ox, oy, oz, r]) => {
        const leafGeo = new THREE.DodecahedronGeometry(r * scale, 1);
        const leaf = new THREE.Mesh(leafGeo, foliageMat);
        leaf.position.set(ox * scale, oy * scale, oz * scale);
        leaf.castShadow = true;
        tree.add(leaf);
      });

      // Wildflower blossom clusters on canopy
      for (let b = 0; b < 10; b++) {
        const blossom = new THREE.Mesh(new THREE.SphereGeometry(0.35 * scale, 6, 6), blossomMat);
        blossom.position.set(
          (Math.random() - 0.5) * 2.2 * scale,
          (3.0 + Math.random() * 1.5) * scale,
          (Math.random() - 0.5) * 2.2 * scale
        );
        tree.add(blossom);
      }

      tree.position.set(x, 0, z);
      this.group.add(tree);

      // Tree trunk collider
      this.colliders.push({
        min: new THREE.Vector3(x - 0.6 * scale, 0, z - 0.6 * scale),
        max: new THREE.Vector3(x + 0.6 * scale, 4, z + 0.6 * scale),
      });
    };

    // Plant trees across farm perimeter and grove
    const treePositions = [
      [-6, 14, 1.1],
      [6, 14, 1.05],
      [-12, 10, 1.2],
      [12, 10, 1.15],
      [-22, 6, 1.3],
      [22, 6, 1.25],
      [-26, -10, 1.4],
      [26, -10, 1.3],
      [-22, -26, 1.2],
      [22, -26, 1.2],
      [-8, -32, 1.3],
      [8, -32, 1.3],
      [0, -32, 1.1],
    ];
    treePositions.forEach(([x, z, s]) => createTree(x, z, s));
  }

  private buildLighting(): void {
    // 1. Natural sunlight with soft cascaded shadow maps
    const sunLight = new THREE.DirectionalLight('#fff5dd', 2.4);
    sunLight.position.set(24, 38, 28);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 90;
    sunLight.shadow.camera.left = -35;
    sunLight.shadow.camera.right = 35;
    sunLight.shadow.camera.top = 35;
    sunLight.shadow.camera.bottom = -35;
    sunLight.shadow.bias = -0.0004;
    this.group.add(sunLight);

    // 2. Warm ambient bounce light (sky + ground reflection)
    const hemiLight = new THREE.HemisphereLight('#87ceeb', '#4a6b32', 0.85);
    this.group.add(hemiLight);

    // 3. Subtle warm golden fill for farm ambiance
    const fillLight = new THREE.DirectionalLight('#ffd580', 0.6);
    fillLight.position.set(-20, 15, -20);
    this.group.add(fillLight);
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
  }
}
