import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
import { InteractionSystem } from './InteractionSystem';
import { SoundEffects } from './SoundEffects';
import { WorldCollider } from './CharacterController';

export class ProductShowroomZone {
  public group: THREE.Group;
  public colliders: WorldCollider[] = [];
  private pedestals: { mesh: THREE.Mesh; ring: THREE.Mesh; light: THREE.PointLight; rotSpeed: number }[] = [];
  private productMeshes: THREE.Group[] = [];
  private onSelectProductCallback: (productId: 'p1' | 'p2' | 'p3' | 'p4') => void;

  constructor(
    interaction: InteractionSystem,
    sound: SoundEffects,
    onSelectProduct: (productId: 'p1' | 'p2' | 'p3' | 'p4') => void
  ) {
    this.group = new THREE.Group();
    this.onSelectProductCallback = onSelectProduct;

    // Position Showroom in the central garden
    this.group.position.set(0, 0, 24);

    this.buildPavilionAndShowroom(interaction, sound);
  }

  private buildPavilionAndShowroom(interaction: InteractionSystem, sound: SoundEffects) {
    const woodTexture = TextureGenerator.createWoodTexture('pine');
    const honeycombTexture = TextureGenerator.createHoneycombTexture();

    // 1. Octagonal Polished Platform
    const platformGeo = new THREE.CylinderGeometry(8.5, 9.0, 0.4, 8);
    const platformMat = new THREE.MeshStandardMaterial({
      color: '#f4f1ea',
      roughness: 0.35,
      metalness: 0.1
    });
    const platform = new THREE.Mesh(platformGeo, platformMat);
    platform.position.y = 0.2;
    platform.receiveShadow = true;
    this.group.add(platform);

    // Honeycomb pattern central inlay
    const inlayGeo = new THREE.CylinderGeometry(5.0, 5.0, 0.42, 6);
    const inlayMat = new THREE.MeshStandardMaterial({
      map: honeycombTexture,
      roughness: 0.5,
      metalness: 0.2,
      color: '#deb887'
    });
    const inlay = new THREE.Mesh(inlayGeo, inlayMat);
    inlay.position.y = 0.21;
    this.group.add(inlay);

    // 2. Pillars around the perimeter
    const pillarMat = new THREE.MeshStandardMaterial({
      color: '#5a3e2b',
      roughness: 0.6,
      map: woodTexture
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#d4af37',
      metalness: 0.9,
      roughness: 0.25
    });

    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI * 2) / 8;
      const x = Math.cos(angle) * 7.5;
      const z = Math.sin(angle) * 7.5;

      const colGeo = new THREE.CylinderGeometry(0.25, 0.28, 4.0, 16);
      const col = new THREE.Mesh(colGeo, pillarMat);
      col.position.set(x, 2.2, z);
      col.castShadow = true;
      this.group.add(col);

