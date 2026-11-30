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

interface RolePalette {
  tunic: [number, number, number];
  collar: [number, number, number];
  trousers: [number, number, number];
  boots: [number, number, number];
}

/**
 * Recolors Sintel's UV texture per staff role while keeping natural skin tone and eyes intact.
 */
function createRoleStaffTexture(
  sourceImage: CanvasImageSource | undefined,
  palette: RolePalette
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined' || !sourceImage) return null;
  const w = (sourceImage as { width?: number }).width || 512;
  const h = (sourceImage as { height?: number }).height || 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(sourceImage, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const a = d[i + 3];
    if (a < 10 || (r < 12 && g < 12 && b < 12)) continue;

    // 1. Preserve eyes/iris/sclera (bright highlight circles at upper-right of atlas)
    if ((r > 205 && g > 190 && b > 195) || (b > 110 && b > r + 20 && g < 140)) {
      continue;
    }

    // 2. Natural skin areas (face, neck, forearms, hands): keep warm & slightly richer natural tone
    if (r > 168 && g > 105 && b > 88 && r - b >= 28 && r >= g + 16) {
      d[i] = Math.min(255, Math.round(r * 0.96));
      d[i + 1] = Math.min(255, Math.round(g * 0.94));
      d[i + 2] = Math.min(255, Math.round(b * 0.9));
      continue;
    }

    // 3. Undershirt / collar / sleeve cuffs (slate blue-grey island)
    if (b >= g && b >= r + 10 && b > 125 && r > 95 && r < 180) {
      d[i] = palette.collar[0];
      d[i + 1] = palette.collar[1];
      d[i + 2] = palette.collar[2];
      continue;
    }

    // 4. Boots / shoes (medium warm brown islands)
    if (r >= 78 && r <= 165 && g >= 52 && g <= 125 && b >= 40 && b <= 105 && r - b >= 18) {
      d[i] = palette.boots[0];
      d[i + 1] = palette.boots[1];
      d[i + 2] = palette.boots[2];
      continue;
    }

    // 5. Tunic / coat body (wine-plum island)
    if (r > g + 6 && r > b + 5 && r >= 45 && r <= 125 && g < 75) {
      d[i] = palette.tunic[0];
      d[i + 1] = palette.tunic[1];
      d[i + 2] = palette.tunic[2];
      continue;
    }

    // 6. Center torso vest (top ~62% of atlas) vs trousers (bottom ~38% of atlas)
    if (r < 85 && g < 80 && b < 80) {
      const py = Math.floor(i / 4 / w);
      const target = py < h * 0.62 ? palette.tunic : palette.trousers;
      d[i] = target[0];
      d[i + 1] = target[1];
      d[i + 2] = target[2];
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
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

    const leatherPBR = AssetLoader.loadPBRTextureSet(
      '/textures/brown_leather/brown_leather_diff_1k.jpg',
      '/textures/brown_leather/brown_leather_nor_1k.jpg',
      '/textures/brown_leather/brown_leather_rough_1k.jpg',
      1,
      1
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
        // Locate embedded Sintel diffuse atlas (face skin + eyes + clothing UV layout)
        let sourceAtlasImg: CanvasImageSource | undefined;
        sintelGltf.scene.traverse((obj) => {
          if (!sourceAtlasImg && (obj as THREE.Mesh).isMesh) {
            const mat = (obj as THREE.Mesh).material;
            const std = Array.isArray(mat) ? mat[0] : mat;
            const mapTex = (std as THREE.MeshStandardMaterial)?.map;
            if (mapTex?.image) sourceAtlasImg = mapTex.image as CanvasImageSource;
          }
        });

        const roster: {
          id: string;
          name: string;
          prompt: string;
          baseScene: THREE.Group;
          pos: [number, number, number];
          rotY: number;
          palette: RolePalette;
          leatherColor: number;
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
            palette: {
              tunic: [241, 222, 179],     // Warm cream-gold silk tunic
              collar: [212, 146, 42],     // Honey-amber lapel trim
              trousers: [66, 40, 24],     // Warm espresso trousers
              boots: [98, 56, 28]         // Cognac leather boots
            },
            leatherColor: 0x5c3419,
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
            palette: {
              tunic: [244, 245, 242],     // Crisp ivory hygienic lab coat
              collar: [34, 102, 92],      // Sage-teal hygienic collar
              trousers: [42, 58, 74],     // Slate work trousers
              boots: [54, 48, 44]         // Dark nonslip work shoes
            },
            leatherColor: 0x463930,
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
            palette: {
              tunic: [248, 251, 255],     // Crisp sterile white coat
              collar: [26, 118, 152],     // Hygienic teal inner scrub collar
              trousers: [34, 49, 68],     // Navy scrub trousers
              boots: [215, 224, 234]      // Clean sterile lab clogs
            },
            leatherColor: 0x334155,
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
            palette: {
              tunic: [78, 44, 24],        // Rich heritage walnut-espresso jacket
              collar: [236, 206, 146],    // Champagne cream-gold collar
              trousers: [36, 24, 18],     // Tailored dark chocolate trousers
              boots: [92, 52, 26]         // Polished mahogany heels/boots
            },
            leatherColor: 0x422411,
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

          const roleTex = createRoleStaffTexture(sourceAtlasImg, member.palette);
          const skinClothingMat = new THREE.MeshStandardMaterial({
            map: roleTex || undefined,
            normalMap: linenPBR.normal,
            normalScale: new THREE.Vector2(0.16, 0.16),
            roughness: 0.74,
            metalness: 0.02,
            envMapIntensity: 0.45
          });
          const hairMat = new THREE.MeshStandardMaterial({
            color: member.hairColor,
            roughness: 0.62,
            metalness: 0.06
          });
          const leatherMat = new THREE.MeshStandardMaterial({
            map: leatherPBR.diffuse,
            normalMap: leatherPBR.normal,
            roughnessMap: leatherPBR.roughness,
            color: member.leatherColor,
            roughness: 0.58,
            metalness: 0.05
          });

          clone.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const m = child as THREE.Mesh;
              m.castShadow = true;
              m.receiveShadow = true;
              m.frustumCulled = false;

              const nodeName = (m.name || '').toLowerCase();
              const pickMat = (sub: THREE.Material | undefined) => {
                const matName = (sub?.name || '').toLowerCase();
                if (matName.includes('hair') || nodeName.includes('hair') || nodeName === 'eyeballs.001') {
                  return hairMat;
                }
                if (nodeName === 'eyeballs.004' || nodeName === 'eyeballs.003' || nodeName.includes('belt') || nodeName.includes('pouch')) {
                  return leatherMat;
                }
                return skinClothingMat;
              };

              if (Array.isArray(m.material)) {
                m.material = m.material.map((sub) => pickMat(sub));
              } else {
                m.material = pickMat(m.material);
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
