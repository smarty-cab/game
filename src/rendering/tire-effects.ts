import * as THREE from "three";
import type { VehiclePhysics } from "../physics/vehicle-physics";
import { disposeWorldGroup } from "./dispose-group";

// One soft mask, one batch per effect. Positions are in world space.
export class TireEffects {
  private group = new THREE.Group();
  private mask: THREE.CanvasTexture;
  private contact: THREE.InstancedMesh;
  private dust?: THREE.InstancedMesh;
  private particles = Array.from({ length: 20 }, () => ({
    point: new THREE.Vector3(), age: 1, drift: 0,
  }));
  private next = 0;
  private timer = 0;
  private transform = new THREE.Object3D();
  private normal = new THREE.Vector3();
  private axis = new THREE.Vector3(0, 0, 1);
  private opacity = new THREE.InstancedBufferAttribute(new Float32Array(20 * 4).fill(1), 4);

  constructor(scene: THREE.Scene, private salt: boolean, gravel: boolean, low: boolean) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, "#fff");
    fade.addColorStop(1, "#fff0");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 64, 64);
    this.mask = new THREE.CanvasTexture(canvas);
    const batch = (name: string, count: number, color: number, opacity: number) => {
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(),
        new THREE.MeshBasicMaterial({ map: this.mask, color, transparent: true,
          opacity, depthWrite: false, toneMapped: false }), count);
      mesh.name = name;
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);
      return mesh;
    };
    this.contact = batch("tire-contact", 4, 0x100e18, 0.72);
    if (!low && (salt || gravel))
      this.dust = batch("wheel-dust", this.particles.length, salt ? 0xfff8ec : 0xc9976b, 0.34);
    if (this.dust) {
      this.dust.geometry.setAttribute("color", this.opacity);
      (this.dust.material as THREE.MeshBasicMaterial).vertexColors = true;
    }
    scene.add(this.group);
  }

  update(physics: VehiclePhysics, camera: THREE.Camera, dt: number) {
    const wheels = physics.controller;
    const pose = this.transform;
    this.contact.count = 0;
    this.timer -= dt;
    const emit = this.dust && this.timer <= 0 && Math.abs(physics.speedKph()) > 10;
    for (let i = 0; i < 4; i++) {
      if (!wheels.wheelIsInContact(i)) continue;
      const p = wheels.wheelContactPoint(i);
      const n = wheels.wheelContactNormal(i);
      if (!p || !n || n.y < 0.5) continue;
      this.normal.set(n.x, n.y, n.z).normalize();
      pose.position.set(p.x, p.y, p.z).addScaledVector(this.normal, 0.012);
      pose.quaternion.setFromUnitVectors(this.axis, this.normal);
      pose.scale.setScalar(0.82);
      pose.updateMatrix();
      this.contact.setMatrixAt(this.contact.count++, pose.matrix);
      if (emit && i >= 2 && (!this.salt || Math.abs(p.y) < 0.025)) {
        const puff = this.particles[this.next++ % this.particles.length];
        puff.point.copy(pose.position);
        puff.age = 0;
        puff.drift = Math.random() - 0.5;
      }
    }
    this.contact.instanceMatrix.needsUpdate = true;
    if (!this.dust) return;
    if (emit) this.timer = 0.07;
    this.dust.count = 0;
    for (const puff of this.particles) {
      puff.age += dt / 0.7;
      if (puff.age >= 1) continue;
      const t = puff.age;
      pose.position.copy(puff.point);
      pose.position.y += 0.13 + t * 0.5;
      pose.position.x += puff.drift * t;
      pose.quaternion.copy(camera.quaternion);
      pose.scale.setScalar(0.32 + t * 1.2);
      pose.updateMatrix();
      const slot = this.dust.count++;
      this.dust.setMatrixAt(slot, pose.matrix);
      this.opacity.setW(slot, (1 - t) ** 2);
    }
    this.dust.instanceMatrix.needsUpdate = true;
    this.opacity.needsUpdate = true;
  }
  clear() {
    for (const puff of this.particles) puff.age = 1;
  }
  dispose() {
    this.mask.dispose();
    disposeWorldGroup(this.group);
  }
}
