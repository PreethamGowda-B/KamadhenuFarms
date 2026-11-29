import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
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

  // Position and velocity (spawn near farm entrance along cobblestone path)
  public position = new THREE.Vector3(0, 0, -6);
  public velocity = new THREE.Vector3();
  public rotationY = 0;
  public isFirstPerson = false;

  // Input states
  public keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    run: false
  };
  public joystickVector = new THREE.Vector2(0, 0);

  // Camera angles
  public cameraYaw = 0;
  public cameraPitch = 0.22;
  public cameraDistance = 4.2;

  // Detailed Character Anatomy
  private pelvis: THREE.Group;
  private torso: THREE.Mesh;
  private headGroup: THREE.Group;
  private hatBrim: THREE.Mesh;
  private meshVeil: THREE.Mesh;
  private leftLegUpper: THREE.Group;
  private leftLegLower: THREE.Mesh;
  private rightLegUpper: THREE.Group;
  private rightLegLower: THREE.Mesh;
  private leftArmUpper: THREE.Group;
  private leftArmLower: THREE.Mesh;
  private rightArmUpper: THREE.Group;
  private rightArmLower: THREE.Mesh;

  // Rigged Skeletal Beekeeper Model
  private riggedModel: THREE.Group | null = null;
  private animationMixer: THREE.AnimationMixer | null = null;
  private walkAction: THREE.AnimationAction | null = null;

  private animTimer = 0;
  public colliders: WorldCollider[] = [];

  constructor(camera: THREE.PerspectiveCamera, sounds: SoundEffects) {
    this.camera = camera;
    this.sounds = sounds;

    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);

    // 1. Physically-Accurate Beekeeper Protective Cotton Suit Material
    const suitMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.82,
      metalness: 0.04
    });
    const bootMat = new THREE.MeshStandardMaterial({
      color: 0x2b1d0c, // Dark oiled leather
      roughness: 0.65,
      metalness: 0.1
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      color: 0xd49b3d, // Thick golden-yellow bee handling leather
      roughness: 0.45,
      metalness: 0.15
    });
    const zipperMat = new THREE.MeshStandardMaterial({
      color: 0xd97706, // Brass front zipper strip
      metalness: 0.85,
      roughness: 0.3
    });

    // 2. Pelvis / Hips Root Group
    this.pelvis = new THREE.Group();
    this.pelvis.position.y = 0.95;
    this.mesh.add(this.pelvis);

    // 3. Torso / Jacket
    const torsoGeo = new THREE.CylinderGeometry(0.24, 0.22, 0.68, 12);
    this.torso = new THREE.Mesh(torsoGeo, suitMat);
    this.torso.position.y = 0.34;
    this.torso.castShadow = true;
    this.pelvis.add(this.torso);

    // Brass Zipper along chest
    const zipGeo = new THREE.BoxGeometry(0.02, 0.65, 0.02);
    const zipper = new THREE.Mesh(zipGeo, zipperMat);
    zipper.position.set(0, 0.34, 0.23);
    this.pelvis.add(zipper);

    // Suit pockets on chest
    const pocketGeo = new THREE.BoxGeometry(0.12, 0.12, 0.02);
    [-0.1, 0.1].forEach((px) => {
      const pocket = new THREE.Mesh(pocketGeo, suitMat);
      pocket.position.set(px, 0.42, 0.23);
      this.pelvis.add(pocket);
    });

    // 4. Head, Hat & Beekeeping Mesh Veil
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.74, 0);
    this.pelvis.add(this.headGroup);

    // Head core
    const headGeo = new THREE.SphereGeometry(0.13, 16, 16);
    const headMat = new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.6 });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 0.12;
    this.headGroup.add(head);

    // Wide Reinforced Beekeeper Sun Hat Brim
    const brimGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.02, 24);
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.75 });
    this.hatBrim = new THREE.Mesh(brimGeo, hatMat);
    this.hatBrim.position.y = 0.24;
    this.hatBrim.castShadow = true;
    this.headGroup.add(this.hatBrim);

    // Hat Crown
    const crownGeo = new THREE.CylinderGeometry(0.20, 0.22, 0.14, 16);
    const crown = new THREE.Mesh(crownGeo, hatMat);
    crown.position.y = 0.31;
    crown.castShadow = true;
    this.headGroup.add(crown);

    // Cylindrical Translucent Hexagonal Protective Mesh Veil
    const veilGeo = new THREE.CylinderGeometry(0.24, 0.32, 0.38, 16, 1, true);
    const veilMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      transparent: true,
      opacity: 0.72,
      roughness: 0.9,
      side: THREE.DoubleSide
    });
    this.meshVeil = new THREE.Mesh(veilGeo, veilMat);
    this.meshVeil.position.y = 0.10;
    this.headGroup.add(this.meshVeil);

    // Dark face visibility screen panel in front of eyes
    const screenGeo = new THREE.PlaneGeometry(0.18, 0.12);
    const screenMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide
    });
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.set(0, 0.12, 0.25);
    this.headGroup.add(screen);

    // 5. Left & Right Articulated Legs
    // Left Leg
    this.leftLegUpper = new THREE.Group();
    this.leftLegUpper.position.set(-0.12, 0, 0);
    this.pelvis.add(this.leftLegUpper);

    const legUpperGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.45, 8);
    const leftThigh = new THREE.Mesh(legUpperGeo, suitMat);
    leftThigh.position.y = -0.22;
    leftThigh.castShadow = true;
    this.leftLegUpper.add(leftThigh);

    const legLowerGeo = new THREE.CylinderGeometry(0.08, 0.07, 0.45, 8);
    this.leftLegLower = new THREE.Mesh(legLowerGeo, suitMat);
    this.leftLegLower.position.set(0, -0.45, 0);
    this.leftLegLower.castShadow = true;
    this.leftLegUpper.add(this.leftLegLower);

    // Left Boot
    const bootGeo = new THREE.BoxGeometry(0.12, 0.14, 0.22);
    const leftBoot = new THREE.Mesh(bootGeo, bootMat);
    leftBoot.position.set(0, -0.22, 0.05);
    leftBoot.castShadow = true;
    this.leftLegLower.add(leftBoot);

    // Right Leg
    this.rightLegUpper = new THREE.Group();
    this.rightLegUpper.position.set(0.12, 0, 0);
    this.pelvis.add(this.rightLegUpper);

    const rightThigh = new THREE.Mesh(legUpperGeo, suitMat);
    rightThigh.position.y = -0.22;
    rightThigh.castShadow = true;
    this.rightLegUpper.add(rightThigh);

    this.rightLegLower = new THREE.Mesh(legLowerGeo, suitMat);
    this.rightLegLower.position.set(0, -0.45, 0);
    this.rightLegLower.castShadow = true;
    this.rightLegUpper.add(this.rightLegLower);

    const rightBoot = new THREE.Mesh(bootGeo, bootMat);
    rightBoot.position.set(0, -0.22, 0.05);
    rightBoot.castShadow = true;
    this.rightLegLower.add(rightBoot);

    // 6. Left & Right Articulated Arms
    const armUpperGeo = new THREE.CylinderGeometry(0.07, 0.065, 0.36, 8);
    const armLowerGeo = new THREE.CylinderGeometry(0.065, 0.06, 0.34, 8);
    const gloveGeo = new THREE.BoxGeometry(0.08, 0.12, 0.11);

    // Left Arm
    this.leftArmUpper = new THREE.Group();
    this.leftArmUpper.position.set(-0.28, 0.60, 0);
    this.pelvis.add(this.leftArmUpper);

    const leftBicep = new THREE.Mesh(armUpperGeo, suitMat);
    leftBicep.position.y = -0.18;
    leftBicep.castShadow = true;
    this.leftArmUpper.add(leftBicep);

    this.leftArmLower = new THREE.Mesh(armLowerGeo, suitMat);
    this.leftArmLower.position.set(0, -0.34, 0);
    this.leftArmLower.castShadow = true;
    this.leftArmUpper.add(this.leftArmLower);

    const leftGlove = new THREE.Mesh(gloveGeo, gloveMat);
    leftGlove.position.set(0, -0.16, 0.02);
    leftGlove.castShadow = true;
    this.leftArmLower.add(leftGlove);

    // Right Arm
    this.rightArmUpper = new THREE.Group();
    this.rightArmUpper.position.set(0.28, 0.60, 0);
    this.pelvis.add(this.rightArmUpper);

    const rightBicep = new THREE.Mesh(armUpperGeo, suitMat);
    rightBicep.position.y = -0.18;
    rightBicep.castShadow = true;
    this.rightArmUpper.add(rightBicep);

    this.rightArmLower = new THREE.Mesh(armLowerGeo, suitMat);
    this.rightArmLower.position.set(0, -0.34, 0);
    this.rightArmLower.castShadow = true;
    this.rightArmUpper.add(this.rightArmLower);

    const rightGlove = new THREE.Mesh(gloveGeo, gloveMat);
    rightGlove.position.set(0, -0.16, 0.02);
    rightGlove.castShadow = true;
    this.rightArmLower.add(rightGlove);

    // 7. Hands Anchor for Held Objects
    this.handsAnchor = new THREE.Group();
    this.handsAnchor.position.set(0, 0.45, 0.42);
    this.pelvis.add(this.handsAnchor);

    this.loadRiggedBeekeeper();
    this.setupKeyboardListeners();
  }

  private loadRiggedBeekeeper(): void {
    if (typeof window === 'undefined') return;

    const gltfLoader = new GLTFLoader();
    gltfLoader.load(
      '/models/beekeeper_human.glb',
      (gltf) => {
        const model = gltf.scene;
        model.scale.set(0.95, 0.95, 0.95);
        model.position.set(0, 0, 0);

        // Preserve the model's own embedded materials – do NOT overwrite them.
        // Only enable shadows on every skinned mesh.
        model.traverse((child) => {
          if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
            const skinned = child as THREE.SkinnedMesh;
            skinned.castShadow = true;
            skinned.receiveShadow = true;
            // Materials are intentionally left as-is from the GLB.
          }
        });

        // Overlay beekeeper hat, crown and veil on top of whatever the GLB looks like
        const hatGroup = new THREE.Group();
        const hatMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.75 });
        const brimGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.02, 24);
        const brim = new THREE.Mesh(brimGeo, hatMat);
        brim.position.y = 1.68;
        hatGroup.add(brim);

        const crownGeo = new THREE.CylinderGeometry(0.20, 0.22, 0.14, 16);
        const crown = new THREE.Mesh(crownGeo, hatMat);
        crown.position.y = 1.76;
        hatGroup.add(crown);

        const veilGeo = new THREE.CylinderGeometry(0.32, 0.35, 0.45, 16, 1, true);
        const veilMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          roughness: 0.5,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide
        });
        const veil = new THREE.Mesh(veilGeo, veilMat);
        veil.position.y = 1.48;
        hatGroup.add(veil);

        model.add(hatGroup);

        this.riggedModel = model;
        this.mesh.add(model);

        // Hide procedural fallback geometry — rigged model is now active
        this.pelvis.visible = false;

        // Skeletal animation mixer
        if (gltf.animations && gltf.animations.length > 0) {
          this.animationMixer = new THREE.AnimationMixer(model);
          this.walkAction = this.animationMixer.clipAction(gltf.animations[0]);
          this.walkAction.play();
        }
      },
      undefined,
      (err) => {
        // GLB failed to load — procedural beekeeper is already built and visible.
        console.warn('Beekeeper GLB unavailable, using procedural beekeeper avatar:', err);
        // Ensure procedural character remains visible
        this.pelvis.visible = true;
      }
    );
  }

  // Bound event listeners for clean disposal
  private onKeyDownBound?: (e: KeyboardEvent) => void;
  private onKeyUpBound?: (e: KeyboardEvent) => void;
  private onMouseDownBound?: (e: MouseEvent) => void;
  private onMouseMoveBound?: (e: MouseEvent) => void;
  private onMouseUpBound?: (e: MouseEvent) => void;
  private onTouchStartBound?: (e: TouchEvent) => void;
  private onTouchMoveBound?: (e: TouchEvent) => void;
  private onTouchEndBound?: (e: TouchEvent) => void;

  private setupKeyboardListeners(): void {
    if (typeof window === 'undefined') return;

    this.onKeyDownBound = (e: KeyboardEvent) => {
      // Ignore keystrokes inside text inputs or textareas
      const targetTag = (e.target as HTMLElement)?.tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') return;

      const code = e.code;
      const key = e.key?.toLowerCase();

      if (code === 'KeyW' || code === 'ArrowUp' || key === 'w' || key === 'arrowup') {
        this.keys.forward = true;
      } else if (code === 'KeyS' || code === 'ArrowDown' || key === 's' || key === 'arrowdown') {
        this.keys.backward = true;
      } else if (code === 'KeyA' || code === 'ArrowLeft' || key === 'a' || key === 'arrowleft') {
        this.keys.left = true;
      } else if (code === 'KeyD' || code === 'ArrowRight' || key === 'd' || key === 'arrowright') {
        this.keys.right = true;
      } else if (code === 'ShiftLeft' || code === 'ShiftRight' || key === 'shift') {
        this.keys.run = true;
      } else if (code === 'KeyV' || key === 'v') {
        this.toggleCameraMode();
      }
    };

    this.onKeyUpBound = (e: KeyboardEvent) => {
      const code = e.code;
      const key = e.key?.toLowerCase();

      if (code === 'KeyW' || code === 'ArrowUp' || key === 'w' || key === 'arrowup') {
        this.keys.forward = false;
      } else if (code === 'KeyS' || code === 'ArrowDown' || key === 's' || key === 'arrowdown') {
        this.keys.backward = false;
      } else if (code === 'KeyA' || code === 'ArrowLeft' || key === 'a' || key === 'arrowleft') {
        this.keys.left = false;
      } else if (code === 'KeyD' || code === 'ArrowRight' || key === 'd' || key === 'arrowright') {
        this.keys.right = false;
      } else if (code === 'ShiftLeft' || code === 'ShiftRight' || key === 'shift') {
        this.keys.run = false;
      }
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);

    // Desktop Mouse Drag for Camera Orbit
    let isMouseDown = false;
    let prevMouseX = 0;
    let prevMouseY = 0;

    this.onMouseDownBound = (e: MouseEvent) => {
      if ((e.target as HTMLElement).tagName === 'CANVAS') {
        isMouseDown = true;
        prevMouseX = e.clientX;
        prevMouseY = e.clientY;
      }
    };

    this.onMouseUpBound = () => {
      isMouseDown = false;
    };

    this.onMouseMoveBound = (e: MouseEvent) => {
      if (isMouseDown) {
        const dx = e.clientX - prevMouseX;
        const dy = e.clientY - prevMouseY;
        prevMouseX = e.clientX;
        prevMouseY = e.clientY;
        this.onRotateCamera(dx, dy);
      }
    };

    window.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);

    // Mobile Touch Drag for Camera Orbit (Right side of screen, excluding bottom-left joystick)
    let lookTouchId: number | null = null;
    let prevTouchX = 0;
    let prevTouchY = 0;

    this.onTouchStartBound = (e: TouchEvent) => {
      if ((e.target as HTMLElement).tagName === 'CANVAS') {
        for (let i = 0; i < e.touches.length; i++) {
          const t = e.touches[i];
          // Bottom-left region reserved for mobile joystick
          const isJoystickRegion = t.clientX < window.innerWidth * 0.42 && t.clientY > window.innerHeight * 0.55;
          if (!isJoystickRegion && lookTouchId === null) {
            lookTouchId = t.identifier;
            prevTouchX = t.clientX;
            prevTouchY = t.clientY;
            break;
          }
        }
      }
    };

    this.onTouchMoveBound = (e: TouchEvent) => {
      if (lookTouchId !== null) {
        for (let i = 0; i < e.touches.length; i++) {
          const t = e.touches[i];
          if (t.identifier === lookTouchId) {
            const dx = t.clientX - prevTouchX;
            const dy = t.clientY - prevTouchY;
            prevTouchX = t.clientX;
            prevTouchY = t.clientY;
            this.onRotateCamera(dx, dy);
            break;
          }
        }
      }
    };

    this.onTouchEndBound = (e: TouchEvent) => {
      if (lookTouchId !== null) {
        let active = false;
        for (let i = 0; i < e.touches.length; i++) {
          if (e.touches[i].identifier === lookTouchId) {
            active = true;
            break;
          }
        }
        if (!active) {
          lookTouchId = null;
        }
      }
    };

    window.addEventListener('touchstart', this.onTouchStartBound, { passive: true });
    window.addEventListener('touchmove', this.onTouchMoveBound, { passive: true });
    window.addEventListener('touchend', this.onTouchEndBound, { passive: true });
    window.addEventListener('touchcancel', this.onTouchEndBound, { passive: true });
  }

  public toggleCameraMode(): boolean {
    this.isFirstPerson = !this.isFirstPerson;
    if (this.riggedModel) {
      this.riggedModel.visible = !this.isFirstPerson;
    }
    this.mesh.traverse((child) => {
      if (child !== this.mesh && child !== this.handsAnchor && child !== this.riggedModel) {
        if (this.riggedModel && child === this.pelvis) {
          child.visible = false;
        } else {
          child.visible = !this.isFirstPerson && !this.riggedModel;
        }
      }
    });
    return this.isFirstPerson;
  }

  public setMovementVector(x: number, y: number, isRunning: boolean = false): void {
    this.joystickVector.set(x, y);
    this.keys.run = isRunning;
  }

  public onRotateCamera(deltaX: number, deltaY: number): void {
    const sensitivity = 0.0032;
    this.cameraYaw -= deltaX * sensitivity;
    this.cameraPitch = Math.max(-0.4, Math.min(1.15, this.cameraPitch + deltaY * sensitivity));
  }

  public update(delta: number): void {
    const isRunning = this.keys.run;
    const baseSpeed = isRunning ? 7.2 : 3.8;

    // Direction calculation based on camera orientation
    let moveForward = 0;
    let moveStrafe = 0;

    if (this.keys.forward) moveForward += 1;
    if (this.keys.backward) moveForward -= 1;
    if (this.keys.left) moveStrafe -= 1;
    if (this.keys.right) moveStrafe += 1;

    const hasKeyboardInput = moveForward !== 0 || moveStrafe !== 0;

    // Mobile Virtual Joystick input
    const joystickLen = this.joystickVector.length();
    if (joystickLen > 0.05) {
      moveStrafe += this.joystickVector.x;
      moveForward += this.joystickVector.y;
    }

    const inputLen = Math.sqrt(moveForward * moveForward + moveStrafe * moveStrafe);
    const isMoving = inputLen > 0.05;

    if (isMoving) {
      const normForward = moveForward / inputLen;
      const normStrafe = moveStrafe / inputLen;

      // Analog speed modulation for smooth joystick control
      let effectiveSpeed = baseSpeed;
      if (!hasKeyboardInput && joystickLen > 0.05) {
        effectiveSpeed = baseSpeed * Math.min(1.0, Math.max(0.35, joystickLen));
      }

      // Camera forward & right vectors
      const sinYaw = Math.sin(this.cameraYaw);
      const cosYaw = Math.cos(this.cameraYaw);

      const targetVx = (normStrafe * cosYaw + normForward * sinYaw) * effectiveSpeed;
      const targetVz = (-normStrafe * sinYaw + normForward * cosYaw) * effectiveSpeed;

      this.velocity.x += (targetVx - this.velocity.x) * Math.min(1, delta * 12);
      this.velocity.z += (targetVz - this.velocity.z) * Math.min(1, delta * 12);

      // Character body faces movement direction smoothly
      const targetAngle = Math.atan2(this.velocity.x, this.velocity.z);
      let angleDiff = targetAngle - this.rotationY;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      this.rotationY += angleDiff * Math.min(1, delta * 14);

      // Procedural walking sound
      this.sounds.playFootstep(isRunning);
    } else {
      this.velocity.x *= Math.max(0, 1 - delta * 12);
      this.velocity.z *= Math.max(0, 1 - delta * 12);
      if (Math.abs(this.velocity.x) < 0.01) this.velocity.x = 0;
      if (Math.abs(this.velocity.z) < 0.01) this.velocity.z = 0;
    }

    // Axis-independent collision detection and sliding response
    const charRadius = 0.35;

    // 1. Move along X axis independently
    const nextPosX = this.position.x + this.velocity.x * delta;
    let collidedX = false;
    for (const c of this.colliders) {
      if (
        nextPosX + charRadius > c.min.x &&
        nextPosX - charRadius < c.max.x &&
        this.position.z + charRadius > c.min.z &&
        this.position.z - charRadius < c.max.z
      ) {
        collidedX = true;
        this.velocity.x = 0;
        break;
      }
    }
    if (!collidedX) {
      this.position.x = nextPosX;
    }

    // 2. Move along Z axis independently
    const nextPosZ = this.position.z + this.velocity.z * delta;
    let collidedZ = false;
    for (const c of this.colliders) {
      if (
        this.position.x + charRadius > c.min.x &&
        this.position.x - charRadius < c.max.x &&
        nextPosZ + charRadius > c.min.z &&
        nextPosZ - charRadius < c.max.z
      ) {
        collidedZ = true;
        this.velocity.z = 0;
        break;
      }
    }
    if (!collidedZ) {
      this.position.z = nextPosZ;
    }

    // World Boundary Limits (keep character within farm grounds)
    this.position.x = Math.max(-36, Math.min(36, this.position.x));
    this.position.z = Math.max(-25, Math.min(34, this.position.z));
    this.position.y = 0; // Solid ground

    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotationY;

    // Update Skeletal Animation Mixer or Fallback Procedural Kinematics
    if (this.animationMixer) {
      if (isMoving) {
        this.animationMixer.update(delta * (isRunning ? 2.2 : 1.25));
      } else {
        this.animationMixer.update(delta * 0.05); // Idle stance breathing
      }
    } else if (isMoving) {
      this.animTimer += delta * (isRunning ? 13 : 8.5);
      const stride = Math.sin(this.animTimer);

      // Legs swing opposite to each other
      this.leftLegUpper.rotation.x = stride * 0.65;
      this.rightLegUpper.rotation.x = -stride * 0.65;

      // Knee flexing during backstride
      this.leftLegLower.rotation.x = Math.max(0, -stride * 0.5);
      this.rightLegLower.rotation.x = Math.max(0, stride * 0.5);

      // Arms swing opposite to corresponding leg (human walking reflex)
      this.leftArmUpper.rotation.x = -stride * 0.5;
      this.rightArmUpper.rotation.x = stride * 0.5;

      // Natural vertical hip bobbing and shoulder tilt
      this.pelvis.position.y = 0.95 + Math.abs(Math.sin(this.animTimer * 2)) * 0.04;
      this.pelvis.rotation.z = Math.sin(this.animTimer) * 0.025;
      this.torso.rotation.y = -Math.sin(this.animTimer) * 0.05;
    } else {
      // Idle breathing settling
      this.leftLegUpper.rotation.x *= 0.8;
      this.rightLegUpper.rotation.x *= 0.8;
      this.leftArmUpper.rotation.x *= 0.8;
      this.rightArmUpper.rotation.x *= 0.8;
      this.pelvis.position.y = 0.95;
      this.pelvis.rotation.z = 0;
      this.torso.rotation.y = 0;
    }

    // Camera Placement Logic
    if (this.isFirstPerson) {
      // First-person eye level
      this.camera.position.set(this.position.x, this.position.y + 1.55, this.position.z);
      const camTarget = new THREE.Vector3(
        this.position.x + Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch),
        this.position.y + 1.55 - Math.sin(this.cameraPitch),
        this.position.z + Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch)
      );
      this.camera.lookAt(camTarget);
    } else {
      // Third-person chase camera
      const camOffset = new THREE.Vector3(
        -Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * this.cameraDistance,
        Math.sin(this.cameraPitch) * this.cameraDistance + 1.45,
        -Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * this.cameraDistance
      );
      this.camera.position.copy(this.position).add(camOffset);
      this.camera.lookAt(new THREE.Vector3(this.position.x, this.position.y + 1.25, this.position.z));
    }
  }

  public dispose(): void {
    if (typeof window !== 'undefined') {
      if (this.onKeyDownBound) window.removeEventListener('keydown', this.onKeyDownBound);
      if (this.onKeyUpBound) window.removeEventListener('keyup', this.onKeyUpBound);
      if (this.onMouseDownBound) window.removeEventListener('mousedown', this.onMouseDownBound);
      if (this.onMouseMoveBound) window.removeEventListener('mousemove', this.onMouseMoveBound);
      if (this.onMouseUpBound) window.removeEventListener('mouseup', this.onMouseUpBound);
      if (this.onTouchStartBound) window.removeEventListener('touchstart', this.onTouchStartBound);
      if (this.onTouchMoveBound) window.removeEventListener('touchmove', this.onTouchMoveBound);
      if (this.onTouchEndBound) {
        window.removeEventListener('touchend', this.onTouchEndBound);
        window.removeEventListener('touchcancel', this.onTouchEndBound);
      }
    }

    // Clean up meshes and geometries
    this.mesh.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else if (mesh.material) {
          mesh.material.dispose();
        }
      }
    });
  }
}
