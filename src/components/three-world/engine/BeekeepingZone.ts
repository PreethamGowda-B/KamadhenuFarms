import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
import { AssetLoader } from './AssetLoader';
import { InteractionSystem } from './InteractionSystem';
import { SoundEffects } from './SoundEffects';
import { WorldCollider } from './CharacterController';

export class BeekeepingZone {
  public group = new THREE.Group();
  public colliders: WorldCollider[] = [];

  private beeInstancedMesh: THREE.InstancedMesh;
  private beeLeftWingMesh: THREE.InstancedMesh;
  private beeRightWingMesh: THREE.InstancedMesh;
  private beeCount = 190;
  private beePositions: THREE.Vector3[] = [];
  private beeVelocities: THREE.Vector3[] = [];
  private heroLid: THREE.Group | null = null;
  private heroFrameGroup: THREE.Group | null = null;
  private isLidOpen = false;
  private smokerGroup: THREE.Group;
  private smokeParticles: THREE.Points;
  private smokeGeo: THREE.BufferGeometry;
  private sounds: SoundEffects;

  constructor(interaction: InteractionSystem, sounds: SoundEffects) {
    this.sounds = sounds;
    this.group.position.set(-16, 0, -2);

    const woodPBR = AssetLoader.loadPBRTextureSet(
      '/textures/coated_pine/coated_pine_diff_1k.jpg',
      '/textures/coated_pine/coated_pine_nor_1k.jpg',
      '/textures/coated_pine/coated_pine_rough_1k.jpg',
      2,
      2,
      '/textures/coated_pine/coated_pine_ao_1k.jpg'
    );
    const weatheredPlanksPBR = AssetLoader.loadPBRTextureSet(
      '/textures/weathered_brown_planks/weathered_brown_planks_diff_1k.jpg',
      '/textures/weathered_brown_planks/weathered_brown_planks_nor_1k.jpg',
      '/textures/weathered_brown_planks/weathered_brown_planks_rough_1k.jpg',
      2,
      2,
      '/textures/weathered_brown_planks/weathered_brown_planks_ao_1k.jpg'
    );
    const roofTilePBR = AssetLoader.loadPBRTextureSet(
      '/textures/clay_roof_tiles_02/clay_roof_tiles_02_diff_1k.jpg',
      '/textures/clay_roof_tiles_02/clay_roof_tiles_02_nor_1k.jpg',
      '/textures/clay_roof_tiles_02/clay_roof_tiles_02_rough_1k.jpg',
      5,
      3,
      '/textures/clay_roof_tiles_02/clay_roof_tiles_02_ao_1k.jpg'
    );
    const leatherPBR = AssetLoader.loadPBRTextureSet(
      '/textures/brown_leather/brown_leather_diff_1k.jpg',
      '/textures/brown_leather/brown_leather_nor_1k.jpg',
      '/textures/brown_leather/brown_leather_rough_1k.jpg',
      2,
      2,
      '/textures/brown_leather/brown_leather_ao_1k.jpg'
    );

    const metalTex = TextureGenerator.createStainlessSteelTexture();
    const honeyCombTex = TextureGenerator.createHoneycombTexture();

    const honeyPineWoodTex = TextureGenerator.createWoodTexture();
    const cedarBoxMat = new THREE.MeshStandardMaterial({
      map: honeyPineWoodTex,
      normalMap: woodPBR.normal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: woodPBR.roughness,
      aoMap: woodPBR.ao,
      aoMapIntensity: 0.45,
      roughness: 0.72,
      metalness: 0.02,
      color: 0xe6b980
    });

    const standMat = new THREE.MeshStandardMaterial({
      map: weatheredPlanksPBR.diffuse,
      normalMap: weatheredPlanksPBR.normal,
      roughnessMap: weatheredPlanksPBR.roughness,
      aoMap: weatheredPlanksPBR.ao,
      roughness: 0.84,
      color: 0xd4ad82
    });

    const metalRoofMat = new THREE.MeshStandardMaterial({
      map: metalTex,
      metalness: 0.86,
      roughness: 0.28,
      color: 0xd8dfe6
    });

    const brassMetalMat = new THREE.MeshStandardMaterial({
      color: 0xc98d36,
      metalness: 0.82,
      roughness: 0.3
    });

    const combMat = new THREE.MeshStandardMaterial({
      map: honeyCombTex,
      roughness: 0.32,
      metalness: 0.08,
      emissive: new THREE.Color(0xb45309),
      emissiveIntensity: 0.16
    });

    // 1. Two Staggered Meadow Rows of Authentic Langstroth Wooden Beehives
    const hivePlacements: { x: number; z: number; rotY: number; isDoubleSuper: boolean; isHero?: boolean }[] = [
      { x: -4.2, z: -2.2, rotY: 0.18, isDoubleSuper: true },
      { x: -1.4, z: -1.9, rotY: 0.08, isDoubleSuper: true, isHero: true },
      { x: 1.5, z: -2.0, rotY: -0.06, isDoubleSuper: false },
      { x: 4.3, z: -2.3, rotY: -0.16, isDoubleSuper: true },
      { x: -3.6, z: 2.6, rotY: 0.22, isDoubleSuper: false },
      { x: -0.6, z: 2.9, rotY: 0.05, isDoubleSuper: true },
      { x: 2.3, z: 2.7, rotY: -0.1, isDoubleSuper: false },
      { x: 4.9, z: 2.2, rotY: -0.25, isDoubleSuper: true }
    ];

    hivePlacements.forEach((hp, idx) => {
      const hiveGroup = new THREE.Group();
      hiveGroup.position.set(hp.x, 0, hp.z);
      hiveGroup.rotation.y = hp.rotY;

      // Mortised timber hive stand + cross braces
      const standTop = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.11, 1.5), standMat);
      standTop.position.set(0, 0.36, 0);
      standTop.castShadow = true;
      standTop.receiveShadow = true;
      hiveGroup.add(standTop);

      [
        [-0.58, -0.58],
        [0.58, -0.58],
        [-0.58, 0.58],
        [0.58, 0.58]
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.36, 0.13), standMat);
        leg.position.set(lx, 0.18, lz);
        leg.castShadow = true;
        hiveGroup.add(leg);
      });

      const bottomBoard = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 1.62), cedarBoxMat);
      bottomBoard.position.set(0, 0.455, 0.11);
      bottomBoard.castShadow = true;
      hiveGroup.add(bottomBoard);

      const reducer = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.045, 0.06), standMat);
      reducer.position.set(0, 0.515, 0.72);
      hiveGroup.add(reducer);

      // Brood chamber + finger-jointed corner trims + entrance bees on landing board
      const broodBox = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.62, 1.32), cedarBoxMat);
      broodBox.position.set(0, 0.81, 0);
      broodBox.castShadow = true;
      broodBox.receiveShadow = true;
      hiveGroup.add(broodBox);

      // Dark hive entrance slot & landing bees
      const entranceSlot = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.036, 0.05),
        new THREE.MeshStandardMaterial({ color: 0x160d06, roughness: 0.95 })
      );
      entranceSlot.position.set(0, 0.515, 0.665);
      hiveGroup.add(entranceSlot);

      for (let eb = 0; eb < 5; eb++) {
        const landedBee = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.011, 0.022, 4, 6),
          new THREE.MeshStandardMaterial({ color: 0xc97b12, roughness: 0.5 })
        );
        landedBee.rotation.x = Math.PI / 2;
        landedBee.rotation.z = (eb - 2) * 0.25;
        landedBee.position.set(-0.34 + eb * 0.17, 0.505, 0.78 + (eb % 2) * 0.06);
        hiveGroup.add(landedBee);
      }

      [-0.63, 0.63].forEach((cx) => {
        [-0.64, 0.64].forEach((cz) => {
          const cornerTrim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.63, 0.05), standMat);
          cornerTrim.position.set(cx, 0.81, cz);
          hiveGroup.add(cornerTrim);
        });
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.42), standMat);
        grip.position.set(cx * 1.03, 0.86, 0);
        hiveGroup.add(grip);
      });

      const excluder = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.025, 1.34), metalRoofMat);
      excluder.position.set(0, 1.13, 0);
      hiveGroup.add(excluder);

      const superBox = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.46, 1.32), cedarBoxMat);
      superBox.position.set(0, 1.37, 0);
      superBox.castShadow = true;
      hiveGroup.add(superBox);

      let topY = 1.6;
      if (hp.isDoubleSuper) {
        const superBox2 = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.42, 1.32), cedarBoxMat);
        superBox2.position.set(0, 1.81, 0);
        superBox2.castShadow = true;
        hiveGroup.add(superBox2);
        topY = 2.02;
      }

      const framesGroup = new THREE.Group();
      framesGroup.position.set(0, topY - 0.22, 0);
      for (let f = -3; f <= 3; f++) {
        const frameBar = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.035, 0.07), standMat);
        frameBar.position.set(0, 0.2, f * 0.16);
        framesGroup.add(frameBar);

        const combSheet = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.36, 0.035), combMat);
        combSheet.position.set(0, 0.01, f * 0.16);
        framesGroup.add(combSheet);
      }
      hiveGroup.add(framesGroup);

      if (hp.isHero) {
        this.heroFrameGroup = new THREE.Group();
        this.heroFrameGroup.position.set(0, topY - 0.12, 0.16);

        const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.04, 0.08), standMat);
        topBar.position.y = 0.2;
        this.heroFrameGroup.add(topBar);

        [-0.58, 0.58].forEach((sx) => {
          const sideBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.4, 0.06), standMat);
          sideBar.position.set(sx, 0, 0);
          this.heroFrameGroup!.add(sideBar);
        });

        const bottomBar = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.03, 0.06), standMat);
        bottomBar.position.y = -0.2;
        this.heroFrameGroup.add(bottomBar);

        const heroComb = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.36, 0.045), combMat);
        this.heroFrameGroup.add(heroComb);

        hiveGroup.add(this.heroFrameGroup);
      }

      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, topY, -0.66);

      const innerCover = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 1.34), cedarBoxMat);
      innerCover.position.set(0, 0.02, 0.66);
      lidPivot.add(innerCover);

      const outerLid = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.11, 1.44), metalRoofMat);
      outerLid.position.set(0, 0.085, 0.66);
      outerLid.castShadow = true;
      lidPivot.add(outerLid);

      hiveGroup.add(lidPivot);

      if (hp.isHero) {
        this.heroLid = lidPivot;
        interaction.register({
          id: 'beehive-open-inspection',
          name: 'Langstroth Beehive #02',
          actionPrompt: 'Press [E] or Click to Inspect Hive & Honeycomb Frame',
          mesh: outerLid,
          position: new THREE.Vector3(-16 + hp.x, 1.15, -2 + hp.z),
          radius: 3.6,
          type: 'openable',
          onInteract: () => this.toggleHiveInspection()
        });
      }

      const badgeTex = TextureGenerator.createProductLabelTexture(`HIVE 0${idx + 1}`, 'Apis cerana', 'Active');
      const badge = new THREE.Mesh(
        new THREE.PlaneGeometry(0.36, 0.21),
        new THREE.MeshStandardMaterial({ map: badgeTex, roughness: 0.5, transparent: true })
      );
      badge.position.set(0, 0.85, 0.67);
      hiveGroup.add(badge);

      this.group.add(hiveGroup);

      this.colliders.push({
        min: new THREE.Vector3(-16 + hp.x - 0.82, 0, -2 + hp.z - 0.85),
        max: new THREE.Vector3(-16 + hp.x + 0.82, 2.4, -2 + hp.z + 0.85)
      });
    });

    // 2. Open-Sided Timber Apiculture Gazebo & Poly Haven Field Props (matching Ref #1)
    const gazeboGroup = new THREE.Group();
    gazeboGroup.position.set(2.4, 0, -6.6);
    gazeboGroup.rotation.y = -0.14;

    const gazeboDeck = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.12, 4.4), standMat);
    gazeboDeck.position.y = 0.06;
    gazeboDeck.receiveShadow = true;
    gazeboGroup.add(gazeboDeck);

    [
      [-2.9, -1.95],
      [2.9, -1.95],
      [-2.9, 1.95],
      [2.9, 1.95]
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.75, 0.18), standMat);
      post.position.set(px, 1.44, pz);
      post.castShadow = true;
      gazeboGroup.add(post);
    });

    const roofMat = new THREE.MeshStandardMaterial({
      map: roofTilePBR.diffuse,
      normalMap: roofTilePBR.normal,
      roughnessMap: roofTilePBR.roughness,
      aoMap: roofTilePBR.ao,
      roughness: 0.72,
      color: 0x8d4a2b
    });
    [-1, 1].forEach((side) => {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.12, 2.6), roofMat);
      slope.position.set(0, 3.08, side * 1.15);
      slope.rotation.x = side * 0.26;
      slope.castShadow = true;
      slope.receiveShadow = true;
      gazeboGroup.add(slope);
    });
    const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(6.85, 0.14, 0.24), standMat);
    ridgeCap.position.set(0, 3.4, 0);
    gazeboGroup.add(ridgeCap);
    this.group.add(gazeboGroup);

    this.colliders.push({
      min: new THREE.Vector3(-16 + 2.4 - 3.3, 0, -2 - 6.6 - 2.3),
      max: new THREE.Vector3(-16 + 2.4 + 3.3, 3.5, -2 - 6.6 + 2.3)
    });

    if (typeof window !== 'undefined') {
      AssetLoader.loadGLTF('/models/wooden_table_02/wooden_table_02.gltf')
        .then((table) => {
          AssetLoader.normalizeToHeight(table, 0.78);
          table.position.set(2.2, 0.12, -6.5);
          table.rotation.y = -0.14;
          this.group.add(table);
        })
        .catch(() => {});

      AssetLoader.loadGLTF('/models/wooden_crate_02/wooden_crate_02.gltf')
        .then((crate) => {
          AssetLoader.normalizeToHeight(crate, 0.44);
          crate.position.set(0.3, 0, 0.35);
          crate.rotation.y = 0.2;
          this.group.add(crate);

          const crate2 = crate.clone();
          crate2.position.set(-5.8, 0, 0.2);
          crate2.rotation.y = -0.35;
          this.group.add(crate2);

          const crate3 = crate.clone();
          crate3.position.set(4.1, 0.12, -7.2);
          crate3.rotation.y = 0.28;
          this.group.add(crate3);
        })
        .catch(() => {});

      AssetLoader.loadGLTF('/models/grass_medium_02/grass_medium_02.gltf')
        .then((grass) => {
          AssetLoader.normalizeToHeight(grass, 0.38);
          hivePlacements.forEach((hp, idx) => {
            [-0.82, 0.82].forEach((ox) => {
              const g = grass.clone();
              g.position.set(hp.x + ox, 0, hp.z - 0.65);
              g.rotation.y = idx * 0.9 + ox;
              this.group.add(g);
            });
          });
        })
        .catch(() => {});

      Promise.all([
        AssetLoader.loadGLTF('/models/flower_ursinia/flower_ursinia.gltf').then((f) => {
          AssetLoader.normalizeToHeight(f, 0.42);
          return f;
        }),
        AssetLoader.loadGLTF('/models/celandine_01/celandine_01.gltf').then((f) => {
          AssetLoader.normalizeToHeight(f, 0.35);
          return f;
        })
      ])
        .then(([ursinia, celandine]) => {
          const offsets: [number, number][] = [
            [-5.2, -3.5], [-2.2, -3.6], [2.4, -3.5], [5.4, -3.3],
            [-4.8, 4.1], [0.8, 4.2], [5.2, 3.8], [-2.0, 4.4],
            [-6.4, 0.9], [6.4, 1.1]
          ];
          offsets.forEach(([fx, fz], idx) => {
            const fl = (idx % 2 === 0 ? ursinia : celandine).clone();
            fl.position.set(fx, 0, fz);
            fl.rotation.y = idx * 1.1;
            this.group.add(fl);
          });
        })
        .catch(() => {});
    }

    // 3. Detailed Brushed-Brass & Leather Bee Smoker on Harvest Crate
    this.smokerGroup = new THREE.Group();
    this.smokerGroup.position.set(0.3, 0.44, 0.35);

    const smokerProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.125, 0.0),
      new THREE.Vector2(0.13, 0.36),
      new THREE.Vector2(0.12, 0.38),
      new THREE.Vector2(0.125, 0.41),
      new THREE.Vector2(0.032, 0.56),
      new THREE.Vector2(0.025, 0.59),
      new THREE.Vector2(0.0, 0.59)
    ];
    const smokerBody = new THREE.Mesh(new THREE.LatheGeometry(smokerProfile, 24), brassMetalMat);
    smokerBody.castShadow = true;
    this.smokerGroup.add(smokerBody);

    // Coiled wire heat-guard rings (no low-poly wireframe)
    for (let ring = 0; ring < 5; ring++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.006, 6, 24), metalRoofMat);
      coil.rotation.x = Math.PI / 2;
      coil.position.y = 0.09 + ring * 0.065;
      this.smokerGroup.add(coil);
    }

    const bellowsMat = new THREE.MeshStandardMaterial({
      map: leatherPBR.diffuse,
      normalMap: leatherPBR.normal,
      roughnessMap: leatherPBR.roughness,
      color: 0x723d1b,
      roughness: 0.72
    });
    const bellows = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.3, 0.19), bellowsMat);
    bellows.position.set(0.18, 0.21, 0);
    bellows.castShadow = true;
    this.smokerGroup.add(bellows);

    [-0.055, 0.055].forEach((bx) => {
      const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.32, 0.21), standMat);
      paddle.position.set(0.18 + bx, 0.21, 0);
      this.smokerGroup.add(paddle);
    });

    this.group.add(this.smokerGroup);

    const smokeCount = 72;
    this.smokeGeo = new THREE.BufferGeometry();
    const smokePositions = new Float32Array(smokeCount * 3);
    for (let i = 0; i < smokeCount; i++) {
      smokePositions[i * 3] = (Math.random() - 0.5) * 0.12;
      smokePositions[i * 3 + 1] = Math.random() * 1.4;
      smokePositions[i * 3 + 2] = (Math.random() - 0.5) * 0.12;
    }
    this.smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePositions, 3));

    const smokeSprite = TextureGenerator.createSoftSmokeSpriteTexture();
    this.smokeParticles = new THREE.Points(
      this.smokeGeo,
      new THREE.PointsMaterial({
        map: smokeSprite,
        color: 0xf8fafc,
        size: 0.34,
        transparent: true,
        depthWrite: false,
        opacity: 0.42
      })
    );
    this.smokeParticles.position.set(0.3, 1.05, 0.35);
    this.group.add(this.smokeParticles);

    interaction.register({
      id: 'smoker-tool-action',
      name: 'Beekeeper Smoker',
      actionPrompt: 'Press [E] or Click to Puff Smoker & Calm Bees',
      mesh: this.smokerGroup,
      position: new THREE.Vector3(-15.7, 0.65, -1.65),
      radius: 3.4,
      type: 'action',
      onInteract: () => this.puffSmoker()
    });

    // 4. Anatomical Indian Honey Bee (Apis cerana) Swarm with Tapered Abdomen, Head & Veined Wing Pair
    const beeBodyGeo = this.createAnatomicalBeeBodyGeometry();
    const beeBodyMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.55,
      metalness: 0.06
    });
    this.beeInstancedMesh = new THREE.InstancedMesh(beeBodyGeo, beeBodyMat, this.beeCount);
    this.beeInstancedMesh.castShadow = false;

    const wingTex = TextureGenerator.createBeeWingTexture();
    const wingMat = new THREE.MeshStandardMaterial({
      map: wingTex,
      transparent: true,
      alphaTest: 0.12,
      roughness: 0.18,
      metalness: 0.1,
      side: THREE.DoubleSide
    });

    const leftWingGeo = new THREE.PlaneGeometry(0.068, 0.032);
    leftWingGeo.translate(-0.034, 0, 0); // Pivot at thorax attachment
    this.beeLeftWingMesh = new THREE.InstancedMesh(leftWingGeo, wingMat, this.beeCount);

    const rightWingGeo = new THREE.PlaneGeometry(0.068, 0.032);
    rightWingGeo.translate(0.034, 0, 0);
    this.beeRightWingMesh = new THREE.InstancedMesh(rightWingGeo, wingMat, this.beeCount);

    for (let i = 0; i < this.beeCount; i++) {
      this.beePositions.push(
        new THREE.Vector3(
          (Math.random() - 0.5) * 11,
          0.7 + Math.random() * 2.5,
          (Math.random() - 0.5) * 8
        )
      );
      this.beeVelocities.push(
        new THREE.Vector3(
          (Math.random() - 0.5) * 1.8,
          (Math.random() - 0.5) * 0.8,
          (Math.random() - 0.5) * 1.8
        )
      );
    }

    this.group.add(this.beeInstancedMesh);
    this.group.add(this.beeLeftWingMesh);
    this.group.add(this.beeRightWingMesh);

    this.sounds.startBeeSwarm();
  }

  /**
   * Sculpted multi-segment Apis cerana bee body via LatheGeometry (head, thorax, tapered striped abdomen)
   */
  private createAnatomicalBeeBodyGeometry(): THREE.LatheGeometry {
    const profile = [
      new THREE.Vector2(0.0, -0.052),   // Stinger tip
      new THREE.Vector2(0.011, -0.042),
      new THREE.Vector2(0.021, -0.022), // Abdomen bulge
      new THREE.Vector2(0.019, 0.0),
      new THREE.Vector2(0.008, 0.009),  // Petiole waist
      new THREE.Vector2(0.018, 0.02),   // Thorax
      new THREE.Vector2(0.016, 0.032),
      new THREE.Vector2(0.009, 0.038),  // Neck
      new THREE.Vector2(0.013, 0.046),  // Head
      new THREE.Vector2(0.0, 0.053)
    ];
    const geo = new THREE.LatheGeometry(profile, 12);
    geo.rotateX(Math.PI / 2); // Align nose along +Z forward flight vector

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      let r = 0.14;
      let g = 0.09;
      let b = 0.05;

      if (z > 0.034) {
        // Dark brown-black head & compound eyes
        r = 0.1; g = 0.07; b = 0.05;
      } else if (z > 0.008) {
        // Fuzzy golden-brown thorax
        r = 0.62; g = 0.4; b = 0.12;
      } else {
        // Segmented amber/black striped abdomen
        const band = Math.sin((z + 0.05) * 260) > 0;
        r = band ? 0.88 : 0.09;
        g = band ? 0.54 : 0.06;
        b = band ? 0.06 : 0.04;
      }
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }

  private toggleHiveInspection(): void {
    if (!this.heroLid || !this.heroFrameGroup) return;
    this.isLidOpen = !this.isLidOpen;
    this.sounds.playInteractChime('open');

    const targetRot = this.isLidOpen ? -Math.PI / 2.1 : 0;
    const targetFrameY = this.isLidOpen ? 2.38 : 1.9;
    const startRot = this.heroLid.rotation.x;
    const startFrameY = this.heroFrameGroup.position.y;

    let t = 0;
    const anim = () => {
      t += 0.07;
      const eased = Math.min(1, t);
      if (this.heroLid) this.heroLid.rotation.x = THREE.MathUtils.lerp(startRot, targetRot, eased);
      if (this.heroFrameGroup) {
        this.heroFrameGroup.position.y = THREE.MathUtils.lerp(startFrameY, targetFrameY, eased);
      }
      if (t < 1.0) requestAnimationFrame(anim);
    };
    anim();
  }

  private puffSmoker(): void {
    this.sounds.playSmokerPuff();
    if (this.smokeParticles) {
      (this.smokeParticles.material as THREE.PointsMaterial).opacity = 0.78;
      setTimeout(() => {
        if (this.smokeParticles) {
          (this.smokeParticles.material as THREE.PointsMaterial).opacity = 0.32;
        }
      }, 1300);
    }
  }

  public update(delta: number, playerPos?: THREE.Vector3): void {
    if (playerPos) {
      const dist = playerPos.distanceTo(new THREE.Vector3(-16, 1.2, -2));
      this.sounds.updateBeeVolume(dist);
      if (dist > 36) return; // Skip instanced bee & smoke matrix rebuilds when far outside Apiary
    }

    const dummy = new THREE.Object3D();
    const wingDummy = new THREE.Object3D();
    const time = performance.now() * 0.001;

    for (let i = 0; i < this.beeCount; i++) {
      const p = this.beePositions[i];
      const v = this.beeVelocities[i];

      const hiveCenter = new THREE.Vector3(0, 1.3, 0.2);
      const toHive = hiveCenter.clone().sub(p);
      if (toHive.length() > 5.5) {
        v.addScaledVector(toHive.normalize(), delta * 0.9);
      }

      v.x += (Math.random() - 0.5) * 3.2 * delta;
      v.y += (Math.random() - 0.5) * 2.2 * delta;
      v.z += (Math.random() - 0.5) * 3.2 * delta;
      v.clampLength(0.45, 3.0);

      p.addScaledVector(v, delta);
      p.y = Math.max(0.5, Math.min(3.5, p.y));

      dummy.position.copy(p);
      dummy.lookAt(p.clone().add(v));
      dummy.updateMatrix();
      this.beeInstancedMesh.setMatrixAt(i, dummy.matrix);

      const flap = Math.sin(time * 72.0 + i) * 0.65;
      wingDummy.position.copy(p);
      wingDummy.position.y += 0.016;
      wingDummy.rotation.copy(dummy.rotation);
      wingDummy.rotateX(Math.PI / 2);
      wingDummy.rotateY(flap);
      wingDummy.updateMatrix();
      this.beeLeftWingMesh.setMatrixAt(i, wingDummy.matrix);

      wingDummy.rotation.copy(dummy.rotation);
      wingDummy.rotateX(Math.PI / 2);
      wingDummy.rotateY(-flap);
      wingDummy.updateMatrix();
      this.beeRightWingMesh.setMatrixAt(i, wingDummy.matrix);
    }

    this.beeInstancedMesh.instanceMatrix.needsUpdate = true;
    this.beeLeftWingMesh.instanceMatrix.needsUpdate = true;
    this.beeRightWingMesh.instanceMatrix.needsUpdate = true;

    if (this.smokeGeo) {
      const pos = this.smokeGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + delta * 0.52;
        let x = pos.getX(i) + Math.sin(time * 2.0 + i) * delta * 0.12;
        let z = pos.getZ(i) + Math.cos(time * 1.5 + i) * delta * 0.12;
        if (y > 1.45) {
          y = 0;
          x = (Math.random() - 0.5) * 0.08;
          z = (Math.random() - 0.5) * 0.08;
        }
        pos.setY(i, y);
        pos.setX(i, x);
        pos.setZ(i, z);
      }
      pos.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.sounds.stopBeeSwarm();
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else if (mesh.material) {
          mesh.material.dispose();
        }
      }
    });
  }
}
