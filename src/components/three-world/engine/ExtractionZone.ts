import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
import { AssetLoader } from './AssetLoader';
import { InteractionSystem } from './InteractionSystem';
import { SoundEffects } from './SoundEffects';
import { WorldCollider } from './CharacterController';

export class ExtractionZone {
  public group = new THREE.Group();
  public colliders: WorldCollider[] = [];

  // Animated elements
  private extractorBasket: THREE.Group;
  private crankHandle: THREE.Group;
  private honeyStream: THREE.Mesh;
  private isSpinning = false;
  private spinSpeed = 0;
  private sounds: SoundEffects;

  constructor(interaction: InteractionSystem, sounds: SoundEffects) {
    this.sounds = sounds;
    this.group.position.set(16, 0, 0);

    const woodPBR = AssetLoader.loadPBRTextureSet(
      '/textures/brown_planks_08/brown_planks_08_diff_1k.jpg',
      '/textures/brown_planks_08/brown_planks_08_nor_1k.jpg',
      '/textures/brown_planks_08/brown_planks_08_rough_1k.jpg',
      2,
      2
    );

    const steelTex = TextureGenerator.createStainlessSteelTexture();
    const honeycombTex = TextureGenerator.createHoneycombTexture();

    const steelMat = new THREE.MeshStandardMaterial({
      map: steelTex,
      metalness: 0.94,
      roughness: 0.16,
      color: 0xf1f5f9
    });
    const woodMat = new THREE.MeshStandardMaterial({
      map: woodPBR.diffuse,
      normalMap: woodPBR.normal,
      roughnessMap: woodPBR.roughness,
      roughness: 0.75,
      color: 0x8a6446
    });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.88, roughness: 0.25 });
    const combMat = new THREE.MeshStandardMaterial({
      map: honeycombTex,
      roughness: 0.35,
      metalness: 0.15,
      emissive: new THREE.Color(0xd97706),
      emissiveIntensity: 0.2
    });

    // 1. Honey House / Extraction Pavilion Structure
    // Polished Granite & Stone Deck Floor
    const deckGeo = new THREE.BoxGeometry(11.5, 0.35, 10.5);
    const deckMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.55 });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.set(0, 0.175, 0);
    deck.receiveShadow = true;
    this.group.add(deck);

    // 4 Corner Timber Pillars (Carved Teakwood)
    const postGeo = new THREE.BoxGeometry(0.48, 4.0, 0.48);
    [
      [-5.2, -4.8],
      [5.2, -4.8],
      [-5.2, 4.8],
      [5.2, 4.8]
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.set(px, 2.0, pz);
      post.castShadow = true;
      this.group.add(post);
    });

    // Terracotta Clay Tiled Roof
    const roofGeo = new THREE.ConeGeometry(8.2, 2.2, 4);
    const tileMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.85 });
    const roof = new THREE.Mesh(roofGeo, tileMat);
    roof.position.set(0, 5.0, 0);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    this.group.add(roof);

    // Load 3D Oak Honey Barrels (Poly Haven CC0)
    AssetLoader.loadGLTF('/models/wooden_barrels_01/wooden_barrels_01.gltf')
      .then((barrels) => {
        barrels.scale.set(1.1, 1.1, 1.1);
        barrels.position.set(-3.6, 0.35, -2.6);
        barrels.rotation.y = 0.4;
        this.group.add(barrels);

        const barrels2 = barrels.clone();
        barrels2.position.set(-3.6, 0.35, 2.4);
        barrels2.rotation.y = -0.5;
        this.group.add(barrels2);
      })
      .catch((err) => console.warn('Could not load wooden_barrels_01 for extraction:', err));

    // Signboard: "KAMADHENU CENTRIFUGAL COLD EXTRACTION HOUSE"
    const signGeo = new THREE.BoxGeometry(5.2, 0.8, 0.1);
    const signTex = TextureGenerator.createProductLabelTexture('COLD HONEY EXTRACTION', 'Radial Centrifuge • Unheated');
    const sign = new THREE.Mesh(signGeo, new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 }));
    sign.position.set(0, 3.8, 4.8);
    this.group.add(sign);

    // 2. High-Precision Stainless Steel Radial Centrifugal Extractor
    const extractorGroup = new THREE.Group();
    extractorGroup.position.set(0, 0.35, 0);

    // Stainless steel 304 cylindrical drum
    const drumGeo = new THREE.CylinderGeometry(1.05, 1.05, 1.45, 32, 1, true);
    const drum = new THREE.Mesh(drumGeo, steelMat);
    drum.position.y = 1.35;
    drum.castShadow = true;
    extractorGroup.add(drum);

    // Conical base drain
    const coneBottomGeo = new THREE.ConeGeometry(1.05, 0.35, 32);
    const coneBottom = new THREE.Mesh(coneBottomGeo, steelMat);
    coneBottom.position.y = 0.62;
    coneBottom.rotation.x = Math.PI;
    extractorGroup.add(coneBottom);

    // Reinforcement top rim
    const rimGeo = new THREE.TorusGeometry(1.06, 0.04, 12, 32);
    const rim = new THREE.Mesh(rimGeo, steelMat);
    rim.position.y = 2.08;
    rim.rotation.x = Math.PI / 2;
    extractorGroup.add(rim);

    // Clear Acrylic Split View Hatch Lids
    const acrylicMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transmission: 0.94,
      roughness: 0.08,
      ior: 1.49,
      transparent: true
    });
    const lidGeo = new THREE.CylinderGeometry(1.04, 1.04, 0.03, 32);
    const acrylicLid = new THREE.Mesh(lidGeo, acrylicMat);
    acrylicLid.position.y = 2.08;
    extractorGroup.add(acrylicLid);

    // Heavy-duty tripod tubular legs
    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI * 2) / 3;
      const legGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.1, 12);
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(Math.cos(angle) * 0.92, 0.55, Math.sin(angle) * 0.92);
      leg.rotation.z = Math.cos(angle) * 0.18;
      leg.rotation.x = Math.sin(angle) * 0.18;
      leg.castShadow = true;
      extractorGroup.add(leg);
    }

    // Cast-iron bevel gear crank housing on top
    const gearBoxGeo = new THREE.BoxGeometry(0.32, 0.22, 0.24);
    const gearBox = new THREE.Mesh(gearBoxGeo, brassMat);
    gearBox.position.set(0, 2.22, 0);
    extractorGroup.add(gearBox);

    // Manual Crank Handle
    this.crankHandle = new THREE.Group();
    this.crankHandle.position.set(0.18, 2.22, 0);

    const crankArmGeo = new THREE.BoxGeometry(0.04, 0.32, 0.04);
    const crankArm = new THREE.Mesh(crankArmGeo, brassMat);
    crankArm.position.y = 0.16;
    this.crankHandle.add(crankArm);

    const crankGripGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.16, 8);
    const crankGrip = new THREE.Mesh(crankGripGeo, woodMat);
    crankGrip.position.set(0, 0.32, 0.08);
    crankGrip.rotation.x = Math.PI / 2;
    this.crankHandle.add(crankGrip);

    extractorGroup.add(this.crankHandle);

    // Internal Rotating 4-Frame Stainless Basket with Honeycomb Frames
    this.extractorBasket = new THREE.Group();
    this.extractorBasket.position.set(0, 1.35, 0);

    const centralShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 12), steelMat);
    this.extractorBasket.add(centralShaft);

    for (let f = 0; f < 4; f++) {
      const fAngle = (f * Math.PI) / 2;
      const frameHolder = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.85, 0.06), combMat);
      frameHolder.position.set(Math.cos(fAngle) * 0.65, 0, Math.sin(fAngle) * 0.65);
      frameHolder.rotation.y = -fAngle;
      this.extractorBasket.add(frameHolder);
    }
    extractorGroup.add(this.extractorBasket);

    // Sanitary Honey Gate Valve with Brass Wingnut
    const valveGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.24, 12);
    valveGeo.rotateZ(Math.PI / 2);
    const valve = new THREE.Mesh(valveGeo, brassMat);
    valve.position.set(0, 0.52, 1.08);
    extractorGroup.add(valve);

    // Flowing Golden Raw Honey Stream
    const streamGeo = new THREE.CylinderGeometry(0.025, 0.02, 0.38, 8);
    const honeyLiquidMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.1,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
      emissive: new THREE.Color(0xd97706),
      emissiveIntensity: 0.25
    });
    this.honeyStream = new THREE.Mesh(streamGeo, honeyLiquidMat);
    this.honeyStream.position.set(0, 0.32, 1.18);
    this.honeyStream.visible = false;
    extractorGroup.add(this.honeyStream);

    // Stainless Steel Honey Receiving Bucket with Strainer
    const bucketGeo = new THREE.CylinderGeometry(0.38, 0.32, 0.42, 20);
    const bucket = new THREE.Mesh(bucketGeo, steelMat);
    bucket.position.set(0, 0.21, 1.18);
    bucket.castShadow = true;
    extractorGroup.add(bucket);

    this.group.add(extractorGroup);

    // 3. Uncapping Table with Heated Knife & Honey Comb Frames
    const tableGeo = new THREE.BoxGeometry(3.6, 0.85, 1.4);
    const table = new THREE.Mesh(tableGeo, woodMat);
    table.position.set(3.4, 0.775, 0);
    table.castShadow = true;
    this.group.add(table);

    const uncappingTank = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 1.1), steelMat);
    uncappingTank.position.set(3.4, 1.35, 0);
    this.group.add(uncappingTank);

    // Register Extractor Interaction
    interaction.register({
      id: 'centrifugal-extractor-spin',
      name: 'Honey Extractor',
      actionPrompt: 'Press [E] to Crank Centrifugal Honey Extractor',
      mesh: gearBox,
      position: new THREE.Vector3(16, 2.5, 0),
      radius: 3.5,
      type: 'extractor',
      onInteract: () => this.spinExtractor()
    });

    // Colliders
    this.colliders.push({
      min: new THREE.Vector3(14.2, 0, -1.8),
      max: new THREE.Vector3(17.8, 3.2, 1.8)
    });
    this.colliders.push({
      min: new THREE.Vector3(17.8, 0, -1.2),
      max: new THREE.Vector3(21.2, 2.2, 1.2)
    });
    // Barrels colliders
    this.colliders.push({
      min: new THREE.Vector3(11.5, 0, -3.4),
      max: new THREE.Vector3(13.5, 2.0, -1.8)
    });
    this.colliders.push({
      min: new THREE.Vector3(11.5, 0, 1.6),
      max: new THREE.Vector3(13.5, 2.0, 3.2)
    });
  }

  private spinExtractor(): void {
    if (this.isSpinning) return;
    this.isSpinning = true;
    this.spinSpeed = 16.0;

    this.sounds.playExtractorSpin();
    this.sounds.playHoneyPour();

    if (this.honeyStream) this.honeyStream.visible = true;

    const decay = () => {
      this.spinSpeed *= 0.965;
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
      this.extractorBasket.rotation.y += this.spinSpeed * delta;
      this.crankHandle.rotation.x += this.spinSpeed * 1.5 * delta;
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
