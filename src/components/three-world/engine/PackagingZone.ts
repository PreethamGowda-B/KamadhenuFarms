import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
import { AssetLoader } from './AssetLoader';
import { InteractionSystem } from './InteractionSystem';
import { SoundEffects } from './SoundEffects';
import { WorldCollider } from './CharacterController';

export class PackagingZone {
  public group: THREE.Group;
  public colliders: WorldCollider[] = [];
  private isFilling = false;
  private honeyStreams: THREE.Mesh[] = [];
  private currentJarHoneyMesh: THREE.Mesh | null = null;
  private leverHandle: THREE.Mesh | null = null;
  private sound: SoundEffects;

  constructor(interaction: InteractionSystem, sound: SoundEffects) {
    this.group = new THREE.Group();
    this.sound = sound;
    this.group.position.set(27, 0, 8);
    this.buildPackagingFacility(interaction);
  }

  private createSculptedGlassJarGeometry(scale: number = 1): THREE.LatheGeometry {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.115 * scale, 0.0),
      new THREE.Vector2(0.125 * scale, 0.02 * scale),
      new THREE.Vector2(0.128 * scale, 0.19 * scale),
      new THREE.Vector2(0.118 * scale, 0.23 * scale),
      new THREE.Vector2(0.092 * scale, 0.255 * scale),
      new THREE.Vector2(0.092 * scale, 0.285 * scale)
    ];
    return new THREE.LatheGeometry(pts, 24);
  }

  private buildPackagingFacility(interaction: InteractionSystem): void {
    const woodPBR = AssetLoader.loadPBRTextureSet(
      '/textures/weathered_brown_planks/weathered_brown_planks_diff_1k.jpg',
      '/textures/weathered_brown_planks/weathered_brown_planks_nor_1k.jpg',
      '/textures/weathered_brown_planks/weathered_brown_planks_rough_1k.jpg',
      2,
      2,
      '/textures/weathered_brown_planks/weathered_brown_planks_ao_1k.jpg'
    );
    const concretePBR = AssetLoader.loadPBRTextureSet(
      '/textures/concrete_floor_02/concrete_floor_02_diff_1k.jpg',
      '/textures/concrete_floor_02/concrete_floor_02_nor_1k.jpg',
      '/textures/concrete_floor_02/concrete_floor_02_rough_1k.jpg',
      4,
      4
    );
    const stonePBR = AssetLoader.loadPBRTextureSet(
      '/textures/rustic_stone_wall_02/rustic_stone_wall_02_diff_1k.jpg',
      '/textures/rustic_stone_wall_02/rustic_stone_wall_02_nor_1k.jpg',
      '/textures/rustic_stone_wall_02/rustic_stone_wall_02_rough_1k.jpg',
      4,
      1
    );
    const roofTilePBR = AssetLoader.loadPBRTextureSet(
      '/textures/clay_roof_tiles_02/clay_roof_tiles_02_diff_1k.jpg',
      '/textures/clay_roof_tiles_02/clay_roof_tiles_02_nor_1k.jpg',
      '/textures/clay_roof_tiles_02/clay_roof_tiles_02_rough_1k.jpg',
      4,
      2
    );
    const steelTex = TextureGenerator.createStainlessSteelTexture();

    const steelMat = new THREE.MeshStandardMaterial({
      map: steelTex,
      metalness: 0.94,
      roughness: 0.15,
      envMapIntensity: 1.45,
      color: 0xedf2f7
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      metalness: 0.88,
      roughness: 0.25,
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
      color: 0xb8b2a8,
      roughness: 0.74
    });
    const tileMat = new THREE.MeshStandardMaterial({
      map: roofTilePBR.diffuse,
      normalMap: roofTilePBR.normal,
      roughnessMap: roofTilePBR.roughness,
      roughness: 0.8
    });
    const windowGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff8e7,
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.32
    });

    // 1. Enclosed Hygienic Packaging Room with PBR Concrete Floor & Mullioned Glass Walls
    const floor = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.32, 9.6), floorMat);
    floor.position.set(0, 0.16, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    const postGeo = new THREE.BoxGeometry(0.36, 4.0, 0.36);
    [
      [-5.2, -4.4], [0, -4.4], [5.2, -4.4],
      [-5.2, 4.4], [5.2, 4.4],
      [-5.2, -1.8], [-5.2, 1.8]
    ].forEach(([x, z]) => {
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.set(x, 2.15, z);
      post.castShadow = true;
      this.group.add(post);
    });

    const buildWindowWall = (len: number, x: number, z: number, rotY: number, mullions: number) => {
      const wall = new THREE.Group();
      wall.position.set(x, 0.32, z);
      wall.rotation.y = rotY;

      const dado = new THREE.Mesh(new THREE.BoxGeometry(len, 1.05, 0.28), stoneMat);
      dado.position.y = 0.525;
      dado.castShadow = true;
      wall.add(dado);

      const glass = new THREE.Mesh(new THREE.BoxGeometry(len - 0.1, 2.35, 0.05), windowGlassMat);
      glass.position.y = 2.28;
      wall.add(glass);

      const header = new THREE.Mesh(new THREE.BoxGeometry(len + 0.06, 0.34, 0.28), woodMat);
      header.position.y = 3.62;
      wall.add(header);

      for (let i = 1; i < mullions; i++) {
        const mul = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.4, 0.12), woodMat);
        mul.position.set(-len / 2 + (i * len) / mullions, 2.28, 0);
        wall.add(mul);
      }

      this.group.add(wall);
    };

    buildWindowWall(10.4, 0, -4.4, 0, 5);
    buildWindowWall(8.8, 5.2, 0, Math.PI / 2, 4);
    buildWindowWall(2.6, -5.2, -3.1, Math.PI / 2, 2);
    buildWindowWall(2.6, -5.2, 3.1, Math.PI / 2, 2);

    [-1, 1].forEach((side) => {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.15, 5.9), tileMat);
      slope.position.set(0, 4.95, side * 2.55);
      slope.rotation.x = side * 0.34;
      slope.castShadow = true;
      this.group.add(slope);
    });

    const studioLight = new THREE.PointLight(0xffe7b8, 2.1, 12, 1.2);
    studioLight.position.set(0.6, 3.6, 0);
    this.group.add(studioLight);

    const signTex = TextureGenerator.createProductLabelTexture(
      'HYGIENIC BOTTLING',
      'Cold-Settled & Sealed in Glass',
      'Grade 304'
    );
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.82, 0.1),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.42 })
    );
    sign.position.set(-5.25, 3.45, 0);
    sign.rotation.y = -Math.PI / 2;
    this.group.add(sign);

    // 2. Gravity Clarifier Settling Tank + Continuous Flanged Sanitary Piping to Bottling Manifold
    const tankGroup = new THREE.Group();
    tankGroup.position.set(-3.1, 0.32, -1.6);

    const tankMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 1.95, 32), steelMat);
    tankMesh.position.y = 1.6;
    tankMesh.castShadow = true;
    tankGroup.add(tankMesh);

    const coneBottom = new THREE.Mesh(new THREE.ConeGeometry(0.92, 0.55, 32), steelMat);
    coneBottom.position.y = 0.35;
    coneBottom.rotation.x = Math.PI;
    tankGroup.add(coneBottom);

    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI * 2) / 3;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 12), darkSteelMat);
      leg.position.set(Math.cos(angle) * 0.72, 0.45, Math.sin(angle) * 0.72);
      leg.rotation.z = Math.cos(angle) * 0.14;
      leg.rotation.x = Math.sin(angle) * 0.14;
      tankGroup.add(leg);
    }

    const filterRim = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.04, 12, 32), steelMat);
    filterRim.rotation.x = Math.PI / 2;
    filterRim.position.y = 2.58;
    tankGroup.add(filterRim);

    const tankLid = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 32), steelMat);
    tankLid.position.y = 2.64;
    tankGroup.add(tankLid);

    // Continuous sanitary feed piping from tank (x=0,z=0 local -> x=3.8, z=1.6 local manifold at x=0.7, z=0 world offset)
    const pipeRun1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.8, 12), steelMat);
    pipeRun1.rotation.z = Math.PI / 2;
    pipeRun1.position.set(1.9, 1.95, 0.0);
    tankGroup.add(pipeRun1);

    // Tri-Clamp Collar at tank outlet & elbow turning +Z to bottling manifold
    const clamp1 = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 14), darkSteelMat);
    clamp1.rotation.z = Math.PI / 2;
    clamp1.position.set(0.95, 1.95, 0.0);
    tankGroup.add(clamp1);

    const pipeElbow1 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), darkSteelMat);
    pipeElbow1.position.set(3.8, 1.95, 0.0);
    tankGroup.add(pipeElbow1);

    const pipeRun2 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.6, 12), steelMat);
    pipeRun2.rotation.x = Math.PI / 2;
    pipeRun2.position.set(3.8, 1.95, 0.8);
    tankGroup.add(pipeRun2);

    const pipeDrop = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.25, 12), steelMat);
    pipeDrop.position.set(3.8, 1.82, 1.6);
    tankGroup.add(pipeDrop);

    this.group.add(tankGroup);

    // 3. Stainless Steel Roller Conveyor Line & Multi-Nozzle Bottling Head
    const conveyorBase = new THREE.Group();
    conveyorBase.position.set(1.2, 0.32, 0);

    const frameSideGeo = new THREE.BoxGeometry(5.6, 0.14, 0.06);
    [-0.45, 0.45].forEach((fz) => {
      const side = new THREE.Mesh(frameSideGeo, steelMat);
      side.position.set(0, 0.85, fz);
      side.castShadow = true;
      conveyorBase.add(side);
    });

    [-2.4, 0, 2.4].forEach((lx) => {
      [-0.42, 0.42].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.85, 10), darkSteelMat);
        leg.position.set(lx, 0.425, lz);
        leg.castShadow = true;
        conveyorBase.add(leg);
      });
    });

    const rollerGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.84, 10);
    rollerGeo.rotateX(Math.PI / 2);
    const rollerCount = Math.floor((2.6 - -2.6) / 0.18) + 1;
    const rollersInstanced = new THREE.InstancedMesh(rollerGeo, darkSteelMat, rollerCount);
    const rDummy = new THREE.Object3D();
    let rIdx = 0;
    for (let rx = -2.6; rx <= 2.6; rx += 0.18) {
      if (rIdx < rollerCount) {
        rDummy.position.set(rx, 0.87, 0);
        rDummy.updateMatrix();
        rollersInstanced.setMatrixAt(rIdx++, rDummy.matrix);
      }
    }
    rollersInstanced.instanceMatrix.needsUpdate = true;
    conveyorBase.add(rollersInstanced);

    [-0.22, 0.22].forEach((rz) => {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 5.4, 10), steelMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, 1.03, rz);
      conveyorBase.add(rail);
    });

    const gantryPost1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.35, 12), steelMat);
    gantryPost1.position.set(-1.35, 1.45, -0.45);
    conveyorBase.add(gantryPost1);

    const gantryPost2 = gantryPost1.clone();
    gantryPost2.position.set(0.35, 1.45, -0.45);
    conveyorBase.add(gantryPost2);

    const manifoldBar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.22), steelMat);
    manifoldBar.position.set(-0.5, 1.75, 0);
    manifoldBar.castShadow = true;
    conveyorBase.add(manifoldBar);

    const honeyLiquidMat = new THREE.MeshStandardMaterial({
      color: 0xc96800,
      roughness: 0.1,
      metalness: 0.14,
      emissive: new THREE.Color(0x9a4800),
      emissiveIntensity: 0.16
    });

    [-1.1, -0.5, 0.1].forEach((nx) => {
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 12), steelMat);
      nozzle.position.set(nx, 1.48, 0);
      conveyorBase.add(nozzle);

      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.1, 14), steelMat);
      tip.position.set(nx, 1.24, 0);
      tip.rotation.x = Math.PI;
      conveyorBase.add(tip);

      const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.34, 8), honeyLiquidMat);
      stream.position.set(nx, 1.05, 0);
      stream.visible = false;
      conveyorBase.add(stream);
      this.honeyStreams.push(stream);
    });

    // 4. Sculpted Clear Glass Jars with Rich Amber Honey & Shield Labels
    const jarGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.05,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      ior: 1.53,
      reflectivity: 0.92,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      metalness: 0.9,
      roughness: 0.22,
      envMapIntensity: 1.3
    });
    const labelTex = TextureGenerator.createRealPackagingLabelTexture(
      'packaging_real_raw_honey',
      '/assets/raw_honey.jpg',
      { sx: 0.23, sy: 0.29, sw: 0.54, sh: 0.54 },
      'Raw Honey',
      'Unheated & Unprocessed',
      '500 g'
    );
    const labelMat = new THREE.MeshStandardMaterial({
      map: labelTex,
      roughness: 0.42,
      transparent: true
    });

    const jarGeo = this.createSculptedGlassJarGeometry(1.0);
    const jarPositions = [-1.1, -0.5, 0.1, 0.8, 1.45, 2.1];

    jarPositions.forEach((jx, idx) => {
      const jarGroup = new THREE.Group();
      jarGroup.position.set(jx, 0.91, 0);

      const glassMesh = new THREE.Mesh(jarGeo, jarGlassMat);
      glassMesh.castShadow = true;
      glassMesh.renderOrder = 2;
      jarGroup.add(glassMesh);

      const isUnderNozzle = idx === 1;
      const honeyMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.114, 0.114, isUnderNozzle ? 0.09 : 0.2, 20),
        honeyLiquidMat
      );
      honeyMesh.position.y = isUnderNozzle ? 0.06 : 0.11;
      jarGroup.add(honeyMesh);

      if (isUnderNozzle) {
        this.currentJarHoneyMesh = honeyMesh;
      }

      if (idx >= 3) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.042, 20), capMat);
        cap.position.y = 0.29;
        jarGroup.add(cap);
      }

      const label = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.13, 0.15, 20, 1, true, -Math.PI * 0.36, Math.PI * 0.72),
        labelMat
      );
      label.position.y = 0.125;
      label.rotation.y = Math.PI;
      label.renderOrder = 3;
      jarGroup.add(label);

      conveyorBase.add(jarGroup);
    });

    const leverBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), steelMat);
    leverBase.position.set(-0.5, 1.82, 0.16);
    conveyorBase.add(leverBase);

    const leverHandle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.26, 8),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.7, roughness: 0.3 })
    );
    leverHandle.position.set(-0.5, 1.94, 0.24);
    leverHandle.rotation.x = Math.PI / 4;
    conveyorBase.add(leverHandle);
    this.leverHandle = leverHandle;

    this.group.add(conveyorBase);

    interaction.register({
      id: 'packaging-filling-valve',
      name: 'Bottling Dispenser Valve',
      actionPrompt: 'Press [E] or Click to Run Hygienic Bottling Line',
      mesh: manifoldBar,
      position: new THREE.Vector3(27.7, 1.8, 8.0),
      radius: 3.8,
      type: 'valve',
      onInteract: () => this.triggerHoneyFill()
    });

    if (typeof window !== 'undefined') {
      AssetLoader.loadGLTF('/models/wooden_crate_02/wooden_crate_02.gltf', true)
        .then((crate) => {
          AssetLoader.normalizeToHeight(crate, 0.45);
          crate.position.set(3.2, 0.32, -2.8);
          this.group.add(crate);

          const crate2 = crate.clone();
          crate2.position.set(3.2, 0.77, -2.8);
          crate2.rotation.y = 0.15;
          this.group.add(crate2);
        })
        .catch(() => {});

      AssetLoader.loadGLTF('/models/steel_frame_shelves_01/steel_frame_shelves_01.gltf', true)
        .then((rack) => {
          AssetLoader.normalizeToHeight(rack, 1.9);
          rack.position.set(4.1, 0.32, -0.4);
          rack.rotation.y = -Math.PI / 2;
          this.group.add(rack);
        })
        .catch(() => {});

      AssetLoader.loadGLTF('/models/industrial_wall_lamp/industrial_wall_lamp.gltf', true)
        .then((lamp) => {
          AssetLoader.normalizeToHeight(lamp, 0.55);
          [-2.6, 2.6].forEach((lx) => {
            const l = lamp.clone();
            l.position.set(lx, 2.8, -4.22);
            this.group.add(l);
          });
        })
        .catch(() => {});
    }

    // Dial Pressure Gauge & Valve Wheel on Settling Vat
    const dial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.04, 16),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
    );
    dial.rotation.z = Math.PI / 2;
    dial.position.set(-2.15, 2.25, -1.6);
    this.group.add(dial);

    this.colliders.push({ min: new THREE.Vector3(24.2, 0, 6.2), max: new THREE.Vector3(31.2, 3.0, 9.4) });
    this.colliders.push({ min: new THREE.Vector3(21.5, 0, 3.2), max: new THREE.Vector3(32.5, 4.0, 4.0) });
  }

  public triggerHoneyFill(): void {
    if (this.isFilling) return;
    this.isFilling = true;

    if (this.leverHandle) this.leverHandle.rotation.x = Math.PI / 1.5;
    this.honeyStreams.forEach((s) => (s.visible = true));
    this.sound.playHoneyPour();

    let progress = 0;
    const interval = setInterval(() => {
      progress += 0.05;
      if (this.currentJarHoneyMesh) {
        this.currentJarHoneyMesh.scale.y = 1 + progress * 1.35;
      }
      if (progress >= 1.0) {
        clearInterval(interval);
        if (this.leverHandle) this.leverHandle.rotation.x = Math.PI / 4;
        this.honeyStreams.forEach((s) => (s.visible = false));
        this.isFilling = false;
        this.sound.playInteractChime('cart');
      }
    }, 55);
  }

  public update(delta: number): void {
    if (this.isFilling) {
      const pulse = 1 + Math.sin(performance.now() * 0.028) * 0.15;
      this.honeyStreams.forEach((s) => s.scale.set(pulse, 1, pulse));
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
