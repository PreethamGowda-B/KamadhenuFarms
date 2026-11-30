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

  // Rigged Humanoid Beekeeper (Mesh2Motion CC0 human rig dressed in canvas suit + gear)
  private riggedRoot: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private idleAction: THREE.AnimationAction | null = null;
  private walkAction: THREE.AnimationAction | null = null;
  private sprintAction: THREE.AnimationAction | null = null;
  private inspectAction: THREE.AnimationAction | null = null;
  private currentLocomotion: 'idle' | 'walk' | 'sprint' = 'idle';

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

    const linenPBR = AssetLoader.loadPBRTextureSet(
      '/textures/rough_linen/rough_linen_diff_1k.jpg',
      '/textures/rough_linen/rough_linen_nor_1k.jpg',
      '/textures/rough_linen/rough_linen_rough_1k.jpg',
      4,
      4,
      '/textures/rough_linen/rough_linen_ao_1k.jpg'
    );
    const leatherPBR = AssetLoader.loadPBRTextureSet(
      '/textures/brown_leather/brown_leather_diff_1k.jpg',
      '/textures/brown_leather/brown_leather_nor_1k.jpg',
      '/textures/brown_leather/brown_leather_rough_1k.jpg',
      3,
      3,
      '/textures/brown_leather/brown_leather_ao_1k.jpg'
    );

    const canvasSuitMat = new THREE.MeshStandardMaterial({
      normalMap: linenPBR.normal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: linenPBR.roughness,
      aoMap: linenPBR.ao,
      aoMapIntensity: 0.4,
      color: 0xf4eee2,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.42
    });

    const trouserMat = new THREE.MeshStandardMaterial({
      normalMap: linenPBR.normal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: linenPBR.roughness,
      aoMap: linenPBR.ao,
      aoMapIntensity: 0.45,
      color: 0xeae1cf,
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.38
    });

    const gloveMat = new THREE.MeshStandardMaterial({
      map: leatherPBR.diffuse,
      normalMap: leatherPBR.normal,
      roughnessMap: leatherPBR.roughness,
      color: 0x6f4a2a,
      roughness: 0.72,
      metalness: 0.04
    });

    const bootMat = new THREE.MeshStandardMaterial({
      map: leatherPBR.diffuse,
      normalMap: leatherPBR.normal,
      roughnessMap: leatherPBR.roughness,
      color: 0x3b2617,
      roughness: 0.68,
      metalness: 0.06
    });

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd19f45,
      metalness: 0.78,
      roughness: 0.32
    });

    Promise.all([
      AssetLoader.loadFullGLTF('/models/human_jay/base.glb'),
      AssetLoader.loadFullGLTF('/models/human_jay/idle-subtle.glb'),
      AssetLoader.loadFullGLTF('/models/human_jay/walk-relaxed.glb'),
      AssetLoader.loadFullGLTF('/models/human_jay/sprint.glb'),
      AssetLoader.loadFullGLTF('/models/human_jay/farm-harvest.glb')
    ])
      .then(([charGltf, idleGltf, walkGltf, sprintGltf, harvestGltf]) => {
        const model = charGltf.scene;
        AssetLoader.normalizeToHeight(model, 1.74);

        model.traverse((child: THREE.Object3D) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.frustumCulled = false;
            mesh.material = canvasSuitMat;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
          }
        });

        // Loose pleated protective cotton-canvas coverall torso jacket + center storm flap
        const spine2 = model.getObjectByName('spine_02');
        const chestBone = model.getObjectByName('spine_03');
        const makeClothLathe = (pts: [number, number][], radialSegs = 16) =>
          new THREE.LatheGeometry(
            pts.map(([r, y]) => new THREE.Vector2(r, y)),
            radialSegs
          );

        if (spine2) {
          const torsoGeo = makeClothLathe([
            [0.165, -0.08],
            [0.185, -0.01], // Waist gather fold
            [0.172, 0.05],
            [0.198, 0.14],  // Relaxed bloused chest volume
            [0.192, 0.24],
            [0.155, 0.31]
          ]);
          const looseTorso = new THREE.Mesh(torsoGeo, canvasSuitMat);
          looseTorso.scale.set(1.08, 1, 0.78);
          looseTorso.castShadow = true;
          looseTorso.receiveShadow = true;
          spine2.add(looseTorso);

          const placket = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.32, 0.02), trouserMat);
          placket.position.set(0, 0.11, 0.145);
          spine2.add(placket);
        }

        // Contoured canvas smock skirt & leather belt overlapping hip-to-thigh seam
        const pelvisBone = model.getObjectByName('pelvis') || model.getObjectByName('spine_01');
        if (pelvisBone) {
          const smockSkirt = new THREE.Mesh(
            makeClothLathe([
              [0.195, -0.09],
              [0.188, -0.01],
              [0.175, 0.08]
            ], 18),
            canvasSuitMat
          );
          smockSkirt.scale.set(1.08, 1, 0.8);
          smockSkirt.castShadow = true;
          pelvisBone.add(smockSkirt);

          const belt = new THREE.Mesh(
            new THREE.CylinderGeometry(0.176, 0.176, 0.05, 18),
            bootMat
          );
          belt.position.set(0, 0.08, 0.0);
          belt.scale.set(1.07, 1, 0.8);
          pelvisBone.add(belt);

          const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.052, 0.026), brassMat);
          buckle.position.set(0, 0.08, 0.142);
          pelvisBone.add(buckle);
        }

        // High-collar protective canvas hood neck + chest pockets on spine_03
        if (chestBone) {
          const collarRing = new THREE.Mesh(
            new THREE.CylinderGeometry(0.095, 0.125, 0.1, 16),
            canvasSuitMat
          );
          collarRing.position.set(0, 0.15, 0.0);
          chestBone.add(collarRing);
        }

        // Loose bloused canvas sleeves along upperarm_l/r and lowerarm_l/r (+Y along bone)
        const upperSleeveGeo = makeClothLathe([
          [0.068, 0.0],
          [0.082, 0.08],
          [0.074, 0.17],
          [0.084, 0.24],
          [0.068, 0.295]
        ], 14);
        const foreSleeveGeo = makeClothLathe([
          [0.066, 0.0],
          [0.078, 0.09],
          [0.068, 0.18],
          [0.072, 0.23],
          [0.052, 0.275] // Gathered wrist cuff
        ], 14);
        ['l', 'r'].forEach((side) => {
          const ua = model.getObjectByName(`upperarm_${side}`);
          if (ua) {
            const m = new THREE.Mesh(upperSleeveGeo, canvasSuitMat);
            m.castShadow = true;
            ua.add(m);
          }
          const fa = model.getObjectByName(`lowerarm_${side}`);
          if (fa) {
            const m = new THREE.Mesh(foreSleeveGeo, canvasSuitMat);
            m.castShadow = true;
            fa.add(m);
          }
        });

        // Loose pleated straight-leg canvas trousers on thigh_l/r and calf_l/r
        const thighClothGeo = makeClothLathe([
          [0.105, -0.02],
          [0.116, 0.11],
          [0.104, 0.23],
          [0.112, 0.31],
          [0.094, 0.405]
        ], 14);
        const calfClothGeo = makeClothLathe([
          [0.092, -0.01],
          [0.1, 0.1],
          [0.088, 0.19],
          [0.076, 0.24]
        ], 14);
        ['l', 'r'].forEach((side) => {
          const thighBone = model.getObjectByName(`thigh_${side}`);
          if (thighBone) {
            const tMesh = new THREE.Mesh(thighClothGeo, trouserMat);
            tMesh.castShadow = true;
            thighBone.add(tMesh);
          }
          const calfBone = model.getObjectByName(`calf_${side}`);
          if (calfBone) {
            const cMesh = new THREE.Mesh(calfClothGeo, trouserMat);
            cMesh.castShadow = true;
            calfBone.add(cMesh);
          }
        });

        // Dark oiled brown leather work boots fully enclosing ankles & feet
        [
          ['calf_l', 'foot_l'],
          ['calf_r', 'foot_r']
        ].forEach(([calfName, footName]) => {
          const calfBone = model.getObjectByName(calfName);
          if (calfBone) {
            const bootShaft = new THREE.Mesh(
              new THREE.CylinderGeometry(0.08, 0.07, 0.25, 14),
              bootMat
            );
            bootShaft.position.set(0, 0.34, 0.0);
            bootShaft.castShadow = true;
            calfBone.add(bootShaft);
          }
          const footBone = model.getObjectByName(footName);
          if (footBone) {
            const bootUpper = new THREE.Mesh(
              new THREE.CapsuleGeometry(0.068, 0.14, 8, 12),
              bootMat
            );
            bootUpper.position.set(0, 0.075, 0.01);
            bootUpper.castShadow = true;
            footBone.add(bootUpper);
          }
        });

        // Attach brown leather beekeeping gauntlets directly onto wrist/hand bones
        const leftHand = model.getObjectByName('hand_l');
        const rightHand = model.getObjectByName('hand_r');
        [leftHand, rightHand].forEach((handBone) => {
          if (!handBone) return;
          const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.16, 12), gloveMat);
          cuff.position.set(0, -0.02, 0);
          cuff.castShadow = true;
          handBone.add(cuff);
          const palm = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), gloveMat);
          palm.scale.set(0.95, 1.25, 0.72);
          palm.position.set(0, 0.055, 0);
          handBone.add(palm);
        });

        this.headBone =
          model.getObjectByName('head_leaf') ||
          model.getObjectByName('head') ||
          model.getObjectByName('neck_01') ||
          null;
        this.spineBone =
          model.getObjectByName('spine_03') || model.getObjectByName('spine_02') || null;

        model.visible = !this.isFirstPerson;
        this.riggedRoot = model;
        this.mesh.add(model);
        this.fallbackGroup.visible = false;

        this.mixer = new THREE.AnimationMixer(model);
        if (idleGltf.animations?.[0]) {
          this.idleAction = this.mixer.clipAction(idleGltf.animations[0]);
          this.idleAction.play();
        }
        if (walkGltf.animations?.[0]) {
          this.walkAction = this.mixer.clipAction(walkGltf.animations[0]);
        }
        if (sprintGltf.animations?.[0]) {
          this.sprintAction = this.mixer.clipAction(sprintGltf.animations[0]);
        }
        if (harvestGltf.animations?.[0]) {
          this.inspectAction = this.mixer.clipAction(harvestGltf.animations[0]);
          this.inspectAction.setLoop(THREE.LoopOnce, 1);
          this.inspectAction.clampWhenFinished = false;
        }
        this.currentLocomotion = 'idle';
        this.mixer.update(0.016);
      })
      .catch((err) => {
        console.warn('Mesh2Motion jay beekeeper load failed, using fallback:', err);
      });
  }

  private createBeekeeperHatAndVeil(): THREE.Group {
    const hatGroup = new THREE.Group();
    const linenPBR = AssetLoader.loadPBRTextureSet(
      '/textures/rough_linen/rough_linen_diff_1k.jpg',
      '/textures/rough_linen/rough_linen_nor_1k.jpg',
      '/textures/rough_linen/rough_linen_rough_1k.jpg',
      2,
      2
    );
    const hatMat = new THREE.MeshStandardMaterial({
      normalMap: linenPBR.normal,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: linenPBR.roughness,
      color: 0xf4ede0,
      roughness: 0.82
    });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x3b2716, roughness: 0.68 });

    const hatProfile = [
      new THREE.Vector2(0.0, 0.21),
      new THREE.Vector2(0.115, 0.2),
      new THREE.Vector2(0.135, 0.085),
      new THREE.Vector2(0.32, 0.055),
      new THREE.Vector2(0.35, 0.045)
    ];
    const hatMesh = new THREE.Mesh(new THREE.LatheGeometry(hatProfile, 30), hatMat);
    hatMesh.castShadow = true;
    hatGroup.add(hatMesh);

    const hatBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.136, 0.143, 0.026, 26),
      bandMat
    );
    hatBand.position.y = 0.105;
    hatGroup.add(hatBand);

    const veilTex = TextureGenerator.createVeilMeshTexture();
    const veilMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.245, 0.205, 0.28, 28, 1, true),
      new THREE.MeshStandardMaterial({
        map: veilTex,
        transparent: true,
        alphaTest: 0.14,
        opacity: 0.72,
        roughness: 0.85,
        side: THREE.DoubleSide
      })
    );
    veilMesh.position.y = -0.075;
    hatGroup.add(veilMesh);

    return hatGroup;
  }

  private createFieldBackpack(): THREE.Group {
    const packGroup = new THREE.Group();
    const leatherPBR = AssetLoader.loadPBRTextureSet(
      '/textures/brown_leather/brown_leather_diff_1k.jpg',
      '/textures/brown_leather/brown_leather_nor_1k.jpg',
      '/textures/brown_leather/brown_leather_rough_1k.jpg',
      2,
      2
    );
    const packMat = new THREE.MeshStandardMaterial({
      map: leatherPBR.diffuse,
      normalMap: leatherPBR.normal,
      roughnessMap: leatherPBR.roughness,
      color: 0x2f251e,
      roughness: 0.76
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd49b38,
      metalness: 0.85,
      roughness: 0.28
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.34, 0.14), packMat);
    body.castShadow = true;
    packGroup.add(body);

    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.155), packMat);
    flap.position.set(0, 0.14, -0.005);
    flap.castShadow = true;
    packGroup.add(flap);

    // Golden Kamadhenu bee emblem on center of field backpack (matching Ref #1)
    const badgeTex = TextureGenerator.createBackpackEmblemTexture();
    const emblem = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 0.11),
      new THREE.MeshStandardMaterial({
        map: badgeTex,
        transparent: true,
        alphaTest: 0.15,
        roughness: 0.35,
        metalness: 0.25
      })
    );
    emblem.position.set(0, -0.02, -0.073);
    emblem.rotation.y = Math.PI;
    packGroup.add(emblem);

    [-0.155, 0.155].forEach((sx) => {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.18, 0.09), packMat);
      pouch.position.set(sx, -0.04, 0);
      packGroup.add(pouch);
    });

    [-0.072, 0.072].forEach((bx) => {
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.03, 0.018), brassMat);
      buckle.position.set(bx, 0.075, -0.082);
      packGroup.add(buckle);

      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 6, 14, Math.PI), packMat);
      strap.rotation.y = Math.PI / 2;
      strap.position.set(bx * 1.32, 0.11, 0.11);
      packGroup.add(strap);
    });

    return packGroup;
  }

  public playInspectGesture(): void {
    this.inspectPulse = 0.65;
    if (this.inspectAction) {
      this.inspectAction.reset();
      this.inspectAction.setEffectiveWeight(1);
      this.inspectAction.play();
    }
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

  /**
   * Computes exact floor elevation for raised platforms (Showroom, Extraction, Packaging, Gazebo)
   * and outside undulating hillside terrain so boots never clip or float.
   */
  public getSurfaceHeightAt(x: number, z: number): number {
    // Showroom raised travertine platform centered at (0, 24), top y = 0.36
    const showDist = Math.hypot(x, z - 24);
    if (showDist <= 9.25) return 0.36;
    if (showDist <= 10.05) {
      return 0.36 * (1 - (showDist - 9.25) / 0.8);
    }

    // Extraction House concrete pad centered at (16, -2), 11.6 x 10.6, top y = 0.32
    const extDx = Math.abs(x - 16) - 5.8;
    const extDz = Math.abs(z + 2) - 5.3;
    const extEdgeDist = Math.max(extDx, extDz);
    if (extEdgeDist <= 0) return 0.32;
    if (extEdgeDist <= 0.65) {
      return 0.32 * (1 - extEdgeDist / 0.65);
    }

    // Packaging House concrete pad centered at (27, 8), 11.4 x 9.6, top y = 0.32
    const pkgDx = Math.abs(x - 27) - 5.7;
    const pkgDz = Math.abs(z - 8) - 4.8;
    const pkgEdgeDist = Math.max(pkgDx, pkgDz);
    if (pkgEdgeDist <= 0) return 0.32;
    if (pkgEdgeDist <= 0.65) {
      return 0.32 * (1 - pkgEdgeDist / 0.65);
    }

    // Apiary timber shade gazebo deck at (-13.6, -8.6), 6.4 x 4.4, top y = 0.12
    if (Math.abs(x + 13.6) <= 3.2 && Math.abs(z + 8.6) <= 2.2) {
      return 0.12;
    }

    // Flat estate pads & pathways match WorldEnvironment.buildTerrain()
    const dist = Math.hypot(x, z);
    const onMainPath = Math.abs(x) < 4.5 && z > -28 && z < 34;
    const onApiaryPad = x < -8 && x > -26 && z > -10 && z < 8;
    const onExtractionPad = x > 8 && x < 36 && z > -10 && z < 16;
    const onShowroomPad = dist < 13 || (Math.abs(x) < 12 && z > 14 && z < 36);
    if (onMainPath || onApiaryPad || onExtractionPad || onShowroomPad) {
      return 0;
    }

    let elevation =
      Math.sin(x * 0.06) * Math.cos(z * 0.06) * 0.42 +
      Math.sin(x * 0.15 + 1.1) * Math.cos(z * 0.13) * 0.18;
    if (dist > 34) {
      elevation += Math.pow((dist - 34) / 16, 1.55) * 2.1;
    }
    return Math.max(0, elevation);
  }

  public teleportTo(pos: THREE.Vector3, yaw: number = 0, distance: number = 4.6): void {
    const surfaceY = this.getSurfaceHeightAt(pos.x, pos.z);
    this.position.set(pos.x, surfaceY, pos.z);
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

      // Forward is (+sinYaw, +cosYaw); in Three.js Y-up right-hand coords, screen right = forward x up = (-cosYaw, +sinYaw)
      const targetVx = (normForward * sinYaw - normStrafe * cosYaw) * effectiveSpeed;
      const targetVz = (normForward * cosYaw + normStrafe * sinYaw) * effectiveSpeed;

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
    const targetSurfaceY = this.getSurfaceHeightAt(this.position.x, this.position.z);
    this.position.y += (targetSurfaceY - this.position.y) * Math.min(1, delta * 22);

    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.rotationY;
    this.mesh.updateMatrixWorld(true);

    // Skeletal Locomotion Animation & Bone-Synced Meter-Scale Beekeeper Gear
    if (this.mixer) {
      const desiredState: 'idle' | 'walk' | 'sprint' = isMoving
        ? isRunning && this.sprintAction
          ? 'sprint'
          : 'walk'
        : 'idle';

      if (desiredState !== this.currentLocomotion) {
        const actionMap = {
          idle: this.idleAction,
          walk: this.walkAction,
          sprint: this.sprintAction
        };
        const prevAction = actionMap[this.currentLocomotion];
        const nextAction = actionMap[desiredState];
        if (nextAction) {
          nextAction.reset().setEffectiveWeight(1).play();
          if (prevAction && prevAction !== nextAction) {
            prevAction.crossFadeTo(nextAction, 0.22, true);
          }
        }
        this.currentLocomotion = desiredState;
      }

      this.mixer.update(delta * (isMoving ? (isRunning ? 1.25 : 1.05) : 1.0));

      if (this.headBone) {
        this.headBone.getWorldPosition(this.tmpVec);
        this.mesh.worldToLocal(this.tmpVec);
        this.hatVeilGroup.position.set(this.tmpVec.x, this.tmpVec.y + 0.058, this.tmpVec.z + 0.01);
        this.hatVeilGroup.scale.set(1.16, 1.12, 1.18);
        this.hatVeilGroup.rotation.set(0, 0, 0);
      }

      if (this.spineBone) {
        this.spineBone.getWorldPosition(this.tmpVec);
        this.mesh.worldToLocal(this.tmpVec);
        this.backpackGroup.position.set(this.tmpVec.x, this.tmpVec.y - 0.06, this.tmpVec.z - 0.155);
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
      const camGroundY = this.getSurfaceHeightAt(targetCamPos.x, targetCamPos.z);
      if (targetCamPos.y < camGroundY + 0.45) {
        targetCamPos.y = camGroundY + 0.45;
      }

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
