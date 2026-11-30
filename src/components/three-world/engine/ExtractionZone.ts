import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
import { AssetLoader } from './AssetLoader';
import { InteractionSystem } from './InteractionSystem';
import { SoundEffects } from './SoundEffects';
import { WorldCollider } from './CharacterController';

export class ExtractionZone {
  public group = new THREE.Group();
  public colliders: WorldCollider[] = [];

  private extractorBasket: THREE.Group;
  private crankHandle: THREE.Group;
  private honeyStream: THREE.Mesh;
  private isSpinning = false;
  private spinSpeed = 0;
  private sounds: SoundEffects;

  constructor(interaction: InteractionSystem, sounds: SoundEffects) {
    this.sounds = sounds;
    this.group.position.set(16, 0, -2);

    const woodPBR = AssetLoader.loadPBRTextureSet(
      '/textures/weathered_brown_planks/weathered_brown_planks_diff_1k.jpg',
      '/textures/weathered_brown_planks/weathered_brown_planks_nor_1k.jpg',
      '/textures/weathered_brown_planks/weathered_brown_planks_rough_1k.jpg',
      2,
      2,
      '/textures/weathered_brown_planks/weathered_brown_planks_ao_1k.jpg'
    );
    const stonePBR = AssetLoader.loadPBRTextureSet(
      '/textures/rustic_stone_wall_02/rustic_stone_wall_02_diff_1k.jpg',
      '/textures/rustic_stone_wall_02/rustic_stone_wall_02_nor_1k.jpg',
      '/textures/rustic_stone_wall_02/rustic_stone_wall_02_rough_1k.jpg',
      4,
      1
    );
    const concretePBR = AssetLoader.loadPBRTextureSet(
      '/textures/concrete_floor_02/concrete_floor_02_diff_1k.jpg',
      '/textures/concrete_floor_02/concrete_floor_02_nor_1k.jpg',
      '/textures/concrete_floor_02/concrete_floor_02_rough_1k.jpg',
      4,
      4
    );
    const roofTilePBR = AssetLoader.loadPBRTextureSet(
      '/textures/clay_roof_tiles_02/clay_roof_tiles_02_diff_1k.jpg',
      '/textures/clay_roof_tiles_02/clay_roof_tiles_02_nor_1k.jpg',
      '/textures/clay_roof_tiles_02/clay_roof_tiles_02_rough_1k.jpg',
      4,
      2
    );

    const steelTex = TextureGenerator.createStainlessSteelTexture();
    const honeycombTex = TextureGenerator.createHoneycombTexture();

    const steelMat = new THREE.MeshStandardMaterial({
      map: steelTex,
      metalness: 0.94,
      roughness: 0.16,
      envMapIntensity: 1.45,
      color: 0xedf2f7
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      metalness: 0.88,
      roughness: 0.28,
      envMapIntensity: 1.25,
      color: 0x7d8a99
    });
    const woodMat = new THREE.MeshStandardMaterial({
      map: woodPBR.diffuse,
      normalMap: woodPBR.normal,
      roughnessMap: woodPBR.roughness,
      roughness: 0.72,
      color: 0x754726
    });
    const stoneMat = new THREE.MeshStandardMaterial({
      map: stonePBR.diffuse,
      normalMap: stonePBR.normal,
      roughnessMap: stonePBR.roughness,
      roughness: 0.88
    });
    const floorMat = new THREE.MeshStandardMaterial({
      map: concretePBR.diffuse,
      normalMap: concretePBR.normal,
      roughnessMap: concretePBR.roughness,
      color: 0xb0a99f,
      roughness: 0.78
    });
    const tileMat = new THREE.MeshStandardMaterial({
      map: roofTilePBR.diffuse,
      normalMap: roofTilePBR.normal,
      roughnessMap: roofTilePBR.roughness,
      roughness: 0.8
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd98a2b,
      metalness: 0.9,
      roughness: 0.2,
      envMapIntensity: 1.3
    });
    const combMat = new THREE.MeshStandardMaterial({
      map: honeycombTex,
      roughness: 0.34,
      metalness: 0.12,
      emissive: new THREE.Color(0xb45309),
      emissiveIntensity: 0.18
    });
    const windowGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff8e7,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.32
    });

    // 1. Enclosed Honey House Architecture with PBR Concrete Floor & Mullioned Glass Walls
    const floor = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.32, 10.6), floorMat);
    floor.position.set(0, 0.16, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    const postGeo = new THREE.BoxGeometry(0.36, 4.1, 0.36);
    [
      [-5.4, -4.9], [0, -4.9], [5.4, -4.9],
      [-5.4, 4.9], [5.4, 4.9],
      [-5.4, -2.1], [-5.4, 2.1],
      [5.4, 0]
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.set(px, 2.2, pz);
      post.castShadow = true;
      this.group.add(post);
    });

    // Helper for stone dado + sunlit wood-mullioned glass wall bay
    const buildWindowWall = (len: number, x: number, z: number, rotY: number, mullions: number) => {
      const wall = new THREE.Group();
      wall.position.set(x, 0.32, z);
      wall.rotation.y = rotY;

      const dado = new THREE.Mesh(new THREE.BoxGeometry(len, 1.05, 0.28), stoneMat);
      dado.position.y = 0.525;
      dado.castShadow = true;
      dado.receiveShadow = true;
      wall.add(dado);

      const sill = new THREE.Mesh(new THREE.BoxGeometry(len + 0.06, 0.09, 0.34), woodMat);
      sill.position.y = 1.06;
      wall.add(sill);

      const glass = new THREE.Mesh(new THREE.BoxGeometry(len - 0.12, 2.45, 0.05), windowGlassMat);
      glass.position.y = 2.32;
      wall.add(glass);

      const topHeader = new THREE.Mesh(new THREE.BoxGeometry(len + 0.06, 0.36, 0.28), woodMat);
      topHeader.position.y = 3.72;
      wall.add(topHeader);

      const trans = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.18), woodMat);
      trans.position.y = 2.35;
      wall.add(trans);

      for (let i = 1; i < mullions; i++) {
        const mx = -len / 2 + (i * len) / mullions;
        const mul = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.5, 0.12), woodMat);
        mul.position.set(mx, 2.32, 0);
        wall.add(mul);
      }

      this.group.add(wall);
    };

    // Enclose back (-Z), right (+X), and partial front (+Z) wings while leaving -X & +Z doorway open
    buildWindowWall(10.8, 0, -4.9, 0, 6);
    buildWindowWall(9.8, 5.4, 0, Math.PI / 2, 5);
    buildWindowWall(3.2, -3.8, 4.9, 0, 2);
    buildWindowWall(3.2, 3.8, 4.9, 0, 2);
    buildWindowWall(2.8, -5.4, -3.5, Math.PI / 2, 2);
    buildWindowWall(2.8, -5.4, 3.5, Math.PI / 2, 2);

    // Interior ceiling timber rafters & pitched terracotta tile roof
    for (let rx = -4.5; rx <= 4.5; rx += 2.25) {
      const tieBeam = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 9.8), woodMat);
      tieBeam.position.set(rx, 4.12, 0);
      tieBeam.castShadow = true;
      this.group.add(tieBeam);
    }

    [-1, 1].forEach((side) => {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.16, 6.4), tileMat);
      slope.position.set(0, 5.15, side * 2.85);
      slope.rotation.x = side * 0.34;
      slope.castShadow = true;
      this.group.add(slope);
    });

    const interiorLight = new THREE.PointLight(0xffe0a6, 2.1, 12, 1.3);
    interiorLight.position.set(0, 3.7, 0);
    this.group.add(interiorLight);

    const signTex = TextureGenerator.createProductLabelTexture(
      'EXTRACTION HOUSE',
      'Radial Cold Centrifuge • Zero Heat',
      '100% Raw'
    );
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.82, 0.1),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42 })
    );
    sign.position.set(-5.45, 4.35, 0);
    sign.rotation.y = -Math.PI / 2;
    this.group.add(sign);

    // Poly Haven Real 3D Oak Barrels, Harvest Crates, Honey Buckets, Steel Utility Shelving & Wall Lamps
    if (typeof window !== 'undefined') {
      AssetLoader.loadGLTF('/models/wine_barrel_01/wine_barrel_01.gltf', true)
        .then((barrel) => {
          AssetLoader.normalizeToHeight(barrel, 0.94);
          [
            [-4.1, -3.5, 0.2],
            [-3.1, -3.7, 1.4]
          ].forEach(([bx, bz, rot]) => {
            const b = barrel.clone();
            b.position.set(bx, 0.32, bz);
            b.rotation.y = rot;
            this.group.add(b);
          });
        })
        .catch(() => {});

      AssetLoader.loadGLTF('/models/wooden_crate_02/wooden_crate_02.gltf', true)
        .then((crate) => {
          AssetLoader.normalizeToHeight(crate, 0.45);
          crate.position.set(3.8, 0.32, -3.5);
          crate.rotation.y = 0.25;
          this.group.add(crate);

          const crate2 = crate.clone();
          crate2.position.set(3.8, 0.77, -3.5);
          crate2.rotation.y = 0.1;
          this.group.add(crate2);
        })
        .catch(() => {});

      AssetLoader.loadGLTF('/models/wooden_bucket_01/wooden_bucket_01.gltf', true)
        .then((bucketModel) => {
          AssetLoader.normalizeToHeight(bucketModel, 0.42);
          bucketModel.position.set(1.4, 0.32, -1.8);
          this.group.add(bucketModel);
        })
        .catch(() => {});

      AssetLoader.loadGLTF('/models/steel_frame_shelves_01/steel_frame_shelves_01.gltf', true)
        .then((shelf) => {
          AssetLoader.normalizeToHeight(shelf, 1.95);
          shelf.position.set(4.35, 0.32, -1.2);
          shelf.rotation.y = -Math.PI / 2;
          this.group.add(shelf);
        })
        .catch(() => {});

      AssetLoader.loadGLTF('/models/industrial_wall_lamp/industrial_wall_lamp.gltf', true)
        .then((lamp) => {
          AssetLoader.normalizeToHeight(lamp, 0.55);
          [-2.8, 2.8].forEach((lx) => {
            const l = lamp.clone();
            l.position.set(lx, 2.85, -4.72);
            this.group.add(l);
          });
        })
        .catch(() => {});
    }

    // Secondary Stainless Filter Vat & Pressure Sight Gauge beside Extractor
    const sumpVat = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 1.25, 24), steelMat);
    sumpVat.position.set(-2.9, 0.95, -1.4);
    sumpVat.castShadow = true;
    this.group.add(sumpVat);
    const sumpRim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.025, 8, 24), darkSteelMat);
    sumpRim.rotation.x = Math.PI / 2;
    sumpRim.position.set(-2.9, 1.56, -1.4);
    this.group.add(sumpRim);
    const sumpPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 1.65, 10), steelMat);
    sumpPipe.rotation.z = Math.PI / 2;
    sumpPipe.position.set(-1.95, 1.2, -0.6);
    sumpPipe.rotation.y = -0.4;
    this.group.add(sumpPipe);

    // 2. Heroic 304 Stainless-Steel Radial Honey Extractor
    const extractorGroup = new THREE.Group();
    extractorGroup.position.set(-0.6, 0.32, 0.2);

    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(1.02, 1.02, 1.48, 36, 1, true),
      steelMat
    );
    drum.position.y = 1.38;
    drum.castShadow = true;
    extractorGroup.add(drum);

    [0.85, 1.38, 1.92, 2.12].forEach((ry) => {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(1.03, 0.032, 10, 36), steelMat);
      rib.position.y = ry;
      rib.rotation.x = Math.PI / 2;
      extractorGroup.add(rib);
    });

    for (let c = 0; c < 4; c++) {
      const ang = (c * Math.PI) / 2 + Math.PI / 4;
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.09), darkSteelMat);
      clamp.position.set(Math.cos(ang) * 1.06, 2.04, Math.sin(ang) * 1.06);
      clamp.rotation.y = -ang;
      extractorGroup.add(clamp);
    }

    const coneBottom = new THREE.Mesh(new THREE.ConeGeometry(1.02, 0.36, 36), steelMat);
    coneBottom.position.y = 0.62;
    coneBottom.rotation.x = Math.PI;
    extractorGroup.add(coneBottom);

    const acrylicMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      clearcoat: 1.0,
      roughness: 0.06,
      ior: 1.49,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });
    const acrylicLid = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.03, 36), acrylicMat);
    acrylicLid.position.y = 2.12;
    extractorGroup.add(acrylicLid);

    const bridgeBar = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.11, 0.24), darkSteelMat);
    bridgeBar.position.y = 2.18;
    bridgeBar.castShadow = true;
    extractorGroup.add(bridgeBar);

    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI * 2) / 3 + 0.4;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.22, 12), darkSteelMat);
      leg.position.set(Math.cos(angle) * 0.98, 0.6, Math.sin(angle) * 0.98);
      leg.rotation.z = Math.cos(angle) * 0.14;
      leg.rotation.x = Math.sin(angle) * 0.14;
      leg.castShadow = true;
      extractorGroup.add(leg);

      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 12), darkSteelMat);
      foot.position.set(Math.cos(angle) * 1.06, 0.02, Math.sin(angle) * 1.06);
      extractorGroup.add(foot);
    }

    const gearBox = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.26, 20), steelMat);
    gearBox.position.set(0, 2.34, 0);
    gearBox.castShadow = true;
    extractorGroup.add(gearBox);

    this.crankHandle = new THREE.Group();
    this.crankHandle.position.set(0.22, 2.34, 0);
    const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.36, 0.045), darkSteelMat);
    crankArm.position.y = 0.16;
    this.crankHandle.add(crankArm);
    const crankGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 10), woodMat);
    crankGrip.position.set(0, 0.34, 0.09);
    crankGrip.rotation.x = Math.PI / 2;
    this.crankHandle.add(crankGrip);
    extractorGroup.add(this.crankHandle);

    this.extractorBasket = new THREE.Group();
    this.extractorBasket.position.set(0, 1.38, 0);
    this.extractorBasket.add(
      new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.25, 12), steelMat)
    );
    for (let f = 0; f < 4; f++) {
      const fAngle = (f * Math.PI) / 2;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.86, 0.06), combMat);
      frame.position.set(Math.cos(fAngle) * 0.64, 0, Math.sin(fAngle) * 0.64);
      frame.rotation.y = -fAngle;
      this.extractorBasket.add(frame);
    }
    extractorGroup.add(this.extractorBasket);

    const valveBody = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.28, 16), brassMat);
    valveBody.rotation.x = Math.PI / 2;
    valveBody.position.set(0, 0.56, 1.06);
    extractorGroup.add(valveBody);

    const valveGate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.04), brassMat);
    valveGate.position.set(0, 0.63, 1.18);
    extractorGroup.add(valveGate);

    const honeyLiquidMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.08,
      metalness: 0.14,
      emissive: new THREE.Color(0xb45309),
      emissiveIntensity: 0.2
    });
    this.honeyStream = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.02, 0.38, 10), honeyLiquidMat);
    this.honeyStream.position.set(0, 0.36, 1.21);
    this.honeyStream.visible = false;
    extractorGroup.add(this.honeyStream);

    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.42, 24), steelMat);
    bucket.position.set(0, 0.21, 1.21);
    bucket.castShadow = true;
    extractorGroup.add(bucket);

    const strainerRim = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.025, 8, 24), steelMat);
    strainerRim.position.set(0, 0.42, 1.21);
    strainerRim.rotation.x = Math.PI / 2;
    extractorGroup.add(strainerRim);

    this.group.add(extractorGroup);

    // 3. Uncapping Workbench
    const table = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.86, 1.35), woodMat);
    table.position.set(2.9, 0.75, 0.4);
    table.castShadow = true;
    table.receiveShadow = true;
    this.group.add(table);

    const uncappingTank = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.34, 1.05), steelMat);
    uncappingTank.position.set(2.9, 1.35, 0.4);
    this.group.add(uncappingTank);

    [-0.5, 0.2].forEach((fx) => {
      const comb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.05), combMat);
      comb.position.set(2.9 + fx, 1.62, 0.4);
      comb.rotation.y = 0.2;
      this.group.add(comb);
    });

    interaction.register({
      id: 'centrifugal-extractor-spin',
      name: 'Radial Honey Extractor',
      actionPrompt: 'Press [E] or Click to Spin Centrifugal Extractor',
      mesh: drum,
      position: new THREE.Vector3(15.4, 1.8, -1.8),
      radius: 3.8,
      type: 'extractor',
      onInteract: () => this.spinExtractor()
    });

    // Colliders
    this.colliders.push({ min: new THREE.Vector3(14.1, 0, -2.9), max: new THREE.Vector3(16.7, 3.0, -0.3) });
    this.colliders.push({ min: new THREE.Vector3(17.2, 0, -2.3), max: new THREE.Vector3(20.6, 2.2, -0.8) });
    this.colliders.push({ min: new THREE.Vector3(10.5, 0, -7.2), max: new THREE.Vector3(21.6, 4.2, -6.5) });
    this.colliders.push({ min: new THREE.Vector3(21.0, 0, -7.2), max: new THREE.Vector3(21.8, 4.2, 3.0) });
  }

  public spinExtractor(): void {
    if (this.isSpinning) return;
    this.isSpinning = true;
    this.spinSpeed = 16.0;
    this.sounds.playExtractorSpin();
    this.sounds.playHoneyPour();
    if (this.honeyStream) this.honeyStream.visible = true;

    const decay = () => {
      this.spinSpeed *= 0.968;
      if (this.spinSpeed > 0.05) {
        requestAnimationFrame(decay);
      } else {
        this.isSpinning = false;
        this.spinSpeed = 0;
        if (this.honeyStream) this.honeyStream.visible = false;
        this.sounds.playInteractChime('open');
      }
    };
    decay();
  }

  public update(delta: number): void {
    if (this.isSpinning || this.spinSpeed > 0.01) {
      this.extractorBasket.rotation.y += delta * this.spinSpeed;
      this.crankHandle.rotation.z += delta * this.spinSpeed * 1.4;
      if (this.honeyStream && this.honeyStream.visible) {
        const pulse = 1 + Math.sin(performance.now() * 0.025) * 0.14;
        this.honeyStream.scale.set(pulse, 1, pulse);
      }
    }
  }

  public dispose(): void {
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
