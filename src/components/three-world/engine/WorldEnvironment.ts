import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
import { AssetLoader } from './AssetLoader';
import { InteractionSystem } from './InteractionSystem';
import { WorldCollider } from './CharacterController';

export type FarmZoneId = 'entrance' | 'apiary' | 'extraction' | 'packaging' | 'showroom';

export class WorldEnvironment {
  public group = new THREE.Group();
  public colliders: WorldCollider[] = [];
  private pollenParticles: THREE.Points | null = null;
  private pollenGeo: THREE.BufferGeometry | null = null;
  private lanternGlowMeshes: THREE.Mesh[] = [];

  constructor(
    interaction?: InteractionSystem,
    onNavigateZone?: (zone: FarmZoneId) => void
  ) {
    this.buildAtmosphereAndLighting();
    this.buildTerrain();
    this.buildDistantHills();
    this.buildFlagstonePathways();
    this.buildTimberEntranceArch();
    this.buildDirectionalSignpost(interaction, onNavigateZone);
    this.buildRusticFences();
    this.buildAcaciaAndNeemTrees();
    this.buildFloraAndWildflowers();
    this.buildFloatingPollenAtmosphere();
  }

  private buildAtmosphereAndLighting(): void {
    // 1. Calibrated Golden-Hour Sunlight (leaves shadow troughs rich, avoids blowout)
    const sunLight = new THREE.DirectionalLight(0xffe6b8, 2.1);
    sunLight.position.set(34, 28, -26);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 165;
    sunLight.shadow.bias = -0.00035;
    sunLight.shadow.normalBias = 0.02;
    sunLight.shadow.radius = 2.2;

    const d = 46;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    this.group.add(sunLight);

    // 2. Balanced Sky/Earth Hemisphere Fill (PMREM HDRI handles primary IBL reflections)
    const hemiLight = new THREE.HemisphereLight(0xf6e6c9, 0x5c462b, 0.52);
    hemiLight.position.set(0, 50, 0);
    this.group.add(hemiLight);

    const ambientLight = new THREE.AmbientLight(0xffe6be, 0.16);
    this.group.add(ambientLight);
  }

