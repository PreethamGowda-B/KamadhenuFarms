import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
import { AssetLoader } from './AssetLoader';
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

    this.group.position.set(0, 0, 24);

    this.buildPavilionAndShowroom(interaction, sound);
  }

  private buildPavilionAndShowroom(interaction: InteractionSystem, sound: SoundEffects) {
    const woodPBR = AssetLoader.loadPBRTextureSet(
      '/textures/brown_planks_08/brown_planks_08_diff_1k.jpg',
      '/textures/brown_planks_08/brown_planks_08_nor_1k.jpg',
      '/textures/brown_planks_08/brown_planks_08_rough_1k.jpg',
      2,
      2
    );
    const honeycombTexture = TextureGenerator.createHoneycombTexture();

    // 1. Octagonal Polished White Marble & Teak Platform
    const platformGeo = new THREE.CylinderGeometry(9.0, 9.6, 0.45, 8);
    const platformMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.28,
      metalness: 0.12
    });
    const platform = new THREE.Mesh(platformGeo, platformMat);
    platform.position.y = 0.225;
    platform.receiveShadow = true;
    this.group.add(platform);

    // Honeycomb patterned gold mosaic central inlay – small decorative accent only
    const inlayGeo = new THREE.CylinderGeometry(2.2, 2.2, 0.01, 6);
    const inlayMat = new THREE.MeshStandardMaterial({
      map: honeycombTexture,
      roughness: 0.42,
      metalness: 0.28,
      emissive: new THREE.Color(0xd97706),
      emissiveIntensity: 0.12
    });
    const inlay = new THREE.Mesh(inlayGeo, inlayMat);
    inlay.position.y = 0.456;
    this.group.add(inlay);

    // 2. Eight Fluted Golden Columns with Carved Capitals
    const columnMat = new THREE.MeshStandardMaterial({
      color: 0x4a2e18,
      roughness: 0.65,
      map: woodPBR.diffuse,
      normalMap: woodPBR.normal,
      roughnessMap: woodPBR.roughness
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      metalness: 0.92,
      roughness: 0.22
    });

    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI * 2) / 8;
      const x = Math.cos(angle) * 7.8;
      const z = Math.sin(angle) * 7.8;

      const colGeo = new THREE.CylinderGeometry(0.28, 0.32, 4.4, 16);
      const col = new THREE.Mesh(colGeo, columnMat);
      col.position.set(x, 2.4, z);
      col.castShadow = true;
      this.group.add(col);

      // Gold capital ring
      const ringGeo = new THREE.TorusGeometry(0.35, 0.05, 8, 20);
      const ringMesh = new THREE.Mesh(ringGeo, goldMat);
      ringMesh.position.set(x, 4.4, z);
      ringMesh.rotation.x = Math.PI / 2;
      this.group.add(ringMesh);
    }

    // 3. Pavilion Canopy Roof with Brass Spire
    const roofGeo = new THREE.ConeGeometry(10.2, 3.2, 8);
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0x3d271d,
      roughness: 0.78
    });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 5.8;
    roof.castShadow = true;
    this.group.add(roof);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.4, 8), goldMat);
    spire.position.y = 7.8;
    this.group.add(spire);

    // Central Chandelier Spotlight
    const chandelier = new THREE.PointLight(0xfff1cf, 2.8, 16, 1.1);
    chandelier.position.set(0, 4.2, 0);
    this.group.add(chandelier);

    // Load 3D Traditional Brass Diya Lanterns (Poly Haven CC0)
    AssetLoader.loadGLTF('/models/brass_diya_lantern/brass_diya_lantern.gltf')
      .then((lantern) => {
        lantern.scale.set(0.7, 0.7, 0.7);

        // Hang 4 lanterns under the pavilion roof
        const lanternAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
        lanternAngles.forEach((a) => {
          const lMesh = lantern.clone();
          const lx = Math.cos(a) * 5.2;
          const lz = Math.sin(a) * 5.2;
          lMesh.position.set(lx, 3.4, lz);
          this.group.add(lMesh);

          // Warm amber diya glow light
          const diyaLight = new THREE.PointLight(0xffaa22, 1.2, 5.0, 1.2);
          diyaLight.position.set(lx, 3.2, lz);
          this.group.add(diyaLight);
        });
      })
      .catch((err) => console.warn('Could not load brass_diya_lantern for showroom:', err));

    // Load 3D Wooden Display Shelves (Poly Haven CC0) along pavilion sides
    AssetLoader.loadGLTF('/models/wooden_display_shelves_01/wooden_display_shelves_01.gltf')
      .then((shelves) => {
        shelves.scale.set(1.2, 1.2, 1.2);
        shelves.position.set(-6.2, 0.45, 0);
        shelves.rotation.y = Math.PI / 2;
        this.group.add(shelves);

        const shelves2 = shelves.clone();
        shelves2.position.set(6.2, 0.45, 0);
        shelves2.rotation.y = -Math.PI / 2;
        this.group.add(shelves2);
      })
      .catch((err) => console.warn('Could not load wooden_display_shelves_01 for showroom:', err));

    // Texture Loader for real photographic product assets
    const texLoader = new THREE.TextureLoader();

    // 4. Products Display Setup (Authoritative Database Alignment)
    const productsInfo: {
      id: 'p1' | 'p2' | 'p3' | 'p4';
      title: string;
      price: string;
      assetUrl: string;
      angle: number;
      dist: number;
      builder: (tex: THREE.Texture | null) => THREE.Group;
    }[] = [
      {
        id: 'p1',
        title: 'Pure Raw Honey',
        price: 'From ₹250 (1kg: ₹749)',
        assetUrl: '/assets/opt/raw_honey.webp',
        angle: Math.PI * 0.75,
        dist: 3.6,
        builder: (tex) => this.buildP1Model(goldMat, tex)
      },
      {
        id: 'p2',
        title: 'Dry Fruits Honey',
        price: 'From ₹399 (1kg: ₹999)',
        assetUrl: '/assets/opt/dry_fruits_honey_details.webp',
        angle: Math.PI * 0.55,
        dist: 3.5,
        builder: (tex) => this.buildP2Model(goldMat, tex)
      },
      {
        id: 'p3',
        title: 'Bee-Crafted Honey Comb Jar',
        price: '₹599',
        assetUrl: '/assets/opt/chatgpt_image_jun_13_2026_07_29_45_pm.webp',
        angle: Math.PI * 0.45,
        dist: 3.5,
        builder: (tex) => this.buildP3Model(goldMat, tex)
      },
      {
        id: 'p4',
        title: 'Honey Cake (Raw Comb)',
        price: '₹899',
        assetUrl: '/assets/opt/chatgpt_image_jun_13_2026_07_39_22_pm.webp',
        angle: Math.PI * 0.25,
        dist: 3.6,
        builder: (tex) => this.buildP4Model(woodPBR.diffuse, tex)
      }
    ];

    productsInfo.forEach((item) => {
      const px = Math.cos(item.angle) * item.dist;
      const pz = Math.sin(item.angle) * item.dist;

      // Pedestal Base (Warm Honey-Gold Teak with Polished Brass Plinth)
      const pedGeo = new THREE.CylinderGeometry(0.60, 0.72, 1.15, 24);
      const pedMat = new THREE.MeshStandardMaterial({
        color: 0x8b6914,  // Warm golden teak – clearly visible
        roughness: 0.65,
        metalness: 0.0
      });
      const pedestal = new THREE.Mesh(pedGeo, pedMat);
      pedestal.position.set(px, 0.8, pz);
      pedestal.castShadow = true;
      pedestal.receiveShadow = true;
      this.group.add(pedestal);

      // Gold Trim Ring
      const trimGeo = new THREE.TorusGeometry(0.62, 0.035, 10, 24);
      const trim = new THREE.Mesh(trimGeo, goldMat);
      trim.position.set(px, 1.38, pz);
      trim.rotation.x = Math.PI / 2;
      this.group.add(trim);

      // Pulsating Gold Aura Ring
      const glowRingGeo = new THREE.RingGeometry(0.40, 0.58, 24);
      const glowMat = new THREE.MeshBasicMaterial({
        color: 0xffaa00,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65
      });
      const glowRing = new THREE.Mesh(glowRingGeo, glowMat);
      glowRing.position.set(px, 1.39, pz);
      glowRing.rotation.x = -Math.PI / 2;
      this.group.add(glowRing);

      // Dedicated Spotlight for product pedestal
      const spotLight = new THREE.PointLight(0xffb703, 2.4, 4.2, 1.2);
      spotLight.position.set(px, 2.6, pz);
      this.group.add(spotLight);

      // Load Real Photographic Asset Texture
      let realTexture: THREE.Texture | null = null;
      try {
        realTexture = texLoader.load(item.assetUrl);
      } catch (e) {
        // Fallback to procedural texture
      }

      // 3D Product model
      const productMesh = item.builder(realTexture);
      productMesh.position.set(px, 1.48, pz);
      this.group.add(productMesh);
      this.productMeshes.push(productMesh);

      this.pedestals.push({
        mesh: pedestal,
        ring: glowRing,
        light: spotLight,
        rotSpeed: 0.75
      });

      // Register interaction for product inspection and purchase
      interaction.register({
        id: `product-${item.id}`,
        name: item.title,
        actionPrompt: `Press [E] to Inspect & Buy ${item.title} (${item.price})`,
        mesh: pedestal,
        position: new THREE.Vector3(px, 1.45, 24 + pz),
        radius: 3.2,
        type: 'product',
        productId: item.id,
        onInteract: () => {
          sound.playInteractChime('cart');
          this.onSelectProductCallback(item.id);
        }
      });
    });

    // 1. Colliders for the 4 luxury product pedestals inside showroom
    productsInfo.forEach((item) => {
      const px = Math.cos(item.angle) * item.dist;
      const pz = 24 + Math.sin(item.angle) * item.dist;
      this.colliders.push({
        min: new THREE.Vector3(px - 0.75, 0, pz - 0.75),
        max: new THREE.Vector3(px + 0.75, 1.6, pz + 0.75)
      });
    });

    // 2. Colliders for the 8 perimeter columns (leaving front entry at z ~ 16.2 open)
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI * 2) / 8;
      const cx = Math.cos(angle) * 7.8;
      const cz = 24 + Math.sin(angle) * 7.8;

      // Keep front entrance opening clear for walking in (front is near cz = 16.2, cx = 0)
      if (Math.abs(cx) < 2.5 && cz < 18.5) continue;

      this.colliders.push({
        min: new THREE.Vector3(cx - 0.45, 0, cz - 0.45),
        max: new THREE.Vector3(cx + 0.45, 4.5, cz + 0.45)
      });
    }
  }

  // Model 1: Pure Raw Honey Hexagonal Glass Jar
  private buildP1Model(goldMat: THREE.Material, realTex: THREE.Texture | null): THREE.Group {
    const group = new THREE.Group();

    // High Transmission Physical Glass Material
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transmission: 0.95,
      roughness: 0.04,
      ior: 1.54,
      thickness: 0.14,
      transparent: true
    });

    // Refractive Raw Honey Liquid
    const honeyMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.12,
      metalness: 0.18,
      emissive: new THREE.Color(0xd97706),
      emissiveIntensity: 0.28,
      transparent: true,
      opacity: 0.94
    });

    // Hexagonal outer glass jar
    const jarGeo = new THREE.CylinderGeometry(0.20, 0.20, 0.42, 6);
    const jar = new THREE.Mesh(jarGeo, glassMat);
    jar.position.y = 0.21;
    jar.castShadow = true;
    group.add(jar);

    // Honey liquid body
    const honeyGeo = new THREE.CylinderGeometry(0.185, 0.185, 0.36, 6);
    const honey = new THREE.Mesh(honeyGeo, honeyMat);
    honey.position.y = 0.19;
    group.add(honey);

    // Embossed gold metallic cap
    const capGeo = new THREE.CylinderGeometry(0.205, 0.205, 0.065, 6);
    const cap = new THREE.Mesh(capGeo, goldMat);
    cap.position.y = 0.44;
    group.add(cap);

    // High-resolution product label
    const labelTex = realTex || TextureGenerator.createProductLabelTexture('Pure Raw Honey', 'Pure & Natural');
    const labelGeo = new THREE.CylinderGeometry(0.202, 0.202, 0.20, 6, 1, true);
    const labelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.35 });
    const label = new THREE.Mesh(labelGeo, labelMat);
    label.position.y = 0.21;
    group.add(label);

    return group;
  }

  // Model 2: Dry Fruits Honey with Visible Whole Nuts
  private buildP2Model(goldMat: THREE.Material, realTex: THREE.Texture | null): THREE.Group {
    const group = new THREE.Group();

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transmission: 0.94,
      roughness: 0.05,
      ior: 1.54,
      transparent: true
    });

    const honeyMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.14,
      metalness: 0.18,
      emissive: new THREE.Color(0xb45309),
      emissiveIntensity: 0.24,
      transparent: true,
      opacity: 0.90
    });

    const jarGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.40, 20);
    const jar = new THREE.Mesh(jarGeo, glassMat);
    jar.position.y = 0.20;
    jar.castShadow = true;
    group.add(jar);

    const honeyGeo = new THREE.CylinderGeometry(0.205, 0.205, 0.34, 20);
    const honey = new THREE.Mesh(honeyGeo, honeyMat);
    honey.position.y = 0.18;
    group.add(honey);

    // Whole California Almonds, Cashews & Pistachios inside
    const nutMat1 = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.75 }); // Almond
    const nutMat2 = new THREE.MeshStandardMaterial({ color: 0xeed9b3, roughness: 0.65 }); // Cashew
    const nutMat3 = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.65 }); // Pistachio

    for (let i = 0; i < 9; i++) {
      const nutGeo = new THREE.SphereGeometry(0.04, 8, 8);
      nutGeo.scale(1.4, 0.7, 0.9);
      const mat = i % 3 === 0 ? nutMat1 : i % 3 === 1 ? nutMat2 : nutMat3;
      const nut = new THREE.Mesh(nutGeo, mat);
      const ang = (i * Math.PI * 2) / 9;
      nut.position.set(Math.cos(ang) * 0.11, 0.08 + (i % 5) * 0.05, Math.sin(ang) * 0.11);
      nut.rotation.set(Math.random(), Math.random(), Math.random());
      group.add(nut);
    }

    const capGeo = new THREE.CylinderGeometry(0.225, 0.225, 0.065, 20);
    const cap = new THREE.Mesh(capGeo, goldMat);
    cap.position.y = 0.42;
    group.add(cap);

    const labelTex = realTex || TextureGenerator.createProductLabelTexture('Dry Fruits Honey', 'Almonds & Cashews');
    const labelGeo = new THREE.CylinderGeometry(0.222, 0.222, 0.18, 20, 1, true);
    const labelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.35 });
    const label = new THREE.Mesh(labelGeo, labelMat);
    label.position.y = 0.20;
    group.add(label);

    return group;
  }

  // Model 3: Bee-Crafted Honeycomb Jar with Living Comb Slab
  private buildP3Model(goldMat: THREE.Material, realTex: THREE.Texture | null): THREE.Group {
    const group = new THREE.Group();

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transmission: 0.95,
      roughness: 0.04,
      ior: 1.54,
      transparent: true
    });

    const honeyMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.12,
      metalness: 0.18,
      emissive: new THREE.Color(0xd97706),
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.88
    });

    const jarGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.44, 24);
    const jar = new THREE.Mesh(jarGeo, glassMat);
    jar.position.y = 0.22;
    jar.castShadow = true;
    group.add(jar);

    const honeyGeo = new THREE.CylinderGeometry(0.225, 0.225, 0.38, 24);
    const honey = new THREE.Mesh(honeyGeo, honeyMat);
    honey.position.y = 0.20;
    group.add(honey);

    // Natural Honeycomb Comb Slab inside jar
    const combGeo = new THREE.BoxGeometry(0.14, 0.26, 0.07);
    const combMat = new THREE.MeshStandardMaterial({
      map: TextureGenerator.createHoneycombTexture(),
      roughness: 0.38,
      color: 0xffc107
    });
    const comb = new THREE.Mesh(combGeo, combMat);
    comb.position.set(0, 0.22, 0);
    comb.rotation.y = 0.35;
    group.add(comb);

    const capGeo = new THREE.CylinderGeometry(0.245, 0.245, 0.065, 24);
    const cap = new THREE.Mesh(capGeo, goldMat);
    cap.position.y = 0.46;
    group.add(cap);

    const labelTex = realTex || TextureGenerator.createProductLabelTexture('Honeycomb in Jar', 'Bee-Crafted');
    const labelGeo = new THREE.CylinderGeometry(0.242, 0.242, 0.16, 24, 1, true);
    const labelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.35 });
    const label = new THREE.Mesh(labelGeo, labelMat);
    label.position.y = 0.22;
    group.add(label);

    return group;
  }

  // Model 4: Honey Cake (Virgin Honeycomb Block on Carved Platter)
  private buildP4Model(woodTex: THREE.Texture, realTex: THREE.Texture | null): THREE.Group {
    const group = new THREE.Group();

    // Dark Oiled Teak Platter
    const boardGeo = new THREE.CylinderGeometry(0.36, 0.38, 0.045, 24);
    const boardMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.65, color: 0x78350f });
    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.y = 0.022;
    board.castShadow = true;
    group.add(board);

    // Honeycomb Cake Block
    const cakeGeo = new THREE.BoxGeometry(0.38, 0.18, 0.24);
    const combMat = new THREE.MeshStandardMaterial({
      map: realTex || TextureGenerator.createHoneycombTexture(),
      roughness: 0.32,
      metalness: 0.12,
      color: 0xfbbf24
    });
    const cake = new THREE.Mesh(cakeGeo, combMat);
    cake.position.set(0, 0.13, 0);
    cake.rotation.y = 0.14;
    cake.castShadow = true;
    group.add(cake);

    // Viscous Honey Drizzles on platter
    const dripGeo = new THREE.SphereGeometry(0.028, 8, 8);
    dripGeo.scale(1, 1.8, 1);
    const dripMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.08,
      transparent: true,
      opacity: 0.92,
      emissive: new THREE.Color(0xd97706),
      emissiveIntensity: 0.35
    });

    [
      [0.19, 0.05, 0.09],
      [-0.19, 0.06, -0.06],
      [0.09, 0.04, 0.13]
    ].forEach(([x, y, z]) => {
      const drip = new THREE.Mesh(dripGeo, dripMat);
      drip.position.set(x, y, z);
      group.add(drip);
    });

    return group;
  }

  public update(delta: number) {
    const time = performance.now() * 0.001;
    this.productMeshes.forEach((mesh) => {
      mesh.rotation.y += delta * 0.45;
    });

    this.pedestals.forEach((ped, idx) => {
      const pulse = Math.sin(time * 2.2 + idx) * 0.22 + 0.65;
      (ped.ring.material as THREE.MeshBasicMaterial).opacity = pulse;
    });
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
