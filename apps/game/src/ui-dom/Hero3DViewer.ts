import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { sfx } from "../audio/sfx.js";
import { unitModelUrl } from "./domUtil.js";

interface CachedModel {
  group: THREE.Group;
  animations: THREE.AnimationClip[];
}

/**
 * Mobile-optimized Three.js GLB 3D character showcase viewer.
 * - Loads real sculpted, rigged `.glb` 3D character models with skeletal Idle animations
 * - Rock-solid 360° touch + mouse drag rotation (window-level tracking, zero pointer-capture conflicts)
 * - 3-point cartoon studio lighting + auto-normalization onto the lobby pedestal
 */
export class Hero3DViewer {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private pivot: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private loader = new GLTFLoader();
  private modelCache = new Map<string, CachedModel>();

  private rafId = 0;
  private active = false;
  private currentUnitId = "";
  private loadSeq = 0;
  private lastFrameTime = 0;

  private rotY = 0;
  private rotX = 0.05;
  private velY = 0;
  private popProgress = 1;
  private idlePhase = 0;
  private hasSkeletalAnim = false;
  private dragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragLastX = 0;
  private dragMoved = false;
  private activePointerId: number | null = null;
  private activeHost: HTMLElement | null = null;

  private readonly onWinPointerMove = (ev: PointerEvent) => {
    if (!this.dragging || (this.activePointerId !== null && ev.pointerId !== this.activePointerId)) {
      return;
    }
    this.handleDragMove(ev.clientX, ev.clientY);
  };

  private readonly onWinPointerUp = (ev: PointerEvent) => {
    if (!this.dragging || (this.activePointerId !== null && ev.pointerId !== this.activePointerId)) {
      return;
    }
    this.handleDragEnd();
  };

  private readonly onWinTouchMove = (ev: TouchEvent) => {
    if (!this.dragging || ev.touches.length === 0) return;
    const touch = ev.touches[0]!;
    ev.preventDefault();
    this.handleDragMove(touch.clientX, touch.clientY);
  };

  private readonly onWinTouchEnd = () => {
    if (!this.dragging) return;
    this.handleDragEnd();
  };

  private ensureRenderer(): boolean {
    if (this.renderer && this.scene && this.camera && this.pivot) return true;
    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(240, 240, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.2;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
      camera.position.set(0, 0.35, 3.85);
      camera.lookAt(0, 0.02, 0);

      // Vibrant Brawl Stars / Clash-style 3-point studio lighting
      const hemi = new THREE.HemisphereLight(0xffffff, 0x3b82f6, 1.45);
      scene.add(hemi);

      const key = new THREE.DirectionalLight(0xfffbeb, 1.9);
      key.position.set(2.8, 4.6, 3.8);
      scene.add(key);

      const fill = new THREE.DirectionalLight(0x93c5fd, 0.85);
      fill.position.set(-3.2, 2.0, 2.2);
      scene.add(fill);

      const rim = new THREE.DirectionalLight(0xfde047, 1.0);
      rim.position.set(-2.4, 2.6, -3.2);
      scene.add(rim);

      const shadowDisc = this.createContactShadow();
      if (shadowDisc) {
        shadowDisc.position.set(0, -0.925, 0);
        scene.add(shadowDisc);
      }

      const pivot = new THREE.Group();
      scene.add(pivot);

      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      this.pivot = pivot;
      return true;
    } catch {
      return false;
    }
  }

