import * as THREE from 'three';
import type { DamageTextSystem } from './damageText';
import type { EnemyEntity } from './enemies';
import type { BillboardParticleSystem } from './particles';

export interface WuXingHitResult {
  enemy: EnemyEntity;
  damage: number;
  isCrit: boolean;
  hitPos: THREE.Vector3;
}

interface FiveElementArray {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  center: THREE.Vector3;
  radius: number;
  age: number;
  duration: number;
  dotTimer: number;
}

interface EnemyCubeProjectile {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  deflected: boolean;
  damage: number;
}

const ARRAY_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ARRAY_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uFade;
  varying vec2 vUv;

  vec3 getFiveElementColor(float idx) {
    // 金、青、藍、紅、黃 五色流轉
    float t = fract(idx) * 5.0;
    vec3 cGold   = vec3(1.00, 0.85, 0.25);
    vec3 cCyan   = vec3(0.15, 0.96, 0.88);
    vec3 cBlue   = vec3(0.24, 0.56, 1.00);
    vec3 cRed    = vec3(0.98, 0.25, 0.30);
    vec3 cYellow = vec3(1.00, 0.95, 0.38);

    if (t < 1.0) return mix(cGold, cCyan, t);
    if (t < 2.0) return mix(cCyan, cBlue, t - 1.0);
    if (t < 3.0) return mix(cBlue, cRed, t - 2.0);
    if (t < 4.0) return mix(cRed, cYellow, t - 3.0);
    return mix(cYellow, cGold, t - 4.0);
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;

    float theta = atan(p.y, p.x);

    // 極座標由內向外流動波紋
    float outwardWave = sin(r * 26.0 - uTime * 4.2 + sin(theta * 5.0 + uTime) * 0.6);
    float ring1 = smoothstep(0.035, 0.0, abs(r - 0.92));
    float ring2 = smoothstep(0.025, 0.0, abs(r - 0.72));
    float ring3 = smoothstep(0.022, 0.0, abs(r - 0.45));
    float ringCore = smoothstep(0.22, 0.0, r);

    // 顛倒五行五角輻射符紋與旋轉陣紋
    float rotA = theta + uTime * 0.65;
    float rotB = theta - uTime * 0.85;
    float pentagramSpokes = smoothstep(0.06, 0.0, abs(sin(rotA * 2.5))) * smoothstep(0.95, 0.15, r);
    float runeTicks = step(0.45, sin(rotB * 15.0)) * smoothstep(0.07, 0.0, abs(r - 0.82));
    float innerSeal = smoothstep(0.04, 0.0, abs(sin(rotB * 5.0 + r * 8.0))) * smoothstep(0.55, 0.12, r);

    float flowMask = smoothstep(0.35, 0.95, outwardWave) * (1.0 - r * 0.7) * 0.42;
    float intensity = ring1 * 1.15 + ring2 * 0.9 + ring3 * 0.85 + ringCore * 0.65
                    + pentagramSpokes * 0.65 + runeTicks * 0.9 + innerSeal * 0.65 + flowMask;

    float colorPhase = (theta / 6.2831853) + r * 0.55 - uTime * 0.22;
    vec3 col = getFiveElementColor(colorPhase);
    col = mix(col, vec3(1.0, 0.98, 0.9), (ring1 + ringCore) * 0.45);

    float edgeAlpha = smoothstep(1.0, 0.88, r);
    float alpha = clamp(intensity * edgeAlpha * uFade * 0.88, 0.0, 0.95);
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(col * 1.2, alpha);
  }
