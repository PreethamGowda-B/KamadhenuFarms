import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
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

    // Position packaging zone next to extraction room
    this.group.position.set(30, 0, -8);

    this.buildPackagingFacility(interaction);
  }

  private buildPackagingFacility(interaction: InteractionSystem) {
    const woodTexture = TextureGenerator.createWoodTexture('oak');
    const steelTexture = TextureGenerator.createStainlessSteelTexture();

    // 1. Concrete / Teak Floor Platform
    const floorGeo = new THREE.BoxGeometry(10, 0.3, 8);
    const floorMat = new THREE.MeshStandardMaterial({
      roughness: 0.7,
      metalness: 0.1,
      color: '#8d7355',
      map: woodTexture
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, 0.15, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    // 2. Open timber shade roof & corner posts
    const postGeo = new THREE.BoxGeometry(0.3, 3.2, 0.3);
    const postMat = new THREE.MeshStandardMaterial({ map: woodTexture, roughness: 0.8 });
    const postPositions = [
      [-4.6, 1.6, -3.6],
      [4.6, 1.6, -3.6],
      [-4.6, 1.6, 3.6],
      [4.6, 1.6, 3.6]
    ];
    postPositions.forEach(([x, y, z]) => {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(x, y, z);
      post.castShadow = true;
      this.group.add(post);
    });

    const roofGeo = new THREE.ConeGeometry(7, 1.8, 4);
    const roofMat = new THREE.MeshStandardMaterial({ color: '#4a2e18', roughness: 0.9 });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, 4.0, 0);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    this.group.add(roof);

    // 3. Settling & Gravity Clarifier Tank (Stainless steel 304 food-grade)
    const tankGroup = new THREE.Group();
    tankGroup.position.set(-2.5, 0, -1.5);

    const tankBaseGeo = new THREE.CylinderGeometry(0.8, 0.8, 1.8, 24);
    const tankMat = new THREE.MeshStandardMaterial({
      map: steelTexture,
      metalness: 0.85,
      roughness: 0.25,
      color: '#e0e6ed'
    });
    const tankMesh = new THREE.Mesh(tankBaseGeo, tankMat);
    tankMesh.position.y = 1.4;
    tankMesh.castShadow = true;
    tankGroup.add(tankMesh);

    // Conical bottom
    const coneBottomGeo = new THREE.ConeGeometry(0.8, 0.5, 24);
    const coneBottom = new THREE.Mesh(coneBottomGeo, tankMat);
    coneBottom.position.y = 0.25;
    coneBottom.rotation.x = Math.PI;
    coneBottom.castShadow = true;
    tankGroup.add(coneBottom);

    // Tripod legs
    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI * 2) / 3;
      const legGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.8, 8);
      const leg = new THREE.Mesh(legGeo, tankMat);
      leg.position.set(Math.cos(angle) * 0.65, 0.4, Math.sin(angle) * 0.65);
      leg.rotation.z = Math.cos(angle) * 0.15;
      leg.rotation.x = Math.sin(angle) * 0.15;
      tankGroup.add(leg);
    }

    // Double Mesh Filter Basket on top
    const filterRimGeo = new THREE.TorusGeometry(0.82, 0.04, 8, 24);
    const filterRimMesh = new THREE.Mesh(filterRimGeo, tankMat);
    filterRimMesh.rotation.x = Math.PI / 2;
    filterRimMesh.position.y = 2.3;
    tankGroup.add(filterRimMesh);

    // Stainless steel lid with handle
    const tankLidGeo = new THREE.CylinderGeometry(0.83, 0.83, 0.08, 24);
    const tankLid = new THREE.Mesh(tankLidGeo, tankMat);
    tankLid.position.y = 2.35;
    tankGroup.add(tankLid);

    const lidHandleGeo = new THREE.TorusGeometry(0.12, 0.025, 8, 16);
    const lidHandle = new THREE.Mesh(lidHandleGeo, tankMat);
    lidHandle.position.set(0, 2.45, 0);
    lidHandle.rotation.x = Math.PI / 2;
    tankGroup.add(lidHandle);

    this.group.add(tankGroup);

    // 4. Packaging Table & Conveyor Track
    const tableGeo = new THREE.BoxGeometry(4.5, 0.85, 1.2);
    const tableMat = new THREE.MeshStandardMaterial({
      color: '#d4a373',
      roughness: 0.6,
      metalness: 0.1,
      map: woodTexture
    });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.position.set(1.0, 0.425, 0);
    table.castShadow = true;
    table.receiveShadow = true;
    this.group.add(table);

    // Table legs
    const tLegGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.85, 8);
    const tLegMat = new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: 0.5 });
    [[-1.0, 0], [3.0, 0], [-1.0, -0.4], [3.0, -0.4]].forEach(([x, z]) => {
      const tLeg = new THREE.Mesh(tLegGeo, tLegMat);
      tLeg.position.set(x, 0.425, z);
      this.group.add(tLeg);
    });

    // Stainless filling nozzle over table
    const nozzlePipeGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.6, 12);
    const nozzlePipe = new THREE.Mesh(nozzlePipeGeo, tankMat);
    nozzlePipe.position.set(-0.2, 1.35, 0);
    this.group.add(nozzlePipe);

    // Flowing honey stream
    const streamGeo = new THREE.CylinderGeometry(0.018, 0.015, 0.22, 8);
    const honeyLiquidMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.1,
      metalness: 0.2,
      transparent: true,
      opacity: 0.88,
      emissive: new THREE.Color('#d97706'),
      emissiveIntensity: 0.2
    });
    this.honeyStreamMesh = new THREE.Mesh(streamGeo, honeyLiquidMat);
    this.honeyStreamMesh.position.set(-0.2, 0.94, 0);
    this.honeyStreamMesh.visible = false;
    this.group.add(this.honeyStreamMesh);

    // 5. Line of Glass Honey Jars with Golden Caps
    const jarGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transmission: 0.88,
      opacity: 1,
      transparent: true,
      roughness: 0.1,
      ior: 1.5,
      thickness: 0.08
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: '#d4af37',
      metalness: 0.9,
      roughness: 0.3
    });
    const labelTex = TextureGenerator.createProductLabelTexture('Pure Raw Honey', 'Pure & Natural');
    const labelMat = new THREE.MeshStandardMaterial({
      map: labelTex,
      roughness: 0.5
    });

    for (let i = 0; i < 5; i++) {
      const jarGroup = new THREE.Group();
      const xOffset = -0.2 + i * 0.45;
      jarGroup.position.set(xOffset, 0.85, 0);

      // Glass body
      const jarGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.22, 16);
      const jarMesh = new THREE.Mesh(jarGeo, jarGlassMat);
      jarMesh.position.y = 0.11;
      jarMesh.castShadow = true;
      jarGroup.add(jarMesh);

      // Liquid honey inside
      const honeyInsideGeo = new THREE.CylinderGeometry(0.09, 0.09, i === 0 ? 0.08 : 0.18, 16);
      const honeyMesh = new THREE.Mesh(honeyInsideGeo, honeyLiquidMat);
      honeyMesh.position.y = i === 0 ? 0.05 : 0.10;
      jarGroup.add(honeyMesh);

      if (i === 0) {
        this.currentJarHoneyMesh = honeyMesh;
      }

      // Golden Cap
      const capGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.04, 16);
      const capMesh = new THREE.Mesh(capGeo, capMat);
      capMesh.position.y = 0.23;
      jarGroup.add(capMesh);

      // Label band
      if (i > 0) {
        const labelGeo = new THREE.CylinderGeometry(0.101, 0.101, 0.10, 16, 1, true);
        const labelMesh = new THREE.Mesh(labelGeo, labelMat);
        labelMesh.position.y = 0.11;
        jarGroup.add(labelMesh);
      }

      this.group.add(jarGroup);
    }

    // 6. Dispensing Lever / Valve Handle
    const leverBaseGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    const leverBase = new THREE.Mesh(leverBaseGeo, tankMat);
    leverBase.position.set(-0.2, 1.45, 0.12);
    this.group.add(leverBase);

    const leverHandleGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.2, 8);
    const leverHandle = new THREE.Mesh(leverHandleGeo, new THREE.MeshStandardMaterial({ color: '#d9534f' }));
    leverHandle.position.set(-0.2, 1.55, 0.18);
    leverHandle.rotation.x = Math.PI / 4;
    this.group.add(leverHandle);

    // Register interactive dispensing nozzle
    interaction.register({
      id: 'packaging-filling-valve',
      name: 'Bottling Dispenser Valve',
      actionPrompt: 'Press [E] to Fill Glass Jar with Pure Honey',
      mesh: leverBase,
      position: new THREE.Vector3(29.8, 1.45, -7.88),
      radius: 3.5,
      type: 'valve',
      onInteract: () => this.triggerHoneyFill(leverHandle)
    });

    // 7. Stacks of Wooden Honey Crates
    const crateGeo = new THREE.BoxGeometry(0.9, 0.5, 0.6);
    const crateMat = new THREE.MeshStandardMaterial({
      map: woodTexture,
      roughness: 0.85,
      color: '#aa8855'
    });

    const crate1 = new THREE.Mesh(crateGeo, crateMat);
    crate1.position.set(2.4, 0.25, -2.0);
    crate1.castShadow = true;
    this.group.add(crate1);

    const crate2 = new THREE.Mesh(crateGeo, crateMat);
    crate2.position.set(2.4, 0.75, -2.0);
    crate2.rotation.y = 0.08;
    crate2.castShadow = true;
    this.group.add(crate2);

    // Add Colliders
    this.colliders.push({
      min: new THREE.Vector3(27.5, 0, -9.5),
      max: new THREE.Vector3(33.0, 3.0, -6.5)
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

  public update(delta: number) {
    // Idle packaging animations
  }
}