      // Gold capital ring
      const ringGeo = new THREE.TorusGeometry(0.3, 0.04, 8, 16);
      const ringMesh = new THREE.Mesh(ringGeo, goldMat);
      ringMesh.position.set(x, 4.0, z);
      ringMesh.rotation.x = Math.PI / 2;
      this.group.add(ringMesh);
    }

    // 3. Pavilion Canopy Roof
    const roofGeo = new THREE.ConeGeometry(9.5, 2.8, 8);
    const roofMat = new THREE.MeshStandardMaterial({
      color: '#3d271d',
      roughness: 0.8
    });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 5.2;
    roof.castShadow = true;
    this.group.add(roof);

    // 4. Products Display Setup
    const productsInfo: {
      id: 'p1' | 'p2' | 'p3' | 'p4';
      title: string;
      price: string;
      angle: number;
      dist: number;
      builder: () => THREE.Group;
    }[] = [
      {
        id: 'p1',
        title: 'Pure Raw Honey',
        price: 'From ₹449',
        angle: Math.PI * 0.75,
        dist: 3.5,
        builder: () => this.buildP1Model(goldMat)
      },
      {
        id: 'p2',
        title: 'Dry Fruits Honey',
        price: 'From ₹549',
        angle: Math.PI * 0.55,
        dist: 3.4,
        builder: () => this.buildP2Model(goldMat)
      },
      {
        id: 'p3',
        title: 'Bee-Crafted Honey Comb Jar',
        price: 'From ₹799',
        angle: Math.PI * 0.45,
        dist: 3.4,
        builder: () => this.buildP3Model(goldMat)
      },
      {
        id: 'p4',
        title: 'Honey Cake (Raw Comb)',
        price: 'From ₹699',
        angle: Math.PI * 0.25,
        dist: 3.5,
        builder: () => this.buildP4Model(woodTexture)
      }
    ];

    productsInfo.forEach((item) => {
      const px = Math.cos(item.angle) * item.dist;
      const pz = Math.sin(item.angle) * item.dist;

      // Pedestal Base
      const pedGeo = new THREE.CylinderGeometry(0.55, 0.65, 1.05, 24);
      const pedMat = new THREE.MeshStandardMaterial({
        color: '#1f1915',
        roughness: 0.4,
        metalness: 0.2
      });
      const pedestal = new THREE.Mesh(pedGeo, pedMat);
      pedestal.position.set(px, 0.725, pz);
      pedestal.castShadow = true;
      pedestal.receiveShadow = true;
      this.group.add(pedestal);

      // Gold Trim Ring
      const trimGeo = new THREE.TorusGeometry(0.57, 0.03, 8, 24);
      const trim = new THREE.Mesh(trimGeo, goldMat);
      trim.position.set(px, 1.25, pz);
      trim.rotation.x = Math.PI / 2;
      this.group.add(trim);

      // Glowing Aura Ring
      const glowRingGeo = new THREE.RingGeometry(0.35, 0.52, 24);
      const glowMat = new THREE.MeshBasicMaterial({
        color: '#ffaa00',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.6
      });
      const glowRing = new THREE.Mesh(glowRingGeo, glowMat);
      glowRing.position.set(px, 1.26, pz);
      glowRing.rotation.x = -Math.PI / 2;
      this.group.add(glowRing);

      // Point spotlight
      const spotLight = new THREE.PointLight(0xffb703, 2.0, 3.5, 1.5);
      spotLight.position.set(px, 2.4, pz);
      this.group.add(spotLight);

      // 3D Product model
      const productMesh = item.builder();
      productMesh.position.set(px, 1.35, pz);
      this.group.add(productMesh);
      this.productMeshes.push(productMesh);

      this.pedestals.push({
        mesh: pedestal,
        ring: glowRing,
        light: spotLight,
        rotSpeed: 0.8
      });

      // Register interaction for product inspection and purchase
      interaction.register({
        id: `product-${item.id}`,
        name: item.title,
        actionPrompt: `Press [E] to Inspect & Buy ${item.title} (${item.price})`,
        mesh: pedestal,
        position: new THREE.Vector3(px, 1.35, 24 + pz),
        radius: 3.2,
        type: 'product',
        productId: item.id,
        onInteract: () => {
          sound.playInteractChime('cart');
          this.onSelectProductCallback(item.id);
        }
      });
    });

    // Showroom pavilion collider
    this.colliders.push({
      min: new THREE.Vector3(-8.0, 0, 16.0),
      max: new THREE.Vector3(8.0, 4.0, 32.0)
    });
  }

  // Model 1: Pure Raw Honey Hexagonal Glass Jar
  private buildP1Model(goldMat: THREE.Material): THREE.Group {
    const group = new THREE.Group();
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transmission: 0.9,
      roughness: 0.08,
      ior: 1.5,
      transparent: true
    });
    const honeyMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.15,
      metalness: 0.2,
      emissive: new THREE.Color('#d97706'),
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.92
    });

    // Hexagonal outer glass
    const jarGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.38, 6);
    const jar = new THREE.Mesh(jarGeo, glassMat);
    jar.position.y = 0.19;
    jar.castShadow = true;
    group.add(jar);

    // Honey liquid body
    const honeyGeo = new THREE.CylinderGeometry(0.165, 0.165, 0.32, 6);
    const honey = new THREE.Mesh(honeyGeo, honeyMat);
    honey.position.y = 0.17;
    group.add(honey);

    // Golden metallic cap
    const capGeo = new THREE.CylinderGeometry(0.185, 0.185, 0.06, 6);
    const cap = new THREE.Mesh(capGeo, goldMat);
    cap.position.y = 0.40;
    group.add(cap);

    // Label
    const labelTex = TextureGenerator.createProductLabelTexture('Pure Raw Honey', 'Pure & Natural');
    const labelGeo = new THREE.CylinderGeometry(0.182, 0.182, 0.18, 6, 1, true);
    const labelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.4 });
    const label = new THREE.Mesh(labelGeo, labelMat);
    label.position.y = 0.19;
    group.add(label);

    return group;
  }

  // Model 2: Dry Fruits Honey with visible nuts inside amber honey
  private buildP2Model(goldMat: THREE.Material): THREE.Group {
    const group = new THREE.Group();
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transmission: 0.88,
      roughness: 0.1,
      transparent: true
    });
    const honeyMat = new THREE.MeshStandardMaterial({
      color: '#ca8a04',
      roughness: 0.2,
      metalness: 0.2,
      emissive: new THREE.Color('#b45309'),
      emissiveIntensity: 0.2,
      transparent: true,
      opacity: 0.88
    });

    const jarGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.36, 18);
    const jar = new THREE.Mesh(jarGeo, glassMat);
    jar.position.y = 0.18;
    jar.castShadow = true;
    group.add(jar);

    const honeyGeo = new THREE.CylinderGeometry(0.185, 0.185, 0.30, 18);
    const honey = new THREE.Mesh(honeyGeo, honeyMat);
    honey.position.y = 0.16;
    group.add(honey);

    // Embedded floating dry fruits (almonds, cashews, pistachios)
    const nutMat1 = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.8 });
    const nutMat2 = new THREE.MeshStandardMaterial({ color: '#eed9b3', roughness: 0.7 });
    const nutMat3 = new THREE.MeshStandardMaterial({ color: '#7a9a4b', roughness: 0.7 });

    for (let i = 0; i < 7; i++) {
      const nutGeo = new THREE.SphereGeometry(0.035, 8, 8);
      nutGeo.scale(1.4, 0.7, 0.9);
      const mat = i % 3 === 0 ? nutMat1 : i % 3 === 1 ? nutMat2 : nutMat3;
      const nut = new THREE.Mesh(nutGeo, mat);
      const ang = (i * Math.PI * 2) / 7;
      nut.position.set(Math.cos(ang) * 0.1, 0.08 + (i % 4) * 0.06, Math.sin(ang) * 0.1);
      nut.rotation.set(Math.random(), Math.random(), Math.random());
      group.add(nut);
    }

    const capGeo = new THREE.CylinderGeometry(0.205, 0.205, 0.06, 18);
    const cap = new THREE.Mesh(capGeo, goldMat);
    cap.position.y = 0.38;
    group.add(cap);

    const labelTex = TextureGenerator.createProductLabelTexture('Dry Fruits Honey', 'Almonds & Cashews');
    const labelGeo = new THREE.CylinderGeometry(0.202, 0.202, 0.16, 18, 1, true);
    const labelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.4 });
    const label = new THREE.Mesh(labelGeo, labelMat);
    label.position.y = 0.18;
    group.add(label);

    return group;
  }

  // Model 3: Bee-Crafted Honeycomb Jar with natural comb slab inside
  private buildP3Model(goldMat: THREE.Material): THREE.Group {
    const group = new THREE.Group();
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transmission: 0.92,
      roughness: 0.08,
      transparent: true
    });
    const honeyMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.15,
      metalness: 0.2,
      emissive: new THREE.Color('#d97706'),
      emissiveIntensity: 0.2,
      transparent: true,
      opacity: 0.85
    });

    const jarGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.4, 20);
    const jar = new THREE.Mesh(jarGeo, glassMat);
    jar.position.y = 0.2;
    jar.castShadow = true;
    group.add(jar);

    const honeyGeo = new THREE.CylinderGeometry(0.205, 0.205, 0.34, 20);
    const honey = new THREE.Mesh(honeyGeo, honeyMat);
    honey.position.y = 0.18;
    group.add(honey);

    // Natural Honeycomb Comb Slab inside
    const combGeo = new THREE.BoxGeometry(0.12, 0.24, 0.06);
    const combMat = new THREE.MeshStandardMaterial({
      map: TextureGenerator.createHoneycombTexture(),
      roughness: 0.4,
      color: '#ffc107'
    });
    const comb = new THREE.Mesh(combGeo, combMat);
    comb.position.set(0, 0.2, 0);
    comb.rotation.y = 0.4;
    group.add(comb);

    const capGeo = new THREE.CylinderGeometry(0.225, 0.225, 0.06, 20);
    const cap = new THREE.Mesh(capGeo, goldMat);
    cap.position.y = 0.42;
    group.add(cap);

    const labelTex = TextureGenerator.createProductLabelTexture('Honeycomb in Jar', 'Bee-Crafted');
    const labelGeo = new THREE.CylinderGeometry(0.222, 0.222, 0.14, 20, 1, true);
    const labelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.4 });
    const label = new THREE.Mesh(labelGeo, labelMat);
    label.position.y = 0.2;
    group.add(label);

    return group;
  }

  // Model 4: Honey Cake (Virgin Honeycomb Block on Rustic Wood Platter)
  private buildP4Model(woodTex: THREE.Texture): THREE.Group {
    const group = new THREE.Group();

    // Wooden Serving Board
    const boardGeo = new THREE.CylinderGeometry(0.32, 0.34, 0.04, 24);
    const boardMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.7, color: '#9c6644' });
    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.y = 0.02;
    board.castShadow = true;
    group.add(board);

    // Honeycomb Cake Block
    const cakeGeo = new THREE.BoxGeometry(0.34, 0.16, 0.22);
    const combMat = new THREE.MeshStandardMaterial({
      map: TextureGenerator.createHoneycombTexture(),
      roughness: 0.35,
      metalness: 0.1,
      color: '#fbbf24'
    });
    const cake = new THREE.Mesh(cakeGeo, combMat);
    cake.position.set(0, 0.12, 0);
    cake.rotation.y = 0.12;
    cake.castShadow = true;
    group.add(cake);

    return group;
  }

  public update(delta: number) {
    const time = performance.now() * 0.001;
    this.productMeshes.forEach((mesh) => {
      mesh.rotation.y += delta * 0.45;
    });

    this.pedestals.forEach((ped, idx) => {
      const pulse = Math.sin(time * 2.0 + idx) * 0.2 + 0.6;
      (ped.ring.material as THREE.MeshBasicMaterial).opacity = pulse;
    });
  }
}
