import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

interface Tween {
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  elapsed: number;
  duration: number;
}

/**
 * Piloted free-flight camera (roundtable-verdict design):
 *
 * - Damped orbit/zoom/pan via OrbitControls (cursor-based, so click-to-pick survives).
 * - FREE FLIGHT: WASD/QE drive a world-space velocity; each frame we translate BOTH
 *   camera.position AND controls.target by velocity*dt, keeping the offset invariant.
 *   That IS forward flight through the cloud (no privileged fixed target), while
 *   flyTo + drag-orbit keep their `position - target` math.
 * - Momentum: velocity *= exp(-lambda*dt) — frame-rate-stable (composes exactly).
 * - flyTo is interruptible; on interrupt we hand off the real per-frame velocity
 *   (never the eased derivative, which is 0 at the ends = dead-stop).
 * - controls.update(dt) for frame-rate-independent damping (three r150+).
 */
export class CameraRig {
  readonly controls: OrbitControls;
  private camera: THREE.PerspectiveCamera;
  private tween: Tween | null = null;
  private prevTweenPos = new THREE.Vector3();

  private velocity = new THREE.Vector3();
  private yawVel = 0; // arrow-key look momentum (rad/s)
  private pitchVel = 0;
  // WASD/QE = translate, arrows = look (yaw/pitch)
  private keys = {
    f: false,
    b: false,
    l: false,
    r: false,
    up: false,
    down: false,
    yawL: false,
    yawR: false,
    pitchU: false,
    pitchD: false,
    boost: false,
  };
  private speedFactor = 1.4; // terminal fly speed = speedFactor * max(40, dist-to-target)
  private lambda = 4.5; // momentum decay (t½ ≈ 154ms), roundtable cluster-median

