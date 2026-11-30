import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { AssetLoader } from './AssetLoader';
import { InteractionSystem } from './InteractionSystem';
import { SoundEffects } from './SoundEffects';
import { WorldCollider } from './CharacterController';

export interface StaffCallbacks {
  onWelcomeHost?: () => void;
  onExtractionGuide?: () => void;
  onPackagingAssistant?: () => void;
  onShowroomAssistant?: () => void;
}

interface StaffMemberRuntime {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  idleAction: THREE.AnimationAction | null;
  actionClip: THREE.AnimationAction | null;
  worldPos: THREE.Vector3;
}

/**
 * Manages the 4 realistic rigged adult female staff characters across the estate:
 * 1. Entrance Welcome Host (Meera)
 * 2. Honey Extraction Guide (Ananya)
 * 3. Bottling & Quality-Control Assistant (Kavya)
 * 4. Showroom Sales & Billing Assistant (Priya)
 */
export class StaffNPCSystem {
  public group = new THREE.Group();
  public colliders: WorldCollider[] = [];
  private staffList: StaffMemberRuntime[] = [];

  constructor(
    interaction: InteractionSystem,
    sounds: SoundEffects,
    callbacks: StaffCallbacks
  ) {
    this.registerColliders();
    if (typeof window !== 'undefined') {
      this.loadStaffCharacters(interaction, sounds, callbacks);
    }
  }

  private registerColliders(): void {
    const spots: [number, number, number][] = [
      [2.45, 0, -14.8],     // Entrance host
      [13.7, 0.32, -0.8],   // Extraction guide
      [28.2, 0.32, 9.5],    // Bottling & QA assistant
      [0.0, 0.36, 26.2]     // Showroom assistant
    ];
    spots.forEach(([sx, sy, sz]) => {
      this.colliders.push({
        min: new THREE.Vector3(sx - 0.36, sy, sz - 0.36),
        max: new THREE.Vector3(sx + 0.36, sy + 1.85, sz + 0.36)
      });
    });
  }

