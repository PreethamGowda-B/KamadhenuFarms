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
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 140;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
    sunLight.shadow.radius = 1.4;

    const d = 38;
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

    const terrainGeo = new THREE.PlaneGeometry(150, 150, 64, 64);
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
    const curbXs = [-2.28, 2.28];
    const zSteps = Math.floor((16 - -25) / 0.74) + 1;
    const curbInstanced = new THREE.InstancedMesh(curbGeo, curbStoneMat, zSteps * curbXs.length);
    curbInstanced.castShadow = true;
    curbInstanced.receiveShadow = true;
    const curbDummy = new THREE.Object3D();
    let curbIdx = 0;
    for (let z = -25; z <= 16; z += 0.74) {
      curbXs.forEach((cx) => {
        if (curbIdx < curbInstanced.count) {
          curbDummy.position.set(cx + (Math.random() - 0.5) * 0.04, 0.04, z);
          curbDummy.rotation.set(0, (Math.random() - 0.5) * 0.08, 0);
          curbDummy.updateMatrix();
          curbInstanced.setMatrixAt(curbIdx++, curbDummy.matrix);
        }
      });
    }
    curbInstanced.instanceMatrix.needsUpdate = true;
    this.group.add(curbInstanced);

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

    // Real 3D Grass Clumps & Pollinator Flowers strictly outside stone curbs (never poking through cobblestones)
    if (typeof window !== 'undefined') {
      AssetLoader.loadGLTF('/models/grass_medium_01/grass_medium_01.glb', true)
        .then((grass) => {
          AssetLoader.normalizeToHeight(grass, 0.30);
          for (let z = -22; z <= 14; z += 3.2) {
            if (Math.abs(z + 2.5) < 2.9) continue; // Keep branch junction stone paths clear
            [-4.1, 4.1].forEach((gx) => {
              const g = grass.clone();
              g.position.set(gx + (Math.random() - 0.5) * 0.2, 0, z + (Math.random() - 0.5) * 0.45);
              g.rotation.y = Math.random() * Math.PI * 2;
              this.group.add(g);
            });
          }
        })
        .catch(() => {});

      AssetLoader.loadGLTF('/models/flower_gazania/flower_gazania.gltf', true)
        .then((flower) => {
          const flowerPositions = [
            [-3.45, -16.5, 0.85], [3.45, -16.5, 0.85],
            [-3.4, -14.0, 0.9], [3.45, -14.2, 0.78],
            [-3.45, -10.5, 0.82], [3.45, -10.5, 0.9],
            [-3.4, -6.5, 0.85], [3.4, -6.5, 0.85],
            [-3.4, 4.5, 0.9], [3.4, 4.5, 0.8],
            [-3.45, 10.5, 0.85], [3.45, 10.5, 0.9]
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
      '/textures/weathered_brown_planks/weathered_brown_planks_diff_1k.jpg',
      '/textures/weathered_brown_planks/weathered_brown_planks_nor_1k.jpg',
      '/textures/weathered_brown_planks/weathered_brown_planks_rough_1k.jpg',
      2,
      4,
      '/textures/weathered_brown_planks/weathered_brown_planks_ao_1k.jpg'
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

      // Wrought-iron lantern wall bracket (glowing bulb + HDRI illumination without extra PointLights)
      const bracketX = px > 0 ? px - 0.32 : px + 0.32;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.46), ironMat);
      arm.position.set(bracketX, 3.16, -0.68);
      archGroup.add(arm);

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

      AssetLoader.loadGLTF('/models/namaqualand_boulder_02/namaqualand_boulder_02.glb')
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

      // Real 3D Poly Haven Periwinkle, Sorrel & Fern botanical clusters cascading across the arch
      Promise.all([
        AssetLoader.loadGLTF('/models/periwinkle_plant/periwinkle_plant.gltf'),
        AssetLoader.loadGLTF('/models/shrub_sorrel_01/shrub_sorrel_01.gltf')
      ])
        .then(([vine, blossomBush]) => {
          AssetLoader.normalizeToHeight(vine, 0.72);
          AssetLoader.normalizeToHeight(blossomBush, 0.56);
          const flowerAccentMat = new THREE.MeshStandardMaterial({
            color: 0xdb3a7a,
            roughness: 0.72,
            emissive: new THREE.Color(0x6b1038),
            emissiveIntensity: 0.1
          });
          blossomBush.traverse((c) => {
            if ((c as THREE.Mesh).isMesh) {
              const mat = (c as THREE.Mesh).material as THREE.MeshStandardMaterial;
              if (mat && mat.name?.toLowerCase().includes('flower')) {
                mat.color.setHex(0xe11d74);
              } else {
                (c as THREE.Mesh).material = mat || flowerAccentMat;
              }
            }
          });
          const anchors: [number, number, number, number][] = [
            [-3.5, 4.65, -0.75, 0.3],
            [-2.4, 4.95, -0.65, 1.1],
            [-1.1, 5.05, -0.58, 2.2],
            [0.0, 5.12, -0.55, 1.5],
            [1.1, 5.05, -0.58, 0.8],
            [2.4, 4.95, -0.65, 1.9],
            [3.5, 4.65, -0.75, 2.7],
            [-3.2, 3.55, -0.58, 0.5],
            [3.2, 3.55, -0.58, 2.1]
          ];
          anchors.forEach(([vx, vy, vz, rot], idx) => {
            const cl = (idx % 2 === 0 ? vine : blossomBush).clone();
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
      '/textures/weathered_brown_planks/weathered_brown_planks_diff_1k.jpg',
      '/textures/weathered_brown_planks/weathered_brown_planks_nor_1k.jpg',
      '/textures/weathered_brown_planks/weathered_brown_planks_rough_1k.jpg',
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
    const oakPBR = AssetLoader.loadPBRTextureSet(
      '/textures/oak_wood_planks/oak_wood_planks_diff_1k.jpg',
      '/textures/oak_wood_planks/oak_wood_planks_nor_1k.jpg',
      '/textures/oak_wood_planks/oak_wood_planks_rough_1k.jpg',
      2,
      1,
      '/textures/oak_wood_planks/oak_wood_planks_ao_1k.jpg'
    );
    const postMat = new THREE.MeshStandardMaterial({
      map: oakPBR.diffuse,
      normalMap: oakPBR.normal,
      roughnessMap: oakPBR.roughness,
      aoMap: oakPBR.ao,
      roughness: 0.82,
      color: 0xc2935b
    });
    const railMat = new THREE.MeshStandardMaterial({
      map: oakPBR.diffuse,
      normalMap: oakPBR.normal,
      roughnessMap: oakPBR.roughness,
      roughness: 0.78,
      color: 0xd4a66e
    });

    const postGeo = new THREE.CylinderGeometry(0.085, 0.105, 1.32, 8);
    const railGeo = new THREE.BoxGeometry(3.45, 0.1, 0.055);

    // Entrance gate perimeter fences + trail-side rustic split-rail borders
    const segments: { x1: number; z1: number; x2: number; z2: number }[] = [
      { x1: -3.8, z1: -18, x2: -28, z2: -18 },
      { x1: 3.8, z1: -18, x2: 28, z2: -18 },
      { x1: -3.4, z1: -16.8, x2: -3.4, z2: -7.5 },
      { x1: -28, z1: -18, x2: -28, z2: 12 }
    ];

    segments.forEach((seg) => {
      const dx = seg.x2 - seg.x1;
      const dz = seg.z2 - seg.z1;
      const len = Math.hypot(dx, dz);
      const count = Math.max(1, Math.floor(len / 3.4));
      const yaw = Math.atan2(-dz, dx);

      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const px = seg.x1 + dx * t;
        const pz = seg.z1 + dz * t;
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(px, 0.66, pz);
        post.castShadow = true;
        this.group.add(post);

        if (i < count) {
          const nt = (i + 0.5) / count;
          const mx = seg.x1 + dx * nt;
          const mz = seg.z1 + dz * nt;
          [0.54, 1.0].forEach((ry) => {
            const rail = new THREE.Mesh(railGeo, railMat);
            rail.position.set(mx, ry, mz);
            rail.rotation.y = yaw;
            rail.castShadow = true;
            this.group.add(rail);
          });
        }
      }
    });

    this.colliders.push({ min: new THREE.Vector3(-28, 0, -18.5), max: new THREE.Vector3(-3.8, 1.6, -17.5) });
    this.colliders.push({ min: new THREE.Vector3(3.8, 0, -18.5), max: new THREE.Vector3(28, 1.6, -17.5) });
    this.colliders.push({ min: new THREE.Vector3(-3.7, 0, -17.2), max: new THREE.Vector3(-3.1, 1.6, -7.5) });
  }

  private buildAcaciaAndNeemTrees(): void {
    if (typeof window === 'undefined') return;

    const treePositions: { x: number; z: number; height: number; variant: 0 | 1 | 2; rot: number }[] = [
      { x: -10.5, z: -13.5, height: 7.4, variant: 0, rot: 0.4 },
      { x: 10.8, z: -13.5, height: 7.8, variant: 1, rot: 2.1 },
      { x: -24.5, z: -9.5, height: 8.6, variant: 0, rot: 1.2 },
      { x: -23.5, z: 9.0, height: 7.6, variant: 2, rot: 3.7 },
      { x: -12.5, z: -13.0, height: 6.8, variant: 1, rot: 4.5 },
      { x: -16.5, z: 18.5, height: 7.5, variant: 2, rot: 0.9 },
      { x: 14.5, z: 14.5, height: 7.9, variant: 0, rot: 5.1 },
      { x: 25.5, z: -13.0, height: 8.4, variant: 1, rot: 2.7 },
      { x: 33.5, z: 15.5, height: 7.7, variant: 2, rot: 1.8 },
      { x: -7.5, z: -23.0, height: 6.9, variant: 2, rot: 3.1 },
      { x: 8.0, z: -23.0, height: 7.1, variant: 0, rot: 0.6 },
      { x: -28.0, z: -1.0, height: 8.8, variant: 1, rot: 4.1 },
      { x: -13.5, z: 35.5, height: 8.8, variant: 0, rot: 2.4 },
      { x: 13.5, z: 35.5, height: 8.4, variant: 1, rot: 0.9 }
    ];

    treePositions.forEach((tp) => {
      this.colliders.push({
        min: new THREE.Vector3(tp.x - 0.55, 0, tp.z - 0.55),
        max: new THREE.Vector3(tp.x + 0.55, 4.0, tp.z + 0.55)
      });
    });

    Promise.all([
      AssetLoader.loadGLTF('/models/jacaranda_tree/jacaranda_tree.glb', true),
      AssetLoader.loadGLTF('/models/island_tree_01/island_tree_01.glb', true),
      AssetLoader.loadGLTF('/models/tree_small_02/tree_small_02.glb', true)
    ])
      .then((treeTemplates) => {
        // Style botanical canopies in sunlit green-olive meadow tones
        treeTemplates.forEach((tpl, tplIdx) => {
          AssetLoader.normalizeToHeight(tpl, 1.0);
          tpl.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const m = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
              if (m && (m.name?.toLowerCase().includes('leav') || m.alphaTest > 0 || m.transparent)) {
                m.alphaTest = 0.35;
                m.side = THREE.DoubleSide;
                m.roughness = 0.72;
                if (tplIdx === 0) {
                  m.color.setHex(0x6da143);
                }
              }
            }
          });
        });

        treePositions.forEach((tp) => {
          const tree = treeTemplates[tp.variant].clone();
          tree.scale.multiplyScalar(tp.height);
          tree.position.set(tp.x, 0, tp.z);
          tree.rotation.y = tp.rot;
          tree.traverse((c) => {
            if ((c as THREE.Mesh).isMesh) {
              const mesh = c as THREE.Mesh;
              const mat = mesh.material as THREE.MeshStandardMaterial;
              // Cast shadows from solid trunks/boughs only (leaves skip shadow pass for 4x faster rendering)
              const isLeaf = Boolean(mat?.name?.toLowerCase().includes('leav') || mat?.alphaTest > 0 || mat?.transparent);
              mesh.castShadow = !isLeaf && Math.abs(tp.x) < 26 && Math.abs(tp.z) < 30;
            }
          });
          this.group.add(tree);
        });

        // Distant perimeter ridge treeline loaded progressively (no shadow casting on far horizon)
        const distantCount = 10;
        for (let i = 0; i < distantCount; i++) {
          const ang = (i * Math.PI * 2) / distantCount + 0.14;
          const dist = 42 + (i % 3) * 7;
          const dx = Math.cos(ang) * dist;
          const dz = Math.sin(ang) * dist;
          const hillY =
            Math.sin(dx * 0.06) * Math.cos(dz * 0.06) * 0.42 +
            Math.pow(Math.max(0, dist - 34) / 16, 1.55) * 2.1;
          const dTree = treeTemplates[i % 3].clone();
          dTree.scale.multiplyScalar(10.5 + (i % 3) * 1.6);
          dTree.position.set(dx, Math.max(0, hillY - 0.25), dz);
          dTree.rotation.y = i * 1.3;
          this.group.add(dTree);
        }
      })
      .catch((err) => {
        console.warn('Botanical 3D tree load failed:', err);
      });
  }

  private buildFloraAndWildflowers(): void {
    // Load lightweight Meshopt/GLTF Poly Haven shrubs, ferns, wildflowers & mossy rocks
    if (typeof window === 'undefined') return;

    Promise.all([
      AssetLoader.loadGLTF('/models/shrub_01/shrub_01.glb', true).then((m) => {
        AssetLoader.normalizeToHeight(m, 0.85);
        return m;
      }),
      AssetLoader.loadGLTF('/models/shrub_04/shrub_04.gltf', true).then((m) => {
        AssetLoader.normalizeToHeight(m, 1.05);
        return m;
      }),
      AssetLoader.loadGLTF('/models/shrub_sorrel_01/shrub_sorrel_01.gltf', true).then((m) => {
        AssetLoader.normalizeToHeight(m, 0.58);
        return m;
      }),
      AssetLoader.loadGLTF('/models/flower_ursinia/flower_ursinia.gltf', true).then((m) => {
        AssetLoader.normalizeToHeight(m, 0.42);
        return m;
      }),
      AssetLoader.loadGLTF('/models/periwinkle_plant/periwinkle_plant.gltf', true).then((m) => {
        AssetLoader.normalizeToHeight(m, 0.52);
        return m;
      }),
      AssetLoader.loadGLTF('/models/celandine_01/celandine_01.gltf', true).then((m) => {
        AssetLoader.normalizeToHeight(m, 0.36);
        return m;
      }),
      AssetLoader.loadGLTF('/models/dandelion_01/dandelion_01.glb', true).then((m) => {
        AssetLoader.normalizeToHeight(m, 0.34);
        return m;
      }),
      AssetLoader.loadGLTF('/models/rock_moss_set_01/rock_moss_set_01.glb', true).then((m) => {
        AssetLoader.normalizeToHeight(m, 0.52);
        return m;
      }),
      AssetLoader.loadGLTF('/models/rock_moss_set_02/rock_moss_set_02.glb', true).then((m) => {
        AssetLoader.normalizeToHeight(m, 0.44);
        return m;
      })
    ])
      .then(([shrub1, shrub4, sorrel, ursinia, periwinkle, celandine, dandelion, mossRock1, mossRock2]) => {
        const botanicalPool = [shrub1, shrub4, sorrel, ursinia, periwinkle, celandine, dandelion];

        for (let i = 0; i < 32; i++) {
          const angle = (i * Math.PI * 2) / 32 + 0.17;
          const radius = 6.8 + (i % 7) * 3.4;
          const sx = Math.cos(angle) * radius + Math.sin(i * 2.4) * 1.9;
          const sz = Math.sin(angle) * radius + Math.cos(i * 1.7) * 1.4;

          if (Math.abs(sx) < 4.35 && sz > -26 && sz < 34) continue;
          if (Math.hypot(sx, sz - 28) < 12.2) continue;
          if (sx < -2 && sx > -16 && Math.abs(sz + 2.5) < 2.2) continue;
          if (sx > 2 && sx < 32 && Math.abs(sz + 2.5) < 2.2) continue;
          if (Math.abs(sx - 16) < 7.8 && Math.abs(sz + 2) < 6.8) continue;
          if (Math.abs(sx - 27) < 7.8 && Math.abs(sz - 8) < 6.8) continue;
          if (Math.abs(sx + 16) < 7.4 && Math.abs(sz + 2) < 6.5) continue;

          const plant = botanicalPool[i % botanicalPool.length].clone();
          plant.position.set(sx, 0, sz);
          plant.rotation.y = i * 1.1;
          plant.scale.multiplyScalar(0.85 + (i % 4) * 0.14);
          this.group.add(plant);
        }

        // Mossy rocks edging entrance path, split-rail fence, and apiary trail (matching Ref #1)
        const rockPlacements: [number, number, number][] = [
          [-3.15, -16.2, 1.15],
          [3.2, -16.0, 1.05],
          [-3.1, -11.5, 0.9],
          [3.15, -10.8, 0.95],
          [-6.4, -3.5, 1.1],
          [-7.6, 1.4, 0.92],
          [-10.2, 4.8, 1.05],
          [-22.2, 3.6, 1.18]
        ];
        rockPlacements.forEach(([rx, rz, rs], idx) => {
          const rock = (idx % 2 === 0 ? mossRock1 : mossRock2).clone();
          rock.position.set(rx, -0.04, rz);
          rock.rotation.y = idx * 1.45;
          rock.scale.multiplyScalar(rs);
          this.group.add(rock);
        });
      })
      .catch(() => {});
  }

  private pollenFrameToggle = false;

  private buildFloatingPollenAtmosphere(): void {
    const count = 140;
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
    this.pollenFrameToggle = !this.pollenFrameToggle;
    if (this.pollenGeo && this.pollenFrameToggle) {
      const stepDelta = delta * 2;
      const pos = this.pollenGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - stepDelta * 0.06;
        const x = pos.getX(i) + Math.sin(now + i) * stepDelta * 0.03;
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
