import * as THREE from 'three';
import type { DamageTextSystem } from './damageText';
import type { EnemyEntity } from './enemies';
import type { BillboardParticleSystem } from './particles';

export interface ElementalHitResult {
  enemy: EnemyEntity;
  damage: number;
  isCrit: boolean;
  hitPos: THREE.Vector3;
}

interface FireballInstance {
  group: THREE.Group;
  points: THREE.Points;
  light: THREE.PointLight;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  tailAccum: number;
  damage: number;
}

interface TalismanInstance {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  targetEnemy: EnemyEntity | null;
  attachedEnemy: EnemyEntity | null;
  freezeRing: THREE.Points | null;
  age: number;
  maxAge: number;
  stuckRemaining: number;
}

interface BoulderInstance {
  group: THREE.Group;
  warningRing: THREE.Mesh;
  targetPos: THREE.Vector3;
  vy: number;
  rotSpeedX: number;
  rotSpeedZ: number;
}

const FIREBALL_VERTEX = `
  attribute vec3 aColor;
  attribute float aSize;
  varying vec3 vColor;
  uniform float uPixelRatio;
  void main() {
    vColor = aColor;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(aSize * uPixelRatio * (340.0 / max(-mvPosition.z, 0.5)), 2.0, 72.0);
  }
`;

const FIREBALL_FRAGMENT = `
  varying vec3 vColor;
  void main() {
    // 扁平橙紅方塊 Billboard 粒子（方形火核＋發光邊緣）
    vec2 p = abs(gl_PointCoord - vec2(0.5)) * 2.0;
    float boxDist = max(p.x, p.y);
    if (boxDist > 0.96) discard;
    float core = smoothstep(0.65, 0.0, boxDist);
    float edge = smoothstep(0.96, 0.25, boxDist);
    vec3 col = mix(vColor, vec3(1.0, 0.96, 0.72), core * 0.65);
    gl_FragColor = vec4(col, edge * 0.88);
  }
`;

function createTalismanTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 224;
  const ctx = canvas.getContext('2d')!;

  // 黃底仙家符紙
  const grad = ctx.createLinearGradient(0, 0, 0, 224);
  grad.addColorStop(0, '#ffe45e');
  grad.addColorStop(0.5, '#f6c318');
  grad.addColorStop(1, '#e59a0c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 224);

  // 金紅雙邊框
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 108, 204);
  ctx.strokeStyle = '#fff59d';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, 96, 192);

  // 朱砂三清敕令符紋
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(42, 34);
  ctx.lineTo(64, 24);
  ctx.lineTo(86, 34);
  ctx.moveTo(64, 24);
  ctx.lineTo(64, 62);
  ctx.moveTo(36, 48);
  ctx.lineTo(92, 48);
  ctx.stroke();

  // 中央紅色「定」字
  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 58px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('定', 64, 108);

  // 下方螺旋符咒筆畫
  ctx.beginPath();
  ctx.moveTo(40, 148);
  ctx.bezierCurveTo(96, 152, 30, 174, 88, 182);
  ctx.lineTo(64, 196);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ElementalSystem {
  private scene: THREE.Scene;
  private pixelRatio: number;
  private particles: BillboardParticleSystem;
  private damageText: DamageTextSystem;

  public active = false;
  public windBuffTimer = 0;
  public talismanCooldown = 0;
  public boulderCooldown = 0;

  private fireballs: FireballInstance[] = [];
  private fireballGeo: THREE.BufferGeometry;
  private fireballMat: THREE.ShaderMaterial;

  private talismans: TalismanInstance[] = [];
  private talismanGeo: THREE.BoxGeometry;
  private talismanTex: THREE.CanvasTexture;
  private talismanMat: THREE.MeshStandardMaterial;
  private freezeRingGeo: THREE.BufferGeometry;
  private freezeRingMat: THREE.PointsMaterial;

  private boulders: BoulderInstance[] = [];
  private boulderChunkGeo: THREE.BoxGeometry;
  private boulderMatDark: THREE.MeshStandardMaterial;
  private boulderMatBrown: THREE.MeshStandardMaterial;
  private warningRingGeo: THREE.RingGeometry;
  private warningRingMat: THREE.MeshBasicMaterial;

  private windAuraGroup: THREE.Group;
  private windAuraMat: THREE.MeshBasicMaterial;
  private windAuraGeos: THREE.BufferGeometry[] = [];
  private windEmitAccum = 0;

  constructor(
    scene: THREE.Scene,
    pixelRatio: number,
    particles: BillboardParticleSystem,
    damageText: DamageTextSystem,
  ) {
    this.scene = scene;
    this.pixelRatio = pixelRatio;
    this.particles = particles;
    this.damageText = damageText;

    // 1. 火彈術立體 Billboard 方塊粒子球 (192 顆重疊方塊)
    const count = 192;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = Math.pow(Math.random(), 0.5) * 0.44;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      const coreHeat = 1.0 - r / 0.45;
      colors[i * 3] = 1.0;
      colors[i * 3 + 1] = 0.22 + coreHeat * 0.58;
      colors[i * 3 + 2] = 0.03 + coreHeat * 0.16;
      sizes[i] = 0.28 + Math.random() * 0.26;
    }
    this.fireballGeo = new THREE.BufferGeometry();
    this.fireballGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.fireballGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    this.fireballGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.fireballMat = new THREE.ShaderMaterial({
      uniforms: { uPixelRatio: { value: this.pixelRatio } },
      vertexShader: FIREBALL_VERTEX,
      fragmentShader: FIREBALL_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // 2. 定神符網格與定身黃色鎖鏈粒子環
    this.talismanGeo = new THREE.BoxGeometry(0.46, 0.78, 0.035);
    this.talismanTex = createTalismanTexture();
    this.talismanMat = new THREE.MeshStandardMaterial({
      map: this.talismanTex,
      emissive: 0xffc81a,
      emissiveIntensity: 0.75,
      roughness: 0.3,
      metalness: 0.15,
    });

    const ringCount = 36;
    const ringPos = new Float32Array(ringCount * 3);
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2;
      const tier = i % 2 === 0 ? 0.55 : 1.05;
      const rad = 0.78 + (i % 3) * 0.1;
      ringPos[i * 3] = Math.cos(a) * rad;
      ringPos[i * 3 + 1] = tier;
      ringPos[i * 3 + 2] = Math.sin(a) * rad;
    }
    this.freezeRingGeo = new THREE.BufferGeometry();
    this.freezeRingGeo.setAttribute('position', new THREE.BufferAttribute(ringPos, 3));
    this.freezeRingMat = new THREE.PointsMaterial({
      color: 0xffe45e,
      size: 0.22,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // 3. 巨石術土系方塊拼接剛體與落地預警環
    this.boulderChunkGeo = new THREE.BoxGeometry(1, 1, 1);
    this.boulderMatDark = new THREE.MeshStandardMaterial({
      color: 0x5c4f44,
      roughness: 0.92,
      metalness: 0.06,
    });
    this.boulderMatBrown = new THREE.MeshStandardMaterial({
      color: 0x766452,
      roughness: 0.88,
      metalness: 0.08,
    });
    this.warningRingGeo = new THREE.RingGeometry(2.8, 3.4, 32);
    this.warningRingGeo.rotateX(-Math.PI / 2);
    this.warningRingMat = new THREE.MeshBasicMaterial({
      color: 0xd97706,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // 4. 御風術腳底流體旋風環
    this.windAuraGroup = new THREE.Group();
    this.windAuraMat = new THREE.MeshBasicMaterial({
      color: 0xdcfaff,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const windRingA = new THREE.RingGeometry(0.75, 1.08, 28, 1, 0, Math.PI * 1.15);
    windRingA.rotateX(-Math.PI / 2);
    const windRingB = new THREE.RingGeometry(1.12, 1.38, 28, 1, Math.PI * 0.85, Math.PI * 1.1);
    windRingB.rotateX(-Math.PI / 2);
    this.windAuraGeos.push(windRingA, windRingB);
    const meshA = new THREE.Mesh(windRingA, this.windAuraMat);
    const meshB = new THREE.Mesh(windRingB, this.windAuraMat);
    meshA.position.y = 0.09;
    meshB.position.y = 0.16;
    this.windAuraGroup.add(meshA, meshB);
    this.windAuraGroup.visible = false;
    this.scene.add(this.windAuraGroup);
  }

  public setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.windBuffTimer = 0;
      this.windAuraGroup.visible = false;
    }
  }

  /**
   * 功法一：【火彈術】 & 擊殺數 >= 20 自動升級【三連發火彈術】
   */
  public castFireball(
    playerPos: THREE.Vector3,
    targetPos: THREE.Vector3,
    tripleUnlocked: boolean,
  ): void {
    const dir = new THREE.Vector3(
      targetPos.x - playerPos.x,
      0,
      targetPos.z - playerPos.z,
    );
    if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
    dir.normalize();

    const angles = tripleUnlocked ? [-0.22, 0, 0.22] : [0];
    const up = new THREE.Vector3(0, 1, 0);

    for (const angle of angles) {
      // 限制同場火球點光源上限，避免過多動態燈光影響幀率
      if (this.fireballs.length >= 12) {
        const oldest = this.fireballs.shift()!;
        this.scene.remove(oldest.group);
      }

      const shotDir = dir.clone().applyAxisAngle(up, angle);
      const group = new THREE.Group();
      group.position.set(
        playerPos.x + shotDir.x * 0.85,
        1.25,
        playerPos.z + shotDir.z * 0.85,
      );

      const points = new THREE.Points(this.fireballGeo, this.fireballMat);
      const light = new THREE.PointLight(0xff6b1a, 4.6, 11.5);
      light.position.set(0, 0.1, 0);

      group.add(points, light);
      this.scene.add(group);

      this.fireballs.push({
        group,
        points,
        light,
        vel: shotDir.multiplyScalar(17.5),
        age: 0,
        maxAge: 2.0,
        tailAccum: 0,
        damage: 44,
      });
    }
  }

  /**
   * 功法二：【定神符】（按鍵 2 施法，黃底紅字 3D 符籙高速飛出並定身妖獸 3 秒）
   */
  public castFreezeTalisman(
    playerPos: THREE.Vector3,
    targetPos: THREE.Vector3,
    enemies: EnemyEntity[],
  ): boolean {
    if (this.talismanCooldown > 0) return false;
    this.talismanCooldown = 1.4;

    // 優先鎖定準心附近最近妖獸
    let nearest: EnemyEntity | null = null;
    let bestDistSq = 36;
    for (const e of enemies) {
      const dx = e.mesh.position.x - targetPos.x;
      const dz = e.mesh.position.z - targetPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        nearest = e;
      }
    }

    const aimTarget = nearest ? nearest.mesh.position : targetPos;
    const dir = new THREE.Vector3(
      aimTarget.x - playerPos.x,
      0,
      aimTarget.z - playerPos.z,
    );
    if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
    dir.normalize();

    const mesh = new THREE.Mesh(this.talismanGeo, this.talismanMat);
    mesh.position.set(playerPos.x + dir.x * 0.7, 1.55, playerPos.z + dir.z * 0.7);
    mesh.lookAt(aimTarget.x, 1.55, aimTarget.z);
    this.scene.add(mesh);

    this.talismans.push({
      mesh,
      vel: dir.multiplyScalar(22.0),
      targetEnemy: nearest,
      attachedEnemy: null,
      freezeRing: null,
      age: 0,
      maxAge: 1.6,
      stuckRemaining: 0,
    });
    return true;
  }

  /**
   * 功法三：【御風術】（按鍵 3 施法，移動速度 +100% 持續 5 秒＋腳底兩側噴發白色風刃殘影）
   */
  public castWindWalk(): void {
    this.windBuffTimer = 5.0;
    this.windEmitAccum = 0;
  }

  public getSpeedMultiplier(): number {
    return this.active && this.windBuffTimer > 0 ? 2.0 : 1.0;
  }

  public notifyPlayerMoved(
    playerPos: THREE.Vector3,
    moveX: number,
    moveZ: number,
    dt: number,
  ): void {
    if (!this.active || this.windBuffTimer <= 0) return;
    this.windEmitAccum += dt;
    if (this.windEmitAccum >= 0.025) {
      this.windEmitAccum = 0;
      this.particles.emitWindBlades(playerPos, moveX, moveZ);
    }
  }

  /**
   * 功法四：【巨石術】（按鍵 4 施法，自 Y=10 高空墜落灰褐方塊組合巨石，砸扁範圍妖獸並震動相機）
   */
  public castGiantBoulder(targetPos: THREE.Vector3): boolean {
    if (this.boulderCooldown > 0) return false;
    this.boulderCooldown = 2.2;

    const boulderGroup = new THREE.Group();
    const chunkDefs: Array<[number, number, number, number, number, number, number, number]> = [
      [1.7, 1.45, 1.65, 0, 0, 0, 0.12, 0.25],
      [1.25, 1.1, 1.35, 0.55, 0.25, 0.35, 0.4, -0.3],
      [1.3, 1.05, 1.15, -0.58, -0.18, -0.32, -0.35, 0.45],
      [1.1, 1.25, 1.1, 0.25, -0.45, -0.48, 0.5, 0.2],
      [1.05, 0.95, 1.2, -0.35, 0.45, 0.42, -0.25, -0.5],
      [0.95, 0.85, 0.95, 0.45, -0.38, 0.48, 0.3, 0.6],
      [0.9, 0.95, 0.85, -0.48, 0.32, -0.5, -0.55, 0.15],
      [0.85, 0.8, 0.9, 0.05, 0.62, -0.12, 0.22, -0.4],
    ];
    chunkDefs.forEach(([sx, sy, sz, px, py, pz, rx, rz], idx) => {
      const m = new THREE.Mesh(
        this.boulderChunkGeo,
        idx % 2 === 0 ? this.boulderMatDark : this.boulderMatBrown,
      );
      m.scale.set(sx, sy, sz);
      m.position.set(px, py, pz);
      m.rotation.set(rx, idx * 0.4, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      boulderGroup.add(m);
    });
    boulderGroup.position.set(targetPos.x, 10.0, targetPos.z);
    this.scene.add(boulderGroup);

    const warningRing = new THREE.Mesh(this.warningRingGeo, this.warningRingMat);
    warningRing.position.set(targetPos.x, 0.04, targetPos.z);
    this.scene.add(warningRing);

    this.boulders.push({
      group: boulderGroup,
      warningRing,
      targetPos: new THREE.Vector3(targetPos.x, 0, targetPos.z),
      vy: -2.5,
      rotSpeedX: (Math.random() - 0.5) * 3.5,
      rotSpeedZ: (Math.random() - 0.5) * 3.5,
    });
    return true;
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    enemies: EnemyEntity[],
    onEnemyHit: (hit: ElementalHitResult) => void,
    onFireballBoom: (pos: THREE.Vector3) => void,
    onBoulderImpact: (pos: THREE.Vector3) => void,
  ): void {
    this.talismanCooldown = Math.max(0, this.talismanCooldown - dt);
    this.boulderCooldown = Math.max(0, this.boulderCooldown - dt);

    // 1. 更新御風術腳底流體旋風環
    if (this.active && this.windBuffTimer > 0) {
      this.windBuffTimer = Math.max(0, this.windBuffTimer - dt);
      this.windAuraGroup.visible = true;
      this.windAuraGroup.position.set(playerPos.x, playerPos.y, playerPos.z);
      this.windAuraGroup.rotation.y = elapsed * 9.5;
      this.windAuraMat.opacity = 0.4 + Math.sin(elapsed * 14) * 0.14;
    } else {
      this.windAuraGroup.visible = false;
    }

    // 2. 更新火彈術（Billboard 點陣翻滾 + 0.1s 尾焰 + 暖橘 PointLight + 40 火星炸裂）
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const fb = this.fireballs[i];
      fb.age += dt;
      fb.group.position.addScaledVector(fb.vel, dt);
      fb.points.rotation.x += dt * 8.0;
      fb.points.rotation.y += dt * 11.0;

      // 每秒約 150 顆快速縮小淡出的尾焰粒子
      fb.tailAccum += dt * 150;
      const emitCount = Math.floor(fb.tailAccum);
      if (emitCount > 0) {
        fb.tailAccum -= emitCount;
        this.particles.emitFireballTail(fb.group.position, fb.vel, Math.min(emitCount, 6));
      }

      let exploded = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        const dx = enemy.mesh.position.x - fb.group.position.x;
        const dz = enemy.mesh.position.z - fb.group.position.z;
        if (dx * dx + dz * dz <= 1.25 * 1.25) {
          this.particles.emitFireballExplosion(fb.group.position, 40);
          onFireballBoom(fb.group.position);
          onEnemyHit({
            enemy,
            damage: fb.damage,
            isCrit: Math.random() < 0.25,
            hitPos: fb.group.position.clone(),
          });
          exploded = true;
          break;
        }
      }

      if (exploded || fb.age >= fb.maxAge) {
        if (!exploded) {
          this.particles.emitFireballExplosion(fb.group.position, 24);
        }
        this.scene.remove(fb.group);
        this.fireballs.splice(i, 1);
      }
    }

    // 3. 更新定神符（飛行追敵 -> 命中定身 3 秒 + 黃色「定！」字 + 鎖定粒子環）
    for (let i = this.talismans.length - 1; i >= 0; i--) {
      const tal = this.talismans[i];

      if (tal.attachedEnemy) {
        if (tal.attachedEnemy.disposed || tal.attachedEnemy.freezeTimer <= 0) {
          this.scene.remove(tal.mesh);
          if (tal.freezeRing) this.scene.remove(tal.freezeRing);
          this.talismans.splice(i, 1);
          continue;
        }
        const ePos = tal.attachedEnemy.mesh.position;
        tal.mesh.position.set(ePos.x, ePos.y + 2.55 + Math.sin(elapsed * 7) * 0.08, ePos.z);
        tal.mesh.rotation.set(0, elapsed * 4.5, 0);
        if (tal.freezeRing) {
          tal.freezeRing.position.set(ePos.x, ePos.y, ePos.z);
          tal.freezeRing.rotation.y = -elapsed * 3.8;
        }
        continue;
      }

      tal.age += dt;
      if (tal.targetEnemy && !tal.targetEnemy.disposed) {
        const toTgtX = tal.targetEnemy.mesh.position.x - tal.mesh.position.x;
        const toTgtZ = tal.targetEnemy.mesh.position.z - tal.mesh.position.z;
        const d = Math.hypot(toTgtX, toTgtZ) || 1;
        tal.vel.set((toTgtX / d) * 23.0, 0, (toTgtZ / d) * 23.0);
      }
      tal.mesh.position.addScaledVector(tal.vel, dt);
      tal.mesh.rotation.z += dt * 10.0;

      let hitEnemy: EnemyEntity | null = null;
      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        const dx = enemy.mesh.position.x - tal.mesh.position.x;
        const dz = enemy.mesh.position.z - tal.mesh.position.z;
        if (dx * dx + dz * dz <= 1.2 * 1.2) {
          hitEnemy = enemy;
          break;
        }
      }

      if (hitEnemy) {
        hitEnemy.freezeTimer = 3.0;
        tal.attachedEnemy = hitEnemy;
        const ring = new THREE.Points(this.freezeRingGeo, this.freezeRingMat);
        ring.position.copy(hitEnemy.mesh.position);
        this.scene.add(ring);
        tal.freezeRing = ring;

        this.damageText.spawnLabel(hitEnemy.mesh.position, '定！', '#ffd84d');
        this.particles.emitFreezeSparkles(hitEnemy.mesh.position, 24);
        onEnemyHit({
          enemy: hitEnemy,
          damage: 18,
          isCrit: false,
          hitPos: hitEnemy.mesh.position.clone(),
        });
      } else if (tal.age >= tal.maxAge) {
        this.scene.remove(tal.mesh);
        this.talismans.splice(i, 1);
      }
    }

    // 4. 更新巨石術（重力加速度墜落 -> 範圍 3.4 砸扁妖獸 + 土灰煙塵 + 相機震動）
    for (let i = this.boulders.length - 1; i >= 0; i--) {
      const b = this.boulders[i];
      b.vy -= 46.0 * dt;
      b.group.position.y += b.vy * dt;
      b.group.rotation.x += b.rotSpeedX * dt;
      b.group.rotation.z += b.rotSpeedZ * dt;

      const heightRatio = Math.max(0, Math.min(1, 1 - b.group.position.y / 10));
      b.warningRing.scale.setScalar(0.5 + heightRatio * 0.5);

      if (b.group.position.y <= 0.85) {
        const impactPos = b.targetPos.clone();
        this.particles.emitBoulderDust(impactPos, 44);
        onBoulderImpact(impactPos);

        const radiusSq = 3.4 * 3.4;
        for (let j = enemies.length - 1; j >= 0; j--) {
          const enemy = enemies[j];
          const dx = enemy.mesh.position.x - impactPos.x;
          const dz = enemy.mesh.position.z - impactPos.z;
          const distSq = dx * dx + dz * dz;
          if (distSq <= radiusSq) {
            const d = Math.max(Math.sqrt(distSq), 0.1);
            enemy.knockbackVel.x += (dx / d) * 9.5;
            enemy.knockbackVel.z += (dz / d) * 9.5;
            enemy.knockbackYVel = Math.max(enemy.knockbackYVel, 2.2);
            onEnemyHit({
              enemy,
              damage: 125,
              isCrit: true,
              hitPos: enemy.mesh.position.clone(),
            });
          }
        }

        this.scene.remove(b.group);
        this.scene.remove(b.warningRing);
        this.boulders.splice(i, 1);
      }
    }
  }

  public clear(): void {
    for (const fb of this.fireballs) this.scene.remove(fb.group);
    this.fireballs.length = 0;

    for (const tal of this.talismans) {
      this.scene.remove(tal.mesh);
      if (tal.freezeRing) this.scene.remove(tal.freezeRing);
    }
    this.talismans.length = 0;

    for (const b of this.boulders) {
      this.scene.remove(b.group);
      this.scene.remove(b.warningRing);
    }
    this.boulders.length = 0;

    this.windBuffTimer = 0;
    this.talismanCooldown = 0;
    this.boulderCooldown = 0;
    this.windAuraGroup.visible = false;
  }

  public dispose(): void {
    this.clear();
    this.scene.remove(this.windAuraGroup);
    this.fireballGeo.dispose();
    this.fireballMat.dispose();
    this.talismanGeo.dispose();
    this.talismanTex.dispose();
    this.talismanMat.dispose();
    this.freezeRingGeo.dispose();
    this.freezeRingMat.dispose();
    this.boulderChunkGeo.dispose();
    this.boulderMatDark.dispose();
    this.boulderMatBrown.dispose();
    this.warningRingGeo.dispose();
    this.warningRingMat.dispose();
    this.windAuraMat.dispose();
    this.windAuraGeos.forEach((g) => g.dispose());
  }
}