  private loadStaffCharacters(
    interaction: InteractionSystem,
    sounds: SoundEffects,
    callbacks: StaffCallbacks
  ): void {
    const linenPBR = AssetLoader.loadPBRTextureSet(
      '/textures/rough_linen/rough_linen_diff_1k.jpg',
      '/textures/rough_linen/rough_linen_nor_1k.jpg',
      '/textures/rough_linen/rough_linen_rough_1k.jpg',
      3,
      3
    );

    const makeUniformMat = (hex: number, rough: number = 0.82) =>
      new THREE.MeshStandardMaterial({
        normalMap: linenPBR.normal,
        normalScale: new THREE.Vector2(0.38, 0.38),
        roughnessMap: linenPBR.roughness,
        color: hex,
        roughness: rough,
        metalness: 0.02,
        envMapIntensity: 0.45
      });

    Promise.all([
      AssetLoader.loadFullGLTF('/models/human_staff/sintel.glb'),
      AssetLoader.loadFullGLTF('/models/human_jay/idle-subtle.glb'),
      AssetLoader.loadFullGLTF('/models/human_staff/greeting.glb'),
      AssetLoader.loadFullGLTF('/models/human_staff/idle-listening.glb'),
      AssetLoader.loadFullGLTF('/models/human_staff/idle-foldarms.glb'),
      AssetLoader.loadFullGLTF('/models/human_staff/head-nod.glb')
    ])
      .then(([sintelGltf, idleGltf, greetGltf, listenGltf, foldGltf, nodGltf]) => {
        const roster: {
          id: string;
          name: string;
          prompt: string;
          baseScene: THREE.Group;
          pos: [number, number, number];
          rotY: number;
          suitColor: number;
          hairColor: number;
          apronColor?: number;
          hasHygieneCapAndMask?: boolean;
          hasClipboard?: boolean;
          hasGoldBrooch?: boolean;
          idleClip: THREE.AnimationClip | undefined;
          actClip: THREE.AnimationClip | undefined;
          onInteract: () => void;
        }[] = [
          {
            id: 'staff-entrance-host',
            name: 'Meera • Welcome Host',
            prompt: 'Press [E] or Click to Greet Welcome Host & Explore Apiary',
            baseScene: sintelGltf.scene,
            pos: [2.45, 0.0, -14.8],
            rotY: Math.PI * 0.88,
            suitColor: 0xf4e3bd, // Warm ivory-gold hospitality attire
            hairColor: 0x24160e,
            apronColor: 0xb4721d,
            hasGoldBrooch: true,
            idleClip: idleGltf.animations?.[0],
            actClip: greetGltf.animations?.[0],
            onInteract: () => {
              sounds.playInteractChime('open');
              callbacks.onWelcomeHost?.();
            }
          },
          {
            id: 'staff-extraction-guide',
            name: 'Ananya • Extraction Guide',
            prompt: 'Press [E] or Click to Run Cold Centrifuge with Extraction Guide',
            baseScene: sintelGltf.scene,
            pos: [13.7, 0.32, -0.8],
            rotY: Math.PI * 0.45,
            suitColor: 0xf6f4ef, // Hygienic cream-white lab coat
            hairColor: 0x2b190d,
            apronColor: 0xc28529,
            hasHygieneCapAndMask: true,
            idleClip: listenGltf.animations?.[0] || idleGltf.animations?.[0],
            actClip: nodGltf.animations?.[0],
            onInteract: () => {
              callbacks.onExtractionGuide?.();
            }
          },
          {
            id: 'staff-packaging-qa',
            name: 'Kavya • Bottling & QA Lead',
            prompt: 'Press [E] or Click to Start Bottling Inspection with QA Assistant',
            baseScene: sintelGltf.scene,
            pos: [28.2, 0.32, 9.5],
            rotY: Math.PI,
            suitColor: 0xf8fafc, // Hygienic crisp white sterile coat (matches Ref #2 Bottling Zone)
            hairColor: 0x1e130c,
            hasHygieneCapAndMask: true,
            hasClipboard: true,
            idleClip: foldGltf.animations?.[0] || idleGltf.animations?.[0],
            actClip: nodGltf.animations?.[0],
            onInteract: () => {
              callbacks.onPackagingAssistant?.();
            }
          },
          {
            id: 'staff-showroom-host',
            name: 'Priya • Showroom Specialist',
            prompt: 'Press [E] or Click to Consult Showroom Specialist & View Cart',
            baseScene: sintelGltf.scene,
            pos: [0.0, 0.36, 26.2],
            rotY: Math.PI,
            suitColor: 0x452613, // Deep espresso & honey-gold boutique uniform
            hairColor: 0x1d110a,
            apronColor: 0xd99e32,
            hasGoldBrooch: true,
            idleClip: idleGltf.animations?.[0],
            actClip: greetGltf.animations?.[0],
            onInteract: () => {
              sounds.playInteractChime('cart');
              callbacks.onShowroomAssistant?.();
            }
          }
        ];

        roster.forEach((member) => {
          const clone = SkeletonUtils.clone(member.baseScene) as THREE.Group;
          AssetLoader.normalizeToHeight(clone, 1.66);

          const suitMat = makeUniformMat(member.suitColor, 0.8);
          const hairMat = new THREE.MeshStandardMaterial({
            color: member.hairColor,
            roughness: 0.72,
            metalness: 0.04
          });

          clone.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const m = child as THREE.Mesh;
              m.castShadow = true;
              m.receiveShadow = true;
              m.frustumCulled = false;

              if (Array.isArray(m.material)) {
                m.material = m.material.map((sub) =>
                  sub.name?.toLowerCase().includes('hair') ? hairMat : suitMat
                );
              } else {
                m.material = m.material?.name?.toLowerCase().includes('hair') ? hairMat : suitMat;
              }
            }
          });

          // Bone-mounted hospitality scarf/apron, golden badge, surgical cap + mask, or QA clipboard
          const chestBone = clone.getObjectByName('spine_03') || clone.getObjectByName('spine_02');
          const pelvisBone = clone.getObjectByName('pelvis');
          const headBone = clone.getObjectByName('head_leaf') || clone.getObjectByName('head');
          const rightHand = clone.getObjectByName('hand_r');

          if (chestBone && member.hasGoldBrooch) {
            const goldPin = new THREE.Mesh(
              new THREE.CylinderGeometry(0.032, 0.032, 0.012, 16),
              new THREE.MeshStandardMaterial({ color: 0xe6ad38, metalness: 0.88, roughness: 0.24 })
            );
            goldPin.rotation.x = Math.PI / 2;
            goldPin.position.set(0.085, 0.09, 0.115);
            chestBone.add(goldPin);
          }

          if (pelvisBone && member.apronColor) {
            const sashMat = makeUniformMat(member.apronColor, 0.75);
            const sash = new THREE.Mesh(
              new THREE.CylinderGeometry(0.148, 0.185, 0.34, 16, 1, true, -0.9, 1.8),
              sashMat
            );
            sash.position.set(0, -0.02, 0.01);
            pelvisBone.add(sash);
          }

          if (headBone && member.hasHygieneCapAndMask) {
            const capMat = new THREE.MeshStandardMaterial({
              color: 0xe0f2fe,
              roughness: 0.86,
              metalness: 0.0
            });
            const hairnet = new THREE.Mesh(
              new THREE.SphereGeometry(0.128, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
              capMat
            );
            hairnet.position.set(0, 0.02, 0);
            headBone.add(hairnet);

            const mask = new THREE.Mesh(
              new THREE.BoxGeometry(0.115, 0.072, 0.045),
              capMat
            );
            mask.position.set(0, -0.045, 0.098);
            headBone.add(mask);
          }

          if (rightHand && member.hasClipboard) {
            const board = new THREE.Mesh(
              new THREE.BoxGeometry(0.22, 0.3, 0.014),
              new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.25 })
            );
            board.position.set(0.02, 0.05, 0.06);
            board.rotation.set(0.35, 0.2, 0);
            rightHand.add(board);

            const sheet = new THREE.Mesh(
              new THREE.PlaneGeometry(0.18, 0.24),
              new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 })
            );
            sheet.position.set(0, 0, 0.008);
            board.add(sheet);
          }

          const wrapper = new THREE.Group();
          wrapper.position.set(member.pos[0], member.pos[1], member.pos[2]);
          wrapper.rotation.y = member.rotY;
          wrapper.add(clone);
          this.group.add(wrapper);

          const mixer = new THREE.AnimationMixer(clone);
          const idleAction = member.idleClip ? mixer.clipAction(member.idleClip) : null;
          if (idleAction) {
            idleAction.time = Math.random() * 1.5;
            idleAction.play();
          }

          const actionClip = member.actClip ? mixer.clipAction(member.actClip) : null;
          if (actionClip) {
            actionClip.setLoop(THREE.LoopOnce, 1);
            actionClip.clampWhenFinished = false;
          }

          const runtime: StaffMemberRuntime = {
            root: wrapper,
            mixer,
            idleAction,
            actionClip,
            worldPos: new THREE.Vector3(member.pos[0], member.pos[1], member.pos[2])
          };
          this.staffList.push(runtime);

          interaction.register({
            id: member.id,
            name: member.name,
            actionPrompt: member.prompt,
            mesh: wrapper,
            position: new THREE.Vector3(member.pos[0], member.pos[1] + 1.15, member.pos[2]),
            radius: 3.6,
            type: 'action',
            onInteract: () => {
              if (runtime.actionClip) {
                runtime.actionClip.reset().setEffectiveWeight(1).play();
              }
              member.onInteract();
            }
          });
        });
      })
      .catch((err) => {
        console.warn('Female staff NPC load error:', err);
      });
  }

  public update(delta: number, cameraPos?: THREE.Vector3): void {
    for (const s of this.staffList) {
      if (cameraPos && s.worldPos.distanceToSquared(cameraPos) > 900) {
        continue; // Skip bone updates beyond 30m for steady framerate
      }
      s.mixer.update(delta);
    }
  }

  public dispose(): void {
    this.staffList.forEach((s) => s.mixer.stopAllAction());
    this.staffList = [];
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