`;

const SHIELD_VERTEX_SHADER = `
  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = normalize(position);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalDir = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SHIELD_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uFade;
  uniform vec3 uRipplePos;
  uniform float uRippleTime;

  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  // 3D Simplex / Perlin Gradient Noise（無外部貼圖純 GPU 運算）
  vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g  = step(x0.yzx, x0.xyz);
    vec3 l  = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod(i, 289.0);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 1.0 / 7.0;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x;
    p1 *= norm.y;
    p2 *= norm.z;
    p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  vec3 fiveColorSpectrum(float t) {
    float p = fract(t) * 5.0;
    vec3 c1 = vec3(1.00, 0.84, 0.22); // 金
    vec3 c2 = vec3(0.12, 0.96, 0.88); // 青
    vec3 c3 = vec3(0.22, 0.56, 1.00); // 藍
    vec3 c4 = vec3(0.98, 0.24, 0.34); // 紅
    vec3 c5 = vec3(1.00, 0.95, 0.36); // 黃
    if (p < 1.0) return mix(c1, c2, p);
    if (p < 2.0) return mix(c2, c3, p - 1.0);
    if (p < 3.0) return mix(c3, c4, p - 2.0);
    if (p < 4.0) return mix(c4, c5, p - 3.0);
    return mix(c5, c1, p - 4.0);
  }

  void main() {
    vec3 nPos = vLocalPos * 2.4;
    float n1 = snoise(nPos + vec3(uTime * 0.55, -uTime * 0.35, uTime * 0.42));
    float n2 = snoise(nPos * 2.1 - vec3(uTime * 0.72, uTime * 0.48, -uTime * 0.5));
    float flow = n1 * 0.65 + n2 * 0.35;

    // 流動五色神光紋理
    float band = smoothstep(0.18, 0.78, abs(sin(flow * 4.5 + uTime * 1.6)));
    vec3 baseCol = fiveColorSpectrum(flow * 0.55 + uTime * 0.16 + vLocalPos.y * 0.25);

    // 菲涅爾透明邊緣光暈
    float fresnel = pow(1.0 - abs(dot(normalize(vNormalDir), normalize(vViewDir))), 2.2);

    // 子彈撞擊神光罩觸發的擴散漣漪 (Shader Ripple)
    float rippleWave = 0.0;
    if (uRippleTime < 1.2) {
      float arcDist = distance(normalize(vLocalPos), normalize(uRipplePos));
      float waveRadius = uRippleTime * 2.2;
      float ring = exp(-pow((arcDist - waveRadius) * 8.0, 2.0));
      rippleWave = ring * (1.0 - uRippleTime / 1.2) * 1.8;
    }

    vec3 finalColor = baseCol * (0.65 + band * 0.8 + fresnel * 1.1)
                    + vec3(1.0, 0.98, 0.92) * rippleWave;
    float alpha = clamp((0.14 + band * 0.22 + fresnel * 0.48 + rippleWave * 0.55) * uFade, 0.0, 0.9);

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

const _toPlayer = new THREE.Vector3();
const _hitNormal = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);

export class WuXingSystem {
  private scene: THREE.Scene;
  private particles: BillboardParticleSystem;
  private damageText: DamageTextSystem;

  public active = false;
  public arrayStability = 100;
  public arrayCoins = 0;
  public magneticCharge = 100;

  private arrays: FiveElementArray[] = [];
  private arrayGeo: THREE.PlaneGeometry;

  private shieldMesh: THREE.Mesh;
  private shieldGeo: THREE.SphereGeometry;
  private shieldMat: THREE.ShaderMaterial;
  private shieldRadius = 2.85;
  private shieldFade = 0;
  private rippleElapsed = 5.0;

  private projectiles: EnemyCubeProjectile[] = [];
  private projGeo: THREE.BoxGeometry;
  private projMatEnemy: THREE.MeshStandardMaterial;
  private projMatDeflected: THREE.MeshStandardMaterial;
  private rangedFireTimer = 0;
  private labelCooldownMap = new Map<number, number>();

