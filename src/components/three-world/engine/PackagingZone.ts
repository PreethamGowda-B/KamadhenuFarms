import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
import { AssetLoader } from './AssetLoader';
import { InteractionSystem } from './InteractionSystem';
import { SoundEffects } from './SoundEffects';
import { WorldCollider } from './CharacterController';

export class PackagingZone {
  public group: THREE.Group;
  public colliders: WorldCollider[] = [];
  private isFilling: boolean = false;
  private honeyStreamMesh: THREE.Mesh | null = null;
  private currentJarHoneyMesh: THREE.Mesh | null = null;
  private sound: SoundEffects;

  constructor(interaction: InteractionSystem, sound: SoundEffects) {
    this.group = new THREE.Group();
    this.sound = sound;

    this.group.position.set(30, 0, -8);

    this.buildPackagingFacility(interaction);
  }

  private buildPackagingFacility(interaction: InteractionSystem) {
    const woodPBR = AssetLoader.loadPBRTextureSet(
      '/textures/brown_planks_08/brown_planks_08_diff_1k.jpg',
      '/textures/brown_planks_08/brown_planks_08_nor_1k.jpg',
      '/textures/brown_planks_08/brown_planks_08_rough_1k.jpg',
      2,
      2
    );

    const steelTexture = TextureGenerator.createStainlessSteelTexture();

    const steelMat = new THREE.MeshStandardMaterial({
      map: steelTexture,
      metalness: 0.94,
      roughness: 0.16,
      color: 0xf1f5f9
    });
    const woodMat = new THREE.MeshStandardMaterial({
      roughness: 0.75,
      metalness: 0.05,
      map: woodPBR.diffuse,
      normalMap: woodPBR.normal,
      roughnessMap: woodPBR.roughness,
      color: 0x8d7355
    });

    // 1. Hygienic Raised Platform
    const floorGeo = new THREE.BoxGeometry(11, 0.35, 9);
    const floorMat = new THREE.MeshStandardMaterial({
      roughness: 0.6,
      metalness: 0.1,
      color: 0x94a3b8
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, 0.175, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    // 2. Open Timber Shade Pavilion with Terracotta Tiled Roof
    const postGeo = new THREE.BoxGeometry(0.35, 3.6, 0.35);
    const postMat = new THREE.MeshStandardMaterial({
      map: woodPBR.diffuse,
      normalMap: woodPBR.normal,
      roughnessMap: woodPBR.roughness,
      roughness: 0.8
    });
    [
      [-5.0, 1.8, -4.0],
      [5.0, 1.8, -4.0],
      [-5.0, 1.8, 4.0],
      [5.0, 1.8, 4.0]
    ].forEach(([x, y, z]) => {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(x, y, z);
      post.castShadow = true;
      this.group.add(post);
    });

    const roofGeo = new THREE.ConeGeometry(7.8, 2.0, 4);
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.85 });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, 4.4, 0);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    this.group.add(roof);

    // 3. Gravity Clarifier Settling Tank (Sanitary Stainless Steel 304)
    const tankGroup = new THREE.Group();
    tankGroup.position.set(-2.8, 0, -1.8);

    const tankBaseGeo = new THREE.CylinderGeometry(0.9, 0.9, 2.0, 28);
    const tankMesh = new THREE.Mesh(tankBaseGeo, steelMat);
    tankMesh.position.y = 1.6;
    tankMesh.castShadow = true;
    tankGroup.add(tankMesh);

    // Conical bottom funnel
    const coneBottomGeo = new THREE.ConeGeometry(0.9, 0.6, 28);
    const coneBottom = new THREE.Mesh(coneBottomGeo, steelMat);
    coneBottom.position.y = 0.3;
    coneBottom.rotation.x = Math.PI;
    coneBottom.castShadow = true;
    tankGroup.add(coneBottom);

