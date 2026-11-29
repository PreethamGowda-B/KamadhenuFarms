import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
import { AssetLoader } from './AssetLoader';
import { InteractionSystem } from './InteractionSystem';
import { SoundEffects } from './SoundEffects';
import { WorldCollider } from './CharacterController';

export class BeekeepingZone {
  public group = new THREE.Group();
  public colliders: WorldCollider[] = [];

  // Animated elements
  private beeInstancedMesh: THREE.InstancedMesh;
  private beeWingInstancedMesh: THREE.InstancedMesh;
  private beeCount = 180;
  private beePositions: THREE.Vector3[] = [];
  private beeVelocities: THREE.Vector3[] = [];
  private hiveLids: THREE.Group[] = [];
  private isLidOpen = false;
  private smokerGroup: THREE.Group;
  private smokeParticles: THREE.Points;
  private smokeGeo: THREE.BufferGeometry;
  private sounds: SoundEffects;

  constructor(interaction: InteractionSystem, sounds: SoundEffects) {
    this.sounds = sounds;
    this.group.position.set(-16, 0, 0);

    // Realistic PBR Wood plank textures for apiary hives and stands
    const woodPBR = AssetLoader.loadPBRTextureSet(
      '/textures/brown_planks_08/brown_planks_08_diff_1k.jpg',
      '/textures/brown_planks_08/brown_planks_08_nor_1k.jpg',
      '/textures/brown_planks_08/brown_planks_08_rough_1k.jpg',
      2,
      2
    );

    const metalTex = TextureGenerator.createStainlessSteelTexture();
    const honeyCombTex = TextureGenerator.createHoneycombTexture();

    const hiveWoodMat = new THREE.MeshStandardMaterial({
      map: woodPBR.diffuse,
      normalMap: woodPBR.normal,
      roughnessMap: woodPBR.roughness,
      roughness: 0.72,
      metalness: 0.05
    });

    const standMat = new THREE.MeshStandardMaterial({
      map: woodPBR.diffuse,
      normalMap: woodPBR.normal,
      roughnessMap: woodPBR.roughness,
      roughness: 0.85,
      color: 0x6e5038
    });

    const metalRoofMat = new THREE.MeshStandardMaterial({
      map: metalTex,
      metalness: 0.88,
      roughness: 0.22,
      color: 0xdbeafe
    });

    const combMat = new THREE.MeshStandardMaterial({
      map: honeyCombTex,
      roughness: 0.35,
      metalness: 0.15,
      emissive: new THREE.Color(0xd97706),
      emissiveIntensity: 0.18
    });

    // 1. Heavy Timber Hive Stand Bench
    const benchGeo = new THREE.BoxGeometry(11.5, 0.45, 1.6);
    const bench = new THREE.Mesh(benchGeo, standMat);
    bench.position.set(0, 0.35, 0);
    bench.castShadow = true;
    bench.receiveShadow = true;
    this.group.add(bench);

    // Bench legs with ground cross-bracing
    [-5.0, -1.8, 1.8, 5.0].forEach((lx) => {
      const legGeo = new THREE.BoxGeometry(0.35, 0.7, 1.4);
      const leg = new THREE.Mesh(legGeo, standMat);
      leg.position.set(lx, -0.15, 0);
      leg.castShadow = true;
      this.group.add(leg);
    });

    this.colliders.push({
      min: new THREE.Vector3(-22.5, 0, -1.4),
      max: new THREE.Vector3(-9.5, 2.8, 1.4)
    });

    // 2. Four Authentic Langstroth Modular Beehives
    const hiveXPositions = [-4.0, -1.3, 1.3, 4.0];

    hiveXPositions.forEach((hx, idx) => {
      const hiveGroup = new THREE.Group();
      hiveGroup.position.set(hx, 0.58, 0);

      // A. Reversible Bottom Board & Angled Flight Landing Porch
      const bottomBoardGeo = new THREE.BoxGeometry(1.6, 0.12, 1.8);
      const bottomBoard = new THREE.Mesh(bottomBoardGeo, hiveWoodMat);
      bottomBoard.position.set(0, 0.06, 0.1);
      bottomBoard.castShadow = true;
      hiveGroup.add(bottomBoard);

      // Wooden entrance reducer cleat (limits wasp intrusions)
      const reducerGeo = new THREE.BoxGeometry(1.4, 0.06, 0.06);
      const reducer = new THREE.Mesh(reducerGeo, standMat);
      reducer.position.set(0, 0.14, 0.82);
      hiveGroup.add(reducer);

      // B. Deep Brood Chamber (Lower box with routed hand grip grooves)
      const broodGeo = new THREE.BoxGeometry(1.5, 0.72, 1.5);
      const broodBox = new THREE.Mesh(broodGeo, hiveWoodMat);
      broodBox.position.set(0, 0.48, 0);
      broodBox.castShadow = true;
      hiveGroup.add(broodBox);

      // Routed hand-grip recesses
      [-0.76, 0.76].forEach((gx) => {
        const gripGeo = new THREE.BoxGeometry(0.04, 0.12, 0.45);
        const grip = new THREE.Mesh(gripGeo, standMat);
        grip.position.set(gx, 0.52, 0);
        hiveGroup.add(grip);
      });

      // C. Queen Excluder Layer Divider
      const excluderGeo = new THREE.BoxGeometry(1.52, 0.03, 1.52);
      const excluder = new THREE.Mesh(excluderGeo, metalRoofMat);
      excluder.position.set(0, 0.855, 0);
      hiveGroup.add(excluder);

      // D. Shallow Honey Super Box (Upper harvest chamber)
      const superGeo = new THREE.BoxGeometry(1.5, 0.55, 1.5);
      const superBox = new THREE.Mesh(superGeo, hiveWoodMat);
      superBox.position.set(0, 1.145, 0);
      superBox.castShadow = true;
      hiveGroup.add(superBox);

      // E. Internal Honeycomb Super Frames (10 wooden frames with hexagonal wax foundation)
      const framesGroup = new THREE.Group();
      framesGroup.position.set(0, 1.145, 0);

      for (let f = -4; f <= 4; f++) {
        const frameTopGeo = new THREE.BoxGeometry(1.42, 0.04, 0.08);
        const frameTop = new THREE.Mesh(frameTopGeo, standMat);
        frameTop.position.set(0, 0.25, f * 0.14);
        framesGroup.add(frameTop);

        // Honeycomb sheet inside frame
        const combSheetGeo = new THREE.BoxGeometry(1.36, 0.42, 0.04);
        const combSheet = new THREE.Mesh(combSheetGeo, combMat);
        combSheet.position.set(0, 0.03, f * 0.14);
        framesGroup.add(combSheet);
      }
      hiveGroup.add(framesGroup);

      // F. Telescoping Weather-Shield Outer Metal Cover (Animated Openable Lid)
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 1.42, -0.75); // Hinge along back edge

      const innerCoverGeo = new THREE.BoxGeometry(1.52, 0.04, 1.52);
      const innerCover = new THREE.Mesh(innerCoverGeo, hiveWoodMat);
      innerCover.position.set(0, 0.02, 0.75);
      lidPivot.add(innerCover);

      const metalLidGeo = new THREE.BoxGeometry(1.58, 0.12, 1.58);
      const metalLid = new THREE.Mesh(metalLidGeo, metalRoofMat);
      metalLid.position.set(0, 0.08, 0.75);
      metalLid.castShadow = true;
      lidPivot.add(metalLid);

      hiveGroup.add(lidPivot);
      this.hiveLids.push(lidPivot);

      // Hive Number Stencil Badge ("KAMADHENU APIARY - HIVE #01-04")
      const badgeGeo = new THREE.PlaneGeometry(0.42, 0.22);
      const badgeTex = TextureGenerator.createProductLabelTexture(`HIVE 0${idx + 1}`, 'Apis cerana');
      const badge = new THREE.Mesh(badgeGeo, new THREE.MeshStandardMaterial({ map: badgeTex, roughness: 0.5 }));
      badge.position.set(0, 0.55, 0.76);
      hiveGroup.add(badge);

      this.group.add(hiveGroup);
    });