  constructor(
    scene: THREE.Scene,
    particles: BillboardParticleSystem,
    damageText: DamageTextSystem,
  ) {
    this.scene = scene;
    this.particles = particles;
    this.damageText = damageText;

    this.arrayGeo = new THREE.PlaneGeometry(10.4, 10.4);
    this.arrayGeo.rotateX(-Math.PI / 2);

    this.shieldGeo = new THREE.SphereGeometry(this.shieldRadius, 40, 28);
    this.shieldMat = new THREE.ShaderMaterial({
      vertexShader: SHIELD_VERTEX_SHADER,
      fragmentShader: SHIELD_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uFade: { value: 0 },
        uRipplePos: { value: new THREE.Vector3(0, 0, 1) },
        uRippleTime: { value: 5.0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.shieldMesh = new THREE.Mesh(this.shieldGeo, this.shieldMat);
    this.shieldMesh.visible = false;
    this.scene.add(this.shieldMesh);

    this.projGeo = new THREE.BoxGeometry(0.38, 0.38, 0.38);
    this.projMatEnemy = new THREE.MeshStandardMaterial({
      color: 0xff2942,
      emissive: 0x9e0b22,
      emissiveIntensity: 1.3,
      roughness: 0.3,
    });
    this.projMatDeflected = new THREE.MeshStandardMaterial({
      color: 0x3ef7df,
      emissive: 0xffd84d,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
  }

  public setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.clearProjectiles();
    }
  }

  /**
   * 功法一：點擊戰場地面部署「顛倒五行陣」（極座標五色 Shader 圓盤）
   */
  public deployArray(
    targetPos: THREE.Vector3,
    enemies: EnemyEntity[],
    onEnemyHit: (hit: WuXingHitResult) => void,
  ): void {
    if (this.arrays.length >= 2) {
      const oldest = this.arrays.shift()!;
      this.scene.remove(oldest.mesh);
      oldest.mat.dispose();
    }

    const mat = new THREE.ShaderMaterial({
      vertexShader: ARRAY_VERTEX_SHADER,
      fragmentShader: ARRAY_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uFade: { value: 1.0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    const mesh = new THREE.Mesh(this.arrayGeo, mat);
    mesh.position.set(targetPos.x, 0.05, targetPos.z);
    this.scene.add(mesh);

    const arr: FiveElementArray = {
      mesh,
      mat,
      center: new THREE.Vector3(targetPos.x, 0, targetPos.z),
      radius: 5.0,
      age: 0,
      duration: 11.0,
      dotTimer: 0.1,
    };
    this.arrays.push(arr);
    this.arrayStability = 100;
    this.particles.emitFiveColorRipple(mesh.position, new THREE.Vector3(0, 1, 0), 36);

    // 展開瞬間對陣內妖獸震懾一次
    const rSq = arr.radius * arr.radius;
    for (let j = enemies.length - 1; j >= 0; j--) {
      const e = enemies[j];
      const dx = e.mesh.position.x - arr.center.x;
      const dz = e.mesh.position.z - arr.center.z;
      if (dx * dx + dz * dz <= rSq) {
        e.slowFactor = 0.4;
        e.suppressionTint = 1.0;
        this.damageText.spawnLabel(e.mesh.position, '困陣', '#58fcec');
        onEnemyHit({
          enemy: e,
          damage: 28,
          isCrit: false,
          hitPos: e.mesh.position.clone(),
        });
      }
    }
  }

  /**
   * 功法三（主動）：釋放「元磁神光震爆」，五色神光橫掃周圍妖獸
   */
  public triggerMagneticBurst(
    playerPos: THREE.Vector3,
    enemies: EnemyEntity[],
    onEnemyHit: (hit: WuXingHitResult) => void,
  ): void {
    const burstDmg = this.magneticCharge >= 40 ? 64 : 36;
    if (this.magneticCharge >= 40) {
      this.magneticCharge = Math.max(0, this.magneticCharge - 40);
    }
    this.rippleElapsed = 0;
    this.shieldMat.uniforms.uRipplePos.value.set(0, 1, 0);
    this.shieldMat.uniforms.uRippleTime.value = 0;
    this.particles.emitFiveColorRipple(
      new THREE.Vector3(playerPos.x, 1.2, playerPos.z),
      new THREE.Vector3(0, 1, 0),
      44,
    );

    const radiusSq = 6.5 * 6.5;
    for (let j = enemies.length - 1; j >= 0; j--) {
      const e = enemies[j];
      const dx = e.mesh.position.x - playerPos.x;
      const dz = e.mesh.position.z - playerPos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq <= radiusSq) {
        const d = Math.max(Math.sqrt(distSq), 0.1);
        e.knockbackVel.x += (dx / d) * 11.5;
        e.knockbackVel.z += (dz / d) * 11.5;
        e.knockbackYVel = Math.max(e.knockbackYVel, 2.8);
        e.suppressionTint = 1.0;
        this.particles.emitFiveColorRipple(e.mesh.position, undefined, 16);
        onEnemyHit({
          enemy: e,
          damage: burstDmg,
          isCrit: true,
          hitPos: e.mesh.position.clone(),
        });
      }
    }
  }

  private spawnEnemyProjectile(fromPos: THREE.Vector3, playerPos: THREE.Vector3): void {
    const mesh = new THREE.Mesh(this.projGeo, this.projMatEnemy);
    mesh.position.set(fromPos.x, 1.15, fromPos.z);
    _toPlayer.set(playerPos.x - fromPos.x, 1.1 - 1.15, playerPos.z - fromPos.z).normalize();
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      vel: _toPlayer.clone().multiplyScalar(8.8),
      age: 0,
      maxAge: 4.5,
      deflected: false,
      damage: 10,
    });
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    enemies: EnemyEntity[],
    onEnemyHit: (hit: WuXingHitResult) => void,
    onBulletDeflected: () => void,
    onPlayerBulletHit: (dmg: number) => void,
  ): void {
    // 1. 更新 Perlin Noise 元磁神光護罩球體
    const targetFade = this.active ? 1.0 : 0.0;
    this.shieldFade = THREE.MathUtils.damp(this.shieldFade, targetFade, 8, dt);
    this.rippleElapsed += dt;

    if (this.shieldFade > 0.01) {
      this.shieldMesh.visible = true;
      this.shieldMesh.position.set(playerPos.x, playerPos.y + 1.15, playerPos.z);
      this.shieldMat.uniforms.uTime.value = elapsed;
      this.shieldMat.uniforms.uFade.value = this.shieldFade;
      this.shieldMat.uniforms.uRippleTime.value = this.rippleElapsed;
    } else {
      this.shieldMesh.visible = false;
    }

    // 2. 更新所有「顛倒五行陣」極座標流轉著色器與困陣減速/傷害
    for (const [eid, cd] of this.labelCooldownMap.entries()) {
      if (cd - dt <= 0) this.labelCooldownMap.delete(eid);
      else this.labelCooldownMap.set(eid, cd - dt);
    }

    for (let i = this.arrays.length - 1; i >= 0; i--) {
      const arr = this.arrays[i];
      arr.age += dt;
      arr.dotTimer -= dt;
      if (arr.age >= arr.duration) {
        this.scene.remove(arr.mesh);
        arr.mat.dispose();
        this.arrays.splice(i, 1);
        continue;
      }

      const lifeRatio = arr.age / arr.duration;
      const fade = lifeRatio > 0.8 ? (1.0 - lifeRatio) / 0.2 : Math.min(1, arr.age * 4);
      arr.mat.uniforms.uTime.value = elapsed;
      arr.mat.uniforms.uFade.value = fade;

      const rSq = arr.radius * arr.radius;
      const doDamageTick = arr.dotTimer <= 0;
      if (doDamageTick) arr.dotTimer = 0.45;

      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        const dx = enemy.mesh.position.x - arr.center.x;
        const dz = enemy.mesh.position.z - arr.center.z;
        if (dx * dx + dz * dz <= rSq) {
          // 踏入顛倒五行陣：移動速度強行削減 60%（保留 40%），身體泛起五彩壓制光效
          enemy.slowFactor = Math.min(enemy.slowFactor, 0.4);
          enemy.suppressionTint = 1.0;

          if (!this.labelCooldownMap.has(enemy.id)) {
            this.labelCooldownMap.set(enemy.id, 1.85);
            this.damageText.spawnLabel(enemy.mesh.position, '困陣', '#58fcec');
          }

          if (doDamageTick) {
            this.particles.emitFiveColorRipple(enemy.mesh.position, undefined, 8);
            onEnemyHit({
              enemy,
              damage: 22,
              isCrit: Math.random() < 0.2,
              hitPos: enemy.mesh.position.clone(),
            });
          }
        }
      }
    }

    // 陣法穩定度顯示
    if (this.arrays.length > 0) {
      const freshest = this.arrays[this.arrays.length - 1];
      this.arrayStability = Math.max(
        0,
        Math.round((1 - freshest.age / freshest.duration) * 100),
      );
    } else {
      this.arrayStability = 0;
    }

    // 3. 遠程妖獸發射方塊子彈 & 元磁神光「60° 磁力軌跡扭曲」演算法
    if (this.active) {
      this.magneticCharge = Math.min(100, this.magneticCharge + dt * 5.5);
      this.rangedFireTimer -= dt;
      if (this.rangedFireTimer <= 0 && enemies.length > 0 && this.projectiles.length < 18) {
        this.rangedFireTimer = 0.95;
        const rangedCandidates = enemies.filter(
          (e) => e.mesh.position.distanceToSquared(playerPos) > 4.2 * 4.2,
        );
        if (rangedCandidates.length > 0) {
          const shooter =
            rangedCandidates[Math.floor(Math.random() * rangedCandidates.length)];
          this.spawnEnemyProjectile(shooter.mesh.position, playerPos);
        }
      }
    }

    const shieldCenterY = playerPos.y + 1.15;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.age += dt;
      proj.mesh.position.addScaledVector(proj.vel, dt);
      proj.mesh.rotation.x += dt * 7;
      proj.mesh.rotation.y += dt * 9;

      if (proj.age >= proj.maxAge) {
        this.scene.remove(proj.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      const dx = proj.mesh.position.x - playerPos.x;
      const dy = proj.mesh.position.y - shieldCenterY;
      const dz = proj.mesh.position.z - playerPos.z;
      const distToShield = Math.hypot(dx, dy, dz);

      if (!proj.deflected && this.active && distToShield <= this.shieldRadius + 0.2) {
        // 【磁力軌跡扭曲演算法】：進入元磁神光罩半徑邊界，速度向量瞬間偏轉 60° 滑開彈走！
        proj.deflected = true;
        proj.mesh.material = this.projMatDeflected;
        const deflectSign = Math.random() < 0.5 ? 1 : -1;
        proj.vel.applyAxisAngle(_upAxis, (Math.PI / 3) * deflectSign);
        proj.vel.y = 0.65;
        proj.vel.multiplyScalar(1.32);

        // 觸發球面 Shader Ripple 與五彩 Billboard 粒子漣漪
        _hitNormal.set(dx, dy, dz).normalize();
        this.shieldMat.uniforms.uRipplePos.value.copy(_hitNormal);
        this.rippleElapsed = 0;
        this.shieldMat.uniforms.uRippleTime.value = 0;
        this.particles.emitFiveColorRipple(proj.mesh.position, _hitNormal, 28);

        this.arrayCoins += 25;
        this.magneticCharge = Math.min(100, this.magneticCharge + 10);
        onBulletDeflected();
        continue;
      }

      if (!proj.deflected && distToShield <= 0.85) {
        this.scene.remove(proj.mesh);
        this.projectiles.splice(i, 1);
        onPlayerBulletHit(proj.damage);
        continue;
      }

      // 被磁力扭曲彈飛的子彈若擊中敵方妖獸，可造成反彈傷害並掉落大陣金幣
      if (proj.deflected) {
        for (let j = enemies.length - 1; j >= 0; j--) {
          const enemy = enemies[j];
          const ex = enemy.mesh.position.x - proj.mesh.position.x;
          const ez = enemy.mesh.position.z - proj.mesh.position.z;
          if (ex * ex + ez * ez <= 1.2) {
            this.particles.emitFiveColorRipple(proj.mesh.position, undefined, 16);
            this.arrayCoins += 40;
            onEnemyHit({
              enemy,
              damage: 38,
              isCrit: true,
              hitPos: enemy.mesh.position.clone(),
            });
            this.scene.remove(proj.mesh);
            this.projectiles.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  private clearProjectiles(): void {
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
    }
    this.projectiles.length = 0;
  }

  public clear(): void {
    for (const arr of this.arrays) {
      this.scene.remove(arr.mesh);
      arr.mat.dispose();
    }
    this.arrays.length = 0;
    this.clearProjectiles();
    this.labelCooldownMap.clear();
    this.arrayStability = 0;
    this.arrayCoins = 0;
    this.magneticCharge = 100;
    this.rangedFireTimer = 0.5;
  }

  public dispose(): void {
    this.clear();
    this.scene.remove(this.shieldMesh);
    this.arrayGeo.dispose();
    this.shieldGeo.dispose();
    this.shieldMat.dispose();
    this.projGeo.dispose();
    this.projMatEnemy.dispose();
    this.projMatDeflected.dispose();
  }
}
