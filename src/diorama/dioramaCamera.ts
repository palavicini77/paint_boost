import * as THREE from 'three';

const DEFAULT_AZIMUTH = -0.58;
const DEFAULT_POLAR = 1.02;
const DEFAULT_DISTANCE = 22.8;
const DEFAULT_TARGET = new THREE.Vector3(0.0, 2.05, 0.25);

/**
 * Cámara orbital esférica amortiguada para el taller de Maquetas 3D.
 */
export class DioramaCameraController {
  readonly camera: THREE.PerspectiveCamera;

  private azimuth = DEFAULT_AZIMUTH;
  private polar = DEFAULT_POLAR;
  private distance = DEFAULT_DISTANCE;
  private readonly target = DEFAULT_TARGET.clone();

  private targetAzimuth = DEFAULT_AZIMUTH;
  private targetPolar = DEFAULT_POLAR;
  private targetDistance = DEFAULT_DISTANCE;
  private readonly goalTarget = DEFAULT_TARGET.clone();

  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpForward = new THREE.Vector3();

  constructor(aspect = 16 / 9) {
    this.camera = new THREE.PerspectiveCamera(40, Math.max(0.2, aspect), 0.1, 140);
    this.applyImmediate();
  }

  setViewport(width: number, height: number): void {
    this.camera.aspect = Math.max(0.2, width / Math.max(1, height));
    this.camera.updateProjectionMatrix();
  }

  orbitBy(deltaPxX: number, deltaPxY: number): void {
    this.targetAzimuth -= deltaPxX * 0.0068;
    this.targetPolar = THREE.MathUtils.clamp(this.targetPolar - deltaPxY * 0.0058, 0.24, 1.38);
  }

  zoomBy(factor: number): void {
    this.targetDistance = THREE.MathUtils.clamp(this.targetDistance * factor, 5.6, 25.0);
  }

  panBy(deltaPxX: number, deltaPxY: number): void {
    const panScale = this.distance * 0.00145;
    this.camera.getWorldDirection(this.tmpForward);
    this.tmpForward.y = 0;
    if (this.tmpForward.lengthSq() > 0.0001) {
      this.tmpForward.normalize();
    } else {
      this.tmpForward.set(0, 0, -1);
    }
    this.tmpRight.crossVectors(this.tmpForward, THREE.Object3D.DEFAULT_UP).normalize();
    this.goalTarget.addScaledVector(this.tmpRight, -deltaPxX * panScale);
    this.goalTarget.addScaledVector(this.tmpForward, deltaPxY * panScale);
    this.clampGoalTarget();
  }

  reframe(): void {
    this.targetAzimuth = DEFAULT_AZIMUTH;
    this.targetPolar = DEFAULT_POLAR;
    this.targetDistance = DEFAULT_DISTANCE;
    this.goalTarget.copy(DEFAULT_TARGET);
  }

  focusOnPoint(anchor: THREE.Vector3, idealViewDir: THREE.Vector3, distance = 9.2): void {
    const dir = idealViewDir.clone().normalize();
    const desiredAz = Math.atan2(dir.x, dir.z);
    let diff = desiredAz - this.targetAzimuth;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.targetAzimuth += diff;
    this.targetPolar = THREE.MathUtils.clamp(
      Math.acos(THREE.MathUtils.clamp(dir.y, -0.95, 0.95)),
      0.32,
      1.3,
    );
    this.targetDistance = THREE.MathUtils.clamp(distance, 6.4, 17.5);
    this.goalTarget.copy(anchor);
    this.clampGoalTarget();
  }

  setTimelapsePose(progress01: number): void {
    const eased = progress01 * progress01 * (3 - 2 * progress01);
    this.targetAzimuth = DEFAULT_AZIMUTH + eased * Math.PI * 2;
    this.targetPolar = 0.94 + Math.sin(eased * Math.PI * 2) * 0.14;
    this.targetDistance = 15.6 - Math.sin(eased * Math.PI) * 2.0;
    this.goalTarget.copy(DEFAULT_TARGET);
  }

  gentleAutoOrbit(dtSec: number): void {
    this.targetAzimuth += dtSec * 0.14;
  }

  private clampGoalTarget(): void {
    this.goalTarget.x = THREE.MathUtils.clamp(this.goalTarget.x, -4.6, 4.6);
    this.goalTarget.y = THREE.MathUtils.clamp(this.goalTarget.y, 0.2, 5.4);
    this.goalTarget.z = THREE.MathUtils.clamp(this.goalTarget.z, -4.6, 4.6);
  }

  update(dtSec: number, reducedMotion: boolean): void {
    const lerp = reducedMotion ? 1.0 : 1 - Math.exp(-8.5 * dtSec);
    this.azimuth = THREE.MathUtils.lerp(this.azimuth, this.targetAzimuth, lerp);
    this.polar = THREE.MathUtils.lerp(this.polar, this.targetPolar, lerp);
    this.distance = THREE.MathUtils.lerp(this.distance, this.targetDistance, lerp);
    this.target.lerp(this.goalTarget, lerp);
    this.applyImmediate();
  }

  private applyImmediate(): void {
    const sinP = Math.sin(this.polar);
    this.tmpVec.set(
      this.distance * sinP * Math.sin(this.azimuth),
      this.distance * Math.cos(this.polar),
      this.distance * sinP * Math.cos(this.azimuth),
    );
    this.camera.position.copy(this.target).add(this.tmpVec);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld(true);
  }
}
