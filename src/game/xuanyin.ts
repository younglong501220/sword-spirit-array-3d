import * as THREE from 'three';
import type { EnemyEntity } from './enemies';

interface GhostHeadProjectile {
  group: THREE.Group;
  jawPivot: THREE.Group;
  eyeLight: THREE.PointLight;
  velocity: THREE.Vector3;
  target: THREE.Vector3;
  traveled: number;
  maxDist: number;
  age: number;
  box3: THREE.Box3;
  active: boolean;
}

export interface XuanYinHitResult {
  enemy: EnemyEntity;
  damage: number;
  isCrit: boolean;
  hitPos: THREE.Vector3;
}

const _tmpColor = new THREE.Color();
const _dir = new THREE.Vector3();
const _lookAtPos = new THREE.Vector3();

export class XuanYinSystem {
  private scene: THREE.Scene;
  private isSoftwareGl: boolean;
  public active = false;

  // =========================================================================
  // 功法一：煞氣護體 (400 個對數螺線 Billboard 粒子)
  // =========================================================================
  private readonly spiralCount = 400;
  private spiralGeo: THREE.BufferGeometry;
  private spiralMat: THREE.ShaderMaterial;
  private spiralPoints: THREE.Points;
  private spiralPositions: Float32Array;
  private spiralColors: Float32Array;
  private spiralSizes: Float32Array;
  private spiralAlphas: Float32Array;
  private spiralSeedT: Float32Array;
  private spiralSeedTheta: Float32Array;
  private spiralSeedSpeed: Float32Array;
  private spiralSeedBaseSize: Float32Array;
  private spiralFade = 0;

  // =========================================================================
  // 功法二：幽冥鬼首 (多層黑色方塊巨顱 + 綠色幽火雙眼)
  // =========================================================================
  private ghostHeads: GhostHeadProjectile[] = [];
  private skullMatDark: THREE.MeshStandardMaterial;
  private skullMatCharcoal: THREE.MeshStandardMaterial;
  private skullMatHorn: THREE.MeshStandardMaterial;
  private skullMatTooth: THREE.MeshStandardMaterial;
  private skullMatEyeFire: THREE.MeshBasicMaterial;
  private sharedBoxGeo: THREE.BoxGeometry;

  // =========================================================================
  // 功法三：魔道血祭 (200 顆/發 血霧粒子 + HSL 紅黑閃變 + 投影暗紅點光源)
  // =========================================================================
  private readonly maxMistCount = 800;
  private mistActiveCount = 0;
  private mistPositions: Float32Array;
  private mistVelocities: Float32Array;
  private mistColors: Float32Array;
  private mistSizes: Float32Array;
  private mistBaseSizes: Float32Array;
  private mistAlphas: Float32Array;
  private mistAges: Float32Array;
  private mistLifetimes: Float32Array;
  private mistGeo: THREE.BufferGeometry;
  private mistPosAttr: THREE.BufferAttribute;
  private mistColorAttr: THREE.BufferAttribute;
  private mistSizeAttr: THREE.BufferAttribute;
  private mistAlphaAttr: THREE.BufferAttribute;
  private mistMat: THREE.ShaderMaterial;
  private mistPoints: THREE.Points;

  private bloodLights: Array<{
    light: THREE.PointLight;
    age: number;
    duration: number;
    maxIntensity: number;
  }> = [];