    // Tripod Tubular Support Legs with Leveling Feet
    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI * 2) / 3;
      const legGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.9, 12);
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(Math.cos(angle) * 0.72, 0.45, Math.sin(angle) * 0.72);
      leg.rotation.z = Math.cos(angle) * 0.15;
      leg.rotation.x = Math.sin(angle) * 0.15;
      tankGroup.add(leg);
    }

    // Top Sanitary Filter Clamp Rim
    const filterRimGeo = new THREE.TorusGeometry(0.92, 0.04, 12, 28);
    const filterRimMesh = new THREE.Mesh(filterRimGeo, steelMat);
    filterRimMesh.rotation.x = Math.PI / 2;
    filterRimMesh.position.y = 2.6;
    tankGroup.add(filterRimMesh);

    // Stainless Tank Lid
    const tankLidGeo = new THREE.CylinderGeometry(0.93, 0.93, 0.08, 28);
    const tankLid = new THREE.Mesh(tankLidGeo, steelMat);
    tankLid.position.y = 2.66;
    tankGroup.add(tankLid);

    this.group.add(tankGroup);

    // 4. Stainless Roller Conveyor Table
    const tableGeo = new THREE.BoxGeometry(5.2, 0.85, 1.4);
    const table = new THREE.Mesh(tableGeo, woodMat);
    table.position.set(1.2, 0.425, 0);
    table.castShadow = true;
    table.receiveShadow = true;
    this.group.add(table);

    // Conveyor steel guide rails
    [-0.55, 0.55].forEach((rz) => {
      const railGeo = new THREE.CylinderGeometry(0.02, 0.02, 5.0, 12);
      railGeo.rotateZ(Math.PI / 2);
      const rail = new THREE.Mesh(railGeo, steelMat);
      rail.position.set(1.2, 0.95, rz);
      this.group.add(rail);
    });

    // Stainless Dispensing Pipe and Sanitary Filling Nozzle
    const nozzlePipeGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.7, 12);
    const nozzlePipe = new THREE.Mesh(nozzlePipeGeo, steelMat);
    nozzlePipe.position.set(-0.2, 1.42, 0);
    this.group.add(nozzlePipe);

    const nozzleTipGeo = new THREE.ConeGeometry(0.065, 0.14, 16);
    const nozzleTip = new THREE.Mesh(nozzleTipGeo, steelMat);
    nozzleTip.position.set(-0.2, 1.05, 0);
    nozzleTip.rotation.x = Math.PI;
    this.group.add(nozzleTip);

    // Liquid Raw Honey Flow Stream
    const streamGeo = new THREE.CylinderGeometry(0.022, 0.016, 0.24, 8);
    const honeyLiquidMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.1,
      metalness: 0.2,
      transparent: true,
      opacity: 0.88,
      emissive: new THREE.Color(0xd97706),
      emissiveIntensity: 0.25
    });
    this.honeyStreamMesh = new THREE.Mesh(streamGeo, honeyLiquidMat);
    this.honeyStreamMesh.position.set(-0.2, 0.92, 0);
    this.honeyStreamMesh.visible = false;
    this.group.add(this.honeyStreamMesh);

    // 5. Line of Glass Jars with Honeycomb Embossed Caps
    const jarGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transmission: 0.94,
      roughness: 0.06,
      ior: 1.52,
      transparent: true
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      metalness: 0.92,
      roughness: 0.25
    });
    const labelTex = TextureGenerator.createProductLabelTexture('Pure Raw Honey', 'Pure & Natural');
    const labelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.45 });

    for (let i = 0; i < 5; i++) {
      const jarGroup = new THREE.Group();
      const xOffset = -0.2 + i * 0.52;
      jarGroup.position.set(xOffset, 0.85, 0);

      // Glass Body
      const jarGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.26, 18);
      const jarMesh = new THREE.Mesh(jarGeo, jarGlassMat);
      jarMesh.position.y = 0.13;
      jarMesh.castShadow = true;
      jarGroup.add(jarMesh);

      // Liquid Honey Content inside jar
      const honeyInsideGeo = new THREE.CylinderGeometry(0.11, 0.11, i === 0 ? 0.08 : 0.22, 18);
      const honeyMesh = new THREE.Mesh(honeyInsideGeo, honeyLiquidMat);
      honeyMesh.position.y = i === 0 ? 0.05 : 0.12;
      jarGroup.add(honeyMesh);

      if (i === 0) {
        this.currentJarHoneyMesh = honeyMesh;
      }

      // Golden Cap
      const capGeo = new THREE.CylinderGeometry(0.125, 0.125, 0.045, 18);
      const capMesh = new THREE.Mesh(capGeo, capMat);
      capMesh.position.y = 0.27;
      jarGroup.add(capMesh);

      // Label band
      if (i > 0) {
        const labelGeo = new THREE.CylinderGeometry(0.121, 0.121, 0.14, 18, 1, true);
        const labelMesh = new THREE.Mesh(labelGeo, labelMat);
        labelMesh.position.y = 0.13;
        jarGroup.add(labelMesh);
      }

      this.group.add(jarGroup);
    }

    // 6. Dispensing Lever Valve Handle
    const leverBase = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), steelMat);
    leverBase.position.set(-0.2, 1.48, 0.14);
    this.group.add(leverBase);

    const leverHandleGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.24, 8);
    const leverHandle = new THREE.Mesh(leverHandleGeo, new THREE.MeshStandardMaterial({ color: 0xd9534f }));
    leverHandle.position.set(-0.2, 1.60, 0.22);
    leverHandle.rotation.x = Math.PI / 4;
    this.group.add(leverHandle);

    // Register interactive dispensing nozzle
    interaction.register({
      id: 'packaging-filling-valve',
      name: 'Bottling Dispenser Valve',
      actionPrompt: 'Press [E] to Fill Glass Jar with Pure Honey',
      mesh: leverBase,
      position: new THREE.Vector3(29.8, 1.48, -7.86),
      radius: 3.5,
      type: 'valve',
      onInteract: () => this.triggerHoneyFill(leverHandle)
    });

    // 7. Load 3D Wooden Harvest Crates & Storage Display Shelves (Poly Haven CC0)
    AssetLoader.loadGLTF('/models/wooden_crate_01/wooden_crate_01.gltf')
      .then((crate) => {
        crate.scale.set(1.15, 1.15, 1.15);
        crate.position.set(2.8, 0.35, -2.4);
        crate.rotation.y = 0.15;
        this.group.add(crate);

        const crate2 = crate.clone();
        crate2.position.set(2.8, 0.95, -2.4);
        crate2.rotation.y = -0.1;
        this.group.add(crate2);
      })
      .catch((err) => console.warn('Could not load wooden_crate_01 for packaging:', err));

    AssetLoader.loadGLTF('/models/wooden_display_shelves_01/wooden_display_shelves_01.gltf')
      .then((shelves) => {
        shelves.scale.set(1.1, 1.1, 1.1);
        shelves.position.set(0, 0.35, -3.6);
        shelves.rotation.y = 0;
        this.group.add(shelves);
      })
      .catch((err) => console.warn('Could not load wooden_display_shelves_01 for packaging:', err));

    // Add Colliders
    this.colliders.push({
      min: new THREE.Vector3(27.0, 0, -9.8),
      max: new THREE.Vector3(33.5, 3.2, -6.2)
    });
  }

  private triggerHoneyFill(leverHandle: THREE.Mesh) {
    if (this.isFilling) return;
    this.isFilling = true;

    leverHandle.rotation.x = Math.PI / 1.5;
    if (this.honeyStreamMesh) this.honeyStreamMesh.visible = true;

    this.sound.playHoneyPour();

    let progress = 0;
    const interval = setInterval(() => {
      progress += 0.05;
      if (this.currentJarHoneyMesh) {
        this.currentJarHoneyMesh.scale.y = 1 + progress * 1.5;
      }
      if (progress >= 1.0) {
        clearInterval(interval);
        leverHandle.rotation.x = Math.PI / 4;
        if (this.honeyStreamMesh) this.honeyStreamMesh.visible = false;
        this.isFilling = false;
        this.sound.playInteractChime('cart');
      }
    }, 50);
  }

  public update(delta: number) {}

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
