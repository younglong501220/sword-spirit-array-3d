import * as THREE from 'three';
import type { EnemyEntity } from './enemies';
import type { BillboardParticleSystem } from './particles';

export type TransformForm = 'fansheng' | 'tianpeng' | 'zhenlong';

export interface ZhenLingHitResult {
  enemy: EnemyEntity;
  damage: number;
  isCrit: boolean;
  hitPos: THREE.Vector3;
}

interface ShockwaveRing {
  active: boolean;
  origin: THREE.Vector3;
  radius: number;
  maxRadius: number;
  speed: number;
  particleStart: number;
  particleCount: number;
  damage: number;
  impulse: number;
  hitEnemyIds: Set<number>;
}

interface FeatherBlade {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  traveled: number;
  maxDist: number;
  hitIds: Set<number>;
}

interface DragonFractureEffect {
  group: THREE.Group;
  crackMat: THREE.MeshBasicMaterial;
  pillarMat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
}

const _delta = new THREE.Vector3();
const _outward = new THREE.Vector3();

export class ZhenLingSystem {
  private scene: THREE.Scene;
  private particles: BillboardParticleSystem;
  private isSoftwareGl: boolean;

  public active = false;
  public form: TransformForm = 'fansheng';
  public pressureTimer = 0;
  public readonly pressureInterval = 2.0;

  // =========================================================================
  // 1. 半透明金黃色發光真靈法相群組 (Opacity 0.35 + Emissive 金色)
  // =========================================================================
  private avatarRoot: THREE.Group;
  private fanshengGroup: THREE.Group;
  private tianpengGroup: THREE.Group;
  private zhenlongGroup: THREE.Group;

  private fanshengArms: THREE.Object3D[] = [];
  private fanshengHalo: THREE.Object3D | null = null;
  private tianpengLeftWing: THREE.Group | null = null;
  private tianpengRightWing: THREE.Group | null = null;
  private tianpengTail: THREE.Group | null = null;
  private zhenlongSegments: THREE.Object3D[] = [];

  private avatarMat: THREE.MeshStandardMaterial;
  private avatarBrightMat: THREE.MeshStandardMaterial;
  private avatarEyeMat: THREE.MeshBasicMaterial;
  private avatarLight: THREE.PointLight;

  private sharedBoxGeo: THREE.BoxGeometry;
  private sharedCylinderGeo: THREE.CylinderGeometry;
  private sharedConeGeo: THREE.ConeGeometry;
  private sharedTorusGeo: THREE.TorusGeometry;
  private sharedSphereGeo: THREE.SphereGeometry;

  // =========================================================================
  // 2. 真靈威壓特效：3D 圓環金色震盪波 (池化 6144 個面朝相機 Billboard 點粒子)
  // =========================================================================
  private readonly particlesPerWave = 2048;
  private readonly maxWaves = 3;
  private readonly totalPoolCount = 2048 * 3;
  private waves: ShockwaveRing[] = [];

  private ringPositions: Float32Array;
  private ringColors: Float32Array;
  private ringSizes: Float32Array;
  private ringAlphas: Float32Array;
  private ringAngles: Float32Array;
  private ringRadialJitter: Float32Array;
  private ringHeightJitter: Float32Array;

  private ringGeo: THREE.BufferGeometry;
  private ringPosAttr: THREE.BufferAttribute;
  private ringColorAttr: THREE.BufferAttribute;
  private ringSizeAttr: THREE.BufferAttribute;
  private ringAlphaAttr: THREE.BufferAttribute;
  private ringMat: THREE.ShaderMaterial;
  private ringPoints: THREE.Points;

  private waveLight: THREE.PointLight;

  // =========================================================================
  // 3. 真靈本命大招 (鍵盤 4)：天鵬 72 金色旋轉羽刃 / 真龍全螢幕網格地裂與金色光柱
  // =========================================================================
  private featherBlades: FeatherBlade[] = [];
  private featherGeo: THREE.ConeGeometry;
  private featherMat: THREE.MeshStandardMaterial;
  private dragonFractures: DragonFractureEffect[] = [];
  private crackGeo: THREE.BoxGeometry;
  private pillarGeo: THREE.CylinderGeometry;
  public ultimateCooldown = 0;
  public readonly maxUltimateCooldown = 3.0;

