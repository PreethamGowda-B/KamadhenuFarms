import * as THREE from 'three';
import { TextureGenerator } from './TextureGenerator';
import { InteractionSystem } from './InteractionSystem';
import { SoundEffects } from './SoundEffects';
import { WorldCollider } from './CharacterController';

export class BeekeepingZone {
  public group = new THREE.Group();
  public colliders: WorldCollider[] = [];

  // Animated elements
  private beeInstancedMesh: THREE.InstancedMesh;
  private beeCount = 130;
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

    const woodTex = TextureGenerator.createWoodTexture('pine');
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.7 });
    const honeyCombTex = TextureGenerator.createHoneycombTexture();
    const combMat = new THREE.MeshStandardMaterial({ map: honeyCombTex, roughness: 0.4 });

    // Stand bench for hives
    const standMat = new THREE.MeshStandardMaterial({ color: '#543d2b', roughness: 0.8 });
    const benchGeo = new THREE.BoxGeometry(10, 0.45, 1.4);
    const bench = new THREE.Mesh(benchGeo, standMat);
    bench.position.set(0, 0.35, 0);
    bench.castShadow = true;
    bench.receiveShadow = true;
    this.group.add(bench);

    // Bench legs
    const legGeo = new THREE.BoxGeometry(0.3, 0.7, 1.2);
    [-4.5, 0, 4.5].forEach((lx) => {
      const leg = new THREE.Mesh(legGeo, standMat);
      leg.position.set(lx, -0.15, 0);
      leg.castShadow = true;
      this.group.add(leg);
    });

    this.colliders.push({
      min: new THREE.Vector3(-22, 0, -1.2),
      max: new THREE.Vector3(-10, 2.5, 1.2),
    });

    // 4 Traditional Langstroth Beehives
    const hiveXs = [-3.6, -1.2, 1.2, 3.6];
    hiveXs.forEach((hx, idx) => {
      const hiveGroup = new THREE.Group();
      hiveGroup.position.set(hx, 0.58, 0);

      // Brood Chamber Box (lower box)
      const broodGeo = new THREE.BoxGeometry(1.3, 0.75, 1.1);
      const broodBox = new THREE.Mesh(broodGeo, woodMat);
      broodBox.position.y = 0.375;
      broodBox.castShadow = true;
      hiveGroup.add(broodBox);

      // Honey Super Box (upper box)
      const superGeo = new THREE.BoxGeometry(1.3, 0.65, 1.1);
      const superBox = new THREE.Mesh(superGeo, woodMat);
      superBox.position.y = 1.075;
      superBox.castShadow = true;
      hiveGroup.add(superBox);

      // Removable Telescoping Lid
      const lidGroup = new THREE.Group();
      lidGroup.position.set(0, 1.4, 0);

      const lidGeo = new THREE.BoxGeometry(1.38, 0.16, 1.18);
      const metalRoofGeo = new THREE.BoxGeometry(1.4, 0.04, 1.2);
      const metalRoofMat = new THREE.MeshStandardMaterial({
        color: '#b0b5ba',
        metalness: 0.6,
        roughness: 0.35,
      });

      const lidWood = new THREE.Mesh(lidGeo, woodMat);
      const lidRoof = new THREE.Mesh(metalRoofGeo, metalRoofMat);
      lidRoof.position.y = 0.1;
      lidGroup.add(lidWood);
      lidGroup.add(lidRoof);
      lidGroup.castShadow = true;

      hiveGroup.add(lidGroup);
      this.hiveLids.push(lidGroup);

      // Entrance landing board
      const landing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.3), woodMat);
      landing.position.set(0, 0.04, 0.65);
      hiveGroup.add(landing);

      this.group.add(hiveGroup);

      // Register the center hive as interactive inspectable
      if (idx === 1) {
        interaction.register({
          id: 'beehive_center',
          name: 'Langstroth Beehive',
          actionPrompt: 'Press [E] to Open & Inspect Beehive',
          mesh: hiveGroup,
          position: new THREE.Vector3(-16 + hx, 1.2, 0),
          radius: 1.8,
          type: 'openable',
          onInteract: () => {
            this.toggleHiveLid();
          },
        });
      }
    });

    // Removable Honey Frame resting on a wooden side-perch
    const frameGeo = new THREE.BoxGeometry(0.78, 0.52, 0.08);
    const frameMesh = new THREE.Mesh(frameGeo, combMat);
    frameMesh.position.set(-16 + 1.2, 1.5, 0.8);
    frameMesh.castShadow = true;
    this.group.add(frameMesh);

    interaction.register({
      id: 'honey_frame_item',
      name: 'Pure Honeycomb Frame',
      actionPrompt: 'Press [E] to Pick Up Honeycomb Frame',
      mesh: frameMesh,
      position: new THREE.Vector3(-16 + 1.2, 1.5, 0.8),
      radius: 1.6,
      type: 'pickup',
    });

    // Beekeeping Smoker on nearby barrel
    const barrelGeo = new THREE.CylinderGeometry(0.55, 0.55, 1.1, 14);
    const barrel = new THREE.Mesh(barrelGeo, woodMat);
    barrel.position.set(5.5, 0.55, 1.2);
    barrel.castShadow = true;
    this.group.add(barrel);
    this.colliders.push({
      min: new THREE.Vector3(-11, 0, 0.6),
      max: new THREE.Vector3(-9.8, 2, 1.8),
    });

    // Stainless steel bee smoker
    const smokerMat = new THREE.MeshStandardMaterial({
      color: '#c8cbd0',
      metalness: 0.8,
      roughness: 0.25,
    });
    this.smokerGroup = new THREE.Group();
    const canGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.42, 12);
    const spoutGeo = new THREE.ConeGeometry(0.16, 0.22, 12);
    const bellowsGeo = new THREE.BoxGeometry(0.24, 0.32, 0.12);

    const smokerCan = new THREE.Mesh(canGeo, smokerMat);
    const smokerSpout = new THREE.Mesh(spoutGeo, smokerMat);
    smokerSpout.position.y = 0.32;
    const smokerBellows = new THREE.Mesh(bellowsGeo, new THREE.MeshStandardMaterial({ color: '#5c3317' }));
    smokerBellows.position.set(0.22, 0, 0);

    this.smokerGroup.add(smokerCan);
    this.smokerGroup.add(smokerSpout);
    this.smokerGroup.add(smokerBellows);
    this.smokerGroup.position.set(5.5, 1.3, 1.2);
    this.smokerGroup.castShadow = true;
    this.group.add(this.smokerGroup);

    interaction.register({
      id: 'bee_smoker_tool',
      name: 'Beekeeper Smoke Generator',
      actionPrompt: 'Press [E] to Pick Up Smoker (Puff Smoke)',
      mesh: this.smokerGroup,
      position: new THREE.Vector3(-16 + 5.5, 1.3, 1.2),
      radius: 1.6,
      type: 'pickup',
      onInteract: () => {
        sounds.playSmokerPuff();
      },
    });

    // Smoke Particle Emitter
    const smokeCount = 35;
    this.smokeGeo = new THREE.BufferGeometry();
    const smokePos = new Float32Array(smokeCount * 3);
    for (let i = 0; i < smokeCount; i++) {
      smokePos[i * 3] = (Math.random() - 0.5) * 0.2;
      smokePos[i * 3 + 1] = Math.random() * 0.8;
      smokePos[i * 3 + 2] = (Math.random() - 0.5) * 0.2;
    }
    this.smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
    const smokeMat = new THREE.PointsMaterial({
      color: '#e2e8f0',
      size: 0.18,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    this.smokeParticles = new THREE.Points(this.smokeGeo, smokeMat);
    this.smokeParticles.position.set(0, 0.45, 0);
    this.smokerGroup.add(this.smokeParticles);

    // Instanced 3D Bee Swarm System
    const beeGeo = new THREE.ConeGeometry(0.04, 0.09, 5);
    beeGeo.rotateX(Math.PI / 2);
    const beeMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b', // Striped amber-gold
      emissive: '#78350f',
      roughness: 0.5,
    });

    this.beeInstancedMesh = new THREE.InstancedMesh(beeGeo, beeMat, this.beeCount);
    this.beeInstancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < this.beeCount; i++) {
      const p = new THREE.Vector3(
        (Math.random() - 0.5) * 11,
        1.2 + Math.random() * 2.8,
        (Math.random() - 0.5) * 6
      );
      this.beePositions.push(p);
      this.beeVelocities.push(
        new THREE.Vector3(
          (Math.random() - 0.5) * 1.5,
          (Math.random() - 0.5) * 0.8,
          (Math.random() - 0.5) * 1.5
        )
      );
    }
    this.group.add(this.beeInstancedMesh);
  }

  public toggleHiveLid(): void {
    this.isLidOpen = !this.isLidOpen;
    const targetY = this.isLidOpen ? 2.1 : 1.4;
    const targetRotX = this.isLidOpen ? -0.4 : 0;

    // Animate lid smoothly
    const lid = this.hiveLids[1];
    if (lid) {
      lid.position.y = targetY;
      lid.rotation.x = targetRotX;
    }
  }

  public update(delta: number, playerPos?: THREE.Vector3): void {
    if (playerPos) {
      const dist = playerPos.distanceTo(new THREE.Vector3(-16, 1.2, 0));
      this.sounds.updateBeeVolume(dist);
    }

    // 1. Update Bee Swarm Aerodynamic Particle Flight
    const dummy = new THREE.Object3D();
    for (let i = 0; i < this.beeCount; i++) {
      const p = this.beePositions[i];
      const v = this.beeVelocities[i];

      // Add gentle flocking attraction to beehive centers + random air turbulence
      const centerDist = p.distanceTo(new THREE.Vector3(0, 1.8, 0));
      if (centerDist > 7.0) {
        v.x -= p.x * 0.15 * delta;
        v.z -= p.z * 0.15 * delta;
      }

      // Chaotic flutter
      v.x += (Math.random() - 0.5) * 2.8 * delta;
      v.y += (Math.random() - 0.5) * 2.2 * delta;
      v.z += (Math.random() - 0.5) * 2.8 * delta;

      // Dampen velocity
      v.clampLength(0.2, 2.4);

      p.addScaledVector(v, delta);
      p.y = Math.max(0.6, Math.min(4.5, p.y));

      dummy.position.copy(p);
      dummy.lookAt(p.clone().add(v));
      // Flutter scale for wing flap illusion
      const flap = 1.0 + Math.sin(performance.now() * 0.05 + i) * 0.25;
      dummy.scale.set(flap, 1, 1);
      dummy.updateMatrix();

      this.beeInstancedMesh.setMatrixAt(i, dummy.matrix);
    }
    this.beeInstancedMesh.instanceMatrix.needsUpdate = true;

    // 2. Animate subtle smoke drift from smoker
    if (this.smokeGeo) {
      const pos = this.smokeGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + delta * 0.45;
        let x = pos.getX(i) + (Math.sin(performance.now() * 0.003 + i) * delta * 0.15);
        if (y > 1.2) {
          y = 0;
          x = (Math.random() - 0.5) * 0.1;
        }
        pos.setY(i, y);
        pos.setX(i, x);
      }
      pos.needsUpdate = true;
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
