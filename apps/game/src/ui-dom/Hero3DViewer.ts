import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { sfx } from "../audio/sfx.js";
import { unitModelUrl } from "./domUtil.js";
import { buildProceduralHero3D } from "./Hero3DModels.js";

/**
 * Lightweight, mobile-optimized Three.js 3D showcase viewer for `.glb` hero models.
 * - Uses a single shared WebGLRenderer (prevents WebGL context exhaustion on mobile)
 * - Auto-normalizes & centers any `.glb` bounding box onto the pedestal
 * - Interactive 360° drag spin + subtle vertical tilt + smooth inertia + idle float
 * - Pauses RAF loop automatically when hidden or during Match phase
 */
export class Hero3DViewer {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private pivot: THREE.Group | null = null;
  private loader = new GLTFLoader();
  private modelCache = new Map<string, THREE.Group>();
  private missingModels = new Set<string>();

  private rafId = 0;
  private active = false;
  private currentUnitId = "";
  private loadSeq = 0;

  private rotY = -0.25;
  private rotX = 0.06;
  private velY = 0;
  private dragging = false;
  private clockStart = performance.now();

  private ensureRenderer(): boolean {
    if (this.renderer && this.scene && this.camera && this.pivot) return true;
    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(220, 220, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
      camera.position.set(0, 0.25, 3.6);
      camera.lookAt(0, 0.05, 0);

      // Vibrant Brawl/Clash-style 3-point lighting
      const hemi = new THREE.HemisphereLight(0xfffbeb, 0x3b82f6, 1.35);
      scene.add(hemi);

      const key = new THREE.DirectionalLight(0xffffff, 1.85);
      key.position.set(2.5, 4.2, 3.5);
      scene.add(key);

      const rim = new THREE.DirectionalLight(0xfde047, 0.9);
      rim.position.set(-3.0, 2.2, -2.5);
      scene.add(rim);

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

    this.bindDrag(hostEl);
    this.active = true;
    this.startLoop();

    if (unitId !== this.currentUnitId) {
      this.rotY = -0.25;
      this.rotX = 0.06;
      this.velY = 0;
    }
    this.currentUnitId = unitId;

    if (this.missingModels.has(unitId)) {
      const proc = this.getOrBuildProcedural(unitId);
      this.setPivotModel(proc);
      onModelReady(true);
      return;
    }

    const cached = this.modelCache.get(unitId);
    if (cached) {
      this.setPivotModel(cached);
      onModelReady(true);
      return;
    }

    // Show the real 3D procedural figurine immediately while checking for optional custom `.glb`
    const proc = this.getOrBuildProcedural(unitId);
    this.setPivotModel(proc);
    onModelReady(true);

    const seq = ++this.loadSeq;
    const url = unitModelUrl(unitId);

    this.loader.load(
      url,
      (gltf) => {
        if (seq !== this.loadSeq) return;
        const normalized = this.normalizeModel(gltf.scene);
        this.modelCache.set(unitId, normalized);
        this.setPivotModel(normalized);
        onModelReady(true);
      },
      undefined,
      () => {
        if (seq !== this.loadSeq) return;
        this.missingModels.add(unitId);
      }
    );
  }

  private getOrBuildProcedural(unitId: string): THREE.Group {
    const key = `proc:${unitId}`;
    const existing = this.modelCache.get(key);
    if (existing) return existing;
    const raw = buildProceduralHero3D(unitId);
    const normalized = this.normalizeModel(raw);
    this.modelCache.set(key, normalized);
    return normalized;
  }

  public pause(): void {
    this.active = false;
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private normalizeModel(raw: THREE.Object3D): THREE.Group {
    const wrapper = new THREE.Group();
    const box = new THREE.Box3().setFromObject(raw);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = 1.85 / maxDim;
    raw.scale.setScalar(scale);

    // Re-center horizontally and rest feet cleanly at y = -0.82
    raw.position.set(
      -center.x * scale,
      -center.y * scale,
      -center.z * scale
    );
    wrapper.add(raw);
    return wrapper;
  }

  private clearPivot(): void {
    if (!this.pivot) return;
    while (this.pivot.children.length > 0) {
      this.pivot.remove(this.pivot.children[0]!);
    }
  }

  private setPivotModel(model: THREE.Group): void {
    if (!this.pivot) return;
    this.clearPivot();
    this.pivot.add(model);
  }

  private bindDrag(el: HTMLElement): void {
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let moved = false;

    el.onpointerdown = (ev) => {
      this.dragging = true;
      moved = false;
      startX = ev.clientX;
      startY = ev.clientY;
      lastX = ev.clientX;
      this.velY = 0;
      el.setPointerCapture(ev.pointerId);
    };

    el.onpointermove = (ev) => {
      if (!this.dragging) return;
      const dx = ev.clientX - lastX;
      const totalDx = ev.clientX - startX;
      const totalDy = ev.clientY - startY;
      lastX = ev.clientX;
      if (Math.abs(totalDx) > 4 || Math.abs(totalDy) > 4) moved = true;
      this.rotY += dx * 0.018;
      this.velY = dx * 0.012;
      this.rotX = Math.max(-0.32, Math.min(0.38, 0.06 + totalDy * 0.004));
      if (Math.abs(dx) > 6) sfx.playSpin();
    };

    const endDrag = () => {
      if (!this.dragging) return;
      this.dragging = false;
      if (!moved) {
        // Quick tap triggers a celebratory 360° spin
        this.velY = 0.24;
        sfx.playSpin();
      }
    };

    el.onpointerup = endDrag;
    el.onpointercancel = endDrag;
  }

  private startLoop(): void {
    if (this.rafId) return;
    const tick = (now: number) => {
      if (!this.active) {
        this.rafId = 0;
        return;
      }
      this.rafId = window.requestAnimationFrame(tick);

      if (this.pivot && this.renderer && this.scene && this.camera) {
        if (!this.dragging) {
          if (Math.abs(this.velY) > 0.002) {
            this.rotY += this.velY;
            this.velY *= 0.92;
          } else {
            // Gentle turntable idle rotation so the 3D depth is always alive
            this.rotY += 0.0045;
          }
          // Spring vertical tilt gently back to neutral
          this.rotX += (0.06 - this.rotX) * 0.1;
        }

        const t = (now - this.clockStart) * 0.0022;
        this.pivot.rotation.y = this.rotY;
        this.pivot.rotation.x = this.rotX;
        this.pivot.position.y = Math.sin(t) * 0.06;

        this.renderer.render(this.scene, this.camera);
      }
    };
    this.rafId = window.requestAnimationFrame(tick);
  }
}
