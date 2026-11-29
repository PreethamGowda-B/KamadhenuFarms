import * as THREE from 'three';
import { SoundEffects } from './SoundEffects';

export interface WorldCollider {
  min: THREE.Vector3;
  max: THREE.Vector3;
}

export class CharacterController {
  public mesh: THREE.Group;
  public handsAnchor: THREE.Group;
  public camera: THREE.PerspectiveCamera;
  public sounds: SoundEffects;

  // Position and velocity
  public position = new THREE.Vector3(0, 0, 14); // Start near entrance
  public velocity = new THREE.Vector3();
  public rotationY = 0;
  public isFirstPerson = false;

  // Input states
  public keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    run: false,
  };
  public joystickVector = new THREE.Vector2(0, 0); // For mobile [-1 to 1]

  // Camera angles
  public cameraYaw = 0;
  public cameraPitch = 0.22; // In radians
  public cameraDistance = 4.2; // 3rd person distance

  // Character body parts for procedural walking animation
  private leftLeg: THREE.Mesh;
  private rightLeg: THREE.Mesh;
  private leftArm: THREE.Mesh;
  private rightArm: THREE.Mesh;
  private torso: THREE.Mesh;
  private headGroup: THREE.Group;
  private animTimer = 0;

  // Colliders for collision detection
  public colliders: WorldCollider[] = [];

  constructor(camera: THREE.PerspectiveCamera, sounds: SoundEffects) {
    this.camera = camera;
    this.sounds = sounds;

    // Create full character group
    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);

    // Beekeeper Suit Material (Clean canvas white / organic cotton)
    const suitMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.75,
      metalness: 0.05,
    });
    const bootMat = new THREE.MeshStandardMaterial({
      color: '#332211',
      roughness: 0.6,
      metalness: 0.1,
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      color: '#d4a359', // Golden leather bee gloves
      roughness: 0.5,
    });

    // 1. Torso (Beekeeper tunic)
    const torsoGeo = new THREE.BoxGeometry(0.55, 0.75, 0.32);
    this.torso = new THREE.Mesh(torsoGeo, suitMat);
    this.torso.position.y = 1.05;
    this.torso.castShadow = true;
    this.mesh.add(this.torso);

    // 2. Head with Round Beekeeper Hat & Dark Fine Mesh Veil
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.62, 0);

    // Head inner
    const headGeo = new THREE.SphereGeometry(0.18, 12, 12);
    const headMat = new THREE.MeshStandardMaterial({ color: '#f3c59a', roughness: 0.6 });
    const head = new THREE.Mesh(headGeo, headMat);
    this.headGroup.add(head);

    // Wide brim bee hat
    const hatBrimGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.03, 16);
    const hatCrownGeo = new THREE.CylinderGeometry(0.22, 0.24, 0.16, 16);
    const hatBrim = new THREE.Mesh(hatBrimGeo, suitMat);
    hatBrim.position.y = 0.14;
    const hatCrown = new THREE.Mesh(hatCrownGeo, suitMat);
    hatCrown.position.y = 0.22;
    this.headGroup.add(hatBrim);
    this.headGroup.add(hatCrown);

    // Protective mesh veil cylinder
    const veilGeo = new THREE.CylinderGeometry(0.32, 0.34, 0.42, 16, 1, true);
    const veilMat = new THREE.MeshStandardMaterial({
      color: '#1a1a1a',
      transparent: true,
      opacity: 0.65,
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    const veil = new THREE.Mesh(veilGeo, veilMat);
    veil.position.y = 0.02;
    this.headGroup.add(veil);
    this.mesh.add(this.headGroup);

    // 3. Legs and Boots
    const legGeo = new THREE.BoxGeometry(0.2, 0.68, 0.22);
    this.leftLeg = new THREE.Mesh(legGeo, suitMat);
    this.leftLeg.position.set(-0.16, 0.45, 0);
    this.leftLeg.castShadow = true;

    this.rightLeg = new THREE.Mesh(legGeo, suitMat);
    this.rightLeg.position.set(0.16, 0.45, 0);
    this.rightLeg.castShadow = true;

    // Boots
    const bootGeo = new THREE.BoxGeometry(0.22, 0.18, 0.3);
    const leftBoot = new THREE.Mesh(bootGeo, bootMat);
    leftBoot.position.set(0, -0.28, 0.04);
    this.leftLeg.add(leftBoot);

    const rightBoot = new THREE.Mesh(bootGeo, bootMat);
    rightBoot.position.set(0, -0.28, 0.04);
    this.rightLeg.add(rightBoot);

    this.mesh.add(this.leftLeg);
    this.mesh.add(this.rightLeg);

    // 4. Arms with Gloves
    const armGeo = new THREE.BoxGeometry(0.16, 0.62, 0.18);
    this.leftArm = new THREE.Mesh(armGeo, suitMat);
    this.leftArm.position.set(-0.38, 1.05, 0);
    this.leftArm.castShadow = true;

    this.rightArm = new THREE.Mesh(armGeo, suitMat);
    this.rightArm.position.set(0.38, 1.05, 0);
    this.rightArm.castShadow = true;

    // Gloves
    const gloveGeo = new THREE.BoxGeometry(0.18, 0.22, 0.2);
    const leftGlove = new THREE.Mesh(gloveGeo, gloveMat);
    leftGlove.position.set(0, -0.25, 0);
    this.leftArm.add(leftGlove);

    const rightGlove = new THREE.Mesh(gloveGeo, gloveMat);
    rightGlove.position.set(0, -0.25, 0);
    this.rightArm.add(rightGlove);

    this.mesh.add(this.leftArm);
    this.mesh.add(this.rightArm);

    // Hands anchor where carried objects attach
    this.handsAnchor = new THREE.Group();
    this.handsAnchor.position.set(0, 1.0, 0.35);
    this.mesh.add(this.handsAnchor);

    this.setupListeners();
  }

  private setupListeners(): void {
    if (typeof window === 'undefined') return;

    window.addEventListener('keydown', (e) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          this.keys.forward = true;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.keys.backward = true;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.keys.left = true;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.keys.right = true;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.keys.run = true;
          break;
        case 'KeyV':
          this.toggleCameraMode();
          break;
      }
    });

    window.addEventListener('keyup', (e) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          this.keys.forward = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.keys.backward = false;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.keys.left = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.keys.right = false;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.keys.run = false;
          break;
      }
    });
  }

  public toggleCameraMode(): boolean {
    this.isFirstPerson = !this.isFirstPerson;
    // Hide character mesh in first person to avoid clipping view
    this.mesh.traverse((child) => {
      if (child !== this.mesh && child !== this.handsAnchor) {
        child.visible = !this.isFirstPerson;
      }
    });
    return this.isFirstPerson;
  }

  public setMovementVector(x: number, y: number, isRunning: boolean = false): void {
    this.joystickVector.set(x, y);
    this.keys.run = isRunning;
  }

  /**
   * Handle mouse or touch camera orbit/look drag
   */
  public onRotateCamera(deltaX: number, deltaY: number): void {
    const sensitivity = 0.0035;
    this.cameraYaw -= deltaX * sensitivity;
    this.cameraPitch = Math.max(-0.4, Math.min(1.15, this.cameraPitch + deltaY * sensitivity));
  }

  /**
   * Update character physics, movement, and procedural limb animations
   */
  public update(delta: number): void {
    // Determine movement direction relative to camera yaw
    let moveX = 0;
    let moveZ = 0;

    if (this.keys.forward) moveZ += 1;
    if (this.keys.backward) moveZ -= 1;
    if (this.keys.left) moveX -= 1;
    if (this.keys.right) moveX += 1;

    // Add joystick input
    if (this.joystickVector.lengthSq() > 0.01) {
      moveX += this.joystickVector.x;
      moveZ += -this.joystickVector.y;
    }

    const inputLen = Math.sqrt(moveX * moveX + moveZ * moveZ);
    const isMoving = inputLen > 0.05;

    if (isMoving) {
      const normX = moveX / Math.max(1, inputLen);
      const normZ = moveZ / Math.max(1, inputLen);

      // Camera-relative angle
      const inputAngle = Math.atan2(normX, normZ);
      const targetAngle = this.cameraYaw + inputAngle;

      // Smooth rotate towards movement heading
      let diff = targetAngle - this.rotationY;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      this.rotationY += diff * Math.min(1, delta * 12);
      this.mesh.rotation.y = this.rotationY;

      // Speed
      const isRunning = this.keys.run || inputLen > 0.85;
      const speed = isRunning ? 6.2 : 3.4;

      const forwardX = Math.sin(targetAngle) * speed;
      const forwardZ = Math.cos(targetAngle) * speed;

      // Collision detection with farm structures
      const nextX = this.position.x + forwardX * delta;
      const nextZ = this.position.z + forwardZ * delta;

      if (!this.checkCollision(nextX, this.position.z)) {
        this.position.x = nextX;
      }
      if (!this.checkCollision(this.position.x, nextZ)) {
        this.position.z = nextZ;
      }

      // Constrain inside farm boundaries
      this.position.x = Math.max(-38, Math.min(38, this.position.x));
      this.position.z = Math.max(-42, Math.min(38, this.position.z));

      // Procedural walking/running gait
      this.animTimer += delta * (isRunning ? 13 : 8.5);
      const stride = Math.sin(this.animTimer);
      const armStride = Math.cos(this.animTimer);

      this.leftLeg.rotation.x = stride * (isRunning ? 0.75 : 0.5);
      this.rightLeg.rotation.x = -stride * (isRunning ? 0.75 : 0.5);
      this.leftArm.rotation.x = -armStride * (isRunning ? 0.65 : 0.4);
      this.rightArm.rotation.x = armStride * (isRunning ? 0.65 : 0.4);
      this.torso.position.y = 1.05 + Math.abs(stride) * 0.05;

      this.sounds.playFootstep(isRunning);
    } else {
      // Idle breathing decay
      this.animTimer += delta * 2.5;
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0, delta * 10);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0, delta * 10);
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 0, delta * 10);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0, delta * 10);
      this.torso.position.y = 1.05 + Math.sin(this.animTimer) * 0.012;
    }

    this.mesh.position.copy(this.position);

    // Update Camera position
    if (this.isFirstPerson) {
      // Eye level camera
      this.camera.position.set(this.position.x, this.position.y + 1.62, this.position.z);
      const lookTarget = new THREE.Vector3(
        this.position.x + Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * 10,
        this.position.y + 1.62 + Math.sin(this.cameraPitch) * 10,
        this.position.z + Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * 10
      );
      this.camera.lookAt(lookTarget);
    } else {
      // Third person spring-arm camera
      const targetFocus = new THREE.Vector3(this.position.x, this.position.y + 1.4, this.position.z);
      const camX = targetFocus.x - Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * this.cameraDistance;
      const camY = targetFocus.y + Math.sin(this.cameraPitch) * this.cameraDistance;
      const camZ = targetFocus.z - Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * this.cameraDistance;

      this.camera.position.set(camX, Math.max(0.6, camY), camZ);
      this.camera.lookAt(targetFocus);
    }
  }

  private checkCollision(x: number, z: number): boolean {
    const radius = 0.45;
    for (const c of this.colliders) {
      if (
        x + radius > c.min.x &&
        x - radius < c.max.x &&
        z + radius > c.min.z &&
        z - radius < c.max.z
      ) {
        return true;
      }
    }
    return false;
  }

  public dispose(): void {
    // Remove geometry & materials
    this.mesh.traverse((obj) => {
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