    // Register interactive beehive inspection
    interaction.register({
      id: 'beehive-open-inspection',
      name: 'Langstroth Beehive',
      actionPrompt: 'Press [E] to Inspect Beehive & Honey Frames',
      mesh: this.hiveLids[1],
      position: new THREE.Vector3(-17.3, 1.5, 0),
      radius: 3.5,
      type: 'openable',
      onInteract: () => this.toggleHiveInspection()
    });

    // 3. Load 3D Harvest Crate Models (Poly Haven CC0)
    AssetLoader.loadGLTF('/models/wooden_crate_01/wooden_crate_01.gltf')
      .then((crate) => {
        crate.scale.set(1.2, 1.2, 1.2);
        crate.position.set(-6.2, 0, 1.2);
        crate.rotation.y = 0.25;
        this.group.add(crate);

        const crate2 = crate.clone();
        crate2.position.set(6.2, 0, 1.0);
        crate2.rotation.y = -0.3;
        this.group.add(crate2);
      })
      .catch((err) => console.warn('Could not load wooden_crate_01 for apiary:', err));

    // 4. Load 3D Gazania Pollinator Flowers (Poly Haven CC0)
    AssetLoader.loadGLTF('/models/flower_gazania/flower_gazania.gltf')
      .then((flower) => {
        const flowerOffsets = [
          [-5.5, 0, -2.4, 1.1],
          [-2.5, 0, -2.8, 0.95],
          [2.2, 0, -2.6, 1.2],
          [5.8, 0, -2.5, 1.05],
          [-4.5, 0, 2.8, 1.0],
          [4.5, 0, 2.8, 1.15]
        ];

        flowerOffsets.forEach(([fx, fy, fz, fscale]) => {
          const fl = flower.clone();
          fl.scale.set(fscale, fscale, fscale);
          fl.position.set(fx, fy, fz);
          fl.rotation.y = Math.random() * Math.PI * 2;
          this.group.add(fl);
        });
      })
      .catch((err) => console.warn('Could not load flower_gazania for apiary:', err));