  constructor(scene: THREE.Scene, pixelRatio: number, isSoftwareGl: boolean) {
    this.scene = scene;
    this.isSoftwareGl = isSoftwareGl;

    // --- 初始化功法一：400 個對數螺線煞氣粒子 ---
    this.spiralPositions = new Float32Array(this.spiralCount * 3);
    this.spiralColors = new Float32Array(this.spiralCount * 3);
    this.spiralSizes = new Float32Array(this.spiralCount);
    this.spiralAlphas = new Float32Array(this.spiralCount);
    this.spiralSeedT = new Float32Array(this.spiralCount);
    this.spiralSeedTheta = new Float32Array(this.spiralCount);
    this.spiralSeedSpeed = new Float32Array(this.spiralCount);
    this.spiralSeedBaseSize = new Float32Array(this.spiralCount);

    for (let i = 0; i < this.spiralCount; i++) {
      this.spiralSeedT[i] = i / this.spiralCount;
      this.spiralSeedTheta[i] = Math.random() * Math.PI * 2;
      this.spiralSeedSpeed[i] = 0.28 + Math.random() * 0.22;
      this.spiralSeedBaseSize[i] = 0.42 + Math.random() * 0.34;

      const isBlack = i % 3 === 0;
      if (isBlack) {
        this.spiralColors[i * 3] = 0.06;
        this.spiralColors[i * 3 + 1] = 0.03;
        this.spiralColors[i * 3 + 2] = 0.1;
      } else {
        this.spiralColors[i * 3] = 0.44 + Math.random() * 0.18;
        this.spiralColors[i * 3 + 1] = 0.12 + Math.random() * 0.1;
        this.spiralColors[i * 3 + 2] = 0.72 + Math.random() * 0.25;
      }
    }

    this.spiralGeo = new THREE.BufferGeometry();
    this.spiralGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.spiralPositions, 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.spiralGeo.setAttribute(
      'aColor',
      new THREE.BufferAttribute(this.spiralColors, 3),
    );
    this.spiralGeo.setAttribute(
      'aSize',
      new THREE.BufferAttribute(this.spiralSizes, 1).setUsage(THREE.DynamicDrawUsage),
    );
    this.spiralGeo.setAttribute(
      'aAlpha',
      new THREE.BufferAttribute(this.spiralAlphas, 1).setUsage(THREE.DynamicDrawUsage),
    );

    this.spiralMat = new THREE.ShaderMaterial({
      uniforms: { uPixelRatio: { value: pixelRatio } },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uPixelRatio;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(aSize * uPixelRatio * (320.0 / -mvPosition.z), 1.0, 64.0);
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          // 扁平菱形魔氣切片 (朝向相機的 Billboard)
          vec2 flatUv = vec2(uv.x, uv.y * 1.6);
          float d = length(flatUv);
          if (d > 0.5) discard;
          float alpha = smoothstep(0.5, 0.08, d) * vAlpha;
          gl_FragColor = vec4(vColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    this.spiralPoints = new THREE.Points(this.spiralGeo, this.spiralMat);
    this.spiralPoints.frustumCulled = false;
    this.spiralPoints.visible = false;
    this.scene.add(this.spiralPoints);

    // --- 初始化功法二：幽冥鬼首共用材質與幾何 ---
    this.sharedBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.skullMatDark = new THREE.MeshStandardMaterial({
      color: 0x0b0b12,
      emissive: 0x160929,
      emissiveIntensity: 0.45,
      roughness: 0.48,
      metalness: 0.35,
    });
    this.skullMatCharcoal = new THREE.MeshStandardMaterial({
      color: 0x1a1726,
      emissive: 0x220c3b,
      emissiveIntensity: 0.35,
      roughness: 0.55,
      metalness: 0.25,
    });
    this.skullMatHorn = new THREE.MeshStandardMaterial({
      color: 0x130d1c,
      emissive: 0x3b1263,
      emissiveIntensity: 0.4,
      roughness: 0.32,
      metalness: 0.5,
    });
    this.skullMatTooth = new THREE.MeshStandardMaterial({
      color: 0xd9e8dc,
      emissive: 0x1c4a2b,
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });
    this.skullMatEyeFire = new THREE.MeshBasicMaterial({
      color: 0x2bff7a,
    });

    // --- 初始化功法三：魔道血祭 血霧粒子與暗紅點光源 ---
    this.mistPositions = new Float32Array(this.maxMistCount * 3);
    this.mistVelocities = new Float32Array(this.maxMistCount * 3);
    this.mistColors = new Float32Array(this.maxMistCount * 3);
    this.mistSizes = new Float32Array(this.maxMistCount);
    this.mistBaseSizes = new Float32Array(this.maxMistCount);
    this.mistAlphas = new Float32Array(this.maxMistCount);
    this.mistAges = new Float32Array(this.maxMistCount);
    this.mistLifetimes = new Float32Array(this.maxMistCount);

    this.mistGeo = new THREE.BufferGeometry();
    this.mistPosAttr = new THREE.BufferAttribute(this.mistPositions, 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    this.mistColorAttr = new THREE.BufferAttribute(this.mistColors, 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    this.mistSizeAttr = new THREE.BufferAttribute(this.mistSizes, 1).setUsage(
      THREE.DynamicDrawUsage,
    );
    this.mistAlphaAttr = new THREE.BufferAttribute(this.mistAlphas, 1).setUsage(
      THREE.DynamicDrawUsage,
    );

    this.mistGeo.setAttribute('position', this.mistPosAttr);
    this.mistGeo.setAttribute('aColor', this.mistColorAttr);
    this.mistGeo.setAttribute('aSize', this.mistSizeAttr);
    this.mistGeo.setAttribute('aAlpha', this.mistAlphaAttr);
    this.mistGeo.setDrawRange(0, 0);

    this.mistMat = new THREE.ShaderMaterial({
      uniforms: { uPixelRatio: { value: pixelRatio } },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uPixelRatio;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(aSize * uPixelRatio * (380.0 / -mvPosition.z), 4.0, 140.0);
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float dist = length(uv);
          if (dist > 0.5) discard;
          float cloud = smoothstep(0.5, 0.06, dist);
          gl_FragColor = vec4(vColor, cloud * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    this.mistPoints = new THREE.Points(this.mistGeo, this.mistMat);
    this.mistPoints.frustumCulled = false;
    this.scene.add(this.mistPoints);

    // 2 盞可投射陰影的暗紅血祭動態點光源
    for (let i = 0; i < 2; i++) {
      const light = new THREE.PointLight(0xd90818, 0, 26, 1.4);
      light.castShadow = !this.isSoftwareGl;
      if (light.castShadow) {
        light.shadow.mapSize.width = 512;
        light.shadow.mapSize.height = 512;
        light.shadow.bias = -0.002;
      }
      light.position.set(0, -10, 0);
      this.scene.add(light);
      this.bloodLights.push({ light, age: 0, duration: 1.0, maxIntensity: 0 });
    }
  }

  public setActive(active: boolean): void {
    this.active = active;
  }

  /**
   * 建構由多個黑色方塊拼裝的巨大「3D 幽冥鬼首」，雙眼帶有綠色發光幽火
   */
  private createGhostHeadMesh(): {
    group: THREE.Group;
    jawPivot: THREE.Group;
    eyeLight: THREE.PointLight;
  } {
    const group = new THREE.Group();

    const addBlock = (
      sx: number,
      sy: number,
      sz: number,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      rx = 0,
      ry = 0,
      rz = 0,
      parent: THREE.Object3D = group,
    ) => {
      const m = new THREE.Mesh(this.sharedBoxGeo, mat);
      m.scale.set(sx, sy, sz);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // 巨大黑色方塊顱骨主體
    addBlock(1.45, 1.18, 1.5, this.skullMatDark, 0, 0.25, -0.05);
    addBlock(1.55, 0.42, 1.38, this.skullMatCharcoal, 0, 0.78, -0.08);
    // 深凹眉骨與兩側顴骨塊
    addBlock(1.58, 0.24, 0.56, this.skullMatDark, 0, 0.48, 0.58, 0.14);
    addBlock(0.36, 0.44, 0.72, this.skullMatCharcoal, -0.68, -0.02, 0.36, 0, 0.18);
    addBlock(0.36, 0.44, 0.72, this.skullMatCharcoal, 0.68, -0.02, 0.36, 0, -0.18);
    // 鼻腔骨脊與上顎齒槽
    addBlock(0.34, 0.42, 0.52, this.skullMatDark, 0, 0.1, 0.72);
    addBlock(1.08, 0.28, 0.62, this.skullMatCharcoal, 0, -0.22, 0.58);

    // 雙側向上彎曲鬼角方塊
    addBlock(0.28, 0.68, 0.28, this.skullMatHorn, -0.62, 1.12, -0.15, -0.25, 0, 0.32);
    addBlock(0.2, 0.58, 0.2, this.skullMatHorn, -0.82, 1.56, -0.32, -0.4, 0, 0.5);
    addBlock(0.28, 0.68, 0.28, this.skullMatHorn, 0.62, 1.12, -0.15, -0.25, 0, -0.32);
    addBlock(0.2, 0.58, 0.2, this.skullMatHorn, 0.82, 1.56, -0.32, -0.4, 0, -0.5);

    // 背後飄曳的陰魂黑氣塊
    addBlock(0.95, 0.85, 0.65, this.skullMatCharcoal, 0, 0.28, -0.95);
    addBlock(0.55, 0.55, 0.75, this.skullMatHorn, 0, 0.38, -1.48);

    // 雙眼兩顆綠色發光幽火
    addBlock(0.26, 0.22, 0.24, this.skullMatEyeFire, -0.38, 0.26, 0.68);
    addBlock(0.16, 0.28, 0.16, this.skullMatEyeFire, -0.38, 0.42, 0.64, -0.2);
    addBlock(0.26, 0.22, 0.24, this.skullMatEyeFire, 0.38, 0.26, 0.68);
    addBlock(0.16, 0.28, 0.16, this.skullMatEyeFire, 0.38, 0.42, 0.64, -0.2);

    // 上排骨齒
    for (let i = -2; i <= 2; i++) {
      addBlock(0.11, 0.2, 0.11, this.skullMatTooth, i * 0.22, -0.4, 0.8);
    }

    // 咬合下顎 Pivot
    const jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.36, 0.05);
    group.add(jawPivot);
    addBlock(1.02, 0.26, 1.05, this.skullMatDark, 0, -0.18, 0.34, 0, 0, 0, jawPivot);
    for (let i = -2; i <= 2; i++) {
      addBlock(0.1, 0.18, 0.1, this.skullMatTooth, i * 0.2, 0.02, 0.78, 0, 0, 0, jawPivot);
    }

    const eyeLight = new THREE.PointLight(0x22ff66, 3.2, 9);
    eyeLight.position.set(0, 0.3, 0.9);
    group.add(eyeLight);

    group.scale.setScalar(0.95);
    return { group, jawPivot, eyeLight };
  }

  /**
   * 功法二：於沈青川前方凝聚 3D 幽冥鬼首衝向目標點
   */
  public spawnGhostHead(targetPoint: THREE.Vector3, playerPos?: THREE.Vector3): void {
    const px = playerPos ? playerPos.x : 0;
    const pz = playerPos ? playerPos.z : 0;
    _dir.set(targetPoint.x - px, 0, targetPoint.z - pz);
    if (_dir.lengthSq() < 0.05) _dir.set(0, 0, 1);
    else _dir.normalize();

    const { group, jawPivot, eyeLight } = this.createGhostHeadMesh();
    group.position.set(px + _dir.x * 1.35, 1.45, pz + _dir.z * 1.35);

    const targetPos = new THREE.Vector3(targetPoint.x, 1.1, targetPoint.z);
    _lookAtPos.copy(targetPos);
    group.lookAt(_lookAtPos);
    this.scene.add(group);

    const flightDir = _dir.subVectors(targetPos, group.position).normalize();
    const speed = 19.5;
    const dist = Math.max(group.position.distanceTo(targetPos), 4.0);

    this.ghostHeads.push({
      group,
      jawPivot,
      eyeLight,
      velocity: flightDir.clone().multiplyScalar(speed),
      target: targetPos,
      traveled: 0,
      maxDist: dist,
      age: 0,
      box3: new THREE.Box3(),
      active: true,
    });
  }

  /**
   * 功法三：魔道血祭 — 200 顆大體積血霧粒子爆開 ＋ 暗紅動態投影 PointLight
   */
  public triggerBloodSacrifice(
    centerPos: THREE.Vector3,
    enemies: EnemyEntity[],
    aoeRadius: number,
    aoeDamage: number,
    onEnemyDamaged: (hit: XuanYinHitResult) => void,
    particleBurstCount = 200,
  ): void {
    // 1. 生成 200 顆大體積血霧粒子群
    for (let k = 0; k < particleBurstCount; k++) {
      if (this.mistActiveCount >= this.maxMistCount) break;
      const idx = this.mistActiveCount;
      const i3 = idx * 3;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.65;
      const speed = 2.8 + Math.random() * 10.5;

      this.mistPositions[i3] = centerPos.x + (Math.random() - 0.5) * 1.0;
      this.mistPositions[i3 + 1] = Math.max(0.25, centerPos.y + Math.random() * 0.8);
      this.mistPositions[i3 + 2] = centerPos.z + (Math.random() - 0.5) * 1.0;

      this.mistVelocities[i3] = Math.sin(phi) * Math.cos(theta) * speed;
      this.mistVelocities[i3 + 1] = Math.cos(phi) * speed * 0.72 + 1.5;
      this.mistVelocities[i3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;

      const size = 1.65 + Math.random() * 2.15;
      this.mistBaseSizes[idx] = size;
      this.mistSizes[idx] = size;
      this.mistAlphas[idx] = 0.88;
      this.mistAges[idx] = 0;
      this.mistLifetimes[idx] = 0.85 + Math.random() * 0.75;

      // 初始 HSL 深紅／暗黑隨機賦色
      const isDark = Math.random() < 0.45;
      _tmpColor.setHSL(
        0.985 + Math.random() * 0.025,
        isDark ? 0.45 : 0.92,
        isDark ? 0.035 : 0.28,
      );
      this.mistColors[i3] = _tmpColor.r;
      this.mistColors[i3 + 1] = _tmpColor.g;
      this.mistColors[i3 + 2] = _tmpColor.b;

      this.mistActiveCount++;
    }

    // 2. 激活投射陰影的暗紅動態點光源 (血光投影)
    const slot =
      this.bloodLights.find((l) => l.light.intensity <= 0.1) ?? this.bloodLights[0];
    slot.light.position.set(centerPos.x, Math.max(1.8, centerPos.y + 1.4), centerPos.z);
    slot.maxIntensity = 24.0;
    slot.light.intensity = slot.maxIntensity;
    slot.age = 0;
    slot.duration = 1.15;

    // 3. 血祭範圍魔道轟殺判定
    const rSq = aoeRadius * aoeRadius;
    for (let j = enemies.length - 1; j >= 0; j--) {
      const enemy = enemies[j];
      const dx = enemy.mesh.position.x - centerPos.x;
      const dz = enemy.mesh.position.z - centerPos.z;
      if (dx * dx + dz * dz <= rSq) {
        const isCrit = Math.random() < 0.35;
        const dmg = Math.round(aoeDamage * (0.9 + Math.random() * 0.25) * (isCrit ? 1.5 : 1));
        onEnemyDamaged({
          enemy,
          damage: dmg,
          isCrit,
          hitPos: enemy.mesh.position.clone(),
        });
      }
    }
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    enemies: EnemyEntity[],
    onEnemyDamaged: (hit: XuanYinHitResult) => void,
    onImpactExploded: (pos: THREE.Vector3) => void,
  ): void {
    // 1. 更新功法一：煞氣護體 (400 顆對數螺線粒子)
    const targetFade = this.active ? 1.0 : 0.0;
    this.spiralFade = THREE.MathUtils.damp(this.spiralFade, targetFade, 8, dt);

    if (this.spiralFade > 0.01) {
      this.spiralPoints.visible = true;
      const maxRadius = 2.65;
      const spiralTightness = 1.65; // 對數螺線收縮係數 b: r = R * exp(-b * t)
      const maxHeight = 4.55;

      for (let i = 0; i < this.spiralCount; i++) {
        this.spiralSeedT[i] = (this.spiralSeedT[i] + dt * this.spiralSeedSpeed[i]) % 1.0;
        const t = this.spiralSeedT[i];

        // 對數螺線座標公式
        const r = maxRadius * Math.exp(-spiralTightness * t);
        const theta = this.spiralSeedTheta[i] + t * Math.PI * 5.2 + elapsed * 3.8;
        const y = 0.08 + t * maxHeight;

        const i3 = i * 3;
        this.spiralPositions[i3] = playerPos.x + Math.cos(theta) * r;
        this.spiralPositions[i3 + 1] = playerPos.y + y;
        this.spiralPositions[i3 + 2] = playerPos.z + Math.sin(theta) * r;

        // 隨高度上升縮小尺寸與淡出透明度
        this.spiralSizes[i] = this.spiralSeedBaseSize[i] * (1.0 - 0.76 * t);
        const fadeIn = Math.min(1.0, t * 5.0);
        const fadeOut = 1.0 - t;
        this.spiralAlphas[i] = fadeIn * fadeOut * 0.88 * this.spiralFade;
      }

      (this.spiralGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.spiralGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
      (this.spiralGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    } else {
      this.spiralPoints.visible = false;
    }

    // 2. 更新功法二：幽冥鬼首飛行與撕咬衝擊
    for (let i = this.ghostHeads.length - 1; i >= 0; i--) {
      const gh = this.ghostHeads[i];
      gh.age += dt;
      const step = gh.velocity.length() * dt;
      gh.group.position.addScaledVector(gh.velocity, dt);
      gh.traveled += step;

      // 鬼首咆哮咬合與綠火閃爍
      gh.jawPivot.rotation.x = Math.abs(Math.sin(gh.age * 20)) * 0.58;
      gh.eyeLight.intensity = 2.6 + Math.sin(gh.age * 35) * 0.9;
      gh.group.updateMatrixWorld(true);
      gh.box3.setFromObject(gh.group).expandByScalar(0.35);

      let exploded = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        if (gh.box3.intersectsBox(enemies[j].box3)) {
          exploded = true;
          break;
        }
      }

      if (exploded || gh.traveled >= gh.maxDist) {
        const impactPos = gh.group.position.clone();
        this.scene.remove(gh.group);
        this.ghostHeads.splice(i, 1);

        // 鬼首爆開並觸發 200 顆血霧粒子與暗紅血光投影
        this.triggerBloodSacrifice(impactPos, enemies, 4.2, 46, onEnemyDamaged, 200);
        onImpactExploded(impactPos);
      }
    }

    // 3. 更新功法三：200+ 血霧粒子 (JS 迴圈內以 HSL 實時在深紅與暗黑間隨機交替切換)
    let m = 0;
    while (m < this.mistActiveCount) {
      this.mistAges[m] += dt;
      if (this.mistAges[m] >= this.mistLifetimes[m]) {
        const last = this.mistActiveCount - 1;
        if (m !== last) {
          const m3 = m * 3;
          const l3 = last * 3;
          this.mistPositions[m3] = this.mistPositions[l3];
          this.mistPositions[m3 + 1] = this.mistPositions[l3 + 1];
          this.mistPositions[m3 + 2] = this.mistPositions[l3 + 2];
          this.mistVelocities[m3] = this.mistVelocities[l3];
          this.mistVelocities[m3 + 1] = this.mistVelocities[l3 + 1];
          this.mistVelocities[m3 + 2] = this.mistVelocities[l3 + 2];
          this.mistColors[m3] = this.mistColors[l3];
          this.mistColors[m3 + 1] = this.mistColors[l3 + 1];
          this.mistColors[m3 + 2] = this.mistColors[l3 + 2];
          this.mistBaseSizes[m] = this.mistBaseSizes[last];
          this.mistSizes[m] = this.mistSizes[last];
          this.mistAlphas[m] = this.mistAlphas[last];
          this.mistAges[m] = this.mistAges[last];
          this.mistLifetimes[m] = this.mistLifetimes[last];
        }
        this.mistActiveCount--;
        continue;
      }

      const m3 = m * 3;
      const progress = this.mistAges[m] / this.mistLifetimes[m];
      const remain = 1.0 - progress;

      // 血霧翻滾擴散與阻力減速
      this.mistVelocities[m3] *= 1.0 - 2.4 * dt;
      this.mistVelocities[m3 + 1] = this.mistVelocities[m3 + 1] * (1.0 - 2.1 * dt) + 0.65 * dt;
      this.mistVelocities[m3 + 2] *= 1.0 - 2.4 * dt;

      this.mistPositions[m3] += this.mistVelocities[m3] * dt;
      this.mistPositions[m3 + 1] += this.mistVelocities[m3 + 1] * dt;
      this.mistPositions[m3 + 2] += this.mistVelocities[m3 + 2] * dt;

      if (this.mistPositions[m3 + 1] < 0.15) {
        this.mistPositions[m3 + 1] = 0.15;
      }

      // 實時 HSL 色彩於「深紅色」與「暗黑色」之間隨機交替切換
      const toDark = Math.random() < 0.42;
      const hue = 0.975 + Math.random() * 0.035;
      const sat = toDark ? 0.3 + Math.random() * 0.25 : 0.85 + Math.random() * 0.15;
      const light = toDark ? 0.02 + Math.random() * 0.045 : 0.18 + Math.random() * 0.2;
      _tmpColor.setHSL(hue > 1 ? hue - 1 : hue, sat, light);
      this.mistColors[m3] = _tmpColor.r;
      this.mistColors[m3 + 1] = _tmpColor.g;
      this.mistColors[m3 + 2] = _tmpColor.b;

      this.mistSizes[m] = this.mistBaseSizes[m] * (0.85 + progress * 1.15);
      this.mistAlphas[m] = remain * remain * 0.85;
      m++;
    }

    this.mistPosAttr.needsUpdate = true;
    this.mistColorAttr.needsUpdate = true;
    this.mistSizeAttr.needsUpdate = true;
    this.mistAlphaAttr.needsUpdate = true;
    this.mistGeo.setDrawRange(0, this.mistActiveCount);

    // 4. 更新血光投影 PointLight 衰減
    for (const slot of this.bloodLights) {
      if (slot.light.intensity > 0) {
        slot.age += dt;
        const p = Math.min(1, slot.age / slot.duration);
        slot.light.intensity = slot.maxIntensity * (1.0 - p) * (1.0 - p);
        if (p >= 1) {
          slot.light.intensity = 0;
        }
      }
    }
  }

  public clear(): void {
    for (const gh of this.ghostHeads) {
      this.scene.remove(gh.group);
    }
    this.ghostHeads.length = 0;
    this.mistActiveCount = 0;
    this.mistGeo.setDrawRange(0, 0);
    for (const slot of this.bloodLights) {
      slot.light.intensity = 0;
    }
  }

  public dispose(): void {
    this.clear();
    this.scene.remove(this.spiralPoints);
    this.scene.remove(this.mistPoints);
    for (const slot of this.bloodLights) {
      this.scene.remove(slot.light);
    }
    this.spiralGeo.dispose();
    this.spiralMat.dispose();
    this.mistGeo.dispose();
    this.mistMat.dispose();
    this.sharedBoxGeo.dispose();
    this.skullMatDark.dispose();
    this.skullMatCharcoal.dispose();
    this.skullMatHorn.dispose();
    this.skullMatTooth.dispose();
    this.skullMatEyeFire.dispose();
  }
}
