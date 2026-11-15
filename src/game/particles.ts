import * as THREE from 'three';
import { GameConfig } from './config';

export class BillboardParticleSystem {
  private scene: THREE.Scene;
  private maxCount: number;
  private activeCount = 0;

  private positions: Float32Array;
  private velocities: Float32Array;
  private colors: Float32Array;
  private sizes: Float32Array;
  private initialSizes: Float32Array;
  private alphas: Float32Array;
  private ages: Float32Array;
  private lifetimes: Float32Array;
  private types: Float32Array;

  private geometry: THREE.BufferGeometry;
  private posAttr: THREE.BufferAttribute;
  private colorAttr: THREE.BufferAttribute;
  private sizeAttr: THREE.BufferAttribute;
  private alphaAttr: THREE.BufferAttribute;
  private typeAttr: THREE.BufferAttribute;
  private material: THREE.ShaderMaterial;
  private points: THREE.Points;

  constructor(scene: THREE.Scene, pixelRatio: number) {
    this.scene = scene;
    this.maxCount = GameConfig.particles.maxCount;

    this.positions = new Float32Array(this.maxCount * 3);
    this.velocities = new Float32Array(this.maxCount * 3);
    this.colors = new Float32Array(this.maxCount * 3);
    this.sizes = new Float32Array(this.maxCount);
    this.initialSizes = new Float32Array(this.maxCount);
    this.alphas = new Float32Array(this.maxCount);
    this.ages = new Float32Array(this.maxCount);
    this.lifetimes = new Float32Array(this.maxCount);
    this.types = new Float32Array(this.maxCount);

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.colorAttr = new THREE.BufferAttribute(this.colors, 3);
    this.sizeAttr = new THREE.BufferAttribute(this.sizes, 1);
    this.alphaAttr = new THREE.BufferAttribute(this.alphas, 1);
    this.typeAttr = new THREE.BufferAttribute(this.types, 1);

    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.alphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.typeAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('aColor', this.colorAttr);
    this.geometry.setAttribute('aSize', this.sizeAttr);
    this.geometry.setAttribute('aAlpha', this.alphaAttr);
    this.geometry.setAttribute('aType', this.typeAttr);
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.ShaderMaterial({
      uniforms: { uPixelRatio: { value: pixelRatio } },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        attribute float aType;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vType;
        uniform float uPixelRatio;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vType = aType;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(aSize * uPixelRatio * (340.0 / -mvPosition.z), 1.0, 96.0);
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        varying float vType;
        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          if (vType < 0.5) {
            vec2 flatUv = vec2(uv.x, uv.y * 1.45);
            float diamond = abs(flatUv.x) + abs(flatUv.y);
            if (diamond > 0.52) discard;
            float gridLine = smoothstep(0.08, 0.0, abs(abs(flatUv.x) - abs(flatUv.y)));
            float core = smoothstep(0.28, 0.0, diamond);
            float alpha = smoothstep(0.52, 0.08, diamond) * vAlpha;
            vec3 finalCol = mix(vColor, vec3(0.92, 1.0, 1.0), core * 0.7 + gridLine * 0.35);
            gl_FragColor = vec4(finalCol, alpha);
          } else {
            float dist = length(uv);
            if (dist > 0.5) discard;
            float flare = smoothstep(0.14, 0.0, abs(uv.x)) * smoothstep(0.5, 0.0, abs(uv.y))
                        + smoothstep(0.14, 0.0, abs(uv.y)) * smoothstep(0.5, 0.0, abs(uv.x));
            float core = smoothstep(0.24, 0.0, dist);
            float alpha = (smoothstep(0.5, 0.05, dist) + flare * 0.4) * vAlpha;
            vec3 finalCol = mix(vColor, vec3(1.0, 0.99, 0.85), core * 0.85);
            gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 1.0));
          }
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
  }