    // 5. Realistic Traditional Bee Smoker Tool on Stand
    this.smokerGroup = new THREE.Group();
    this.smokerGroup.position.set(-14.2, 0.65, 0.7);

    // Stainless steel fuel combustion chamber
    const smokerCylinderGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.44, 16);
    const smokerMesh = new THREE.Mesh(smokerCylinderGeo, metalRoofMat);
    smokerMesh.position.y = 0.22;
    smokerMesh.castShadow = true;
    this.smokerGroup.add(smokerMesh);

    // Wire protective heat guard cage around smoker
    const guardGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.42, 12, 1, true);
    const guardMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, wireframe: true });
    const guard = new THREE.Mesh(guardGeo, guardMat);
    guard.position.y = 0.22;
    this.smokerGroup.add(guard);

    // Hinged Conical Spout Nozzle
    const spoutGeo = new THREE.ConeGeometry(0.14, 0.22, 16);
    const spout = new THREE.Mesh(spoutGeo, metalRoofMat);
    spout.position.y = 0.55;
    spout.castShadow = true;
    this.smokerGroup.add(spout);

    // Leather & Oak Bellows
    const bellowsGeo = new THREE.BoxGeometry(0.12, 0.36, 0.22);
    const bellowsMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
    const bellows = new THREE.Mesh(bellowsGeo, bellowsMat);
    bellows.position.set(0.18, 0.24, 0);
    this.smokerGroup.add(bellows);

    this.group.add(this.smokerGroup);

    // Smoke Particle Generator Emitter
    const smokeCount = 75;
    this.smokeGeo = new THREE.BufferGeometry();
    const smokePositions = new Float32Array(smokeCount * 3);
    for (let i = 0; i < smokeCount; i++) {
      smokePositions[i * 3] = (Math.random() - 0.5) * 0.1;
      smokePositions[i * 3 + 1] = Math.random() * 1.2;
      smokePositions[i * 3 + 2] = (Math.random() - 0.5) * 0.1;
    }
    this.smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePositions, 3));

    const smokeMat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 0.28,
      transparent: true,
      opacity: 0.35,
      blending: THREE.NormalBlending
    });
    this.smokeParticles = new THREE.Points(this.smokeGeo, smokeMat);
    this.smokeParticles.position.set(-14.2, 1.28, 0.7);
    this.group.add(this.smokeParticles);

    // Smoker interaction
    interaction.register({
      id: 'smoker-tool-action',
      name: 'Beekeeper Smoker',
      actionPrompt: 'Press [E] to Puff Smoker & Calm Honey Bees',
      mesh: this.smokerGroup,
      position: new THREE.Vector3(-14.2, 0.65, 0.7),
      radius: 3.2,
      type: 'action',
      onInteract: () => this.puffSmoker()
    });

    // 6. Anatomically Detailed Indian Honey Bee (Apis cerana) Swarm
    // Realistic segmented abdomen: tapered ellipsoid with amber-black stripes via vertex colours
    // Body: short rounded capsule oriented nose-first (Z-axis) – replaces plain orange capsule
    const beeBodyGeo = new THREE.CapsuleGeometry(0.022, 0.065, 6, 10);
    beeBodyGeo.rotateZ(Math.PI / 2);

    // Build alternating amber / near-black stripe vertex colours on abdomen
    const beePositionAttr = beeBodyGeo.attributes.position as THREE.BufferAttribute;
    const beeColors = new Float32Array(beePositionAttr.count * 3);
    for (let vi = 0; vi < beePositionAttr.count; vi++) {
      const y = beePositionAttr.getY(vi);
      // Stripe frequency: 4 alternating bands along body length
      const stripe = Math.sin(y * 55.0) > 0;
      const r = stripe ? 0.85 : 0.08;
      const g = stripe ? 0.47 : 0.06;
      const b = stripe ? 0.03 : 0.04;
      beeColors[vi * 3] = r;
      beeColors[vi * 3 + 1] = g;
      beeColors[vi * 3 + 2] = b;
    }
    beeBodyGeo.setAttribute('color', new THREE.BufferAttribute(beeColors, 3));

    const beeBodyMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.08
    });

    this.beeInstancedMesh = new THREE.InstancedMesh(beeBodyGeo, beeBodyMat, this.beeCount);
    this.beeInstancedMesh.castShadow = true;

    // Realistic translucent wing pair – narrow elongated plane, slightly bluish-clear
    const wingGeo = new THREE.PlaneGeometry(0.09, 0.04);
    const wingMat = new THREE.MeshPhysicalMaterial({
      color: 0xe8f4ff,
      transmission: 0.92,
      roughness: 0.08,
      ior: 1.46,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide
    });
    this.beeWingInstancedMesh = new THREE.InstancedMesh(wingGeo, wingMat, this.beeCount);

    for (let i = 0; i < this.beeCount; i++) {
      const pos = new THREE.Vector3(
        (Math.random() - 0.5) * 12,
        0.8 + Math.random() * 2.8,
        (Math.random() - 0.5) * 8
      );
      this.beePositions.push(pos);
      this.beeVelocities.push(
        new THREE.Vector3(
          (Math.random() - 0.5) * 1.8,
          (Math.random() - 0.5) * 0.9,
          (Math.random() - 0.5) * 1.8
        )
      );
    }

    this.group.add(this.beeInstancedMesh);
    this.group.add(this.beeWingInstancedMesh);

    // Start ambient bee buzzing
    this.sounds.startBeeSwarm();
  }

  private toggleHiveInspection(): void {
    this.isLidOpen = !this.isLidOpen;
    this.sounds.playInteractChime('open');

    const targetRot = this.isLidOpen ? -Math.PI / 2.2 : 0;
    const lid = this.hiveLids[1];

    let t = 0;
    const startRot = lid.rotation.x;
    const anim = () => {
      t += 0.08;
      lid.rotation.x = THREE.MathUtils.lerp(startRot, targetRot, Math.min(1, t));
      if (t < 1.0) requestAnimationFrame(anim);
    };
    anim();
  }

  private puffSmoker(): void {
    this.sounds.playSmokerPuff();
    if (this.smokeParticles) {
      (this.smokeParticles.material as THREE.PointsMaterial).opacity = 0.75;
      setTimeout(() => {
        if (this.smokeParticles) {
          (this.smokeParticles.material as THREE.PointsMaterial).opacity = 0.35;
        }
      }, 1200);
    }
  }

  public update(delta: number, playerPos?: THREE.Vector3): void {
    if (playerPos) {
      const dist = playerPos.distanceTo(new THREE.Vector3(-16, 1.2, 0));
      this.sounds.updateBeeVolume(dist);
    }

    // 1. Aerodynamic Indian Honey Bee Flight Dynamics & Flocking
    const dummy = new THREE.Object3D();
    const wingDummy = new THREE.Object3D();
    const time = performance.now() * 0.001;

    for (let i = 0; i < this.beeCount; i++) {
      const p = this.beePositions[i];
      const v = this.beeVelocities[i];

      // Attraction to hive entrances and nearby flowering acacia
      const hiveCenter = new THREE.Vector3(0, 1.2, 0.4);
      const toHive = hiveCenter.clone().sub(p);
      if (toHive.length() > 6.0) {
        v.addScaledVector(toHive.normalize(), delta * 0.85);
      }

      // Natural turbulence & wind flutter
      v.x += (Math.random() - 0.5) * 3.5 * delta;
      v.y += (Math.random() - 0.5) * 2.5 * delta;
      v.z += (Math.random() - 0.5) * 3.5 * delta;
      v.clampLength(0.4, 3.2);

      p.addScaledVector(v, delta);
      p.y = Math.max(0.5, Math.min(3.8, p.y));

      dummy.position.copy(p);
      dummy.lookAt(p.clone().add(v));
      dummy.updateMatrix();
      this.beeInstancedMesh.setMatrixAt(i, dummy.matrix);

      // High-frequency wing flutter (180-220 Hz oscillation simulation)
      const wingFlap = Math.sin(time * 65.0 + i) * 0.75;
      wingDummy.position.copy(p);
      wingDummy.position.y += 0.04;
      wingDummy.rotation.set(0, dummy.rotation.y, wingFlap);
      wingDummy.updateMatrix();
      this.beeWingInstancedMesh.setMatrixAt(i, wingDummy.matrix);
    }

    this.beeInstancedMesh.instanceMatrix.needsUpdate = true;
    this.beeWingInstancedMesh.instanceMatrix.needsUpdate = true;

    // 2. Billowing Smoke Drift Animation
    if (this.smokeGeo) {
      const pos = this.smokeGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + delta * 0.55;
        let x = pos.getX(i) + Math.sin(time * 2.0 + i) * delta * 0.12;
        let z = pos.getZ(i) + Math.cos(time * 1.5 + i) * delta * 0.12;
        if (y > 1.4) {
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
