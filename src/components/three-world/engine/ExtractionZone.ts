import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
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

    const steelTex = TextureGenerator.createStainlessSteelTexture();
    const steelMat = new THREE.MeshStandardMaterial({
      map: steelTex,
      metalness: 0.88,
      roughness: 0.22,
    });
    const woodTex = TextureGenerator.createWoodTexture('oak');
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.7 });

    // 1. Honey Extraction Pavilion / Honey House
    // Wooden Floor Deck
    const deckGeo = new THREE.BoxGeometry(11, 0.35, 10);
    const deck = new THREE.Mesh(deckGeo, woodMat);
    deck.position.set(0, 0.175, 0);
    deck.receiveShadow = true;
    this.group.add(deck);

    // 4 Corner Timber Pillars
    const postMat = new THREE.MeshStandardMaterial({ color: '#4a2f18', roughness: 0.8 });
    const postGeo = new THREE.BoxGeometry(0.45, 3.8, 0.45);
    [
      [-5, -4.5],
      [5, -4.5],
      [-5, 4.5],
      [5, 4.5],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(px, 1.9, pz);
      post.castShadow = true;
      this.group.add(post);
    });

    // Clay Tile Gable Roof
    const roofMat = new THREE.MeshStandardMaterial({ color: '#9c4124', roughness: 0.7 });
    const roofGeo = new THREE.ConeGeometry(8.2, 2.2, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, 4.8, 0);
    roof.castShadow = true;
    this.group.add(roof);

    // Building Wall Colliders (back and sides)
    this.colliders.push({
      min: new THREE.Vector3(16 - 5.5, 0, -5),
      max: new THREE.Vector3(16 + 5.5, 4, -4.2),
    });
    this.colliders.push({
      min: new THREE.Vector3(16 - 5.5, 0, -5),
      max: new THREE.Vector3(16 - 4.8, 4, 5),
    });

    // 2. Stainless Steel Radial Honey Extractor Drum
    const drumGeo = new THREE.CylinderGeometry(1.05, 1.05, 1.5, 24, 1, true);
    const drum = new THREE.Mesh(drumGeo, steelMat);
    drum.position.set(0, 1.45, 0);
    drum.castShadow = true;
    this.group.add(drum);

    // Extractor 3 Tripod Legs
    const legGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.2, 8);
    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI * 2) / 3;
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(Math.cos(angle) * 0.95, 0.6, Math.sin(angle) * 0.95);
      leg.rotation.z = Math.cos(angle) * 0.15;
      leg.rotation.x = Math.sin(angle) * 0.15;
      leg.castShadow = true;
      this.group.add(leg);
    }

    // Drum Bottom Cone
    const bottomConeGeo = new THREE.ConeGeometry(1.05, 0.45, 24);
    bottomConeGeo.rotateX(Math.PI);
    const bottomCone = new THREE.Mesh(bottomConeGeo, steelMat);
    bottomCone.position.set(0, 0.68, 0);
    this.group.add(bottomCone);

    // Clear Acrylic Inspection Top Lid
    const acrylicMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transmission: 0.88,
      opacity: 1,
      transparent: true,
      roughness: 0.1,
      ior: 1.49,
      thickness: 0.1,
    });
    const acrylicLid = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.04, 24), acrylicMat);
    acrylicLid.position.set(0, 2.22, 0);
    this.group.add(acrylicLid);

    // 3. Internal Spinning Frame Basket
    this.extractorBasket = new THREE.Group();
    this.extractorBasket.position.set(0, 1.45, 0);

    const combTex = TextureGenerator.createHoneycombTexture();
    const combMat = new THREE.MeshStandardMaterial({ map: combTex, roughness: 0.3 });

    // 4 honey frames mounted in the radial basket
    for (let f = 0; f < 4; f++) {
      const fAngle = (f * Math.PI) / 2;
      const frameMesh = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.08), combMat);
      frameMesh.position.set(Math.cos(fAngle) * 0.55, 0, Math.sin(fAngle) * 0.55);
      frameMesh.rotation.y = fAngle + Math.PI / 2;
      this.extractorBasket.add(frameMesh);
    }
    this.group.add(this.extractorBasket);

    // 4. Hand Crank & Gear Housing on Top
    const gearBoxMat = new THREE.MeshStandardMaterial({ color: '#27272a', metalness: 0.6 });
    const gearBox = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 0.25), gearBoxMat);
    gearBox.position.set(0, 2.36, 0);
    this.group.add(gearBox);

    this.crankHandle = new THREE.Group();
    this.crankHandle.position.set(0, 2.45, 0);
    const crankArm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), steelMat);
    crankArm.rotateZ(Math.PI / 2);
    crankArm.position.set(0.22, 0, 0);
    const crankKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.16, 8), woodMat);
    crankKnob.position.set(0.44, 0.08, 0);
    this.crankHandle.add(crankArm);
    this.crankHandle.add(crankKnob);
    this.group.add(this.crankHandle);

    // 5. Honey Gate Valve & Golden Honey Stream
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 10), steelMat);
    valve.rotateX(Math.PI / 2);
    valve.position.set(0, 0.6, 1.15);
    this.group.add(valve);

    const honeyMat = new THREE.MeshPhysicalMaterial({
      color: '#f59e0b',
      emissive: '#78350f',
      roughness: 0.15,
      transmission: 0.6,
      transparent: true,
      opacity: 0.85,
    });
    this.honeyStream = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.45, 8), honeyMat);
    this.honeyStream.position.set(0, 0.38, 1.25);
    this.honeyStream.visible = false;
    this.group.add(this.honeyStream);

    // Collection Bucket with fine mesh strainer on top
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 0.52, 16), steelMat);
    bucket.position.set(0, 0.44, 1.25);
    bucket.castShadow = true;
    this.group.add(bucket);

    // Uncapping Table with warm wooden uncapping tray
    const uncapTable = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.85, 1.2), woodMat);
    uncapTable.position.set(-3.2, 0.6, 0);
    uncapTable.castShadow = true;
    this.group.add(uncapTable);

    const uncapTray = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.25, 0.9), steelMat);
    uncapTray.position.set(-3.2, 1.1, 0);
    this.group.add(uncapTray);

    // Colliders for the extractor and tables
    this.colliders.push({
      min: new THREE.Vector3(16 - 1.4, 0, -1.4),
      max: new THREE.Vector3(16 + 1.4, 3, 1.8),
    });
    this.colliders.push({
      min: new THREE.Vector3(16 - 4.6, 0, -0.8),
      max: new THREE.Vector3(16 - 1.8, 2, 0.8),
    });

    // Register Extractor for interaction
    interaction.register({
      id: 'honey_extractor_machine',
      name: 'Centrifugal Honey Extractor',
      actionPrompt: 'Press [E] to Spin Extractor (Spin Frames & Extract Honey)',
      mesh: drum,
      position: new THREE.Vector3(16, 1.5, 0),
      radius: 2.2,
      type: 'extractor',
      onInteract: () => {
        this.triggerSpin();
      },
    });
  }

  public triggerSpin(): void {
    this.isSpinning = true;
    this.spinSpeed = 16.0;
    this.honeyStream.visible = true;
    this.sounds.playExtractorSpin();
    setTimeout(() => {
      this.sounds.playHoneyPour();
    }, 400);
  }

  public update(delta: number): void {
    if (this.isSpinning) {
      this.extractorBasket.rotation.y += this.spinSpeed * delta;
      this.crankHandle.rotation.y += this.spinSpeed * 1.5 * delta;

      // Gradually slow down
      this.spinSpeed = Math.max(0, this.spinSpeed - delta * 4.5);
      if (this.spinSpeed <= 0.1) {
        this.isSpinning = false;
        setTimeout(() => {
          this.honeyStream.visible = false;
        }, 1200);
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
        } else {
          mesh.material.dispose();
        }
      }
    });
  }
}