  private buildTerrain(): void {
    const grassPBR = AssetLoader.loadPBRTextureSet(
      '/textures/aerial_grass_rock/aerial_grass_rock_diff_1k.jpg',
      '/textures/aerial_grass_rock/aerial_grass_rock_nor_1k.jpg',
      '/textures/aerial_grass_rock/aerial_grass_rock_rough_1k.jpg',
      20,
      20
    );

    const terrainGeo = new THREE.PlaneGeometry(150, 150, 80, 80);
    terrainGeo.rotateX(-Math.PI / 2);

    const pos = terrainGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dist = Math.sqrt(x * x + z * z);

      const onMainPath = Math.abs(x) < 4.5 && z > -28 && z < 34;
      const onApiaryPad = x < -8 && x > -26 && z > -10 && z < 8;
      const onExtractionPad = x > 8 && x < 36 && z > -10 && z < 16;
      const onShowroomPad = dist < 13 || (Math.abs(x) < 12 && z > 14 && z < 36);

      let elevation = 0;
      if (!onMainPath && !onApiaryPad && !onExtractionPad && !onShowroomPad) {
        elevation += Math.sin(x * 0.06) * Math.cos(z * 0.06) * 0.42;
        elevation += Math.sin(x * 0.15 + 1.1) * Math.cos(z * 0.13) * 0.18;
        if (dist > 34) {
          elevation += Math.pow((dist - 34) / 16, 1.55) * 2.1;
        }
      }
      pos.setY(i, elevation);
    }
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: grassPBR.diffuse,
      normalMap: grassPBR.normal,
      roughnessMap: grassPBR.roughness,
      color: 0x8fb36b,
      roughness: 0.9,
      metalness: 0.0
    });

    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.group.add(terrainMesh);
  }

  private buildDistantHills(): void {
    // Textured rolling countryside ridges blending softly into the golden fog & HDRI horizon
    const hillPBR = AssetLoader.loadPBRTextureSet(
      '/textures/aerial_grass_rock/aerial_grass_rock_diff_1k.jpg',
      '/textures/aerial_grass_rock/aerial_grass_rock_nor_1k.jpg',
      '/textures/aerial_grass_rock/aerial_grass_rock_rough_1k.jpg',
      24,
      4
    );

    const layers = [
      { radius: 82, height: 11, color: 0x5c7545, y: 2.5 },
      { radius: 108, height: 18, color: 0x4f684e, y: 4.5 }
    ];

    layers.forEach((layer, layerIdx) => {
      const hillGeo = new THREE.CylinderGeometry(layer.radius, layer.radius + 16, layer.height, 64, 4, true);
      const pos = hillGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const angle = Math.atan2(pos.getZ(i), pos.getX(i));
        const t = (y + layer.height / 2) / layer.height;
        const undulation =
          (Math.sin(angle * 4 + layerIdx * 1.4) * 3.4 +
            Math.cos(angle * 9 - layerIdx) * 1.8 +
            Math.sin(angle * 17) * 0.7) *
          t;
        pos.setY(i, y + undulation);
      }
      hillGeo.computeVertexNormals();

      const hillMat = new THREE.MeshStandardMaterial({
        map: hillPBR.diffuse,
        normalMap: hillPBR.normal,
        color: layer.color,
        roughness: 0.95,
        side: THREE.DoubleSide
      });
      const hill = new THREE.Mesh(hillGeo, hillMat);
      hill.position.y = layer.y;
      this.group.add(hill);
    });
  }

  private buildFlagstonePathways(): void {
    const pathPBR = AssetLoader.loadPBRTextureSet(
      '/textures/cobblestone_large_01/cobblestone_large_01_diff_1k.jpg',
      '/textures/cobblestone_large_01/cobblestone_large_01_nor_1k.jpg',
      '/textures/cobblestone_large_01/cobblestone_large_01_rough_1k.jpg',
      3,
      16
    );

    const pMat = new THREE.MeshStandardMaterial({
      map: pathPBR.diffuse,
      normalMap: pathPBR.normal,
      roughnessMap: pathPBR.roughness,
      roughness: 0.82,
      metalness: 0.03
    });

    const mainGeo = new THREE.PlaneGeometry(4.4, 56, 12, 32);
    mainGeo.rotateX(-Math.PI / 2);
    const mainPath = new THREE.Mesh(mainGeo, pMat);
    mainPath.position.set(0, 0.035, 1);
    mainPath.receiveShadow = true;
    this.group.add(mainPath);

    // Chiseled cobblestone border stones textured with stone PBR
    const stonePBR = AssetLoader.loadPBRTextureSet(
      '/textures/rustic_stone_wall_02/rustic_stone_wall_02_diff_1k.jpg',
      '/textures/rustic_stone_wall_02/rustic_stone_wall_02_nor_1k.jpg',
      '/textures/rustic_stone_wall_02/rustic_stone_wall_02_rough_1k.jpg',
      1,
      1
    );
    const curbStoneMat = new THREE.MeshStandardMaterial({
      map: stonePBR.diffuse,
      normalMap: stonePBR.normal,
      roughnessMap: stonePBR.roughness,
      roughness: 0.88
    });
    const curbGeo = new THREE.BoxGeometry(0.26, 0.11, 0.65);
    for (let z = -25; z <= 16; z += 0.74) {
      [-2.28, 2.28].forEach((cx) => {
        const curb = new THREE.Mesh(curbGeo, curbStoneMat);
        curb.position.set(cx + (Math.random() - 0.5) * 0.04, 0.04, z);
        curb.rotation.y = (Math.random() - 0.5) * 0.08;
        curb.receiveShadow = true;
        curb.castShadow = true;
        this.group.add(curb);
      });
    }

    const branchPBR = AssetLoader.loadPBRTextureSet(
      '/textures/cobblestone_large_01/cobblestone_large_01_diff_1k.jpg',
      '/textures/cobblestone_large_01/cobblestone_large_01_nor_1k.jpg',
      '/textures/cobblestone_large_01/cobblestone_large_01_rough_1k.jpg',
      2,
      8
    );
    const branchMat = new THREE.MeshStandardMaterial({
      map: branchPBR.diffuse,
      normalMap: branchPBR.normal,
      roughnessMap: branchPBR.roughness,
      roughness: 0.82
    });

    const addBranch = (w: number, len: number, x: number, z: number, rotY: number) => {
      const geo = new THREE.PlaneGeometry(w, len);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, branchMat);
      mesh.position.set(x, 0.03, z);
      mesh.rotation.y = rotY;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };

    addBranch(3.0, 16, -8.2, -2.5, Math.PI / 2.15);
    addBranch(3.0, 16, 8.2, -2.5, -Math.PI / 2.15);
    addBranch(2.8, 15, 21.5, 3.0, -Math.PI / 4);
    addBranch(2.8, 25, 14.5, 16.5, -Math.PI / 3.1);

    // Real 3D Grass Clumps & Pollinator Flowers along the stone pathway borders
    if (typeof window !== 'undefined') {
      AssetLoader.loadGLTF('/models/grass_medium_01/grass_medium_01.gltf')
        .then((grass) => {
          AssetLoader.normalizeToHeight(grass, 0.34);
          for (let z = -22; z <= 15; z += 2.6) {
            [-2.6, 2.6].forEach((gx) => {
              const g = grass.clone();
              g.position.set(gx + (Math.random() - 0.5) * 0.25, 0, z + (Math.random() - 0.5) * 0.6);
              g.rotation.y = Math.random() * Math.PI * 2;
              this.group.add(g);
            });
          }
        })
        .catch(() => {});

      AssetLoader.loadGLTF('/models/flower_gazania/flower_gazania.gltf')
        .then((flower) => {
          const flowerPositions = [
            [-2.9, -16.5, 0.85], [2.9, -16.5, 0.85],
            [-2.8, -14.0, 0.9], [2.8, -14.2, 0.78],
            [-2.9, -10.5, 0.82], [2.9, -10.5, 0.9],
            [-2.8, -6.5, 0.85], [2.8, -6.5, 0.85],
            [-2.8, 4.5, 0.9], [2.8, 4.5, 0.8],
            [-2.8, 10.5, 0.85], [2.8, 10.5, 0.9]
          ];
          flowerPositions.forEach(([fx, fz, sc]) => {
            const fl = flower.clone();
            fl.scale.set(sc, sc, sc);
            fl.position.set(fx, 0.01, fz);
            fl.rotation.y = fx * 0.7;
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
      4
    );
    const stonePBR = AssetLoader.loadPBRTextureSet(
      '/textures/rustic_stone_wall_02/rustic_stone_wall_02_diff_1k.jpg',
      '/textures/rustic_stone_wall_02/rustic_stone_wall_02_nor_1k.jpg',
      '/textures/rustic_stone_wall_02/rustic_stone_wall_02_rough_1k.jpg',
      2,
      3
    );
    const roofTilePBR = AssetLoader.loadPBRTextureSet(
      '/textures/clay_roof_tiles_02/clay_roof_tiles_02_diff_1k.jpg',
      '/textures/clay_roof_tiles_02/clay_roof_tiles_02_nor_1k.jpg',
      '/textures/clay_roof_tiles_02/clay_roof_tiles_02_rough_1k.jpg',
      4,
      1
    );

    const timberMat = new THREE.MeshStandardMaterial({
      map: woodPBR.diffuse,
      normalMap: woodPBR.normal,
      roughnessMap: woodPBR.roughness,
      roughness: 0.72,
      metalness: 0.04,
      color: 0x7a4b29
    });

    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x1c1917,
      metalness: 0.85,
      roughness: 0.35
    });

    const stoneMat = new THREE.MeshStandardMaterial({
      map: stonePBR.diffuse,
      normalMap: stonePBR.normal,
      roughnessMap: stonePBR.roughness,
      roughness: 0.88,
      metalness: 0.02
    });

    const tileMat = new THREE.MeshStandardMaterial({
      map: roofTilePBR.diffuse,
      normalMap: roofTilePBR.normal,
      roughnessMap: roofTilePBR.roughness,
      roughness: 0.78,
      metalness: 0.04
    });

    const archGroup = new THREE.Group();
    archGroup.position.set(0, 0, -18);

    // 1. Fieldstone Gate Pillars with Molded Sandstone Capstones
    [-3.15, 3.15].forEach((px) => {
      const baseFoot = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.36, 1.38), stoneMat);
      baseFoot.position.set(px, 0.18, 0);
      baseFoot.castShadow = true;
      baseFoot.receiveShadow = true;
      archGroup.add(baseFoot);

      const pillarBody = new THREE.Mesh(new THREE.BoxGeometry(1.14, 3.15, 1.14), stoneMat);
      pillarBody.position.set(px, 1.9, 0);
      pillarBody.castShadow = true;
      pillarBody.receiveShadow = true;
      archGroup.add(pillarBody);

      const capStone = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.22, 1.3), stoneMat);
      capStone.position.set(px, 3.55, 0);
      capStone.castShadow = true;
      archGroup.add(capStone);

      const topPost = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.25, 0.44), timberMat);
      topPost.position.set(px, 4.25, 0);
      topPost.castShadow = true;
      archGroup.add(topPost);

      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.25, 0.26), timberMat);
      brace.position.set(px > 0 ? px - 0.52 : px + 0.52, 4.22, 0);
      brace.rotation.z = px > 0 ? -Math.PI / 4 : Math.PI / 4;
      brace.castShadow = true;
      archGroup.add(brace);

      // Wrought-iron lantern wall bracket
      const bracketX = px > 0 ? px - 0.32 : px + 0.32;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.46), ironMat);
      arm.position.set(bracketX, 3.16, -0.68);
      archGroup.add(arm);

      const lanternLight = new THREE.PointLight(0xffb347, 2.6, 10, 1.4);
      lanternLight.position.set(bracketX, 2.82, -0.86);
      archGroup.add(lanternLight);

      const glowBulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 10, 8),
        new THREE.MeshStandardMaterial({
          color: 0xfff0c0,
          emissive: new THREE.Color(0xffaa33),
          emissiveIntensity: 3.0
        })
      );
      glowBulb.position.set(bracketX, 2.82, -0.86);
      archGroup.add(glowBulb);
      this.lanternGlowMeshes.push(glowBulb);
    });

    // Load Real Poly Haven 3D Lanterns & Natural Stone Boulders at Gate Pillars
    if (typeof window !== 'undefined') {
      AssetLoader.loadGLTF('/models/Lantern_01/Lantern_01.gltf')
        .then((lantern) => {
          AssetLoader.normalizeToHeight(lantern, 0.58);
          [-3.15 + 0.32, 3.15 - 0.32].forEach((lx) => {
            const l = lantern.clone();
            l.position.set(lx, 2.58, -0.86);
            archGroup.add(l);
          });
        })
        .catch(() => {});

      AssetLoader.loadGLTF('/models/namaqualand_boulder_02/namaqualand_boulder_02.gltf')
        .then((boulder) => {
          AssetLoader.normalizeToHeight(boulder, 0.45);
          [-4.05, 4.05].forEach((bx, idx) => {
            const b = boulder.clone();
            b.position.set(bx, 0, -0.65);
            b.rotation.y = idx * 1.9 + 0.4;
            archGroup.add(b);
          });
        })
        .catch(() => {});

      // Replace primitive sphere vines with real 3D Poly Haven Periwinkle & Fern botanical clusters!
      AssetLoader.loadGLTF('/models/periwinkle_plant/periwinkle_plant.gltf')
        .then((vine) => {
          AssetLoader.normalizeToHeight(vine, 0.65);
          const anchors: [number, number, number, number][] = [
            [-3.5, 4.65, -0.75, 0.3],
            [-2.4, 4.95, -0.65, 1.1],
            [-1.1, 5.05, -0.58, 2.2],
            [1.1, 5.05, -0.58, 0.8],
            [2.4, 4.95, -0.65, 1.9],
            [3.5, 4.65, -0.75, 2.7],
            [-3.2, 3.55, -0.58, 0.5],
            [3.2, 3.55, -0.58, 2.1]
          ];
          anchors.forEach(([vx, vy, vz, rot]) => {
            const cl = vine.clone();
            cl.position.set(vx, vy, vz);
            cl.rotation.y = rot;
            cl.rotation.x = 0.25;
            archGroup.add(cl);
          });
        })
        .catch(() => {});

      AssetLoader.loadGLTF('/models/fern_02/fern_02.gltf')
        .then((fern) => {
          AssetLoader.normalizeToHeight(fern, 0.65);
          [-3.75, 3.75].forEach((fx, i) => {
            const f = fern.clone();
            f.position.set(fx, 0, -0.95);
            f.rotation.y = i * 1.4;
            archGroup.add(f);
          });
        })
        .catch(() => {});
    }

    // 2. Open Slatted Wooden Double Gates
    [-1, 1].forEach((side) => {
      const gatePivot = new THREE.Group();
      gatePivot.position.set(side * 2.52, 0.1, 0.2);
      gatePivot.rotation.y = side * -1.08;

      const gateWidth = 2.05;
      const gateHeight = 1.95;

      [0.28, 1.0, 1.78].forEach((ry) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(gateWidth, 0.12, 0.08), timberMat);
        rail.position.set(-side * (gateWidth / 2), ry, 0);
        rail.castShadow = true;
        gatePivot.add(rail);
      });

      const slatCount = 8;
      for (let s = 0; s < slatCount; s++) {
        const sx = -side * (0.16 + (s * (gateWidth - 0.32)) / (slatCount - 1));
        const slatH = gateHeight - Math.abs(s - (slatCount - 1) / 2) * 0.06;
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.14, slatH, 0.05), timberMat);
        slat.position.set(sx, slatH / 2 + 0.08, 0);
        slat.castShadow = true;
        gatePivot.add(slat);
      }

      [0.32, 1.74].forEach((hy) => {
        const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.1), ironMat);
        hinge.position.set(-side * 0.22, hy, 0);
        gatePivot.add(hinge);
      });

      archGroup.add(gatePivot);
    });

    // 3. Timber Crossbeam & Terracotta PBR Barrel-Tile Gable Roof
    const beam = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.48, 0.62), timberMat);
    beam.position.set(0, 4.78, 0);
    beam.castShadow = true;
    archGroup.add(beam);

    [-1, 1].forEach((slopeSide) => {
      const slopeGroup = new THREE.Group();
      slopeGroup.position.set(0, 5.18, slopeSide * 0.56);
      slopeGroup.rotation.x = slopeSide * 0.36;

      const deck = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.1, 1.35), timberMat);
      deck.castShadow = true;
      slopeGroup.add(deck);

      const tileGeo = new THREE.CylinderGeometry(0.11, 0.12, 1.38, 10, 1, false, 0, Math.PI);
      tileGeo.rotateX(Math.PI / 2);
      for (let tx = -4.1; tx <= 4.15; tx += 0.25) {
        const tile = new THREE.Mesh(tileGeo, tileMat);
        tile.position.set(tx, 0.06, 0);
        tile.castShadow = true;
        slopeGroup.add(tile);
      }
      archGroup.add(slopeGroup);
    });

    const ridgeGeo = new THREE.CylinderGeometry(0.14, 0.14, 8.9, 12);
    ridgeGeo.rotateZ(Math.PI / 2);
    const ridge = new THREE.Mesh(ridgeGeo, tileMat);
    ridge.position.set(0, 5.46, 0);
    ridge.castShadow = true;
    archGroup.add(ridge);

    // 4. Suspended Carved Walnut Signboard
    const signTex = TextureGenerator.createArchSignboardTexture();
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.42,
      metalness: 0.08
    });
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(4.3, 1.48, 0.14), [
      timberMat, timberMat, timberMat, timberMat, signMat, signMat
    ]);
    signBoard.position.set(0, 3.65, 0);
    signBoard.castShadow = true;
    archGroup.add(signBoard);

    [-1.7, 1.7].forEach((cx) => {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), ironMat);
      chain.position.set(cx, 4.55, 0);
      archGroup.add(chain);
    });

    this.group.add(archGroup);

    this.colliders.push({
      min: new THREE.Vector3(-3.9, 0, -18.8),
      max: new THREE.Vector3(-2.45, 5.0, -17.2)
    });
    this.colliders.push({
      min: new THREE.Vector3(2.45, 0, -18.8),
      max: new THREE.Vector3(3.9, 5.0, -17.2)
    });
  }

  private buildDirectionalSignpost(
    interaction?: InteractionSystem,
    onNavigateZone?: (zone: FarmZoneId) => void
  ): void {
    const woodPBR = AssetLoader.loadPBRTextureSet(
      '/textures/brown_planks_08/brown_planks_08_diff_1k.jpg',
      '/textures/brown_planks_08/brown_planks_08_nor_1k.jpg',
      '/textures/brown_planks_08/brown_planks_08_rough_1k.jpg',
      1,
      2
    );
    const postMat = new THREE.MeshStandardMaterial({
      map: woodPBR.diffuse,
      normalMap: woodPBR.normal,
      roughnessMap: woodPBR.roughness,
      roughness: 0.8,
      color: 0x6b4226
    });

    const signpostGroup = new THREE.Group();
    signpostGroup.position.set(2.95, 0, -13.2);
    signpostGroup.rotation.y = -0.25;

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.75, 10), postMat);
    post.position.y = 1.375;
    post.castShadow = true;
    signpostGroup.add(post);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.18, 8), postMat);
    cap.position.y = 2.82;
    signpostGroup.add(cap);

    const planks: {
      zone: FarmZoneId;
      label: string;
      icon: string;
      y: number;
      yaw: number;
    }[] = [
      { zone: 'apiary', label: 'Apiary', icon: '🐝', y: 2.38, yaw: 0.16 },
      { zone: 'extraction', label: 'Extraction', icon: '⚙', y: 1.98, yaw: -0.1 },
      { zone: 'packaging', label: 'Packaging', icon: '🍯', y: 1.58, yaw: -0.05 },
      { zone: 'showroom', label: 'Showroom', icon: '✦', y: 1.18, yaw: 0.06 }
    ];

    planks.forEach((p) => {
      const tex = TextureGenerator.createSignpostPlankTexture(p.label, p.icon);
      const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.48 });
      const plankMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.55, 0.3, 0.06),
        [postMat, postMat, postMat, postMat, faceMat, faceMat]
      );
      plankMesh.position.set(0.62, p.y, 0.13);
      plankMesh.rotation.y = p.yaw;
      plankMesh.castShadow = true;
      signpostGroup.add(plankMesh);

      if (interaction && onNavigateZone) {
        interaction.register({
          id: `signpost-${p.zone}`,
          name: `${p.label} Zone`,
          actionPrompt: `Press [E] or Click to Visit ${p.label}`,
          mesh: plankMesh,
          position: new THREE.Vector3(2.95, p.y, -13.2),
          radius: 3.4,
          type: 'action',
          onInteract: () => onNavigateZone(p.zone)
        });
      }
    });

    this.group.add(signpostGroup);

    this.colliders.push({
      min: new THREE.Vector3(2.6, 0, -13.6),
      max: new THREE.Vector3(3.3, 2.8, -12.8)
    });
  }

  private buildRusticFences(): void {
    const cedarTex = TextureGenerator.createWoodTexture('cedar');
    const postMat = new THREE.MeshStandardMaterial({ map: cedarTex, roughness: 0.82 });
    const railMat = new THREE.MeshStandardMaterial({ map: cedarTex, roughness: 0.78 });

    const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.35, 8);
    const railGeo = new THREE.BoxGeometry(3.5, 0.09, 0.05);

    const fenceLines = [
      { startX: -3.8, startZ: -18, endX: -28, endZ: -18 },
      { startX: 3.8, startZ: -18, endX: 28, endZ: -18 }
    ];

    fenceLines.forEach((line) => {
      const len = Math.abs(line.endX - line.startX);
      const count = Math.floor(len / 3.4);
      const dir = Math.sign(line.endX - line.startX);

      for (let i = 0; i <= count; i++) {
        const x = line.startX + i * 3.4 * dir;
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(x, 0.675, line.startZ);
        post.castShadow = true;
        this.group.add(post);

        if (i < count) {
          const railTop = new THREE.Mesh(railGeo, railMat);
          railTop.position.set(x + 1.7 * dir, 1.02, line.startZ);
          railTop.castShadow = true;
          this.group.add(railTop);

          const railBottom = new THREE.Mesh(railGeo, railMat);
          railBottom.position.set(x + 1.7 * dir, 0.55, line.startZ);
          railBottom.castShadow = true;
          this.group.add(railBottom);
        }
      }
    });

    this.colliders.push({
      min: new THREE.Vector3(-28, 0, -18.5),
      max: new THREE.Vector3(-3.8, 1.6, -17.5)
    });
    this.colliders.push({
      min: new THREE.Vector3(3.8, 0, -18.5),
      max: new THREE.Vector3(28, 1.6, -17.5)
    });
  }

  private buildAcaciaAndNeemTrees(): void {
    const barkTex = TextureGenerator.createBarkTexture();
    const trunkMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.92 });

    const treePositions: [number, number, number, number][] = [
      [-10, 0, -14, 1.15],
      [11, 0, -14, 1.1],
      [-23, 0, -11, 1.25],
      [-24, 0, 9, 1.2],
      [-16, 0, 19, 1.1],
      [14, 0, 14, 1.15],
      [25, 0, -13, 1.25],
      [33, 0, 16, 1.15],
      [-7, 0, -23, 1.05],
      [8, 0, -23, 1.05]
    ];

    const treeGroups: THREE.Group[] = [];
    treePositions.forEach(([tx, ty, tz, scale], idx) => {
      const treeGroup = new THREE.Group();
      treeGroup.position.set(tx, ty, tz);
      treeGroup.scale.set(scale, scale, scale);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 3.4, 12), trunkMat);
      trunk.position.y = 1.7;
      trunk.castShadow = true;
      treeGroup.add(trunk);

      for (let b = 0; b < 4; b++) {
        const bAngle = (b * Math.PI * 2) / 4 + idx * 0.7;
        const bough = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.2, 2.2, 8), trunkMat);
        bough.position.set(Math.cos(bAngle) * 0.52, 3.1, Math.sin(bAngle) * 0.52);
        bough.rotation.z = Math.cos(bAngle) * 0.52;
        bough.rotation.x = Math.sin(bAngle) * 0.52;
        bough.castShadow = true;
        treeGroup.add(bough);
      }

      this.group.add(treeGroup);
      treeGroups.push(treeGroup);

      this.colliders.push({
        min: new THREE.Vector3(tx - 0.65, 0, tz - 0.65),
        max: new THREE.Vector3(tx + 0.65, 4.0, tz + 0.65)
      });
    });

    // Dense organic leafy tree crowns combining multi-angle leaf cards + 3D fern/shrub foliage
    const leafTex = TextureGenerator.createLeafCanopyTexture();
    const leafMat = new THREE.MeshStandardMaterial({
      map: leafTex,
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.0,
      color: 0x6fa148
    });

    treeGroups.forEach((tg, idx) => {
      const crown = new THREE.Group();
      crown.position.set(0, 3.85, 0);

      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3 + idx * 0.5;
        const card = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.7), leafMat);
        card.position.set(Math.cos(ang) * 0.75, (i % 2) * 0.35, Math.sin(ang) * 0.75);
        card.rotation.y = ang;
        card.rotation.x = i % 2 === 0 ? 0.22 : -0.18;
        card.castShadow = true;
        crown.add(card);
      }

      const cap = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), leafMat);
      cap.rotation.x = -Math.PI / 2;
      cap.position.y = 0.65;
      cap.castShadow = true;
      crown.add(cap);

      tg.add(crown);
    });
  }

  private buildFloraAndWildflowers(): void {
    // Load real 3D Poly Haven Shrubs, Ferns & Wildflowers (no 2D planes or sphere buds!)
    if (typeof window === 'undefined') return;

    Promise.all([
      AssetLoader.loadGLTF('/models/shrub_03/shrub_03.gltf').then((m) => {
        AssetLoader.normalizeToHeight(m, 0.95);
        return m;
      }),
      AssetLoader.loadGLTF('/models/flower_ursinia/flower_ursinia.gltf').then((m) => {
        AssetLoader.normalizeToHeight(m, 0.45);
        return m;
      }),
      AssetLoader.loadGLTF('/models/periwinkle_plant/periwinkle_plant.gltf').then((m) => {
        AssetLoader.normalizeToHeight(m, 0.55);
        return m;
      })
    ])
      .then(([shrubAsset, ursiniaAsset, periwinkleAsset]) => {
        for (let i = 0; i < 32; i++) {
          const angle = (i * Math.PI * 2) / 32;
          const radius = 8.5 + (i % 6) * 3.5;
          const sx = Math.cos(angle) * radius + Math.sin(i * 2.4) * 2.0;
          const sz = Math.sin(angle) * radius;

          if (Math.abs(sx) < 3.6 && sz > -24 && sz < 32) continue;
          if (Math.abs(sx - 16) < 7.5 && Math.abs(sz + 2) < 6.5) continue;
          if (Math.abs(sx - 27) < 7.5 && Math.abs(sz - 8) < 6.5) continue;
          if (Math.abs(sx + 16) < 7.5 && Math.abs(sz + 2) < 6.5) continue;

          const pick = i % 3 === 0 ? shrubAsset : i % 3 === 1 ? periwinkleAsset : ursiniaAsset;
          const plant = pick.clone();
          plant.position.set(sx, 0, sz);
          plant.rotation.y = i * 1.1;
          const s = 0.85 + (i % 4) * 0.12;
          plant.scale.multiplyScalar(s);
          this.group.add(plant);
        }
      })
      .catch(() => {});
  }

  private buildFloatingPollenAtmosphere(): void {
    const count = 320;
    this.pollenGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 65;
      positions[i * 3 + 1] = 0.5 + Math.random() * 5.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }

    this.pollenGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const pollenMat = new THREE.PointsMaterial({
      color: 0xffe484,
      size: 0.055,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending
    });

    this.pollenParticles = new THREE.Points(this.pollenGeo, pollenMat);
    this.group.add(this.pollenParticles);
  }

  public update(delta: number): void {
    const now = performance.now() * 0.001;
    if (this.pollenGeo) {
      const pos = this.pollenGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - delta * 0.06;
        const x = pos.getX(i) + Math.sin(now + i) * delta * 0.03;
        if (y < 0.25) y = 5.5;
        pos.setY(i, y);
        pos.setX(i, x);
      }
      pos.needsUpdate = true;
    }

    this.lanternGlowMeshes.forEach((mesh, idx) => {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 2.6 + Math.sin(now * 6.5 + idx * 2.1) * 0.3;
    });
  }
}