  public mount(
    hostEl: HTMLElement,
    dragZoneEl: HTMLElement,
    unitId: string,
    onModelReady: (has3D: boolean) => void
  ): void {
    if (!this.ensureRenderer() || !this.renderer) {
      onModelReady(false);
      return;
    }

    const canvas = this.renderer.domElement;
    canvas.className = "hero-3d-canvas";
    hostEl.innerHTML = "";
    hostEl.appendChild(canvas);

    // Match host dimensions (clamped for crisp mobile GPU budgets)
    const size = Math.max(220, Math.min(360, Math.round(hostEl.clientWidth || 240)));
    this.renderer.setSize(size, size, false);

    this.attachDragListeners(dragZoneEl);
    this.active = true;
    this.lastFrameTime = performance.now();
    this.startLoop();

    if (unitId !== this.currentUnitId) {
      this.rotY = 0;
      this.rotX = 0.04;
      this.velY = 0;
    }
    this.currentUnitId = unitId;

    const cached = this.modelCache.get(unitId);
    if (cached) {
      this.setPivotModel(cached);
      onModelReady(true);
      return;
    }

    const seq = ++this.loadSeq;
    const url = unitModelUrl(unitId);

    this.loader.load(
      url,
      (gltf: GLTF) => {
        if (seq !== this.loadSeq) return;
        const normalized = this.normalizeModel(gltf.scene);
        const entry: CachedModel = {
          group: normalized,
          animations: gltf.animations ?? [],
        };
        this.modelCache.set(unitId, entry);
        this.setPivotModel(entry);
        onModelReady(true);
      },
      undefined,
      () => {
        if (seq !== this.loadSeq) return;
        this.clearPivot();
        onModelReady(false);
      }
    );
  }

