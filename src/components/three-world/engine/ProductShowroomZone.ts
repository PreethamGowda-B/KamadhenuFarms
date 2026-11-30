import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
import { AssetLoader } from './AssetLoader';
import { InteractionSystem } from './InteractionSystem';
import { SoundEffects } from './SoundEffects';
import { WorldCollider } from './CharacterController';

export class ProductShowroomZone {
  public group: THREE.Group;
  public colliders: WorldCollider[] = [];
  private pedestals: { ring: THREE.Mesh; spot: THREE.PointLight }[] = [];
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

  private createGlassJarLathe(radius: number = 0.22, height: number = 0.48): THREE.LatheGeometry {
    const r = radius;
    const h = height;
    const pts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(r * 0.92, 0),
      new THREE.Vector2(r, h * 0.06),
      new THREE.Vector2(r, h * 0.68),
      new THREE.Vector2(r * 0.92, h * 0.8),
      new THREE.Vector2(r * 0.72, h * 0.88),
      new THREE.Vector2(r * 0.72, h * 0.96)
    ];
    return new THREE.LatheGeometry(pts, 28);
  }

  private buildPavilionAndShowroom(interaction: InteractionSystem, sound: SoundEffects): void {
    const woodPBR = AssetLoader.loadPBRTextureSet(
      '/textures/oak_wood_planks/oak_wood_planks_diff_1k.jpg',
      '/textures/oak_wood_planks/oak_wood_planks_nor_1k.jpg',
      '/textures/oak_wood_planks/oak_wood_planks_rough_1k.jpg',
      2,
      2,
      '/textures/oak_wood_planks/oak_wood_planks_ao_1k.jpg'
    );
    const marblePBR = AssetLoader.loadPBRTextureSet(
      '/textures/marble_01/marble_01_diff_1k.jpg',
      '/textures/marble_01/marble_01_nor_1k.jpg',
      '/textures/marble_01/marble_01_rough_1k.jpg',
      4,
      4
    );
    const plasterPBR = AssetLoader.loadPBRTextureSet(
      '/textures/plastered_wall_02/plastered_wall_02_diff_1k.jpg',
      '/textures/plastered_wall_02/plastered_wall_02_nor_1k.jpg',
      '/textures/plastered_wall_02/plastered_wall_02_rough_1k.jpg',
      3,
      2
    );
    const roofTilePBR = AssetLoader.loadPBRTextureSet(
      '/textures/clay_roof_tiles_02/clay_roof_tiles_02_diff_1k.jpg',
      '/textures/clay_roof_tiles_02/clay_roof_tiles_02_nor_1k.jpg',
      '/textures/clay_roof_tiles_02/clay_roof_tiles_02_rough_1k.jpg',
      6,
      3
    );
    const honeycombTexture = TextureGenerator.createHoneycombTexture();

    const warmWoodMat = new THREE.MeshStandardMaterial({
      map: woodPBR.diffuse,
      normalMap: woodPBR.normal,
      roughnessMap: woodPBR.roughness,
      roughness: 0.56,
      metalness: 0.04,
      color: 0x9b6637
    });

    const darkWalnutMat = new THREE.MeshStandardMaterial({
      map: woodPBR.diffuse,
      normalMap: woodPBR.normal,
      roughnessMap: woodPBR.roughness,
      roughness: 0.62,
      color: 0x4b2a14
    });

    const plasterWallMat = new THREE.MeshStandardMaterial({
      map: plasterPBR.diffuse,
      normalMap: plasterPBR.normal,
      roughnessMap: plasterPBR.roughness,
      color: 0xe6dac4,
      roughness: 0.72
    });

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd9a441,
      metalness: 0.9,
      roughness: 0.22,
      envMapIntensity: 1.35
    });

    // 1. Warm Travertine Marble PBR Floor (rich veined stone, no blowout)
    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(9.4, 9.8, 0.36, 16),
      new THREE.MeshStandardMaterial({
        map: marblePBR.diffuse,
        normalMap: marblePBR.normal,
        roughnessMap: marblePBR.roughness,
        color: 0xd4c6b0,
        roughness: 0.42,
        metalness: 0.04
      })
    );
    platform.position.y = 0.18;
    platform.receiveShadow = true;
    this.group.add(platform);

    const floorBrassRing = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.32, 48), goldMat);
    floorBrassRing.rotation.x = -Math.PI / 2;
    floorBrassRing.position.y = 0.365;
    this.group.add(floorBrassRing);

    // 2. Enclosed Boutique Showroom Timber Columns, Side Walls & Chandelier
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI * 2) / 8;
      const x = Math.cos(angle) * 8.2;
      const z = Math.sin(angle) * 8.2;
      if (z < -6.2 && Math.abs(x) < 4.5) continue;

      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.6, 16), darkWalnutMat);
      col.position.set(x, 2.5, z);
      col.castShadow = true;
      this.group.add(col);

      const capRing = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 8, 20), goldMat);
      capRing.position.set(x, 4.65, z);
      capRing.rotation.x = Math.PI / 2;
      this.group.add(capRing);
    }

    // Left & Right warm ivory plaster + timber dado showroom walls with daylight windows
    const sideGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff8e7,
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.32
    });
    [-1, 1].forEach((side) => {
      const sideWall = new THREE.Group();
      sideWall.position.set(side * 7.8, 0.36, 0.5);
      sideWall.rotation.y = Math.PI / 2;

      const dado = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.15, 0.28), darkWalnutMat);
      dado.position.y = 0.575;
      sideWall.add(dado);

      const upperWall = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.5, 0.28), plasterWallMat);
      upperWall.position.y = 4.05;
      sideWall.add(upperWall);

      const windowPane = new THREE.Mesh(new THREE.BoxGeometry(10.2, 2.65, 0.06), sideGlassMat);
      windowPane.position.y = 2.48;
      sideWall.add(windowPane);

      for (let mx = -4; mx <= 4; mx += 2) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.7, 0.16), darkWalnutMat);
        mullion.position.set(mx, 2.48, 0);
        sideWall.add(mullion);
      }

      this.group.add(sideWall);
    });

    // Terracotta PBR Pavilion Roof
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(10.6, 3.0, 8),
      new THREE.MeshStandardMaterial({
        map: roofTilePBR.diffuse,
        normalMap: roofTilePBR.normal,
        roughnessMap: roofTilePBR.roughness,
        color: 0x8b3a1e,
        roughness: 0.78
      })
    );
    roof.position.y = 6.1;
    roof.castShadow = true;
    this.group.add(roof);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.2, 8), goldMat);
    spire.position.y = 7.9;
    this.group.add(spire);

    const mainLight = new THREE.PointLight(0xffe7bd, 2.2, 16, 1.2);
    mainLight.position.set(0, 4.1, 0.2);
    this.group.add(mainLight);

    // Real Poly Haven 3D Chandelier (hung high above crest) & Potted Indoor Showroom Plants
    if (typeof window !== 'undefined') {
      AssetLoader.loadGLTF('/models/lantern_chandelier_01/lantern_chandelier_01.gltf')
        .then((chandelier) => {
          AssetLoader.normalizeToHeight(chandelier, 0.85);
          chandelier.position.set(0, 4.15, 0.2);
          this.group.add(chandelier);
        })
        .catch(() => {});

      AssetLoader.loadGLTF('/models/potted_plant_02/potted_plant_02.gltf')
        .then((plant) => {
          AssetLoader.normalizeToHeight(plant, 1.35);
          [-5.4, 5.4].forEach((px, i) => {
            const p = plant.clone();
            p.position.set(px, 0.36, 5.6);
            p.rotation.y = i * 1.3;
            this.group.add(p);
          });
        })
        .catch(() => {});

      AssetLoader.loadGLTF('/models/potted_plant_04/potted_plant_04.gltf')
        .then((plantSmall) => {
          AssetLoader.normalizeToHeight(plantSmall, 1.05);
          [-6.4, 6.4].forEach((px, i) => {
            const p = plantSmall.clone();
            p.position.set(px, 0.36, -2.5);
            p.rotation.y = i * 0.9;
            this.group.add(p);
          });
        })
        .catch(() => {});
    }

    // 3. Backlit Arched Recessed Ivory Feature Wall
    const featureWallGroup = new THREE.Group();
    featureWallGroup.position.set(0, 0.36, 6.2);

    const backWallFrame = new THREE.Mesh(new THREE.BoxGeometry(10.6, 4.5, 0.32), darkWalnutMat);
    backWallFrame.position.set(0, 2.25, 0.16);
    backWallFrame.castShadow = true;
    backWallFrame.receiveShadow = true;
    featureWallGroup.add(backWallFrame);

    const wallCrestTex = TextureGenerator.createShowroomWallTexture();
    const ivoryArchPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 3.8),
      new THREE.MeshStandardMaterial({
        map: wallCrestTex,
        roughness: 0.52,
        emissive: new THREE.Color(0xffe9c2),
        emissiveMap: wallCrestTex,
        emissiveIntensity: 0.16
      })
    );
    ivoryArchPanel.position.set(0, 2.25, -0.02);
    ivoryArchPanel.rotation.y = Math.PI;
    featureWallGroup.add(ivoryArchPanel);

    const wallHalo = new THREE.PointLight(0xffcb77, 1.9, 8.5, 1.3);
    wallHalo.position.set(0, 3.1, -1.2);
    featureWallGroup.add(wallHalo);

    [-3.7, 3.7].forEach((ax) => {
      const alcoveBack = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.6, 0.25), warmWoodMat);
      alcoveBack.position.set(ax, 1.9, -0.05);
      featureWallGroup.add(alcoveBack);

      [0.85, 1.6, 2.35, 3.1].forEach((sy) => {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.55), darkWalnutMat);
        shelf.position.set(ax, sy, -0.25);
        featureWallGroup.add(shelf);

        for (let j = -0.6; j <= 0.6; j += 0.4) {
          const miniJar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.11, 0.11, 0.24, 14),
            new THREE.MeshStandardMaterial({
              color: 0xd97706,
              roughness: 0.14,
              emissive: new THREE.Color(0xb45309),
              emissiveIntensity: 0.25
            })
          );
          miniJar.position.set(ax + j, sy + 0.16, -0.25);
          featureWallGroup.add(miniJar);

          const miniCap = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.04, 14), goldMat);
          miniCap.position.set(ax + j, sy + 0.29, -0.25);
          featureWallGroup.add(miniCap);
        }
      });

      const alcoveGlow = new THREE.PointLight(0xffb84d, 1.1, 4.2);
      alcoveGlow.position.set(ax, 2.2, -0.85);
      featureWallGroup.add(alcoveGlow);

      const hexRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.52, 6), goldMat);
      hexRing.position.set(ax > 0 ? ax - 1.35 : ax + 1.35, 3.4, -0.05);
      hexRing.rotation.y = Math.PI;
      featureWallGroup.add(hexRing);
    });

    this.group.add(featureWallGroup);

    // 4. Grand Circular Natural-Wood Tasting Counter
    const counterGroup = new THREE.Group();
    counterGroup.position.set(0, 0.36, 0.4);

    const counterBody = new THREE.Mesh(
      new THREE.CylinderGeometry(2.55, 2.65, 1.02, 48),
      warmWoodMat
    );
    counterBody.position.y = 0.51;
    counterBody.castShadow = true;
    counterBody.receiveShadow = true;
    counterGroup.add(counterBody);

    const counterTop = new THREE.Mesh(
      new THREE.CylinderGeometry(2.75, 2.72, 0.12, 48),
      warmWoodMat
    );
    counterTop.position.y = 1.08;
    counterTop.castShadow = true;
    counterTop.receiveShadow = true;
    counterGroup.add(counterTop);

    const kickplate = new THREE.Mesh(new THREE.CylinderGeometry(2.67, 2.67, 0.1, 48), goldMat);
    kickplate.position.y = 0.05;
    counterGroup.add(kickplate);

    this.group.add(counterGroup);

    // 5. Four Signature Interactive Products on Circular Wood Risers
    const productsInfo: {
      id: 'p1' | 'p2' | 'p3' | 'p4';
      title: string;
      price: string;
      x: number;
      z: number;
      builder: () => THREE.Group;
    }[] = [
      {
        id: 'p1',
        title: 'Pure Raw Honey',
        price: '₹250 – ₹749',
        x: -1.65,
        z: -0.35,
        builder: () => this.buildP1Model(goldMat)
      },
      {
        id: 'p2',
        title: 'Dry Fruits Honey',
        price: '₹399 – ₹999',
        x: -0.56,
        z: -0.82,
        builder: () => this.buildP2Model(goldMat)
      },
      {
        id: 'p3',
        title: 'Bee-Crafted Honey Comb Jar',
        price: '₹599',
        x: 0.56,
        z: -0.82,
        builder: () => this.buildP3Model(goldMat, honeycombTexture)
      },
      {
        id: 'p4',
        title: 'Honey Cake (Raw Comb)',
        price: '₹899',
        x: 1.65,
        z: -0.35,
        builder: () => this.buildP4Model(goldMat, honeycombTexture)
      }
    ];

    productsInfo.forEach((item) => {
      const rx = item.x;
      const rz = 0.4 + item.z;

      const riser = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.44, 0.12, 28),
        darkWalnutMat
      );
      riser.position.set(rx, 1.56, rz);
      riser.castShadow = true;
      riser.receiveShadow = true;
      this.group.add(riser);

      const glowRing = new THREE.Mesh(
        new THREE.RingGeometry(0.35, 0.41, 28),
        new THREE.MeshBasicMaterial({
          color: 0xd97706,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.55
        })
      );
      glowRing.rotation.x = -Math.PI / 2;
      glowRing.position.set(rx, 1.625, rz);
      this.group.add(glowRing);

      const spot = new THREE.PointLight(0xffcf70, 1.7, 3.8, 1.3);
      spot.position.set(rx, 2.75, rz - 0.35);
      this.group.add(spot);

      const productMesh = item.builder();
      productMesh.position.set(rx, 1.62, rz);
      productMesh.scale.set(1.18, 1.18, 1.18);
      this.group.add(productMesh);
      this.productMeshes.push(productMesh);
      this.pedestals.push({ ring: glowRing, spot });

      interaction.register({
        id: `product-${item.id}`,
        name: item.title,
        actionPrompt: `Press [E] or Click to Inspect ${item.title} (${item.price})`,
        mesh: productMesh,
        position: new THREE.Vector3(rx, 1.75, 24 + rz),
        radius: 3.4,
        type: 'product',
        productId: item.id,
        onInteract: () => {
          sound.playInteractChime('cart');
          this.onSelectProductCallback(item.id);
        }
      });
    });

    // Colliders: counter + back wall + side glass walls + perimeter columns
    this.colliders.push({ min: new THREE.Vector3(-2.9, 0, 24 + 0.4 - 2.9), max: new THREE.Vector3(2.9, 2.4, 24 + 0.4 + 2.9) });
    this.colliders.push({ min: new THREE.Vector3(-5.5, 0, 24 + 5.8), max: new THREE.Vector3(5.5, 4.8, 24 + 6.8) });
    this.colliders.push({ min: new THREE.Vector3(-8.2, 0, 24 - 5.2), max: new THREE.Vector3(-7.4, 4.6, 24 + 6.0) });
    this.colliders.push({ min: new THREE.Vector3(7.4, 0, 24 - 5.2), max: new THREE.Vector3(8.2, 4.6, 24 + 6.0) });

    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI * 2) / 8;
      const cx = Math.cos(angle) * 8.2;
      const cz = Math.sin(angle) * 8.2;
      if (cz < -6.2 && Math.abs(cx) < 4.5) continue;
      this.colliders.push({
        min: new THREE.Vector3(cx - 0.4, 0, 24 + cz - 0.4),
        max: new THREE.Vector3(cx + 0.4, 4.6, 24 + cz + 0.4)
      });
    }
  }

  private createRealCurvedLabel(
    key: string,
    imageUrl: string,
    crop: { sx: number; sy: number; sw: number; sh: number },
    title: string,
    subtitle: string,
    weight: string,
    radius: number,
    height: number = 0.21,
    arcSpan: number = Math.PI * 0.72
  ): THREE.Mesh {
    const labelTex = TextureGenerator.createRealPackagingLabelTexture(
      key,
      imageUrl,
      crop,
      title,
      subtitle,
      weight
    );
    const labelMat = new THREE.MeshStandardMaterial({
      map: labelTex,
      roughness: 0.4,
      transparent: true
    });
    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(radius + 0.005, radius + 0.005, height, 28, 1, true, -arcSpan / 2, arcSpan),
      labelMat
    );
    label.position.y = 0.2;
    label.rotation.y = Math.PI;
    label.renderOrder = 3;
    return label;
  }

  private createShowroomGlassMaterial(): THREE.MeshPhysicalMaterial {
    return new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.04,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      ior: 1.53,
      reflectivity: 0.94,
      envMapIntensity: 1.5,
      transparent: true,
      opacity: 0.24,
      depthWrite: false
    });
  }

  // Product 1: Pure Raw Honey — Faceted 6-Sided Glass Jar + Gold Lid + Actual raw_honey.jpg Label
  private buildP1Model(goldMat: THREE.Material): THREE.Group {
    const group = new THREE.Group();
    const glassMat = this.createShowroomGlassMaterial();

    const honeyMat = new THREE.MeshStandardMaterial({
      color: 0xc96400,
      roughness: 0.1,
      metalness: 0.14,
      emissive: new THREE.Color(0x9a4200),
      emissiveIntensity: 0.16,
      envMapIntensity: 1.25
    });

    const hexGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.42, 6), glassMat);
    hexGlass.position.y = 0.21;
    hexGlass.castShadow = true;
    hexGlass.renderOrder = 2;
    group.add(hexGlass);

    const neckGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.06, 20), glassMat);
    neckGlass.position.y = 0.45;
    group.add(neckGlass);

    const honey = new THREE.Mesh(new THREE.CylinderGeometry(0.202, 0.202, 0.37, 6), honeyMat);
    honey.position.y = 0.205;
    group.add(honey);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.182, 0.182, 0.065, 24), goldMat);
    cap.position.y = 0.49;
    cap.castShadow = true;
    group.add(cap);

    const frontTex = TextureGenerator.createRealPackagingLabelTexture(
      'p1_real_raw_honey',
      '/assets/raw_honey.jpg',
      { sx: 0.23, sy: 0.29, sw: 0.54, sh: 0.54 },
      'Pure Raw Honey',
      'Pure • Unheated • Unprocessed',
      '500 gm'
    );
    const frontLabel = new THREE.Mesh(
      new THREE.PlaneGeometry(0.21, 0.25),
      new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.38 })
    );
    frontLabel.position.set(0, 0.21, -0.194);
    frontLabel.rotation.y = Math.PI;
    frontLabel.renderOrder = 3;
    group.add(frontLabel);

    return group;
  }

  // Product 2: Dry Fruits Honey — Whole Nuts + Gold Lid + Actual dry_fruits_honey_details.jpg Label
  private buildP2Model(goldMat: THREE.Material): THREE.Group {
    const group = new THREE.Group();
    const glassMat = this.createShowroomGlassMaterial();

    const honeyMat = new THREE.MeshStandardMaterial({
      color: 0xb85800,
      roughness: 0.12,
      metalness: 0.12,
      emissive: new THREE.Color(0x883b00),
      emissiveIntensity: 0.12,
      transparent: true,
      opacity: 0.62,
      depthWrite: false
    });

    const jar = new THREE.Mesh(this.createGlassJarLathe(0.23, 0.5), glassMat);
    jar.castShadow = true;
    jar.renderOrder = 2;
    group.add(jar);

    const honey = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.36, 24), honeyMat);
    honey.position.y = 0.2;
    honey.renderOrder = 1;
    group.add(honey);

    const nutGeo = new THREE.SphereGeometry(0.048, 8, 8);
    nutGeo.scale(1.5, 0.72, 0.92);
    const nutInst = new THREE.InstancedMesh(
      nutGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }),
      24
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 24; i++) {
      const ang = (i * Math.PI * 2) / 12 + (i > 11 ? 0.28 : 0);
      const rad = i % 2 === 0 ? 0.155 : 0.11;
      dummy.position.set(Math.cos(ang) * rad, 0.06 + (i % 6) * 0.054, Math.sin(ang) * rad);
      dummy.rotation.set(i * 0.8, i * 1.1, i * 0.4);
      dummy.updateMatrix();
      nutInst.setMatrixAt(i, dummy.matrix);
      const col = i % 3 === 0 ? 0x6e3a16 : i % 3 === 1 ? 0xe6c893 : 0x739c2b;
      nutInst.setColorAt(i, new THREE.Color(col));
    }
    nutInst.instanceMatrix.needsUpdate = true;
    if (nutInst.instanceColor) nutInst.instanceColor.needsUpdate = true;
    group.add(nutInst);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.182, 0.182, 0.065, 24), goldMat);
    cap.position.y = 0.49;
    cap.castShadow = true;
    group.add(cap);

    group.add(
      this.createRealCurvedLabel(
        'p2_real_dryfruits',
        '/assets/dry_fruits_honey_details.jpg',
        { sx: 0.18, sy: 0.25, sw: 0.64, sh: 0.55 },
        'Dry Fruits Honey',
        'Raw Honey with Dry Fruits',
        '500 gm',
        0.23,
        0.21,
        Math.PI * 0.72
      )
    );
    return group;
  }

  // Product 3: Bee-Crafted Honey Comb Jar — Black/Gold Neck-Seal + Hex Badge + Visible Natural Comb
  private buildP3Model(goldMat: THREE.Material, honeycombTex: THREE.Texture): THREE.Group {
    const group = new THREE.Group();
    const glassMat = this.createShowroomGlassMaterial();

    const honeyMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.1,
      metalness: 0.12,
      emissive: new THREE.Color(0x9a4800),
      emissiveIntensity: 0.12,
      transparent: true,
      opacity: 0.56,
      depthWrite: false
    });

    const jar = new THREE.Mesh(this.createGlassJarLathe(0.24, 0.5), glassMat);
    jar.castShadow = true;
    jar.renderOrder = 2;
    group.add(jar);

    const honey = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.36, 24), honeyMat);
    honey.position.y = 0.2;
    honey.renderOrder = 1;
    group.add(honey);

    const combMat = new THREE.MeshStandardMaterial({
      map: honeycombTex,
      roughness: 0.36,
      color: 0xf5b82e,
      emissive: new THREE.Color(0xb45309),
      emissiveIntensity: 0.16
    });
    const combSlab = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.12), combMat);
    combSlab.position.set(0, 0.2, 0);
    combSlab.rotation.y = 0.18;
    group.add(combSlab);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.065, 24), goldMat);
    cap.position.y = 0.49;
    cap.castShadow = true;
    group.add(cap);

    const sealTex = TextureGenerator.createRealPackagingLabelTexture(
      'p3_real_combjar',
      '/assets/opt/chatgpt_image_jun_13_2026_07_29_45_pm.webp',
      { sx: 0.415, sy: 0.095, sw: 0.19, sh: 0.61 },
      'Bee-Crafted',
      'Honey Comb Jar',
      '500 g'
    );
    const frontStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 0.36),
      new THREE.MeshStandardMaterial({ map: sealTex, roughness: 0.35 })
    );
    frontStrip.position.set(0, 0.27, -0.245);
    frontStrip.rotation.y = Math.PI;
    frontStrip.renderOrder = 3;
    group.add(frontStrip);

    return group;
  }

  // Product 4: Honey Cake — Actual Clear Square Clamshell Tray + Cream/Gold Belly-Band
  private buildP4Model(_goldMat: THREE.Material, honeycombTex: THREE.Texture): THREE.Group {
    const group = new THREE.Group();
    const glassMat = this.createShowroomGlassMaterial();

    const trayGroup = new THREE.Group();
    trayGroup.position.set(0, 0.17, 0);
    trayGroup.rotation.x = -0.52;

    const combMat = new THREE.MeshStandardMaterial({
      map: honeycombTex,
      roughness: 0.3,
      color: 0xe9a319,
      emissive: new THREE.Color(0x9a4400),
      emissiveIntensity: 0.18
    });
    const combCake = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.31), combMat);
    combCake.castShadow = true;
    trayGroup.add(combCake);

    const clearShell = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.135, 0.36), glassMat);
    clearShell.renderOrder = 2;
    trayGroup.add(clearShell);

    const lipFlange = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.022, 0.4), glassMat);
    lipFlange.position.y = 0.062;
    trayGroup.add(lipFlange);

    const bandTex = TextureGenerator.createRealPackagingLabelTexture(
      'p4_real_honeycake',
      '/assets/opt/chatgpt_image_jun_13_2026_07_39_22_pm.webp',
      { sx: 0.33, sy: 0.26, sw: 0.52, sh: 0.28 },
      'Raw Honey Comb',
      '100% Pure & Natural',
      '500 g'
    );
    const bandMat = new THREE.MeshStandardMaterial({ map: bandTex, roughness: 0.44 });
    const bellyBand = new THREE.Mesh(new THREE.BoxGeometry(0.422, 0.142, 0.155), bandMat);
    bellyBand.renderOrder = 3;
    trayGroup.add(bellyBand);

    group.add(trayGroup);
    return group;
  }

  public update(delta: number): void {
    const time = performance.now() * 0.001;
    this.productMeshes.forEach((mesh, idx) => {
      mesh.rotation.y = Math.sin(time * 0.55 + idx * 0.9) * 0.22;
    });

    this.pedestals.forEach((ped, idx) => {
      const pulse = Math.sin(time * 2.2 + idx) * 0.18 + 0.52;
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