  public spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    size: number,
    lifetime: number,
    type: number,
  ): void {
    if (this.activeCount >= this.maxCount) return;
    const i = this.activeCount;
    const i3 = i * 3;
    this.positions[i3] = x;
    this.positions[i3 + 1] = y;
    this.positions[i3 + 2] = z;
    this.velocities[i3] = vx;
    this.velocities[i3 + 1] = vy;
    this.velocities[i3 + 2] = vz;
    this.colors[i3] = r;
    this.colors[i3 + 1] = g;
    this.colors[i3 + 2] = b;
    this.initialSizes[i] = size;
    this.sizes[i] = size;
    this.alphas[i] = 1.0;
    this.ages[i] = 0.0;
    this.lifetimes[i] = lifetime;
    this.types[i] = type;
    this.activeCount++;
  }

  public emitSwordTrail(pos: THREE.Vector3, swordVel: THREE.Vector3): void {
    const jitter = 0.16;
    const px = pos.x + (Math.random() - 0.5) * jitter;
    const py = pos.y + (Math.random() - 0.5) * jitter;
    const pz = pos.z + (Math.random() - 0.5) * jitter;
    const vx = -swordVel.x * 0.06 + (Math.random() - 0.5) * 1.4;
    const vy = -swordVel.y * 0.06 + (Math.random() - 0.5) * 1.0;
    const vz = -swordVel.z * 0.06 + (Math.random() - 0.5) * 1.4;
    const shade = 0.85 + Math.random() * 0.15;
    this.spawn(
      px,
      py,
      pz,
      vx,
      vy,
      vz,
      0.35 * shade,
      0.98 * shade,
      0.95 * shade,
      0.34 + Math.random() * 0.18,
      GameConfig.particles.trailLifetime,
      0,
    );
  }

  public emitLightningBurst(
    hitPos: THREE.Vector3,
    count = GameConfig.particles.burstSparkCount,
  ): void {
    for (let k = 0; k < count; k++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.68;
      const speed = 5.5 + Math.random() * 10.5;
      const vx = Math.sin(phi) * Math.cos(theta) * speed;
      const vy = Math.cos(phi) * speed + 2.5;
      const vz = Math.sin(phi) * Math.sin(theta) * speed;
      const goldTint = 0.72 + Math.random() * 0.28;
      this.spawn(
        hitPos.x,
        Math.max(0.25, hitPos.y),
        hitPos.z,
        vx,
        vy,
        vz,
        1.0,
        goldTint,
        0.15 + Math.random() * 0.2,
        0.38 + Math.random() * 0.28,
        GameConfig.particles.sparkLifetime * (0.75 + Math.random() * 0.5),
        1,
      );
    }
  }

  public emitDarkExplosion(pos: THREE.Vector3, count = 18): void {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 5.0;
      this.spawn(
        pos.x,
        pos.y + 0.5,
        pos.z,
        Math.cos(a) * spd,
        3.0 + Math.random() * 4.5,
        Math.sin(a) * spd,
        0.65,
        0.15,
        0.35,
        0.45,
        0.42,
        1,
      );
    }
  }

  public emitGoldenPressureSparks(pos: THREE.Vector3, count = 22): void {
    for (let k = 0; k < count; k++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.6;
      const speed = 4.2 + Math.random() * 8.5;
      this.spawn(
        pos.x + (Math.random() - 0.5) * 0.5,
        Math.max(0.35, pos.y + 0.65),
        pos.z + (Math.random() - 0.5) * 0.5,
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed + 2.2,
        Math.sin(phi) * Math.sin(theta) * speed,
        1.0,
        0.78 + Math.random() * 0.22,
        0.12 + Math.random() * 0.18,
        0.35 + Math.random() * 0.3,
        0.45 + Math.random() * 0.3,
        1,
      );
    }
  }

  public emitFiveColorRipple(
    pos: THREE.Vector3,
    normalOut?: THREE.Vector3,
    count = 28,
  ): void {
    const palette: Array<[number, number, number]> = [
      [1.0, 0.85, 0.22], // 金
      [0.18, 0.96, 0.88], // 青
      [0.25, 0.55, 1.0], // 藍
      [1.0, 0.25, 0.32], // 紅
      [1.0, 0.94, 0.35], // 黃
    ];
    for (let k = 0; k < count; k++) {
      const col = palette[k % palette.length];
      const angle = (k / count) * Math.PI * 2 + Math.random() * 0.2;
      const spd = 2.6 + Math.random() * 4.8;
      const nx = normalOut ? normalOut.x * 2.2 : 0;
      const ny = normalOut ? normalOut.y * 2.2 : 1.4;
      const nz = normalOut ? normalOut.z * 2.2 : 0;
      this.spawn(
        pos.x + (Math.random() - 0.5) * 0.25,
        Math.max(0.25, pos.y + (Math.random() - 0.5) * 0.25),
        pos.z + (Math.random() - 0.5) * 0.25,
        Math.cos(angle) * spd + nx,
        Math.sin(angle * 2) * 1.5 + ny,
        Math.sin(angle) * spd + nz,
        col[0],
        col[1],
        col[2],
        0.34 + Math.random() * 0.24,
        0.45 + Math.random() * 0.25,
        1,
      );
    }
  }

  /** 火彈術尾焰粒子：0.1 秒內迅速縮小消亡 */
  public emitFireballTail(pos: THREE.Vector3, vel: THREE.Vector3, count = 3): void {
    for (let k = 0; k < count; k++) {
      this.spawn(
        pos.x + (Math.random() - 0.5) * 0.28,
        pos.y + (Math.random() - 0.5) * 0.28,
        pos.z + (Math.random() - 0.5) * 0.28,
        -vel.x * 0.12 + (Math.random() - 0.5) * 1.4,
        (Math.random() - 0.2) * 1.6,
        -vel.z * 0.12 + (Math.random() - 0.5) * 1.4,
        1.0,
        0.28 + Math.random() * 0.45,
        0.04 + Math.random() * 0.1,
        0.36 + Math.random() * 0.22,
        0.085 + Math.random() * 0.03,
        0,
      );
    }
  }

  /** 火彈術命中爆開 40 顆火星 */
  public emitFireballExplosion(pos: THREE.Vector3, count = 40): void {
    for (let k = 0; k < count; k++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.72;
      const speed = 4.5 + Math.random() * 9.5;
      this.spawn(
        pos.x + (Math.random() - 0.5) * 0.25,
        Math.max(0.25, pos.y + (Math.random() - 0.5) * 0.25),
        pos.z + (Math.random() - 0.5) * 0.25,
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed + 2.8,
        Math.sin(phi) * Math.sin(theta) * speed,
        1.0,
        0.25 + Math.random() * 0.62,
        0.04 + Math.random() * 0.12,
        0.36 + Math.random() * 0.26,
        0.34 + Math.random() * 0.22,
        1,
      );
    }
  }

  /** 定神符命中：環繞金色封印粒子 */
  public emitFreezeSparkles(pos: THREE.Vector3, count = 24): void {
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2;
      const r = 0.65 + Math.random() * 0.35;
      this.spawn(
        pos.x + Math.cos(a) * r,
        0.4 + Math.random() * 1.2,
        pos.z + Math.sin(a) * r,
        Math.cos(a) * 1.4,
        1.2 + Math.random() * 1.6,
        Math.sin(a) * 1.4,
        1.0,
        0.88,
        0.18,
        0.26 + Math.random() * 0.14,
        0.45 + Math.random() * 0.2,
        0,
      );
    }
  }

  /** 御風術：腳底向左右兩側噴發半透明白色氣流風刃殘影 */
  public emitWindBlades(pos: THREE.Vector3, dirX: number, dirZ: number): void {
    const len = Math.hypot(dirX, dirZ) || 1;
    const fx = dirX / len;
    const fz = dirZ / len;
    // 左右垂直法向量
    const rx = -fz;
    const rz = fx;
    for (const side of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        const spread = 2.8 + Math.random() * 2.2;
        const back = 1.4 + Math.random() * 1.6;
        this.spawn(
          pos.x + side * rx * (0.28 + Math.random() * 0.2),
          0.12 + Math.random() * 0.22,
          pos.z + side * rz * (0.28 + Math.random() * 0.2),
          side * rx * spread - fx * back,
          0.45 + Math.random() * 0.65,
          side * rz * spread - fz * back,
          0.88,
          0.97,
          1.0,
          0.32 + Math.random() * 0.22,
          0.18 + Math.random() * 0.1,
          0,
        );
      }
    }
  }

  /** 巨石術落地：土灰色滾滾煙塵粒子環 */
  public emitBoulderDust(pos: THREE.Vector3, count = 42): void {
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + Math.random() * 0.2;
      const spd = 3.8 + Math.random() * 6.5;
      const shade = 0.42 + Math.random() * 0.24;
      this.spawn(
        pos.x + Math.cos(a) * 0.65,
        0.18 + Math.random() * 0.35,
        pos.z + Math.sin(a) * 0.65,
        Math.cos(a) * spd,
        2.2 + Math.random() * 4.2,
        Math.sin(a) * spd,
        shade * 1.05,
        shade * 0.92,
        shade * 0.78,
        0.58 + Math.random() * 0.38,
        0.48 + Math.random() * 0.28,
        1,
      );
    }
  }

  public update(dt: number): void {
    const gravity = GameConfig.particles.gravity;
    let i = 0;
    while (i < this.activeCount) {
      this.ages[i] += dt;
      if (this.ages[i] >= this.lifetimes[i]) {
        const last = this.activeCount - 1;
        if (i !== last) {
          const i3 = i * 3;
          const l3 = last * 3;
          this.positions[i3] = this.positions[l3];
          this.positions[i3 + 1] = this.positions[l3 + 1];
          this.positions[i3 + 2] = this.positions[l3 + 2];
          this.velocities[i3] = this.velocities[l3];
          this.velocities[i3 + 1] = this.velocities[l3 + 1];
          this.velocities[i3 + 2] = this.velocities[l3 + 2];
          this.colors[i3] = this.colors[l3];
          this.colors[i3 + 1] = this.colors[l3 + 1];
          this.colors[i3 + 2] = this.colors[l3 + 2];
          this.initialSizes[i] = this.initialSizes[last];
          this.sizes[i] = this.sizes[last];
          this.alphas[i] = this.alphas[last];
          this.ages[i] = this.ages[last];
          this.lifetimes[i] = this.lifetimes[last];
          this.types[i] = this.types[last];
        }
        this.activeCount--;
        continue;
      }

      const i3 = i * 3;
      const progress = this.ages[i] / this.lifetimes[i];
      const remain = 1.0 - progress;

      if (this.types[i] >= 0.5) {
        this.velocities[i3 + 1] -= gravity * dt;
        this.velocities[i3] *= 1.0 - 1.5 * dt;
        this.velocities[i3 + 2] *= 1.0 - 1.5 * dt;
        this.positions[i3] += this.velocities[i3] * dt;
        this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
        this.positions[i3 + 2] += this.velocities[i3 + 2] * dt;
        if (this.positions[i3 + 1] < 0.06) {
          this.positions[i3 + 1] = 0.06;
          this.velocities[i3 + 1] = Math.abs(this.velocities[i3 + 1]) * 0.42;
        }
        this.sizes[i] = this.initialSizes[i] * (0.4 + 0.6 * remain);
        this.alphas[i] = remain * remain;
      } else {
        this.positions[i3] += this.velocities[i3] * dt;
        this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
        this.positions[i3 + 2] += this.velocities[i3 + 2] * dt;
        this.sizes[i] = this.initialSizes[i] * remain;
        this.alphas[i] = remain;
      }
      i++;
    }

    this.posAttr.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
    this.alphaAttr.needsUpdate = true;
    this.typeAttr.needsUpdate = true;
    this.geometry.setDrawRange(0, this.activeCount);
  }

  public clear(): void {
    this.activeCount = 0;
    this.geometry.setDrawRange(0, 0);
  }

  public dispose(): void {
    this.scene.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
  }
}