  public pause(): void {
    this.active = false;
    this.dragging = false;
    this.detachGlobalDragListeners();
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private createContactShadow(): THREE.Mesh | null {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.42)");
    grad.addColorStop(0.55, "rgba(15, 23, 42, 0.16)");
    grad.addColorStop(1, "rgba(15, 23, 42, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
    });
    const geo = new THREE.CircleGeometry(0.92, 32);
    geo.rotateX(-Math.PI / 2);
    return new THREE.Mesh(geo, mat);
  }

  private normalizeModel(raw: THREE.Object3D): THREE.Group {
    const wrapper = new THREE.Group();
    raw.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        // Prevent rigged or freshly converted `.glb` meshes from clipping on rotation
        obj.frustumCulled = false;
      }
    });
    raw.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(raw);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const sx = 1.92 / Math.max(size.x, 0.001);
    const sy = 1.88 / Math.max(size.y, 0.001);
    const sz = 1.92 / Math.max(size.z, 0.001);
    const scale = Math.min(sx, sy, sz);
    raw.scale.setScalar(scale);

    // Center X/Z and place character's feet cleanly onto the pedestal surface (y = -0.92)
    raw.position.set(
      -center.x * scale,
      -box.min.y * scale - 0.92,
      -center.z * scale
    );
    wrapper.add(raw);
    return wrapper;
  }

  private clearPivot(): void {
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = null;
    }
    if (!this.pivot) return;
    while (this.pivot.children.length > 0) {
      this.pivot.remove(this.pivot.children[0]!);
    }
  }

  private setPivotModel(entry: CachedModel): void {
    if (!this.pivot) return;
    this.clearPivot();
    this.pivot.add(entry.group);
    this.popProgress = 0;
    this.idlePhase = 0;
    this.hasSkeletalAnim = entry.animations.length > 0;

    if (entry.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(entry.group);
      const idleClip =
        entry.animations.find((c) => /^idle$/i.test(c.name)) ??
        entry.animations.find((c) => /idle/i.test(c.name)) ??
        entry.animations[0]!;
      const action = this.mixer.clipAction(idleClip);
      action.reset().play();
    }
  }

  private handleDragStart(clientX: number, clientY: number, pointerId: number | null): void {
    this.dragging = true;
    this.activePointerId = pointerId;
    this.dragMoved = false;
    this.dragStartX = clientX;
    this.dragStartY = clientY;
    this.dragLastX = clientX;
    this.velY = 0;
  }

  private handleDragMove(clientX: number, clientY: number): void {
    const dx = clientX - this.dragLastX;
    const totalDx = clientX - this.dragStartX;
    const totalDy = clientY - this.dragStartY;
    this.dragLastX = clientX;

    if (Math.abs(totalDx) > 4 || Math.abs(totalDy) > 4) {
      this.dragMoved = true;
    }
    this.rotY += dx * 0.022;
    this.velY = dx * 0.015;
    this.rotX = Math.max(-0.28, Math.min(0.32, 0.05 + totalDy * 0.0035));
    if (Math.abs(dx) > 6) sfx.playSpin();
  }

  private handleDragEnd(): void {
    this.dragging = false;
    this.activePointerId = null;
    if (!this.dragMoved) {
      // Quick tap gives a fun celebratory 360° spin!
      this.velY = 0.28;
      sfx.playSpin();
    }
  }

  private attachDragListeners(el: HTMLElement): void {
    this.detachGlobalDragListeners();
    this.activeHost = el;

    // Pointer events (desktop + modern mobile)
    el.onpointerdown = (ev) => {
      ev.stopPropagation();
      this.handleDragStart(ev.clientX, ev.clientY, ev.pointerId);
    };

    // Touch fallback (guarantees Android WebView never swallows horizontal swipe)
    el.ontouchstart = (ev) => {
      if (ev.touches.length === 0) return;
      ev.stopPropagation();
      const t = ev.touches[0]!;
      if (!this.dragging) {
        this.handleDragStart(t.clientX, t.clientY, null);
      }
    };

    window.addEventListener("pointermove", this.onWinPointerMove, { passive: true });
    window.addEventListener("pointerup", this.onWinPointerUp, { passive: true });
    window.addEventListener("pointercancel", this.onWinPointerUp, { passive: true });
    window.addEventListener("touchmove", this.onWinTouchMove, { passive: false });
    window.addEventListener("touchend", this.onWinTouchEnd, { passive: true });
    window.addEventListener("touchcancel", this.onWinTouchEnd, { passive: true });
  }

  private detachGlobalDragListeners(): void {
    if (this.activeHost) {
      this.activeHost.onpointerdown = null;
      this.activeHost.ontouchstart = null;
      this.activeHost = null;
    }
    window.removeEventListener("pointermove", this.onWinPointerMove);
    window.removeEventListener("pointerup", this.onWinPointerUp);
    window.removeEventListener("pointercancel", this.onWinPointerUp);
    window.removeEventListener("touchmove", this.onWinTouchMove);
    window.removeEventListener("touchend", this.onWinTouchEnd);
    window.removeEventListener("touchcancel", this.onWinTouchEnd);
  }

  private startLoop(): void {
    if (this.rafId) return;
    const tick = (now: number) => {
      if (!this.active) {
        this.rafId = 0;
        return;
      }
      this.rafId = window.requestAnimationFrame(tick);

      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;

      if (this.mixer) {
        this.mixer.update(dt);
      }

      if (this.pivot && this.renderer && this.scene && this.camera) {
        if (this.popProgress < 1) {
          this.popProgress = Math.min(1, this.popProgress + dt * 5.5);
        }
        const easeOut = 1 - Math.pow(1 - this.popProgress, 3);
        const popScale = 0.86 + 0.14 * easeOut;

        // Subtle breathing bob for unrigged static `.glb` models so they feel alive
        this.idlePhase += dt * 2.4;
        const breathY = this.hasSkeletalAnim ? 0 : Math.sin(this.idlePhase) * 0.025;
        const breathScaleY = this.hasSkeletalAnim ? 1 : 1 + Math.sin(this.idlePhase) * 0.012;

        if (!this.dragging) {
          if (Math.abs(this.velY) > 0.002) {
            this.rotY += this.velY;
            this.velY *= 0.92;
          } else {
            // Gentle turntable idle spin so 3D depth is always alive
            this.rotY += dt * 0.22;
          }
          this.rotX += (0.05 - this.rotX) * 0.1;
        }

        this.pivot.position.y = breathY;
        this.pivot.scale.set(popScale, popScale * breathScaleY, popScale);
        this.pivot.rotation.y = this.rotY;
        this.pivot.rotation.x = this.rotX;
        this.renderer.render(this.scene, this.camera);
      }
    };
    this.rafId = window.requestAnimationFrame(tick);
  }
}
