import * as THREE from 'three';
import { SoundEffects } from './SoundEffects';
import { TextureGenerator } from './TextureGenerator';
import { AssetLoader } from './AssetLoader';

export interface WorldCollider {
  min: THREE.Vector3;
  max: THREE.Vector3;
}

export class CharacterController {
  public mesh: THREE.Group;
  public handsAnchor: THREE.Group;
  public camera: THREE.PerspectiveCamera;
  public sounds: SoundEffects;

  // Spawn just inside the Farm Entrance arch facing +Z down the cobblestone promenade
  public position = new THREE.Vector3(0, 0, -12.6);
  public velocity = new THREE.Vector3();
  public rotationY = 0;
  public isFirstPerson = false;

  public keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    run: false
  };
  public joystickVector = new THREE.Vector2(0, 0);

  // Third-person camera framing looking cleanly through the full entrance arch & roof
  public cameraYaw = 0;
  public cameraPitch = 0.06;
  public cameraDistance = 11.4;

  // Rigged Humanoid Beekeeper (CesiumMan skeleton dressed in white canvas suit + attached gear)
  private riggedRoot: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private walkAction: THREE.AnimationAction | null = null;

  // Meter-scale beekeeper gear tracked to skeleton bones in character space
  private gearGroup: THREE.Group;
  private hatVeilGroup: THREE.Group;
  private backpackGroup: THREE.Group;
  private headBone: THREE.Object3D | null = null;
  private spineBone: THREE.Object3D | null = null;
  private inspectPulse = 0;

  // Lightweight fallback while GLB loads
  private fallbackGroup: THREE.Group;
  private animTimer = 0;
  private tmpVec = new THREE.Vector3();
  private tmpQuat = new THREE.Quaternion();
  private invMeshQuat = new THREE.Quaternion();

  public colliders: WorldCollider[] = [];

  private onKeyDownBound?: (e: KeyboardEvent) => void;
  private onKeyUpBound?: (e: KeyboardEvent) => void;
  private onMouseDownBound?: (e: MouseEvent) => void;
  private onMouseMoveBound?: (e: MouseEvent) => void;
  private onMouseUpBound?: (e: MouseEvent) => void;
  private onWheelBound?: (e: WheelEvent) => void;
  private onTouchStartBound?: (e: TouchEvent) => void;
  private onTouchMoveBound?: (e: TouchEvent) => void;
  private onTouchEndBound?: (e: TouchEvent) => void;

  constructor(camera: THREE.PerspectiveCamera, sounds: SoundEffects) {
    this.camera = camera;
    this.sounds = sounds;

    this.mesh = new THREE.Group();
    this.mesh.position.copy(this.position);

    this.handsAnchor = new THREE.Group();
    this.handsAnchor.position.set(0, 1.32, 0.42);
    this.mesh.add(this.handsAnchor);

    // Gear mounted in 1:1 meters directly inside this.mesh
    this.gearGroup = new THREE.Group();
    this.hatVeilGroup = this.createBeekeeperHatAndVeil();
    this.hatVeilGroup.position.set(0, 1.56, 0);
    this.backpackGroup = this.createFieldBackpack();
    this.backpackGroup.position.set(0, 1.24, -0.17);
    this.gearGroup.add(this.hatVeilGroup);
    this.gearGroup.add(this.backpackGroup);
    this.mesh.add(this.gearGroup);

    this.fallbackGroup = this.buildFallbackPlaceholder();
    this.mesh.add(this.fallbackGroup);

    this.loadRiggedBeekeeper();
    this.setupInputListeners();
  }

  private buildFallbackPlaceholder(): THREE.Group {
    const grp = new THREE.Group();
    const suitMat = new THREE.MeshStandardMaterial({ color: 0xf1eadc, roughness: 0.85 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.42, 6, 12), suitMat);
    torso.position.y = 1.22;
    torso.castShadow = true;
    grp.add(torso);
    return grp;
  }

  private loadRiggedBeekeeper(): void {
    if (typeof window === 'undefined') return;

    AssetLoader.loadFullGLTF('/models/beekeeper_human.glb')
      .then((gltf) => {
        const model = gltf.scene;
        AssetLoader.normalizeToHeight(model, 1.72);

        // Restyle humanoid mesh in soft matte off-white cotton canvas suit
        const canvasSuitMat = new THREE.MeshStandardMaterial({
          color: 0xe6ddd0,
          roughness: 0.92,
          metalness: 0.0,
          envMapIntensity: 0.45
        });

        model.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false; // Prevent skinned mesh frustum culling glitches
            mesh.material = canvasSuitMat;
          }
        });

        this.headBone = model.getObjectByName('Skeleton_neck_joint_2') || model.getObjectByName('Skeleton_neck_joint_1') || null;
        this.spineBone = model.getObjectByName('Skeleton_torso_joint_2') || model.getObjectByName('Skeleton_torso_joint_1') || null;

        this.riggedRoot = model;
        this.riggedRoot.visible = !this.isFirstPerson;
        this.mesh.add(model);
        this.fallbackGroup.visible = false;

        if (gltf.animations && gltf.animations.length > 0) {
          this.mixer = new THREE.AnimationMixer(model);
          this.walkAction = this.mixer.clipAction(gltf.animations[0]);
          this.walkAction.play();
          // Start in neutral standing pose
          this.walkAction.time = 0.35;
          this.mixer.update(0);
        }
      })
      .catch((err) => {
        console.warn('Rigged beekeeper load failed:', err);
      });
  }

  private createBeekeeperHatAndVeil(): THREE.Group {
    const hatGroup = new THREE.Group();
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xefe8d8, roughness: 0.78 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x2a2117, roughness: 0.75 });

    const hatProfile = [
      new THREE.Vector2(0.0, 0.21),
      new THREE.Vector2(0.12, 0.2),
      new THREE.Vector2(0.14, 0.09),
      new THREE.Vector2(0.32, 0.055),
      new THREE.Vector2(0.35, 0.05)
    ];
    const hatMesh = new THREE.Mesh(new THREE.LatheGeometry(hatProfile, 28), hatMat);
    hatMesh.castShadow = true;
    hatGroup.add(hatMesh);

    const hatBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.138, 0.145, 0.025, 24),
      bandMat
    );
    hatBand.position.y = 0.105;
    hatGroup.add(hatBand);

    const veilTex = TextureGenerator.createVeilMeshTexture();
    const veilMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.2, 0.27, 24, 1, true),
      new THREE.MeshStandardMaterial({
        map: veilTex,
        transparent: true,
        alphaTest: 0.14,
        opacity: 0.76,
        roughness: 0.85,
        side: THREE.DoubleSide
      })
    );
    veilMesh.position.y = -0.07;
    hatGroup.add(veilMesh);

    return hatGroup;
  }

  private createFieldBackpack(): THREE.Group {
    const packGroup = new THREE.Group();
    const packMat = new THREE.MeshStandardMaterial({ color: 0x262925, roughness: 0.78 });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd49b38,
      metalness: 0.85,
      roughness: 0.28
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.15), packMat);
    body.castShadow = true;
    packGroup.add(body);

    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.1, 0.165), packMat);
    flap.position.set(0, 0.15, -0.005);
    flap.castShadow = true;
    packGroup.add(flap);

    [-0.165, 0.165].forEach((sx) => {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.19, 0.095), packMat);
      pouch.position.set(sx, -0.04, 0);
      packGroup.add(pouch);
    });

    [-0.075, 0.075].forEach((bx) => {
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.032, 0.02), brassMat);
      buckle.position.set(bx, 0.08, -0.088);
      packGroup.add(buckle);

      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.022, 6, 14, Math.PI), packMat);
      strap.rotation.y = Math.PI / 2;
      strap.position.set(bx * 1.35, 0.12, 0.12);
      packGroup.add(strap);
    });

    return packGroup;
  }

  public playInspectGesture(): void {
    this.inspectPulse = 0.45;
  }

  private isUIBlockingInput(): boolean {
    if (typeof document === 'undefined') return false;
    const activeEl = document.activeElement as HTMLElement | null;
    if (
      activeEl &&
      (activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        activeEl.tagName === 'SELECT')
    ) {
      return true;
    }
    const blockingIds = ['cartDrawer', 'ordersDrawer', 'checkoutModalOverlay', 'authModalOverlay'];
    return blockingIds.some((id) => document.getElementById(id)?.classList.contains('active'));
  }

  private setupInputListeners(): void {
    if (typeof window === 'undefined') return;

    this.onKeyDownBound = (e: KeyboardEvent) => {
      if (this.isUIBlockingInput()) return;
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
    this.onWheelBound = (e: WheelEvent) => {
      if ((e.target as HTMLElement).tagName === 'CANVAS' && !this.isFirstPerson) {
        this.cameraDistance = Math.max(2.4, Math.min(13.0, this.cameraDistance + e.deltaY * 0.003));
      }
    };

    window.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    window.addEventListener('wheel', this.onWheelBound, { passive: true });

    let lookTouchId: number | null = null;
    let prevTouchX = 0;
    let prevTouchY = 0;

    this.onTouchStartBound = (e: TouchEvent) => {
      if ((e.target as HTMLElement).tagName === 'CANVAS') {
        for (let i = 0; i < e.touches.length; i++) {
          const t = e.touches[i];
          const isJoystickRegion =
            t.clientX < window.innerWidth * 0.4 && t.clientY > window.innerHeight * 0.55;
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
        if (!active) lookTouchId = null;
      }
    };

    window.addEventListener('touchstart', this.onTouchStartBound, { passive: true });
    window.addEventListener('touchmove', this.onTouchMoveBound, { passive: true });
    window.addEventListener('touchend', this.onTouchEndBound, { passive: true });
    window.addEventListener('touchcancel', this.onTouchEndBound, { passive: true });
  }

  public teleportTo(pos: THREE.Vector3, yaw: number = 0, distance: number = 4.6): void {
    this.position.copy(pos);
    this.velocity.set(0, 0, 0);
    this.rotationY = yaw;
    this.cameraYaw = yaw;
    this.cameraPitch = 0.14;
    this.cameraDistance = distance;
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotationY;
    this.update(0.016);
  }

  public toggleCameraMode(): boolean {
    this.isFirstPerson = !this.isFirstPerson;
    this.gearGroup.visible = !this.isFirstPerson;
    if (this.riggedRoot) {
      this.riggedRoot.visible = !this.isFirstPerson;
    } else {
      this.fallbackGroup.visible = !this.isFirstPerson;
    }
    return this.isFirstPerson;
  }

  public setMovementVector(x: number, y: number, isRunning: boolean = false): void {
    this.joystickVector.set(x, y);
    this.keys.run = isRunning;
  }

  public onRotateCamera(deltaX: number, deltaY: number): void {
    const sensitivity = 0.0034;
    this.cameraYaw -= deltaX * sensitivity;
    this.cameraPitch = Math.max(-0.25, Math.min(1.05, this.cameraPitch + deltaY * sensitivity));
  }

  public update(delta: number): void {
    const isRunning = this.keys.run;
    const baseSpeed = isRunning ? 7.4 : 3.9;

    let moveForward = 0;
    let moveStrafe = 0;

    if (this.keys.forward) moveForward += 1;
    if (this.keys.backward) moveForward -= 1;
    if (this.keys.left) moveStrafe -= 1;
    if (this.keys.right) moveStrafe += 1;

    const hasKeyboardInput = moveForward !== 0 || moveStrafe !== 0;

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

      let effectiveSpeed = baseSpeed;
      if (!hasKeyboardInput && joystickLen > 0.05) {
        effectiveSpeed = baseSpeed * Math.min(1.0, Math.max(0.35, joystickLen));
      }

      const sinYaw = Math.sin(this.cameraYaw);
      const cosYaw = Math.cos(this.cameraYaw);

      const targetVx = (normStrafe * cosYaw + normForward * sinYaw) * effectiveSpeed;
      const targetVz = (-normStrafe * sinYaw + normForward * cosYaw) * effectiveSpeed;

      this.velocity.x += (targetVx - this.velocity.x) * Math.min(1, delta * 12);
      this.velocity.z += (targetVz - this.velocity.z) * Math.min(1, delta * 12);

      const targetAngle = Math.atan2(this.velocity.x, this.velocity.z);
      let angleDiff = targetAngle - this.rotationY;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      this.rotationY += angleDiff * Math.min(1, delta * 14);

      this.sounds.playFootstep(isRunning);
    } else {
      this.velocity.x *= Math.max(0, 1 - delta * 12);
      this.velocity.z *= Math.max(0, 1 - delta * 12);
      if (Math.abs(this.velocity.x) < 0.01) this.velocity.x = 0;
      if (Math.abs(this.velocity.z) < 0.01) this.velocity.z = 0;
    }

    const charRadius = 0.36;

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
    if (!collidedX) this.position.x = nextPosX;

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
    if (!collidedZ) this.position.z = nextPosZ;

    this.position.x = Math.max(-36, Math.min(36, this.position.x));
    this.position.z = Math.max(-24, Math.min(32, this.position.z));
    this.position.y = 0;

    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotationY;
    this.mesh.updateMatrixWorld(true);

    // Skeletal Walk Animation & Bone-Synced Meter-Scale Beekeeper Gear
    if (this.mixer && this.walkAction) {
      if (isMoving) {
        this.mixer.update(delta * (isRunning ? 1.85 : 1.15));
      } else {
        // Gentle idle stance breathing
        this.walkAction.time = 0.35;
        this.mixer.update(0);
      }

      if (this.headBone) {
        this.headBone.getWorldPosition(this.tmpVec);
        this.mesh.worldToLocal(this.tmpVec);
        // Keep hat & veil upright in character space (CesiumMan bone axis is rotated)
        this.hatVeilGroup.position.set(this.tmpVec.x, this.tmpVec.y + 0.04, this.tmpVec.z);
        this.hatVeilGroup.rotation.set(0, 0, 0);
      }

      if (this.spineBone) {
        this.spineBone.getWorldPosition(this.tmpVec);
        this.mesh.worldToLocal(this.tmpVec);
        this.backpackGroup.position.set(this.tmpVec.x, this.tmpVec.y + 0.04, this.tmpVec.z - 0.16);
      }
    }

    if (this.inspectPulse > 0) {
      this.inspectPulse = Math.max(0, this.inspectPulse - delta);
      this.hatVeilGroup.rotation.x += Math.sin(this.inspectPulse * Math.PI * 2) * 0.12;
    } else if (!isMoving) {
      this.animTimer += delta * 2.2;
      this.hatVeilGroup.position.y += Math.sin(this.animTimer) * 0.004;
    }

    if (this.isFirstPerson) {
      this.camera.position.set(this.position.x, this.position.y + 1.62, this.position.z);
      const camTarget = new THREE.Vector3(
        this.position.x + Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch),
        this.position.y + 1.62 - Math.sin(this.cameraPitch),
        this.position.z + Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch)
      );
      this.camera.lookAt(camTarget);
    } else {
      const desiredOffset = new THREE.Vector3(
        -Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * this.cameraDistance,
        Math.sin(this.cameraPitch) * this.cameraDistance + 1.48,
        -Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * this.cameraDistance
      );
      const targetCamPos = this.position.clone().add(desiredOffset);

      for (const c of this.colliders) {
        if (
          targetCamPos.x > c.min.x - 0.25 &&
          targetCamPos.x < c.max.x + 0.25 &&
          targetCamPos.y < c.max.y + 0.2 &&
          targetCamPos.z > c.min.z - 0.25 &&
          targetCamPos.z < c.max.z + 0.25
        ) {
          targetCamPos.lerp(new THREE.Vector3(this.position.x, this.position.y + 1.6, this.position.z), 0.45);
          break;
        }
      }

      this.camera.position.copy(targetCamPos);
      this.camera.lookAt(
        new THREE.Vector3(
          this.position.x + Math.sin(this.cameraYaw) * 0.4,
          this.position.y + 1.32,
          this.position.z + Math.cos(this.cameraYaw) * 0.4
        )
      );
    }
  }

  public dispose(): void {
    if (typeof window !== 'undefined') {
      if (this.onKeyDownBound) window.removeEventListener('keydown', this.onKeyDownBound);
      if (this.onKeyUpBound) window.removeEventListener('keyup', this.onKeyUpBound);
      if (this.onMouseDownBound) window.removeEventListener('mousedown', this.onMouseDownBound);
      if (this.onMouseMoveBound) window.removeEventListener('mousemove', this.onMouseMoveBound);
      if (this.onMouseUpBound) window.removeEventListener('mouseup', this.onMouseUpBound);
      if (this.onWheelBound) window.removeEventListener('wheel', this.onWheelBound);
      if (this.onTouchStartBound) window.removeEventListener('touchstart', this.onTouchStartBound);
      if (this.onTouchMoveBound) window.removeEventListener('touchmove', this.onTouchMoveBound);
      if (this.onTouchEndBound) {
        window.removeEventListener('touchend', this.onTouchEndBound);
        window.removeEventListener('touchcancel', this.onTouchEndBound);
      }
    }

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
