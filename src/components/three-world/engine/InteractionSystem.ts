import * as THREE from 'three';
import { SoundEffects } from './SoundEffects';

export interface InteractableObject {
  id: string;
  name: string;
  actionPrompt: string;
  mesh: THREE.Object3D;
  position: THREE.Vector3;
  radius: number;
  type: 'inspect' | 'pickup' | 'openable' | 'extractor' | 'valve' | 'product' | 'action';
  productId?: 'p1' | 'p2' | 'p3' | 'p4';
  isOpen?: boolean;
  isHeld?: boolean;
  onInteract?: () => void;
}

export class InteractionSystem {
  private interactables: Map<string, InteractableObject> = new Map();
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2(0, 0);
  private camera: THREE.Camera;
  private scene: THREE.Scene;
  private sounds: SoundEffects;

  public activeTarget: InteractableObject | null = null;
  public heldObject: InteractableObject | null = null;
  public heldObjectMesh: THREE.Object3D | null = null;

  public onPromptChange: ((target: InteractableObject | null) => void) | null = null;
  public onProductInspect: ((productId: 'p1' | 'p2' | 'p3' | 'p4') => void) | null = null;

  constructor(scene: THREE.Scene, camera: THREE.Camera, sounds: SoundEffects) {
    this.scene = scene;
    this.camera = camera;
    this.sounds = sounds;
  }

  public register(item: InteractableObject): void {
    this.interactables.set(item.id, item);
  }

  public unregister(id: string): void {
    this.interactables.delete(id);
  }

  public update(playerPos: THREE.Vector3, isFirstPerson: boolean): void {
    let closestItem: InteractableObject | null = null;
    let minDistance = 4.2;

    this.interactables.forEach((item) => {
      if (item.isHeld) return;

      const worldPos = new THREE.Vector3();
      item.mesh.getWorldPosition(worldPos);
      const dist = playerPos.distanceTo(worldPos);

      if (dist < minDistance && dist < item.radius + 2.2) {
        if (isFirstPerson) {
          const camDir = new THREE.Vector3();
          this.camera.getWorldDirection(camDir);
          const toItem = worldPos.clone().sub(playerPos).normalize();
          if (camDir.dot(toItem) < 0.25) return;
        }

        minDistance = dist;
        closestItem = item;
      }
    });

    if (closestItem !== this.activeTarget) {
      this.activeTarget = closestItem;
      if (this.onPromptChange) {
        this.onPromptChange(closestItem);
      }
    }
  }

  /**
   * Raycast click/tap directly on 3D interactables (showroom jars, signpost, machines, hives)
   */
  public handlePointerClick(
    clientX: number,
    clientY: number,
    domElement: HTMLElement,
    characterHandsMesh?: THREE.Object3D
  ): boolean {
    const rect = domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;

    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    const roots: THREE.Object3D[] = [];
    const rootMap = new Map<THREE.Object3D, InteractableObject>();

    this.interactables.forEach((item) => {
      if (!item.isHeld) {
        roots.push(item.mesh);
        rootMap.set(item.mesh, item);
      }
    });

    const hits = this.raycaster.intersectObjects(roots, true);
    if (hits.length === 0) return false;

    let current: THREE.Object3D | null = hits[0].object;
    while (current) {
      const matched = rootMap.get(current);
      if (matched) {
        this.executeTarget(matched, characterHandsMesh);
        return true;
      }
      current = current.parent;
    }
    return false;
  }

  public interact(characterHandsMesh?: THREE.Object3D): void {
    if (this.heldObject && (!this.activeTarget || this.activeTarget.type !== 'extractor')) {
      this.placeHeldObject();
      return;
    }

    if (!this.activeTarget) return;
    this.executeTarget(this.activeTarget, characterHandsMesh);
  }

  private executeTarget(target: InteractableObject, characterHandsMesh?: THREE.Object3D): void {
    if (target.type === 'product' && target.productId) {
      this.sounds.playInteractChime('open');
      if (this.onProductInspect) {
        this.onProductInspect(target.productId);
      }
      return;
    }

    if (target.type === 'pickup') {
      this.pickupObject(target, characterHandsMesh);
      return;
    }

    if (target.type === 'openable') {
      target.isOpen = !target.isOpen;
      this.sounds.playInteractChime('open');
      if (target.onInteract) target.onInteract();
      return;
    }

    if (target.type === 'extractor') {
      if (this.heldObject && this.heldObject.id === 'honey_frame_item') {
        this.placeHeldObject();
        this.sounds.playInteractChime('place');
      }
      this.sounds.playExtractorSpin();
      if (target.onInteract) target.onInteract();
      return;
    }

    if (target.type === 'valve') {
      this.sounds.playHoneyPour();
      if (target.onInteract) target.onInteract();
      return;
    }

    if (target.onInteract) {
      this.sounds.playInteractChime('open');
      target.onInteract();
    }
  }

  public pickupObject(item: InteractableObject, handsMesh?: THREE.Object3D): void {
    if (this.heldObject) {
      this.placeHeldObject();
    }

    this.heldObject = item;
    item.isHeld = true;
    this.heldObjectMesh = item.mesh;

    if (handsMesh) {
      this.scene.remove(item.mesh);
      handsMesh.add(item.mesh);
      item.mesh.position.set(0, -0.1, 0.45);
      item.mesh.rotation.set(0, 0, 0);
    } else {
      item.mesh.visible = false;
    }

    this.sounds.playInteractChime('pickup');
    if (this.onPromptChange) {
      this.onPromptChange(null);
    }
  }

  public placeHeldObject(): void {
    if (!this.heldObject || !this.heldObjectMesh) return;

    const item = this.heldObject;
    item.isHeld = false;

    if (this.heldObjectMesh.parent) {
      this.heldObjectMesh.parent.remove(this.heldObjectMesh);
    }
    this.scene.add(this.heldObjectMesh);
    this.heldObjectMesh.position.copy(item.position);
    this.heldObjectMesh.visible = true;

    this.heldObject = null;
    this.heldObjectMesh = null;
    this.sounds.playInteractChime('place');

    if (this.onPromptChange) {
      this.onPromptChange(this.activeTarget);
    }
  }

  public dispose(): void {
    this.interactables.clear();
    this.activeTarget = null;
    this.heldObject = null;
    this.heldObjectMesh = null;
  }
}