  // scratch vectors (avoid per-frame allocation)
  private fwd = new THREE.Vector3();
  private right = new THREE.Vector3();
  private wish = new THREE.Vector3();
  private step = new THREE.Vector3();
  private newPos = new THREE.Vector3();
  private lookOffset = new THREE.Vector3();
  private lookFwd = new THREE.Vector3();
  private lookRight = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera, dom: HTMLElement) {
    this.camera = camera;
    this.controls = new OrbitControls(camera, dom);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.rotateSpeed = 0.6;
    this.controls.zoomSpeed = 0.9;
    this.controls.panSpeed = 0.6;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 8000;
    this.controls.minPolarAngle = 0.05; // keep arrow-pitch off the exact poles
    this.controls.maxPolarAngle = Math.PI - 0.05;
  }

  setFlyParams(speedFactor: number, lambda: number): void {
    if (speedFactor > 0) this.speedFactor = speedFactor;
    if (lambda > 0) this.lambda = lambda;
  }

  /** terminal fly speed; scales with zoom (distance to target), boosted by Shift. */
  private terminalSpeed(): number {
    const dist = this.camera.position.distanceTo(this.controls.target);
    const base = this.speedFactor * Math.max(40, dist);
    return this.keys.boost ? base * 3 : base;
  }

  /** Map a KeyboardEvent.code to a movement axis. Returns true if it was a fly key. */
  setKey(code: string, pressed: boolean): boolean {
    const k = this.keys;
    switch (code) {
      // WASD + Q/E/Space = translate
      case "KeyW":
        k.f = pressed;
        break;
      case "KeyS":
        k.b = pressed;
        break;
      case "KeyA":
        k.l = pressed;
        break;
      case "KeyD":
        k.r = pressed;
        break;
      case "KeyE":
      case "Space":
        k.up = pressed;
        break;
      case "KeyQ":
        k.down = pressed;
        break;
      // arrow keys = look (yaw/pitch the view)
      case "ArrowLeft":
        k.yawL = pressed;
        break;
      case "ArrowRight":
        k.yawR = pressed;
        break;
      case "ArrowUp":
        k.pitchU = pressed;
        break;
      case "ArrowDown":
        k.pitchD = pressed;
        break;
      case "ShiftLeft":
      case "ShiftRight":
        k.boost = pressed;
        return true;
      default:
        return false;
    }
    if (pressed) this.endTween(true); // grabbing control interrupts a fly-to, with a floor
    return true;
  }

  private anyNavKey(): boolean {
    const k = this.keys;
    return k.f || k.b || k.l || k.r || k.up || k.down || k.yawL || k.yawR || k.pitchU || k.pitchD;
  }

  /** Fly to a world point, keeping the current view direction, settling at `distance`. */
  flyTo(target: THREE.Vector3, distance: number): void {
    this.fwd.subVectors(this.camera.position, this.controls.target);
    if (this.fwd.lengthSq() < 1e-6) this.fwd.set(0, 0, 1);
    this.fwd.normalize();
    this.tween = {
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3().copy(target).addScaledVector(this.fwd, distance),
      fromTarget: this.controls.target.clone(),
      toTarget: target.clone(),
      elapsed: 0,
      duration: 0.7,
    };
    this.prevTweenPos.copy(this.camera.position);
    this.yawVel = 0;
    this.pitchVel = 0;
  }

  /** End any active fly-to. keepMomentum+floor preserves forward motion (fly-key grab);
   *  drag-orbit calls this with keepMomentum=false so orbiting doesn't drift. */
  endTween(keepMomentum: boolean): void {
    if (!this.tween) {
      if (!keepMomentum) this.velocity.set(0, 0, 0);
      return;
    }
    this.tween = null;
    if (!keepMomentum) {
      this.velocity.set(0, 0, 0);
      return;
    }
    // velocity already holds the last tween-frame delta; floor it so we never dead-stop
    const term = this.terminalSpeed();
    if (this.velocity.length() < term * 0.35) {
      this.camera.getWorldDirection(this.fwd).normalize();
      this.velocity.copy(this.fwd).multiplyScalar(term * 0.4);
    }
  }

  onDragStart(): void {
    this.endTween(false); // orbit takes over cleanly, no residual fly drift
    this.yawVel = 0; // clear arrow-look momentum so the mouse drag owns rotation
    this.pitchVel = 0;
  }

  isMoving(): boolean {
    return (
      this.velocity.lengthSq() > 1e-3 ||
      Math.abs(this.yawVel) > 1e-3 ||
      Math.abs(this.pitchVel) > 1e-3 ||
      this.tween !== null ||
      this.anyNavKey()
    );
  }

  isTweening(): boolean {
    return this.tween !== null;
  }

  /** Advance camera; returns true if anything changed (so the loop renders). */
  update(dt: number): boolean {
    let changed = false;

    if (this.tween) {
      this.tween.elapsed += dt;
      const t = Math.min(1, this.tween.elapsed / this.tween.duration);
      const e = easeInOutCubic(t);
      this.newPos.lerpVectors(this.tween.fromPos, this.tween.toPos, e);
      // track REAL per-frame velocity for a clean handoff on interrupt
      if (dt > 1e-4) this.velocity.subVectors(this.newPos, this.prevTweenPos).multiplyScalar(1 / dt);
      this.prevTweenPos.copy(this.newPos);
      this.camera.position.copy(this.newPos);
      this.controls.target.lerpVectors(this.tween.fromTarget, this.tween.toTarget, e);
      changed = true;
      if (t >= 1) {
        this.tween = null;
        this.velocity.set(0, 0, 0); // arrived: settle
      }
    } else {
      // free flight: rebuild the wish-dir from the LIVE camera basis each frame so
      // forward always tracks where you're looking (even after a drag-orbit).
      this.camera.getWorldDirection(this.fwd).normalize();
      this.right.crossVectors(this.fwd, WORLD_UP).normalize();
      this.wish.set(0, 0, 0);
      const k = this.keys;
      if (k.f) this.wish.add(this.fwd);
      if (k.b) this.wish.sub(this.fwd);
      if (k.r) this.wish.add(this.right);
      if (k.l) this.wish.sub(this.right);
      if (k.up) this.wish.add(WORLD_UP);
      if (k.down) this.wish.sub(WORLD_UP);

      const term = this.terminalSpeed();
      if (this.wish.lengthSq() > 0) {
        this.wish.normalize();
        // accel = term*lambda => terminal speed converges to `term` while held
        this.velocity.addScaledVector(this.wish, term * this.lambda * dt);
      }
      this.velocity.multiplyScalar(Math.exp(-this.lambda * dt)); // frame-rate-stable decay
      const sp = this.velocity.length();
      if (sp > term) this.velocity.multiplyScalar(term / sp);

      if (this.velocity.lengthSq() > 1e-4) {
        this.step.copy(this.velocity).multiplyScalar(dt);
        this.camera.position.add(this.step);
        this.controls.target.add(this.step); // offset-invariant => real free flight
        changed = true;
      } else {
        this.velocity.set(0, 0, 0);
      }

      // LOOK: arrow keys yaw/pitch the view, with matching exp-decay momentum.
      // Rotate the offset (position - target) around world-up (yaw) and the
      // camera's right axis (pitch); controls.update(dt) re-clamps the polar angle.
      const maxYaw = 1.8; // rad/s
      const maxPitch = 1.3;
      let yawAcc = 0;
      let pitchAcc = 0;
      if (k.yawL) yawAcc += 1;
      if (k.yawR) yawAcc -= 1;
      if (k.pitchU) pitchAcc += 1;
      if (k.pitchD) pitchAcc -= 1;
      this.yawVel += yawAcc * maxYaw * this.lambda * dt;
      this.pitchVel += pitchAcc * maxPitch * this.lambda * dt;
      this.yawVel *= Math.exp(-this.lambda * dt);
      this.pitchVel *= Math.exp(-this.lambda * dt);
      this.yawVel = Math.max(-maxYaw, Math.min(maxYaw, this.yawVel));
      this.pitchVel = Math.max(-maxPitch, Math.min(maxPitch, this.pitchVel));

      // snap below ~0.7°/s (imperceptible) so the view fully settles
      if (Math.abs(this.yawVel) > 1.2e-2 || Math.abs(this.pitchVel) > 1.2e-2) {
        this.lookOffset.subVectors(this.camera.position, this.controls.target);
        if (Math.abs(this.yawVel) > 1e-4) {
          this.lookOffset.applyAxisAngle(WORLD_UP, this.yawVel * dt);
        }
        if (Math.abs(this.pitchVel) > 1e-4) {
          this.lookFwd.copy(this.lookOffset).multiplyScalar(-1).normalize(); // forward = -offset
          this.lookRight.crossVectors(this.lookFwd, WORLD_UP).normalize();
          this.lookOffset.applyAxisAngle(this.lookRight, this.pitchVel * dt);
        }
        this.camera.position.copy(this.controls.target).add(this.lookOffset);
        changed = true;
      } else {
        this.yawVel = 0;
        this.pitchVel = 0;
      }
    }

    const moved = this.controls.update(dt); // dt => frame-rate-independent damping
    return changed || moved === true;
  }

  dispose(): void {
    this.controls.dispose();
  }
}