  constructor(
    scene: THREE.Scene,
    pixelRatio: number,
    particles: BillboardParticleSystem,
    isSoftwareGl: boolean,
  ) {
    this.scene = scene;
    this.particles = particles;
    this.isSoftwareGl = isSoftwareGl;

    // 共享幾何體
    this.sharedBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.sharedCylinderGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
    this.sharedConeGeo = new THREE.ConeGeometry(0.5, 1, 8);
    this.sharedTorusGeo = new THREE.TorusGeometry(1.4, 0.08, 8, 32);
    this.sharedSphereGeo = new THREE.SphereGeometry(0.5, 12, 10);

    // 核心材質：MeshStandardMaterial，金黃色、半透明 Opacity 0.35、金色自發光
    this.avatarMat = new THREE.MeshStandardMaterial({
      color: 0xffd54f,
      emissive: 0xffaa00,
      emissiveIntensity: 1.45,
      transparent: true,
      opacity: 0.35,
      roughness: 0.24,
      metalness: 0.52,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.avatarBrightMat = new THREE.MeshStandardMaterial({
      color: 0xffe885,
      emissive: 0xffcc29,
      emissiveIntensity: 1.9,
      transparent: true,
      opacity: 0.42,
      roughness: 0.18,
      metalness: 0.6,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.avatarEyeMat = new THREE.MeshBasicMaterial({
      color: 0xfff8c9,
      transparent: true,
      opacity: 0.9,
    });

    this.avatarRoot = new THREE.Group();
    this.avatarRoot.visible = false;
    this.scene.add(this.avatarRoot);

    this.avatarLight = new THREE.PointLight(0xffbe2e, 0, 14);
    this.avatarLight.position.set(0, 3.6, -0.8);
    this.avatarRoot.add(this.avatarLight);

    // 建構三種真靈法相虛影
    this.fanshengGroup = this.buildFanShengDemon();
    this.tianpengGroup = this.buildTianPengRoc();
    this.zhenlongGroup = this.buildZhenLongDragon();

    this.avatarRoot.add(this.fanshengGroup, this.tianpengGroup, this.zhenlongGroup);
    this.syncFormVisibility();

    // 初始化 3D 圓環震盪波池 (每波 2048 顆 Billboard 點粒子)
    this.ringPositions = new Float32Array(this.totalPoolCount * 3);
    this.ringColors = new Float32Array(this.totalPoolCount * 3);
    this.ringSizes = new Float32Array(this.totalPoolCount);
    this.ringAlphas = new Float32Array(this.totalPoolCount);
    this.ringAngles = new Float32Array(this.totalPoolCount);
    this.ringRadialJitter = new Float32Array(this.totalPoolCount);
    this.ringHeightJitter = new Float32Array(this.totalPoolCount);

    for (let i = 0; i < this.totalPoolCount; i++) {
      this.ringAlphas[i] = 0;
      this.ringSizes[i] = 0;
      const t = Math.random();
      this.ringColors[i * 3] = 1.0;
      this.ringColors[i * 3 + 1] = 0.72 + t * 0.25;
      this.ringColors[i * 3 + 2] = 0.08 + t * 0.35;
    }

    this.ringGeo = new THREE.BufferGeometry();
    this.ringPosAttr = new THREE.BufferAttribute(this.ringPositions, 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    this.ringColorAttr = new THREE.BufferAttribute(this.ringColors, 3);
    this.ringSizeAttr = new THREE.BufferAttribute(this.ringSizes, 1).setUsage(
      THREE.DynamicDrawUsage,
    );
    this.ringAlphaAttr = new THREE.BufferAttribute(this.ringAlphas, 1).setUsage(
      THREE.DynamicDrawUsage,
    );

    this.ringGeo.setAttribute('position', this.ringPosAttr);
    this.ringGeo.setAttribute('aColor', this.ringColorAttr);
    this.ringGeo.setAttribute('aSize', this.ringSizeAttr);
    this.ringGeo.setAttribute('aAlpha', this.ringAlphaAttr);

    this.ringMat = new THREE.ShaderMaterial({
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
          gl_PointSize = clamp(aSize * uPixelRatio * (330.0 / -mvPosition.z), 0.0, 48.0);
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;
          float core = smoothstep(0.32, 0.0, d);
          float halo = smoothstep(0.5, 0.08, d);
          vec3 col = mix(vColor, vec3(1.0, 0.98, 0.85), core * 0.72);
          gl_FragColor = vec4(col, halo * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.ringPoints = new THREE.Points(this.ringGeo, this.ringMat);
    this.ringPoints.frustumCulled = false;
    this.scene.add(this.ringPoints);

    for (let w = 0; w < this.maxWaves; w++) {
      this.waves.push({
        active: false,
        origin: new THREE.Vector3(),
        radius: 0.4,
        maxRadius: 8.0,
        speed: 9.0,
        particleStart: w * this.particlesPerWave,
        particleCount: this.particlesPerWave,
        damage: 34,
        impulse: 15.0,
        hitEnemyIds: new Set<number>(),
      });
    }

    this.waveLight = new THREE.PointLight(0xffcc33, 0, 22, 1.4);
    this.waveLight.castShadow = !this.isSoftwareGl;
    this.waveLight.position.set(0, 1.8, 0);
    this.scene.add(this.waveLight);

    this.featherGeo = new THREE.ConeGeometry(0.16, 1.05, 4);
    this.featherGeo.scale(1.0, 1.0, 0.28);
    this.featherGeo.rotateX(Math.PI / 2);
    this.featherMat = new THREE.MeshStandardMaterial({
      color: 0xffe066,
      emissive: 0xffaa00,
      emissiveIntensity: 1.65,
      roughness: 0.18,
      metalness: 0.78,
    });
    this.crackGeo = new THREE.BoxGeometry(1, 0.06, 0.24);
    this.pillarGeo = new THREE.CylinderGeometry(0.45, 0.85, 11, 14, 1, true);
  }

  private addPart(
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    sx: number,
    sy: number,
    sz: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  }

  /**
   * 法相一：金剛明王（三頭六臂巨型半透明金黃法相虛影）
   */
  private buildFanShengDemon(): THREE.Group {
    const group = new THREE.Group();
    group.position.set(0, 2.55, -0.85);

    // 巨型魔神胸腹與肩甲
    this.addPart(group, this.sharedBoxGeo, this.avatarMat, 1.95, 1.7, 1.15, 0, 0.35, 0);
    this.addPart(group, this.sharedBoxGeo, this.avatarBrightMat, 2.55, 0.55, 1.25, 0, 1.1, 0);
    this.addPart(group, this.sharedBoxGeo, this.avatarMat, 1.35, 0.95, 0.9, 0, -0.8, 0);

    // 背後金輪佛魔光環
    const halo = this.addPart(
      group,
      this.sharedTorusGeo,
      this.avatarBrightMat,
      1.35,
      1.35,
      1.35,
      0,
      1.75,
      -0.45,
    );
    this.fanshengHalo = halo;

    // 三顆法相魔首（正中主首 + 左側怒目首 + 右側冥目首）
    const createHead = (x: number, y: number, z: number, ry: number, scale: number) => {
      const h = new THREE.Group();
      h.position.set(x, y, z);
      h.rotation.y = ry;
      h.scale.setScalar(scale);
      this.addPart(h, this.sharedBoxGeo, this.avatarMat, 0.78, 0.92, 0.78, 0, 0, 0);
      // 魔神金冠與雙角
      this.addPart(h, this.sharedConeGeo, this.avatarBrightMat, 0.42, 0.65, 0.42, 0, 0.72, 0);
      this.addPart(h, this.sharedConeGeo, this.avatarBrightMat, 0.18, 0.6, 0.18, -0.36, 0.65, 0, 0, 0, 0.35);
      this.addPart(h, this.sharedConeGeo, this.avatarBrightMat, 0.18, 0.6, 0.18, 0.36, 0.65, 0, 0, 0, -0.35);
      // 發光金瞳
      this.addPart(h, this.sharedBoxGeo, this.avatarEyeMat, 0.16, 0.09, 0.1, -0.18, 0.08, 0.38);
      this.addPart(h, this.sharedBoxGeo, this.avatarEyeMat, 0.16, 0.09, 0.1, 0.18, 0.08, 0.38);
      group.add(h);
    };

    createHead(0, 1.85, 0.08, 0, 1.05);
    createHead(-0.92, 1.68, -0.05, -0.45, 0.86);
    createHead(0.92, 1.68, -0.05, 0.45, 0.86);

    // 六條粗壯巨臂（上、中、下各左右兩臂）
    this.fanshengArms = [];
    const armConfigs = [
      { side: -1, y: 1.15, z: -0.05, rz: 0.72, rx: -0.25 },
      { side: 1, y: 1.15, z: -0.05, rz: -0.72, rx: -0.25 },
      { side: -1, y: 0.62, z: 0.1, rz: 1.25, rx: 0.15 },
      { side: 1, y: 0.62, z: 0.1, rz: -1.25, rx: 0.15 },
      { side: -1, y: 0.08, z: 0.15, rz: 1.72, rx: 0.35 },
      { side: 1, y: 0.08, z: 0.15, rz: -1.72, rx: 0.35 },
    ];

    armConfigs.forEach((cfg, idx) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(cfg.side * 1.15, cfg.y, cfg.z);
      armPivot.rotation.set(cfg.rx, 0, cfg.rz);
      armPivot.userData.baseRx = cfg.rx;

      // 上臂 + 前臂 + 巨掌
      this.addPart(armPivot, this.sharedBoxGeo, this.avatarMat, 0.34, 1.25, 0.34, 0, 0.62, 0);
      this.addPart(armPivot, this.sharedBoxGeo, this.avatarBrightMat, 0.28, 1.15, 0.28, cfg.side * -0.18, 1.62, 0.25, 0.35, 0, cfg.side * 0.28);
      this.addPart(armPivot, this.sharedSphereGeo, this.avatarBrightMat, 0.42, 0.42, 0.42, cfg.side * -0.32, 2.25, 0.45);

      // 上臂持金色法寶長戟/降魔杵
      if (idx < 2) {
        this.addPart(
          armPivot,
          this.sharedCylinderGeo,
          this.avatarBrightMat,
          0.09,
          2.2,
          0.09,
          cfg.side * -0.35,
          2.35,
          0.48,
          0.25,
          0,
          cfg.side * 0.15,
        );
      }

      group.add(armPivot);
      this.fanshengArms.push(armPivot);
    });

    return group;
  }

  /**
   * 法相二：驚雷變・天鵬（巨型金色幾何大鵬展翅虛影）
   */
  private buildTianPengRoc(): THREE.Group {
    const group = new THREE.Group();
    group.position.set(0, 3.1, -0.75);

    // 大鵬流線軀幹
    this.addPart(group, this.sharedBoxGeo, this.avatarMat, 1.05, 0.95, 2.35, 0, 0, 0, -0.22);
    this.addPart(group, this.sharedBoxGeo, this.avatarBrightMat, 0.85, 0.72, 1.65, 0, 0.2, 0.25, -0.22);

    // 大鵬昂首、金色羽冠與鉤喙
    const head = new THREE.Group();
    head.position.set(0, 0.72, 1.25);
    this.addPart(head, this.sharedBoxGeo, this.avatarMat, 0.62, 0.62, 0.88, 0, 0, 0);
    this.addPart(head, this.sharedConeGeo, this.avatarBrightMat, 0.32, 0.68, 0.32, 0, 0.02, 0.72, Math.PI / 2);
    this.addPart(head, this.sharedConeGeo, this.avatarBrightMat, 0.24, 0.75, 0.45, 0, 0.52, -0.18, -0.65);
    this.addPart(head, this.sharedBoxGeo, this.avatarEyeMat, 0.12, 0.1, 0.12, -0.28, 0.12, 0.22);
    this.addPart(head, this.sharedBoxGeo, this.avatarEyeMat, 0.12, 0.1, 0.12, 0.28, 0.12, 0.22);
    group.add(head);

    // 雙翼幾何羽片展翅
    const buildWing = (side: -1 | 1): THREE.Group => {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(side * 0.52, 0.28, 0.15);

      // 主翼骨橫樑
      this.addPart(wingPivot, this.sharedBoxGeo, this.avatarBrightMat, 2.8, 0.26, 0.42, side * 1.45, 0.12, 0.05, 0, side * -0.15, side * 0.08);
      this.addPart(wingPivot, this.sharedBoxGeo, this.avatarMat, 2.2, 0.2, 0.34, side * 3.55, 0.3, -0.35, 0, side * -0.32, side * 0.16);

      // 8 片漸變金色大鵬飛羽方塊
      for (let f = 0; f < 8; f++) {
        const span = 0.65 + f * 0.52;
        const featherLen = 1.85 - Math.abs(f - 3.5) * 0.18;
        this.addPart(
          wingPivot,
          this.sharedBoxGeo,
          f % 2 === 0 ? this.avatarMat : this.avatarBrightMat,
          0.36,
          0.1,
          featherLen,
          side * span,
          0.08 + f * 0.03,
          -0.55 - f * 0.08,
          0,
          side * (-0.12 - f * 0.04),
          0,
        );
      }
      group.add(wingPivot);
      return wingPivot;
    };

    this.tianpengLeftWing = buildWing(-1);
    this.tianpengRightWing = buildWing(1);

    // 展扇尾羽
    const tail = new THREE.Group();
    tail.position.set(0, -0.25, -1.25);
    for (let t = -2; t <= 2; t++) {
      this.addPart(
        tail,
        this.sharedBoxGeo,
        t === 0 ? this.avatarBrightMat : this.avatarMat,
        0.34,
        0.09,
        1.65 - Math.abs(t) * 0.16,
        t * 0.34,
        0,
        -0.65,
        0.15,
        t * -0.18,
        0,
      );
    }
    group.add(tail);
    this.tianpengTail = tail;

    return group;
  }

  /**
   * 法相三：驚雷變・真龍（盤繞游弋金色真龍虛影）
   */
  private buildZhenLongDragon(): THREE.Group {
    const group = new THREE.Group();
    group.position.set(0, 3.05, -0.45);
    this.zhenlongSegments = [];

    // 威嚴真龍首、雙鹿角、龍鬚
    const head = new THREE.Group();
    head.position.set(0, 0.65, 1.35);
    this.addPart(head, this.sharedBoxGeo, this.avatarBrightMat, 0.78, 0.65, 1.15, 0, 0, 0);
    this.addPart(head, this.sharedBoxGeo, this.avatarMat, 0.56, 0.36, 0.72, 0, -0.08, 0.75);
    // 雙龍角
    this.addPart(head, this.sharedConeGeo, this.avatarBrightMat, 0.16, 1.15, 0.16, -0.28, 0.68, -0.28, -0.55, 0, 0.25);
    this.addPart(head, this.sharedConeGeo, this.avatarBrightMat, 0.16, 1.15, 0.16, 0.28, 0.68, -0.28, -0.55, 0, -0.25);
    // 雙龍鬚與金目
    this.addPart(head, this.sharedCylinderGeo, this.avatarBrightMat, 0.05, 0.95, 0.05, -0.32, -0.05, 0.95, 0.4, 0, 0.85);
    this.addPart(head, this.sharedCylinderGeo, this.avatarBrightMat, 0.05, 0.95, 0.05, 0.32, -0.05, 0.95, 0.4, 0, -0.85);
    this.addPart(head, this.sharedBoxGeo, this.avatarEyeMat, 0.16, 0.12, 0.12, -0.34, 0.18, 0.38);
    this.addPart(head, this.sharedBoxGeo, this.avatarEyeMat, 0.16, 0.12, 0.12, 0.34, 0.18, 0.38);
    group.add(head);
    this.zhenlongSegments.push(head);

    // 13 節蜿蜒金色龍軀與背鰭
    const segCount = 13;
    for (let s = 1; s <= segCount; s++) {
      const seg = new THREE.Group();
      const taper = 1.0 - (s / (segCount + 2)) * 0.65;
      const angle = s * 0.42;
      seg.position.set(
        Math.sin(angle) * 1.45,
        0.55 - s * 0.08,
        1.1 - s * 0.36,
      );
      this.addPart(
        seg,
        this.sharedBoxGeo,
        s % 2 === 0 ? this.avatarMat : this.avatarBrightMat,
        0.72 * taper,
        0.68 * taper,
        0.75 * taper,
        0,
        0,
        0,
      );
      // 龍背金棘
      this.addPart(
        seg,
        this.sharedConeGeo,
        this.avatarBrightMat,
        0.18 * taper,
        0.55 * taper,
        0.28 * taper,
        0,
        0.52 * taper,
        0,
        -0.3,
      );

      // 第 3 節與第 8 節附帶金色龍爪
      if (s === 3 || s === 8) {
        this.addPart(seg, this.sharedBoxGeo, this.avatarBrightMat, 0.22, 0.65, 0.22, -0.52 * taper, -0.45, 0, 0.2, 0, 0.4);
        this.addPart(seg, this.sharedBoxGeo, this.avatarBrightMat, 0.22, 0.65, 0.22, 0.52 * taper, -0.45, 0, 0.2, 0, -0.4);
      }

      group.add(seg);
      this.zhenlongSegments.push(seg);
    }

    return group;
  }

  private syncFormVisibility(): void {
    this.fanshengGroup.visible = this.form === 'fansheng';
    this.tianpengGroup.visible = this.form === 'tianpeng';
    this.zhenlongGroup.visible = this.form === 'zhenlong';
  }

  public setActive(active: boolean): void {
    this.active = active;
    this.avatarRoot.visible = active;
    this.avatarLight.intensity = active ? 2.6 : 0;
    if (active) {
      this.pressureTimer = 1.65; // 切換後 0.35 秒立即釋放首道真靈威壓
    }
  }

  public setForm(form: TransformForm): void {
    this.form = form;
    this.syncFormVisibility();
  }

  /**
   * 釋放一道 3D 圓環金色震盪波（2048 顆 Billboard 點粒子，半徑擴散至 8 格時淡出銷毀）
   */
  public emitShockwave(origin: THREE.Vector3): void {
    const slot = this.waves.find((w) => !w.active) ?? this.waves[0];
    slot.active = true;
    slot.origin.set(origin.x, 0.32, origin.z);
    slot.radius = 0.5;
    slot.maxRadius = 8.0;
    slot.speed = this.form === 'tianpeng' ? 11.2 : 9.4;
    slot.damage = this.form === 'zhenlong' ? 42 : this.form === 'fansheng' ? 36 : 30;
    slot.impulse = this.form === 'zhenlong' ? 16.8 : this.form === 'fansheng' ? 15.2 : 13.8;
    slot.hitEnemyIds.clear();

    const start = slot.particleStart;
    const count = slot.particleCount;
    for (let k = 0; k < count; k++) {
      const idx = start + k;
      this.ringAngles[idx] = (k / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.04;
      this.ringRadialJitter[idx] = (Math.random() - 0.5) * 0.42;
      this.ringHeightJitter[idx] = Math.random() * 0.95;
      this.ringSizes[idx] = 0.16 + Math.random() * 0.24;
      this.ringAlphas[idx] = 0.95;
    }

    this.waveLight.position.set(origin.x, 2.2, origin.z);
    this.waveLight.intensity = 14.0;
  }

  /**
   * 鍵盤 4：釋放『真靈本命大招』
   * - 天鵬變：向四面八方射出 72 道高速旋轉的金色幾何羽刃
   * - 真龍變：引發全螢幕網格地裂、噴發立體金色光柱粒子
   * - 金剛明王：六臂金色法輪爆碎鎮壓
   */
  public castUltimate(
    playerPos: THREE.Vector3,
    enemies: EnemyEntity[],
    onEnemyHit: (hit: ZhenLingHitResult) => void,
  ): boolean {
    if (!this.active || this.ultimateCooldown > 0) return false;
    this.ultimateCooldown = this.maxUltimateCooldown;

    if (this.form === 'tianpeng') {
      // 天鵬變：72 道高速旋轉的金色幾何羽刃向 360° 射出
      const bladeCount = 72;
      for (let i = 0; i < bladeCount; i++) {
        const angle = (i / bladeCount) * Math.PI * 2;
        const dx = Math.cos(angle);
        const dz = Math.sin(angle);
        const mesh = new THREE.Mesh(this.featherGeo, this.featherMat);
        mesh.position.set(playerPos.x + dx * 0.9, 1.15 + (i % 3) * 0.25, playerPos.z + dz * 0.9);
        mesh.lookAt(mesh.position.x + dx, mesh.position.y, mesh.position.z + dz);
        this.scene.add(mesh);
        this.featherBlades.push({
          mesh,
          vel: new THREE.Vector3(dx * 25.0, 0, dz * 25.0),
          traveled: 0,
          maxDist: 16.5,
          hitIds: new Set<number>(),
        });
      }
      this.waveLight.position.set(playerPos.x, 3.0, playerPos.z);
      this.waveLight.intensity = 18.0;
      this.particles.emitGoldenPressureSparks(playerPos, 36);
      return true;
    }

    if (this.form === 'zhenlong') {
      // 真龍變：全螢幕網格地裂 ＋ 噴發立體金色光柱粒子
      const fracGroup = new THREE.Group();
      const crackMat = new THREE.MeshBasicMaterial({
        color: 0xffd23f,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const pillarMat = new THREE.MeshBasicMaterial({
        color: 0xffb700,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      // 18 道橫貫戰場的網格地裂光痕
      for (let c = 0; c < 18; c++) {
        const angle = (c / 18) * Math.PI * 2 + (c % 2) * 0.14;
        const len = 10 + (c % 3) * 4.5;
        const crack = new THREE.Mesh(this.crackGeo, crackMat);
        crack.scale.set(len, 1, 1 + (c % 3) * 0.35);
        crack.position.set(
          playerPos.x + Math.cos(angle) * (len * 0.45),
          0.06,
          playerPos.z + Math.sin(angle) * (len * 0.45),
        );
        crack.rotation.y = -angle;
        fracGroup.add(crack);
      }

      // 9 道通天立體金色光柱與升騰光柱粒子
      const pillarCoords: THREE.Vector3[] = [playerPos.clone()];
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2 + 0.25;
        const r = 4.2 + (p % 2) * 3.2;
        pillarCoords.push(
          new THREE.Vector3(
            THREE.MathUtils.clamp(playerPos.x + Math.cos(a) * r, -10.2, 10.2),
            0,
            THREE.MathUtils.clamp(playerPos.z + Math.sin(a) * r, -10.2, 10.2),
          ),
        );
      }

      for (const pPos of pillarCoords) {
        const colMesh = new THREE.Mesh(this.pillarGeo, pillarMat);
        colMesh.position.set(pPos.x, 5.5, pPos.z);
        fracGroup.add(colMesh);

        // 每根光柱噴發大量升騰金色粒子
        for (let k = 0; k < 55; k++) {
          const theta = Math.random() * Math.PI * 2;
          const rad = Math.random() * 0.85;
          this.particles.spawn(
            pPos.x + Math.cos(theta) * rad,
            0.2 + Math.random() * 6.5,
            pPos.z + Math.sin(theta) * rad,
            Math.cos(theta) * 1.6,
            9.5 + Math.random() * 9.0,
            Math.sin(theta) * 1.6,
            1.0,
            0.82 + Math.random() * 0.18,
            0.18 + Math.random() * 0.22,
            0.46 + Math.random() * 0.36,
            0.75 + Math.random() * 0.35,
            1,
          );
        }
      }

      this.scene.add(fracGroup);
      this.dragonFractures.push({
        group: fracGroup,
        crackMat,
        pillarMat,
        age: 0,
        duration: 1.65,
      });

      this.waveLight.position.set(playerPos.x, 4.5, playerPos.z);
      this.waveLight.intensity = 28.0;

      // 全場敵人承受真龍震碎爆擊與向外震飛
      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        _delta.subVectors(enemy.mesh.position, playerPos);
        _delta.y = 0;
        const dist = Math.max(_delta.length(), 0.1);
        _outward.copy(_delta).divideScalar(dist);
        enemy.knockbackVel.addScaledVector(_outward, 18.5);
        enemy.knockbackYVel = Math.max(enemy.knockbackYVel, 5.2);
        this.particles.emitGoldenPressureSparks(enemy.mesh.position, 24);
        onEnemyHit({
          enemy,
          damage: 96,
          isCrit: true,
          hitPos: enemy.mesh.position.clone(),
        });
      }
      return true;
    }

    // 金剛明王：雙倍威壓金色震盪波
    this.emitShockwave(playerPos);
    this.particles.emitGoldenPressureSparks(playerPos, 32);
    return true;
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerYaw: number,
    enemies: EnemyEntity[],
    onEnemyHit: (hit: ZhenLingHitResult) => void,
    onAutoWaveEmitted: () => void,
  ): void {
    if (this.ultimateCooldown > 0) {
      this.ultimateCooldown = Math.max(0, this.ultimateCooldown - dt);
    }

    // 1. 更新真靈法相虛影漂浮與姿態動畫（跟隨沈青川位置）
    if (this.active) {
      this.avatarRoot.visible = true;
      this.avatarRoot.position.copy(playerPos);
      this.avatarRoot.rotation.y = playerYaw;
      const hoverY = Math.sin(elapsed * 2.4) * 0.26;

      if (this.form === 'fansheng') {
        this.fanshengGroup.position.y = 2.55 + hoverY;
        if (this.fanshengHalo) {
          this.fanshengHalo.rotation.z = elapsed * 0.9;
        }
        for (let i = 0; i < this.fanshengArms.length; i++) {
          const arm = this.fanshengArms[i];
          const phase = elapsed * 2.6 + i * 0.85;
          const baseRx = (arm.userData.baseRx as number) ?? 0;
          arm.rotation.x = baseRx + Math.sin(phase) * 0.18;
        }
      } else if (this.form === 'tianpeng') {
        this.tianpengGroup.position.y = 3.1 + hoverY * 1.2;
        const flap = Math.sin(elapsed * 4.2) * 0.36;
        if (this.tianpengLeftWing) this.tianpengLeftWing.rotation.z = flap;
        if (this.tianpengRightWing) this.tianpengRightWing.rotation.z = -flap;
        if (this.tianpengTail) this.tianpengTail.rotation.x = Math.sin(elapsed * 3.0) * 0.12;
      } else {
        this.zhenlongGroup.position.y = 3.05 + hoverY;
        for (let s = 0; s < this.zhenlongSegments.length; s++) {
          const seg = this.zhenlongSegments[s];
          const wave = elapsed * 3.6 - s * 0.45;
          seg.position.x = Math.sin(wave) * (0.45 + s * 0.09);
          seg.position.y = 0.55 - s * 0.06 + Math.cos(wave * 0.85) * 0.22;
        }
      }

      // 每隔 2 秒自動釋放一圈真靈威壓金色震盪波
      this.pressureTimer += dt;
      if (this.pressureTimer >= this.pressureInterval) {
        this.pressureTimer = 0;
        this.emitShockwave(playerPos);
        onAutoWaveEmitted();
      }
    } else {
      this.avatarRoot.visible = false;
    }

    // 2. 更新所有進行中的 3D 圓環金色震盪波與萬妖物理震飛衝量
    let anyActiveWave = false;
    for (const wave of this.waves) {
      const start = wave.particleStart;
      const count = wave.particleCount;

      if (!wave.active) {
        for (let k = 0; k < count; k++) {
          this.ringAlphas[start + k] = 0;
        }
        continue;
      }

      anyActiveWave = true;
      const progress = wave.radius / wave.maxRadius;
      wave.speed = Math.max(2.1, wave.speed * Math.exp(-1.45 * dt));
      wave.radius += wave.speed * dt;

      if (wave.radius >= wave.maxRadius) {
        wave.active = false;
        for (let k = 0; k < count; k++) {
          this.ringAlphas[start + k] = 0;
        }
        continue;
      }

      const alpha = Math.max(0, 1.0 - Math.pow(progress, 1.55)) * 0.92;
      const ringHeight = 0.28 + Math.sin(progress * Math.PI) * 0.65;

      for (let k = 0; k < count; k++) {
        const idx = start + k;
        const i3 = idx * 3;
        const angle = this.ringAngles[idx] + dt * 0.35;
        this.ringAngles[idx] = angle;
        const r = Math.max(0.2, wave.radius + this.ringRadialJitter[idx] * (0.5 + progress));

        this.ringPositions[i3] = wave.origin.x + Math.cos(angle) * r;
        this.ringPositions[i3 + 1] =
          ringHeight + this.ringHeightJitter[idx] * (1.0 - progress * 0.6);
        this.ringPositions[i3 + 2] = wave.origin.z + Math.sin(angle) * r;
        this.ringAlphas[idx] = alpha;
      }

      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        if (wave.hitEnemyIds.has(enemy.id)) continue;

        _delta.subVectors(enemy.mesh.position, wave.origin);
        _delta.y = 0;
        const dist = _delta.length();

        if (Math.abs(dist - wave.radius) <= 0.95) {
          wave.hitEnemyIds.add(enemy.id);

          if (dist > 0.05) {
            _outward.copy(_delta).divideScalar(dist);
          } else {
            _outward.set(Math.cos(enemy.id), 0, Math.sin(enemy.id)).normalize();
          }

          enemy.knockbackVel.addScaledVector(_outward, wave.impulse);
          enemy.knockbackYVel = Math.max(enemy.knockbackYVel, 3.8);

          this.particles.emitGoldenPressureSparks(enemy.mesh.position, 24);
          const isCrit = Math.random() < 0.3;
          const dmg = Math.round(wave.damage * (0.9 + Math.random() * 0.25) * (isCrit ? 1.5 : 1));
          onEnemyHit({
            enemy,
            damage: dmg,
            isCrit,
            hitPos: enemy.mesh.position.clone(),
          });
        }
      }
    }

    if (anyActiveWave || this.waveLight.intensity > 0) {
      this.ringPosAttr.needsUpdate = true;
      this.ringSizeAttr.needsUpdate = true;
      this.ringAlphaAttr.needsUpdate = true;
    }

    // 3. 更新天鵬變大招：72 道高速旋轉金色羽刃
    for (let i = this.featherBlades.length - 1; i >= 0; i--) {
      const fb = this.featherBlades[i];
      const step = fb.vel.length() * dt;
      fb.mesh.position.addScaledVector(fb.vel, dt);
      fb.mesh.rotateZ(dt * 26);
      fb.traveled += step;

      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        if (fb.hitIds.has(enemy.id)) continue;
        const dx = enemy.mesh.position.x - fb.mesh.position.x;
        const dz = enemy.mesh.position.z - fb.mesh.position.z;
        if (dx * dx + dz * dz <= 1.35) {
          fb.hitIds.add(enemy.id);
          this.particles.emitGoldenPressureSparks(enemy.mesh.position, 14);
          onEnemyHit({
            enemy,
            damage: 58,
            isCrit: Math.random() < 0.45,
            hitPos: enemy.mesh.position.clone(),
          });
        }
      }

      if (fb.traveled >= fb.maxDist) {
        this.scene.remove(fb.mesh);
        this.featherBlades.splice(i, 1);
      }
    }

    // 4. 更新真龍變大招：全螢幕地裂與通天金柱淡出
    for (let i = this.dragonFractures.length - 1; i >= 0; i--) {
      const df = this.dragonFractures[i];
      df.age += dt;
      const p = Math.min(1, df.age / df.duration);
      df.crackMat.opacity = 0.95 * (1.0 - p);
      df.pillarMat.opacity = 0.62 * (1.0 - p * p);
      if (p >= 1) {
        this.scene.remove(df.group);
        df.crackMat.dispose();
        df.pillarMat.dispose();
        this.dragonFractures.splice(i, 1);
      }
    }

    if (this.waveLight.intensity > 0) {
      this.waveLight.intensity = Math.max(0, this.waveLight.intensity - dt * 16);
    }
  }

  public clear(): void {
    this.pressureTimer = 0;
    this.ultimateCooldown = 0;
    for (const wave of this.waves) {
      wave.active = false;
      wave.hitEnemyIds.clear();
    }
    for (const fb of this.featherBlades) {
      this.scene.remove(fb.mesh);
    }
    this.featherBlades.length = 0;
    for (const df of this.dragonFractures) {
      this.scene.remove(df.group);
      df.crackMat.dispose();
      df.pillarMat.dispose();
    }
    this.dragonFractures.length = 0;
    this.ringAlphas.fill(0);
    this.ringAlphaAttr.needsUpdate = true;
    this.waveLight.intensity = 0;
  }

  public dispose(): void {
    this.clear();
    this.scene.remove(this.avatarRoot);
    this.scene.remove(this.ringPoints);
    this.scene.remove(this.waveLight);
    this.ringGeo.dispose();
    this.ringMat.dispose();
    this.featherGeo.dispose();
    this.featherMat.dispose();
    this.crackGeo.dispose();
    this.pillarGeo.dispose();
    this.sharedBoxGeo.dispose();
    this.sharedCylinderGeo.dispose();
    this.sharedConeGeo.dispose();
    this.sharedTorusGeo.dispose();
    this.sharedSphereGeo.dispose();
    this.avatarMat.dispose();
    this.avatarBrightMat.dispose();
    this.avatarEyeMat.dispose();
  }
}
