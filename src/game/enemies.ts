import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { GameConfig } from './config';
import { DamageTextSystem } from './damageText';
import { BillboardParticleSystem } from './particles';
import { ProceduralTextures } from './textures';

export interface GateDef {
  pos: THREE.Vector3;
  rotY: number;
}

export type DinosaurType = 1 | 2;
export type MonsterKind = 1 | 2 | 3 | 4 | 5 | 6;

export interface EnemyEntity {
  id: number;
  dinoType: MonsterKind;
  mesh: THREE.Group;
  flashMaterials: THREE.MeshStandardMaterial[];
  animatedLimbs: THREE.Object3D[];
  tailPivot: THREE.Object3D | null;
  jawPivot: THREE.Object3D | null;
  wingLeftPivot: THREE.Object3D | null;
  wingRightPivot: THREE.Object3D | null;
  mixer: THREE.AnimationMixer | null;
  animState: 'WALK' | 'ATTACK';
  attackTimer: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  scoreValue: number;
  isElite: boolean;
  hitFlash: number;
  walkPhase: number;
  knockbackVel: THREE.Vector3;
  knockbackYVel: number;
  slowFactor: number;
  suppressionTint: number;
  freezeTimer: number;
  box3: THREE.Box3;
  disposed: boolean;
}

interface CachedGltfAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  normalizedScale: number;
  groundOffsetY: number;
}

const DINOSAUR_MODEL_PATHS: Record<DinosaurType, string> = {
  1: './models/velociraptor.gltf',
  2: './models/trex.glb',
};

const _toCenter = new THREE.Vector3();
const _normBox = new THREE.Box3();
const _normSize = new THREE.Vector3();

export class EnemyManager {
  private scene: THREE.Scene;
  private gates: GateDef[];
  private particles: BillboardParticleSystem;
  private damageText: DamageTextSystem;

  public enemies: EnemyEntity[] = [];
  public spawnTimer = 0.6;
  private spawnCount = 0;
  private nextEnemyId = 1;
  public hasActiveWave = false;

  private gltfLoader: GLTFLoader;
  private gltfCache = new Map<DinosaurType, CachedGltfAsset>();
  private pathAvailability = new Map<DinosaurType, boolean>();
  private loadingPromises = new Map<DinosaurType, Promise<CachedGltfAsset | null>>();

  // 共用高精度寫實解剖幾何體（零方塊）
  private placeholderGeo: THREE.BoxGeometry;
  private torsoGeo: THREE.LatheGeometry;
  private bellyGeo: THREE.LatheGeometry;
  private neckGeo: THREE.LatheGeometry;
  private skullGeo: THREE.SphereGeometry;
  private snoutGeo: THREE.LatheGeometry;
  private jawGeo: THREE.LatheGeometry;
  private browGeo: THREE.CapsuleGeometry;
  private eyeGeo: THREE.SphereGeometry;
  private pupilGeo: THREE.SphereGeometry;
  private thighGeo: THREE.LatheGeometry;
  private shinGeo: THREE.CapsuleGeometry;
  private footGeo: THREE.CapsuleGeometry;
  private armUpperGeo: THREE.CapsuleGeometry;
  private armLowerGeo: THREE.CapsuleGeometry;
  private tailGeo: THREE.LatheGeometry;
  private osteodermGeo: THREE.ExtrudeGeometry;
  private toothGeo: THREE.ConeGeometry;
  private clawGeo: THREE.ConeGeometry;
  private foxEarGeo: THREE.ConeGeometry;
  private foxTailGeo: THREE.LatheGeometry;
  private scorpionTailGeo: THREE.TubeGeometry;
  private demonHornGeo: THREE.TubeGeometry;
  private demonWingGeo: THREE.ExtrudeGeometry;
  private demonTorsoGeo: THREE.LatheGeometry;

  // 寫實爬蟲鱗片／妖狐皮毛／毒蠍甲殼／魔物魔紋貼圖
  private raptorSkinTex: THREE.CanvasTexture;
  private rexSkinTex: THREE.CanvasTexture;
  private reptileBumpTex: THREE.CanvasTexture;
  private foxFurTex: THREE.CanvasTexture;
  private scorpionChitinTex: THREE.CanvasTexture;
  private demonFleshTex: THREE.CanvasTexture;
  private wingDemonTex: THREE.CanvasTexture;

  private eyeMatNormal: THREE.MeshBasicMaterial;
  private eyeMatElite: THREE.MeshBasicMaterial;
  private eyeMatJade: THREE.MeshBasicMaterial;
  private eyeMatViolet: THREE.MeshBasicMaterial;
  private pupilMat: THREE.MeshBasicMaterial;
  private toothMat: THREE.MeshStandardMaterial;
  private clawMat: THREE.MeshStandardMaterial;
  private hornMat: THREE.MeshStandardMaterial;
  private stingerMat: THREE.MeshStandardMaterial;

  private shadowTex: THREE.CanvasTexture;
  private shadowGeo: THREE.PlaneGeometry;
  private shadowMat: THREE.MeshBasicMaterial;

  constructor(
    scene: THREE.Scene,
    gates: GateDef[],
    particles: BillboardParticleSystem,
    damageText: DamageTextSystem,
  ) {
    this.scene = scene;
    this.gates = gates;
    this.particles = particles;
    this.damageText = damageText;

    THREE.Cache.enabled = true;
    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setCrossOrigin('anonymous');

    this.placeholderGeo = new THREE.BoxGeometry(1.0, 1.35, 1.6);

    // 1. 流線型肌肉軀幹 (沿 Z 軸放平：後臀 -> 壯碩胸腔 -> 頸根)
    this.torsoGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, -0.68),
        new THREE.Vector2(0.24, -0.58),
        new THREE.Vector2(0.32, -0.32),
        new THREE.Vector2(0.28, -0.05),
        new THREE.Vector2(0.36, 0.25),
        new THREE.Vector2(0.33, 0.5),
        new THREE.Vector2(0.18, 0.66),
        new THREE.Vector2(0.01, 0.72),
      ],
      18,
    );
    this.torsoGeo.rotateX(Math.PI / 2);

    this.bellyGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, -0.58),
        new THREE.Vector2(0.22, -0.42),
        new THREE.Vector2(0.26, 0.0),
        new THREE.Vector2(0.29, 0.35),
        new THREE.Vector2(0.14, 0.58),
        new THREE.Vector2(0.01, 0.62),
      ],
      14,
    );
    this.bellyGeo.rotateX(Math.PI / 2);

    // 2. 粗壯肌理頸部
    this.neckGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.22, 0.0),
        new THREE.Vector2(0.21, 0.18),
        new THREE.Vector2(0.17, 0.42),
        new THREE.Vector2(0.15, 0.62),
      ],
      14,
    );

    // 3. 寫實獸腳類頭骨與流線吻部
    this.skullGeo = new THREE.SphereGeometry(0.23, 16, 14);
    this.snoutGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.2, 0.0),
        new THREE.Vector2(0.18, 0.16),
        new THREE.Vector2(0.14, 0.36),
        new THREE.Vector2(0.095, 0.54),
        new THREE.Vector2(0.04, 0.62),
        new THREE.Vector2(0.0, 0.64),
      ],
      14,
    );
    this.snoutGeo.rotateX(Math.PI / 2);

    this.jawGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.16, 0.0),
        new THREE.Vector2(0.13, 0.18),
        new THREE.Vector2(0.095, 0.38),
        new THREE.Vector2(0.06, 0.52),
        new THREE.Vector2(0.0, 0.56),
      ],
      12,
    );
    this.jawGeo.rotateX(Math.PI / 2);

    this.browGeo = new THREE.CapsuleGeometry(0.042, 0.18, 6, 10);
    this.browGeo.rotateX(Math.PI / 2);

    this.eyeGeo = new THREE.SphereGeometry(0.055, 12, 10);
    this.pupilGeo = new THREE.SphereGeometry(0.03, 8, 8);

    // 4. 強健後肢（水滴狀肌肉大腿＋小腿＋跖骨）
    this.thighGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.02, 0.06),
        new THREE.Vector2(0.18, -0.02),
        new THREE.Vector2(0.21, -0.18),
        new THREE.Vector2(0.14, -0.38),
        new THREE.Vector2(0.08, -0.48),
      ],
      14,
    );
    this.shinGeo = new THREE.CapsuleGeometry(0.072, 0.34, 6, 10);
    this.footGeo = new THREE.CapsuleGeometry(0.052, 0.24, 6, 10);

    // 5. 前肢臂爪
    this.armUpperGeo = new THREE.CapsuleGeometry(0.052, 0.2, 6, 8);
    this.armLowerGeo = new THREE.CapsuleGeometry(0.04, 0.2, 6, 8);

    // 6. 長錐漸細平衡尾
    this.tailGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.22, 0.0),
        new THREE.Vector2(0.17, -0.35),
        new THREE.Vector2(0.12, -0.78),
        new THREE.Vector2(0.075, -1.24),
        new THREE.Vector2(0.04, -1.62),
        new THREE.Vector2(0.01, -1.9),
      ],
      14,
    );
    this.tailGeo.rotateX(Math.PI / 2);

    // 7. 倒角背脊骨板（ExtrudeGeometry）
    const spineShape = new THREE.Shape();
    spineShape.moveTo(0, 0);
    spineShape.lineTo(0.08, 0.02);
    spineShape.quadraticCurveTo(0.04, 0.16, -0.04, 0.22);
    spineShape.quadraticCurveTo(-0.06, 0.1, -0.08, 0);
    spineShape.closePath();
    this.osteodermGeo = new THREE.ExtrudeGeometry(spineShape, {
      depth: 0.03,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    this.osteodermGeo.center();
    this.osteodermGeo.rotateY(Math.PI / 2);

    this.toothGeo = new THREE.ConeGeometry(0.022, 0.095, 6);
    this.clawGeo = new THREE.ConeGeometry(0.036, 0.2, 7);

    // 8. 妖怪與魔物專屬有機幾何體（狐耳、蓬鬆狐尾、毒蠍彎鉤尾、深淵魔角、蝙蝠肉翼、魁梧魔軀）
    this.foxEarGeo = new THREE.ConeGeometry(0.11, 0.34, 8);
    this.foxTailGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.02, 0.0),
        new THREE.Vector2(0.11, -0.25),
        new THREE.Vector2(0.19, -0.62),
        new THREE.Vector2(0.16, -0.98),
        new THREE.Vector2(0.08, -1.25),
        new THREE.Vector2(0.005, -1.42),
      ],
      12,
    );
    this.foxTailGeo.rotateX(Math.PI / 2);

    const scorpCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.45, -0.58),
      new THREE.Vector3(0, 0.92, -0.92),
      new THREE.Vector3(0, 1.48, -0.78),
      new THREE.Vector3(0, 1.72, -0.28),
      new THREE.Vector3(0, 1.56, 0.12),
    ]);
    this.scorpionTailGeo = new THREE.TubeGeometry(scorpCurve, 18, 0.095, 10, false);

    const hornCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.14, 0.16, -0.04),
      new THREE.Vector3(0.28, 0.34, 0.06),
      new THREE.Vector3(0.22, 0.56, 0.24),
    ]);
    this.demonHornGeo = new THREE.TubeGeometry(hornCurve, 14, 0.055, 8, false);

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.lineTo(0.45, 0.32);
    wingShape.lineTo(1.15, 0.52);
    wingShape.quadraticCurveTo(1.42, 0.2, 1.52, -0.18);
    wingShape.quadraticCurveTo(1.12, -0.08, 0.95, -0.45);
    wingShape.quadraticCurveTo(0.65, -0.16, 0.45, -0.42);
    wingShape.quadraticCurveTo(0.22, -0.15, 0, -0.16);
    wingShape.closePath();
    this.demonWingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.025,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 1,
    });

    this.demonTorsoGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.01, -0.45),
        new THREE.Vector2(0.26, -0.38),
        new THREE.Vector2(0.24, -0.05),
        new THREE.Vector2(0.42, 0.35),
        new THREE.Vector2(0.46, 0.58),
        new THREE.Vector2(0.2, 0.76),
        new THREE.Vector2(0.01, 0.8),
      ],
      16,
    );

    // 寫實爬蟲鱗片／妖狐皮毛／毒蠍甲殼／魔物魔紋紋理
    this.raptorSkinTex = ProceduralTextures.createReptileSkinTexture(
      '#2c4738',
      '#13211a',
      '#588263',
    );
    this.rexSkinTex = ProceduralTextures.createReptileSkinTexture(
      '#54271e',
      '#210c08',
      '#8f4931',
    );
    this.reptileBumpTex = ProceduralTextures.createReptileBumpTexture();
    this.foxFurTex = ProceduralTextures.createFurTexture('#8d3326', '#4a1510', '#d97b59');
    this.scorpionChitinTex = ProceduralTextures.createChitinTexture('#25313a', '#0f161b', '#4d6f73');
    this.demonFleshTex = ProceduralTextures.createDemonSkinTexture('#22131c', '#b91c1c', '#3b1c2d');
    this.wingDemonTex = ProceduralTextures.createDemonSkinTexture('#1a1428', '#7e22ce', '#2d1e42');

    this.eyeMatNormal = new THREE.MeshBasicMaterial({ color: 0xff2e4c });
    this.eyeMatElite = new THREE.MeshBasicMaterial({ color: 0xffd84d });
    this.eyeMatJade = new THREE.MeshBasicMaterial({ color: 0x39ff88 });
    this.eyeMatViolet = new THREE.MeshBasicMaterial({ color: 0xc084fc });
    this.pupilMat = new THREE.MeshBasicMaterial({ color: 0x050505 });
    this.toothMat = new THREE.MeshStandardMaterial({
      color: 0xf2ead9,
      roughness: 0.25,
      metalness: 0.08,
    });
    this.clawMat = new THREE.MeshStandardMaterial({
      color: 0x1d1a18,
      roughness: 0.3,
      metalness: 0.25,
    });
    this.hornMat = new THREE.MeshStandardMaterial({
      color: 0x29211d,
      emissive: 0x1a0808,
      emissiveIntensity: 0.22,
      roughness: 0.35,
      metalness: 0.3,
    });
    this.stingerMat = new THREE.MeshStandardMaterial({
      color: 0x22e580,
      emissive: 0x128c45,
      emissiveIntensity: 0.75,
      roughness: 0.2,
      metalness: 0.2,
    });

    this.shadowTex = ProceduralTextures.createContactShadowTexture();
    this.shadowGeo = new THREE.PlaneGeometry(1.95, 2.35);
    this.shadowGeo.rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    });
  }

  public async registerCustomDinosaurBuffer(
    type: DinosaurType,
    buffer: ArrayBuffer,
  ): Promise<void> {
    const gltf = await new Promise<GLTF>((resolve, reject) => {
      this.gltfLoader.parse(buffer, '', resolve, reject);
    });
    const normalized = this.normalizeGltfAsset(type, gltf);
    this.gltfCache.set(type, normalized);
    this.pathAvailability.set(type, true);
  }

  private normalizeGltfAsset(type: DinosaurType, gltf: GLTF): CachedGltfAsset {
    const targetHeight = type === 2 ? 2.45 : 1.45;
    gltf.scene.updateMatrixWorld(true);
    _normBox.setFromObject(gltf.scene);
    _normBox.getSize(_normSize);
    const currentHeight = Math.max(_normSize.y, 0.001);
    const normalizedScale = targetHeight / currentHeight;
    const groundOffsetY = -_normBox.min.y * normalizedScale;

    gltf.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    return {
      scene: gltf.scene,
      animations: gltf.animations || [],
      normalizedScale,
      groundOffsetY,
    };
  }

  private instantiateCachedGltf(asset: CachedGltfAsset): {
    root: THREE.Group;
    flashMaterials: THREE.MeshStandardMaterial[];
    mixer: THREE.AnimationMixer | null;
  } {
    const root = SkeletonUtils.clone(asset.scene) as THREE.Group;
    root.scale.setScalar(asset.normalizedScale);
    root.position.y = asset.groundOffsetY;

    const flashMaterials: THREE.MeshStandardMaterial[] = [];
    root.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.material) {
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) => {
              const cloned = m.clone();
              if ((cloned as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
                flashMaterials.push(cloned as THREE.MeshStandardMaterial);
              }
              return cloned;
            });
          } else {
            const cloned = mesh.material.clone();
            mesh.material = cloned;
            if ((cloned as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
              flashMaterials.push(cloned as THREE.MeshStandardMaterial);
            }
          }
        }
      }
    });

    let mixer: THREE.AnimationMixer | null = null;
    if (asset.animations.length > 0) {
      mixer = new THREE.AnimationMixer(root);
      const walkClip =
        THREE.AnimationClip.findByName(asset.animations, 'Walk') ??
        THREE.AnimationClip.findByName(asset.animations, 'Run') ??
        asset.animations[0];
      if (walkClip) {
        mixer.clipAction(walkClip).play();
      }
    }

    return { root, flashMaterials, mixer };
  }

  /**
   * 寫實解剖級 3D 恐龍模型建構（無任何方塊）：
   * - 使用 LatheGeometry / CapsuleGeometry / SphereGeometry / ExtrudeGeometry
   * - 掛載爬蟲鱗片紋理 (map) 與鱗片凹凸貼圖 (bumpMap)
   * - 具逼真獸腳類前傾體態、眼眶眉骨與豎瞳、彎曲獠牙、雙足關節、鐮刀爪與擺動錐尾
   */
  private createRealisticDinosaur(type: DinosaurType): {
    root: THREE.Group;
    flashMaterials: THREE.MeshStandardMaterial[];
    animatedLimbs: THREE.Object3D[];
    tailPivot: THREE.Object3D;
    jawPivot: THREE.Object3D;
  } {
    const isRex = type === 2;
    const s = isRex ? 1.52 : 0.98;
    const root = new THREE.Group();
    root.name = isRex ? 'TRex_Realistic' : 'Velociraptor_Realistic';

    const skinMat = new THREE.MeshStandardMaterial({
      map: isRex ? this.rexSkinTex : this.raptorSkinTex,
      bumpMap: this.reptileBumpTex,
      bumpScale: 0.045,
      emissive: isRex ? 0x1a0805 : 0x09160e,
      emissiveIntensity: 0.18,
      roughness: 0.48,
      metalness: 0.08,
    });

    const bellyMat = new THREE.MeshStandardMaterial({
      color: isRex ? 0x8b6246 : 0x627a61,
      bumpMap: this.reptileBumpTex,
      bumpScale: 0.025,
      emissive: 0x0d0905,
      emissiveIntensity: 0.12,
      roughness: 0.72,
      metalness: 0.04,
    });

    const ridgeMat = new THREE.MeshStandardMaterial({
      color: isRex ? 0xa3361c : 0x73323a,
      emissive: isRex ? 0x3b0f04 : 0x240a10,
      emissiveIntensity: 0.3,
      roughness: 0.36,
      metalness: 0.25,
    });

    const addMesh = (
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
      parent: THREE.Object3D = root,
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.scale.set(sx, sy, sz);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // 1. 流線型肌肉軀幹與腹腔
    const torsoW = isRex ? 1.15 * s : 0.9 * s;
    const torsoH = isRex ? 1.08 * s : 0.85 * s;
    addMesh(this.torsoGeo, skinMat, torsoW, torsoH, 1.05 * s, 0, 0.92 * s, 0, -0.14);
    addMesh(this.bellyGeo, bellyMat, torsoW * 0.88, torsoH * 0.72, 0.98 * s, 0, 0.8 * s, 0.02, -0.14);

    // 2. S 型曲線頸部
    const neckGroup = new THREE.Group();
    neckGroup.position.set(0, 1.0 * s, 0.54 * s);
    root.add(neckGroup);
    addMesh(this.neckGeo, skinMat, 0.95 * s, 0.95 * s, 0.95 * s, 0, 0, 0, 0.52, 0, 0, neckGroup);

    // 3. 背脊骨板（從後頸延伸至尾根）
    for (let k = 0; k < 6; k++) {
      const plateScale = (1.15 - k * 0.1) * s * (isRex ? 1.2 : 0.88);
      addMesh(
        this.osteodermGeo,
        ridgeMat,
        plateScale,
        plateScale,
        plateScale,
        0,
        (1.26 - k * 0.065) * s,
        (0.45 - k * 0.2) * s,
        -0.25,
      );
    }

    // 4. 寫實頭骨、眉骨脊、眼球與開合上下顎
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.44 * s, 0.88 * s);
    root.add(headGroup);

    const skullW = isRex ? 1.18 * s : 0.86 * s;
    const skullH = isRex ? 1.05 * s : 0.85 * s;
    addMesh(this.skullGeo, skinMat, skullW, skullH, 1.05 * s, 0, 0.02 * s, 0.02 * s, 0, 0, 0, headGroup);
    addMesh(
      this.snoutGeo,
      skinMat,
      skullW * 0.95,
      skullH * 0.88,
      (isRex ? 0.92 : 1.06) * s,
      0,
      0.03 * s,
      0.1 * s,
      0.06,
      0,
      0,
      headGroup,
    );

    // 霸氣眉骨脊 (Supraorbital Crest)
    addMesh(
      this.browGeo,
      ridgeMat,
      s,
      s,
      s,
      -0.16 * skullW,
      0.15 * skullH,
      0.16 * s,
      -0.18,
      0.18,
      0,
      headGroup,
    );
    addMesh(
      this.browGeo,
      ridgeMat,
      s,
      s,
      s,
      0.16 * skullW,
      0.15 * skullH,
      0.16 * s,
      -0.18,
      -0.18,
      0,
      headGroup,
    );

    // 發光爬蟲眼球與豎瞳
    const eyeMat = isRex ? this.eyeMatElite : this.eyeMatNormal;
    addMesh(this.eyeGeo, eyeMat, s, s, s, -0.175 * skullW, 0.08 * skullH, 0.16 * s, 0, 0, 0, headGroup);
    addMesh(this.eyeGeo, eyeMat, s, s, s, 0.175 * skullW, 0.08 * skullH, 0.16 * s, 0, 0, 0, headGroup);
    addMesh(
      this.pupilGeo,
      this.pupilMat,
      0.5 * s,
      1.35 * s,
      0.7 * s,
      -0.2 * skullW,
      0.08 * skullH,
      0.175 * s,
      0,
      0,
      0,
      headGroup,
    );
    addMesh(
      this.pupilGeo,
      this.pupilMat,
      0.5 * s,
      1.35 * s,
      0.7 * s,
      0.2 * skullW,
      0.08 * skullH,
      0.175 * s,
      0,
      0,
      0,
      headGroup,
    );

    // 上顎交錯鋸齒獠牙
    const snoutLen = isRex ? 0.92 : 1.06;
    for (let t = 0; t < 4; t++) {
      const tz = (0.22 + t * 0.1) * snoutLen * s;
      const spreadX = (0.12 - t * 0.018) * skullW;
      addMesh(this.toothGeo, this.toothMat, s, s, s, -spreadX, -0.04 * s, tz, Math.PI + 0.15, 0, 0, headGroup);
      addMesh(this.toothGeo, this.toothMat, s, s, s, spreadX, -0.04 * s, tz, Math.PI + 0.15, 0, 0, headGroup);
    }

    // 活動下顎與下排獠牙
    const jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.06 * s, 0.08 * s);
    headGroup.add(jawPivot);
    addMesh(
      this.jawGeo,
      bellyMat,
      skullW * 0.85,
      skullH * 0.65,
      snoutLen * 0.94 * s,
      0,
      0,
      0.02 * s,
      0.06,
      0,
      0,
      jawPivot,
    );
    for (let t = 0; t < 3; t++) {
      const tz = (0.18 + t * 0.1) * snoutLen * s;
      const spreadX = (0.095 - t * 0.015) * skullW;
      addMesh(this.toothGeo, this.toothMat, s * 0.85, s * 0.85, s * 0.85, -spreadX, 0.04 * s, tz, -0.15, 0, 0, jawPivot);
      addMesh(this.toothGeo, this.toothMat, s * 0.85, s * 0.85, s * 0.85, spreadX, 0.04 * s, tz, -0.15, 0, 0, jawPivot);
    }

    // 5. 雙前肢臂爪（暴龍短健雙爪 / 迅猛龍長鐮雙爪）
    const armScale = isRex ? 0.62 * s : 1.05 * s;
    const createForeLimb = (side: -1 | 1) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.28 * torsoW, 0.92 * s, 0.42 * s);
      addMesh(
        this.armUpperGeo,
        skinMat,
        armScale,
        armScale,
        armScale,
        0,
        -0.1 * armScale,
        0.04 * armScale,
        -0.45,
        0,
        side * 0.14,
        armPivot,
      );
      addMesh(
        this.armLowerGeo,
        bellyMat,
        armScale,
        armScale,
        armScale,
        0,
        -0.25 * armScale,
        0.16 * armScale,
        0.65,
        0,
        0,
        armPivot,
      );
      // 三指彎曲利爪
      for (let c = -1; c <= 1; c++) {
        addMesh(
          this.clawGeo,
          this.clawMat,
          armScale * 0.9,
          armScale * 1.15,
          armScale * 0.9,
          c * 0.045 * armScale,
          -0.36 * armScale,
          0.27 * armScale,
          1.35,
          0,
          c * 0.18,
          armPivot,
        );
      }
      root.add(armPivot);
      return armPivot;
    };
    const leftArm = createForeLimb(-1);
    const rightArm = createForeLimb(1);

    // 6. 獸腳類肌理後肢（大腿＋小腿＋跖骨＋三趾銳爪／迅猛龍鐮刀爪）
    const createHindLeg = (side: -1 | 1) => {
      const legPivot = new THREE.Group();
      legPivot.position.set(side * 0.28 * torsoW, 0.82 * s, -0.14 * s);

      // 粗壯肌肉大腿
      addMesh(this.thighGeo, skinMat, s, s, s, 0, -0.02 * s, 0, -0.35, 0, 0, legPivot);
      // 前傾小腿
      addMesh(this.shinGeo, skinMat, s, s, s, 0, -0.44 * s, 0.02 * s, 0.48, 0, 0, legPivot);
      // 後傾跖骨
      addMesh(this.footGeo, bellyMat, s, s, s, 0, -0.66 * s, -0.03 * s, -0.35, 0, 0, legPivot);

      // 三趾銳爪貼地
      for (let toe = -1; toe <= 1; toe++) {
        const isInnerRaptorClaw = !isRex && toe === -side;
        addMesh(
          this.clawGeo,
          this.clawMat,
          s * (isInnerRaptorClaw ? 1.15 : 0.95),
          s * (isInnerRaptorClaw ? 1.45 : 1.05),
          s * 0.95,
          toe * 0.075 * s,
          isInnerRaptorClaw ? -0.73 * s : -0.78 * s,
          0.14 * s,
          isInnerRaptorClaw ? Math.PI * 0.34 : Math.PI * 0.48,
          toe * 0.22,
          0,
          legPivot,
        );
      }

      root.add(legPivot);
      return legPivot;
    };
    const leftLeg = createHindLeg(-1);
    const rightLeg = createHindLeg(1);

    // 7. 長錐形靈活擺動尾巴
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.88 * s, -0.56 * s);
    root.add(tailPivot);
    addMesh(
      this.tailGeo,
      skinMat,
      torsoW * 0.85,
      torsoH * 0.85,
      (isRex ? 1.1 : 1.25) * s,
      0,
      0,
      0,
      0.08,
      0,
      0,
      tailPivot,
    );

    return {
      root,
      flashMaterials: [skinMat, bellyMat, ridgeMat],
      animatedLimbs: [leftLeg, rightLeg, leftArm, rightArm],
      tailPivot,
      jawPivot,
    };
  }

  /**
   * 妖怪 1：【陰冥妖狐】
   * 流線狐軀、直立雙耳、修長尖吻與三條扇狀搖曳妖狐靈尾
   */
  private createFoxYaoguai(): {
    root: THREE.Group;
    flashMaterials: THREE.MeshStandardMaterial[];
    animatedLimbs: THREE.Object3D[];
    tailPivot: THREE.Object3D;
    jawPivot: THREE.Object3D;
  } {
    const root = new THREE.Group();
    root.name = 'ShadowFox_Yaoguai';

    const furMat = new THREE.MeshStandardMaterial({
      map: this.foxFurTex,
      emissive: 0x260908,
      emissiveIntensity: 0.22,
      roughness: 0.65,
      metalness: 0.04,
    });
    const chestFurMat = new THREE.MeshStandardMaterial({
      color: 0xe2c8b8,
      emissive: 0x1f1410,
      emissiveIntensity: 0.15,
      roughness: 0.72,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0xd946ef,
      emissive: 0x9333ea,
      emissiveIntensity: 0.65,
      roughness: 0.35,
    });

    const addPart = (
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
      parent: THREE.Object3D = root,
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.scale.set(sx, sy, sz);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // 1. 纖細靈活狐軀與蓬鬆胸毛
    addPart(this.torsoGeo, furMat, 0.78, 0.72, 1.08, 0, 0.72, 0, -0.05);
    addPart(this.bellyGeo, chestFurMat, 0.76, 0.7, 0.85, 0, 0.66, 0.12, -0.08);
    addPart(this.neckGeo, furMat, 0.72, 0.75, 0.72, 0, 0.78, 0.5, 0.55);

    // 2. 狐首、立耳、琥珀妖瞳與吻部
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.15, 0.78);
    root.add(headGroup);
    addPart(this.skullGeo, furMat, 0.88, 0.82, 0.96, 0, 0, 0, 0, 0, 0, headGroup);
    addPart(this.snoutGeo, furMat, 0.75, 0.7, 0.88, 0, -0.04, 0.08, 0.08, 0, 0, headGroup);
    addPart(this.foxEarGeo, furMat, 1.0, 1.0, 0.75, -0.14, 0.26, -0.03, -0.12, 0, 0.25, headGroup);
    addPart(this.foxEarGeo, furMat, 1.0, 1.0, 0.75, 0.14, 0.26, -0.03, -0.12, 0, -0.25, headGroup);
    addPart(this.eyeGeo, this.eyeMatElite, 0.9, 0.85, 0.9, -0.12, 0.05, 0.17, 0, 0, 0, headGroup);
    addPart(this.eyeGeo, this.eyeMatElite, 0.9, 0.85, 0.9, 0.12, 0.05, 0.17, 0, 0, 0, headGroup);
    addPart(this.pupilGeo, this.pupilMat, 0.45, 1.2, 0.6, -0.135, 0.05, 0.19, 0, 0, 0, headGroup);
    addPart(this.pupilGeo, this.pupilMat, 0.45, 1.2, 0.6, 0.135, 0.05, 0.19, 0, 0, 0, headGroup);

    const jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.08, 0.06);
    headGroup.add(jawPivot);
    addPart(this.jawGeo, chestFurMat, 0.72, 0.58, 0.78, 0, 0, 0.02, 0.04, 0, 0, jawPivot);

    // 3. 四肢矯健奔跑足爪
    const makeLeg = (sx: number, sz: number) => {
      const p = new THREE.Group();
      p.position.set(sx, 0.62, sz);
      addPart(this.shinGeo, furMat, 0.85, 1.05, 0.85, 0, -0.28, 0, 0.08, 0, 0, p);
      addPart(this.clawGeo, this.clawMat, 0.8, 0.75, 0.8, 0, -0.56, 0.06, Math.PI * 0.48, 0, 0, p);
      root.add(p);
      return p;
    };
    const fl = makeLeg(-0.2, 0.36);
    const fr = makeLeg(0.2, 0.36);
    const bl = makeLeg(-0.22, -0.4);
    const br = makeLeg(0.22, -0.4);

    // 4. 三條扇狀妖狐靈尾（紫光尾尖）
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.76, -0.58);
    root.add(tailPivot);
    for (const angleY of [-0.42, 0, 0.42]) {
      const branch = new THREE.Group();
      branch.rotation.set(0.28, angleY, 0);
      addPart(this.foxTailGeo, furMat, 0.92, 0.92, 0.95, 0, 0, 0, 0, 0, 0, branch);
      addPart(this.skullGeo, tipMat, 0.45, 0.45, 0.75, 0, 0.02, -1.25, 0, 0, 0, branch);
      tailPivot.add(branch);
    }

    return {
      root,
      flashMaterials: [furMat, chestFurMat, tipMat],
      animatedLimbs: [fl, fr, bl, br],
      tailPivot,
      jawPivot,
    };
  }

  /**
   * 妖怪 2：【幽毒魔蠍妖】
   * 亮面甲殼胸腹、六足節肢、雙巨鉗與高舉弧形淬毒蠍尾
   */
  private createScorpionYaoguai(): {
    root: THREE.Group;
    flashMaterials: THREE.MeshStandardMaterial[];
    animatedLimbs: THREE.Object3D[];
    tailPivot: THREE.Object3D;
  } {
    const root = new THREE.Group();
    root.name = 'VenomScorpion_Yaoguai';

    const chitinMat = new THREE.MeshStandardMaterial({
      map: this.scorpionChitinTex,
      bumpMap: this.reptileBumpTex,
      bumpScale: 0.04,
      emissive: 0x062016,
      emissiveIntensity: 0.2,
      roughness: 0.32,
      metalness: 0.35,
    });
    const underMat = new THREE.MeshStandardMaterial({
      color: 0x1b2b27,
      roughness: 0.55,
      metalness: 0.18,
    });

    const addPart = (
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
      parent: THREE.Object3D = root,
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.scale.set(sx, sy, sz);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // 1. 扁平節肢甲殼軀幹
    addPart(this.torsoGeo, chitinMat, 1.32, 0.65, 1.15, 0, 0.52, 0);
    for (let seg = 0; seg < 4; seg++) {
      addPart(
        this.skullGeo,
        chitinMat,
        1.45 - seg * 0.18,
        0.58,
        0.95,
        0,
        0.58,
        0.35 - seg * 0.32,
      );
    }

    // 2. 四隻幽綠複眼與口器螯牙
    addPart(this.eyeGeo, this.eyeMatJade, 0.9, 0.9, 0.9, -0.14, 0.64, 0.66);
    addPart(this.eyeGeo, this.eyeMatJade, 0.9, 0.9, 0.9, 0.14, 0.64, 0.66);
    addPart(this.eyeGeo, this.eyeMatJade, 0.65, 0.65, 0.65, -0.26, 0.61, 0.6);
    addPart(this.eyeGeo, this.eyeMatJade, 0.65, 0.65, 0.65, 0.26, 0.61, 0.6);

    // 3. 雙巨鉗（會配合步行節奏開合揮舞）
    const makePincer = (side: -1 | 1) => {
      const p = new THREE.Group();
      p.position.set(side * 0.45, 0.52, 0.48);
      addPart(this.armUpperGeo, chitinMat, 1.25, 1.25, 1.25, side * 0.18, 0, 0.22, Math.PI * 0.45, side * 0.4, 0, p);
      addPart(this.skullGeo, chitinMat, 0.72, 0.48, 1.05, side * 0.34, 0.04, 0.56, 0, side * -0.2, 0, p);
      addPart(this.clawGeo, this.clawMat, 1.2, 1.6, 1.2, side * 0.25, 0.04, 0.85, Math.PI * 0.5, side * -0.35, 0, p);
      addPart(this.clawGeo, this.clawMat, 1.1, 1.45, 1.1, side * 0.42, 0.04, 0.82, Math.PI * 0.5, side * 0.2, 0, p);
      root.add(p);
      return p;
    };
    const leftPincer = makePincer(-1);
    const rightPincer = makePincer(1);

    // 4. 六足節肢
    const legs: THREE.Object3D[] = [];
    for (const side of [-1, 1] as const) {
      for (let k = 0; k < 3; k++) {
        const legPivot = new THREE.Group();
        legPivot.position.set(side * 0.42, 0.45, 0.25 - k * 0.32);
        addPart(this.shinGeo, underMat, 0.8, 0.95, 0.8, side * 0.25, -0.18, 0, 0, 0, side * 0.68, legPivot);
        root.add(legPivot);
        legs.push(legPivot);
      }
    }

    // 5. 高舉倒鉤淬毒蠍尾
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, 0);
    root.add(tailPivot);
    addPart(this.scorpionTailGeo, chitinMat, 1, 1, 1, 0, 0, 0, 0, 0, 0, tailPivot);
    addPart(this.clawGeo, this.stingerMat, 1.45, 1.9, 1.45, 0, 1.5, 0.25, Math.PI * 0.68, 0, 0, tailPivot);

    return {
      root,
      flashMaterials: [chitinMat, underMat],
      animatedLimbs: [legs[0], legs[3], leftPincer, rightPincer],
      tailPivot,
    };
  }

  /**
   * 魔物 1：【深淵骨魔將】（魔界精英）
   * 魁梧黑曜魔軀＋發光血紋＋雙彎曲魔角＋背脊骨刺＋巨爪重擊
   */
  private createAbyssalDemonFiend(): {
    root: THREE.Group;
    flashMaterials: THREE.MeshStandardMaterial[];
    animatedLimbs: THREE.Object3D[];
    jawPivot: THREE.Object3D;
  } {
    const root = new THREE.Group();
    root.name = 'AbyssalHorned_Demon';

    const fleshMat = new THREE.MeshStandardMaterial({
      map: this.demonFleshTex,
      bumpMap: this.reptileBumpTex,
      bumpScale: 0.04,
      emissive: 0x3b070e,
      emissiveIntensity: 0.28,
      roughness: 0.44,
      metalness: 0.14,
    });
    const boneArmorMat = new THREE.MeshStandardMaterial({
      color: 0xd9cbb8,
      emissive: 0x261a14,
      emissiveIntensity: 0.18,
      roughness: 0.38,
      metalness: 0.15,
    });

    const addPart = (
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
      parent: THREE.Object3D = root,
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.scale.set(sx, sy, sz);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // 1. 寬肩倒三角魔軀與背脊骨刺
    addPart(this.demonTorsoGeo, fleshMat, 1.38, 1.32, 1.05, 0, 1.32, 0);
    for (let k = 0; k < 4; k++) {
      addPart(this.osteodermGeo, boneArmorMat, 1.35, 1.35, 1.35, 0, 1.85 - k * 0.24, -0.34, -0.45);
    }

    // 2. 魔首、彎曲黑曜雙角、血紅魔瞳與獠牙顎
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 2.28, 0.12);
    root.add(headGroup);
    addPart(this.skullGeo, fleshMat, 1.15, 1.18, 1.1, 0, 0, 0, 0, 0, 0, headGroup);
    addPart(this.demonHornGeo, this.hornMat, 1.25, 1.25, 1.25, -0.18, 0.14, 0.02, 0, 0, 0, headGroup);
    addPart(this.demonHornGeo, this.hornMat, -1.25, 1.25, 1.25, 0.18, 0.14, 0.02, 0, 0, 0, headGroup);
    addPart(this.eyeGeo, this.eyeMatNormal, 1.1, 0.85, 1.0, -0.13, 0.04, 0.22, 0, 0, 0, headGroup);
    addPart(this.eyeGeo, this.eyeMatNormal, 1.1, 0.85, 1.0, 0.13, 0.04, 0.22, 0, 0, 0, headGroup);

    const jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.12, 0.08);
    headGroup.add(jawPivot);
    addPart(this.jawGeo, fleshMat, 0.9, 0.72, 0.55, 0, 0, 0, 0.1, 0, 0, jawPivot);
    addPart(this.toothGeo, this.toothMat, 1.2, 1.4, 1.2, -0.09, 0.06, 0.18, 0, 0, 0, jawPivot);
    addPart(this.toothGeo, this.toothMat, 1.2, 1.4, 1.2, 0.09, 0.06, 0.18, 0, 0, 0, jawPivot);

    // 3. 粗壯利爪雙臂與倒趾魔腿
    const makeDemonArm = (side: -1 | 1) => {
      const p = new THREE.Group();
      p.position.set(side * 0.65, 1.92, 0.04);
      addPart(this.skullGeo, boneArmorMat, 1.05, 0.75, 0.95, 0, 0.08, 0, 0, 0, 0, p);
      addPart(this.armUpperGeo, fleshMat, 1.65, 1.75, 1.65, side * 0.05, -0.35, 0.05, -0.2, 0, side * 0.12, p);
      addPart(this.armLowerGeo, fleshMat, 1.7, 1.85, 1.7, side * 0.08, -0.78, 0.22, 0.35, 0, 0, p);
      for (let c = -1; c <= 1; c++) {
        addPart(this.clawGeo, this.clawMat, 1.35, 1.85, 1.35, side * 0.08 + c * 0.06, -1.04, 0.34, 1.15, 0, c * 0.15, p);
      }
      root.add(p);
      return p;
    };
    const leftArm = makeDemonArm(-1);
    const rightArm = makeDemonArm(1);

    const makeDemonLeg = (side: -1 | 1) => {
      const p = new THREE.Group();
      p.position.set(side * 0.28, 0.92, 0);
      addPart(this.thighGeo, fleshMat, 1.25, 1.2, 1.25, 0, -0.06, 0, -0.25, 0, 0, p);
      addPart(this.shinGeo, fleshMat, 1.25, 1.2, 1.25, 0, -0.52, -0.02, 0.35, 0, 0, p);
      addPart(this.clawGeo, this.clawMat, 1.2, 1.4, 1.2, 0, -0.84, 0.14, Math.PI * 0.48, 0, 0, p);
      root.add(p);
      return p;
    };
    const leftLeg = makeDemonLeg(-1);
    const rightLeg = makeDemonLeg(1);

    return {
      root,
      flashMaterials: [fleshMat, boneArmorMat],
      animatedLimbs: [leftLeg, rightLeg, leftArm, rightArm],
      jawPivot,
    };
  }

  /**
   * 魔物 2：【修羅血翼魔】
   * 懸浮魔化軀體、尖耳魔角、紫晶雙瞳與扇形撲翼蝙蝠肉翅
   */
  private createWingedDemonFiend(): {
    root: THREE.Group;
    flashMaterials: THREE.MeshStandardMaterial[];
    animatedLimbs: THREE.Object3D[];
    wingLeftPivot: THREE.Object3D;
    wingRightPivot: THREE.Object3D;
  } {
    const root = new THREE.Group();
    root.name = 'BloodWinged_Demon';

    const skinMat = new THREE.MeshStandardMaterial({
      map: this.wingDemonTex,
      bumpMap: this.reptileBumpTex,
      bumpScale: 0.03,
      emissive: 0x260c3d,
      emissiveIntensity: 0.3,
      roughness: 0.45,
      metalness: 0.18,
    });
    const wingMembraneMat = new THREE.MeshStandardMaterial({
      color: 0x4c1d3d,
      emissive: 0x3b0722,
      emissiveIntensity: 0.35,
      roughness: 0.5,
      side: THREE.DoubleSide,
    });

    const addPart = (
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
      parent: THREE.Object3D = root,
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.scale.set(sx, sy, sz);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // 1. 凌空前傾的纖悍魔軀與修羅魔首
    addPart(this.demonTorsoGeo, skinMat, 0.92, 1.0, 0.85, 0, 1.48, 0, 0.32);
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 2.08, 0.36);
    root.add(headGroup);
    addPart(this.skullGeo, skinMat, 0.95, 0.96, 1.02, 0, 0, 0, 0, 0, 0, headGroup);
    addPart(this.demonHornGeo, this.hornMat, 0.95, 0.95, 0.95, -0.12, 0.1, 0, -0.25, 0, 0, headGroup);
    addPart(this.demonHornGeo, this.hornMat, -0.95, 0.95, 0.95, 0.12, 0.1, 0, -0.25, 0, 0, headGroup);
    addPart(this.eyeGeo, this.eyeMatViolet, 1.05, 0.9, 1.0, -0.11, 0.03, 0.19, 0, 0, 0, headGroup);
    addPart(this.eyeGeo, this.eyeMatViolet, 1.05, 0.9, 1.0, 0.11, 0.03, 0.19, 0, 0, 0, headGroup);

    // 2. 雙側扇形撲翼蝙蝠肉翅
    const wingLeftPivot = new THREE.Group();
    wingLeftPivot.position.set(-0.22, 1.72, -0.12);
    addPart(this.demonWingGeo, wingMembraneMat, -1.15, 1.2, 1.0, 0, 0, 0, 0.18, 0.25, 0, wingLeftPivot);
    root.add(wingLeftPivot);

    const wingRightPivot = new THREE.Group();
    wingRightPivot.position.set(0.22, 1.72, -0.12);
    addPart(this.demonWingGeo, wingMembraneMat, 1.15, 1.2, 1.0, 0, 0, 0, 0.18, -0.25, 0, wingRightPivot);
    root.add(wingRightPivot);

    // 3. 懸垂尖爪雙臂雙足
    const makeTalon = (x: number, y: number, z: number) => {
      const p = new THREE.Group();
      p.position.set(x, y, z);
      addPart(this.armLowerGeo, skinMat, 1.1, 1.25, 1.1, 0, -0.22, 0.08, 0.35, 0, 0, p);
      addPart(this.clawGeo, this.clawMat, 1.1, 1.5, 1.1, 0, -0.46, 0.18, Math.PI * 0.55, 0, 0, p);
      root.add(p);
      return p;
    };
    const lLeg = makeTalon(-0.2, 1.02, -0.12);
    const rLeg = makeTalon(0.2, 1.02, -0.12);
    const lArm = makeTalon(-0.36, 1.56, 0.16);
    const rArm = makeTalon(0.36, 1.56, 0.16);

    return {
      root,
      flashMaterials: [skinMat, wingMembraneMat],
      animatedLimbs: [lLeg, rLeg, lArm, rArm],
      wingLeftPivot,
      wingRightPivot,
    };
  }

  private async checkPathAvailable(type: DinosaurType, url: string): Promise<boolean> {
    if (this.pathAvailability.has(type)) {
      return this.pathAvailability.get(type)!;
    }
    try {
      const res = await fetch(url, { method: 'HEAD' });
      const contentType = res.headers.get('content-type') || '';
      const valid = res.ok && !contentType.includes('text/html');
      this.pathAvailability.set(type, valid);
      return valid;
    } catch {
      this.pathAvailability.set(type, false);
      return false;
    }
  }

  public loadRealDinosaurMonster(
    type: DinosaurType,
    callback: (
      monsterGroup: THREE.Group,
      loadedData: {
        flashMaterials: THREE.MeshStandardMaterial[];
        animatedLimbs: THREE.Object3D[];
        tailPivot: THREE.Object3D | null;
        jawPivot: THREE.Object3D | null;
        mixer: THREE.AnimationMixer | null;
      },
    ) => void,
  ): THREE.Group {
    const monsterGroup = new THREE.Group();
    const isRex = type === 2;

    // 非同步緩衝安全機制：先生成半透明紅色占位體 (Opacity 0.4)
    const placeholderMat = new THREE.MeshStandardMaterial({
      color: 0xff2233,
      emissive: 0x550011,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.4,
      roughness: 0.5,
    });
    const placeholderMesh = new THREE.Mesh(this.placeholderGeo, placeholderMat);
    placeholderMesh.scale.setScalar(isRex ? 1.45 : 1.0);
    placeholderMesh.position.y = isRex ? 0.98 : 0.68;
    placeholderMesh.castShadow = true;
    placeholderMesh.receiveShadow = true;
    monsterGroup.add(placeholderMesh);

    const finalizeWithRealisticProcedural = () => {
      monsterGroup.remove(placeholderMesh);
      placeholderMat.dispose();
      const dino = this.createRealisticDinosaur(type);
      monsterGroup.add(dino.root);
      callback(monsterGroup, {
        flashMaterials: dino.flashMaterials,
        animatedLimbs: dino.animatedLimbs,
        tailPivot: dino.tailPivot,
        jawPivot: dino.jawPivot,
        mixer: null,
      });
    };

    const finalizeWithGltf = (asset: CachedGltfAsset) => {
      monsterGroup.remove(placeholderMesh);
      placeholderMat.dispose();
      const inst = this.instantiateCachedGltf(asset);
      monsterGroup.add(inst.root);
      callback(monsterGroup, {
        flashMaterials: inst.flashMaterials,
        animatedLimbs: [],
        tailPivot: null,
        jawPivot: null,
        mixer: inst.mixer,
      });
    };

    const cached = this.gltfCache.get(type);
    if (cached) {
      finalizeWithGltf(cached);
      return monsterGroup;
    }

    let pending = this.loadingPromises.get(type);
    if (!pending) {
      const modelUrl = DINOSAUR_MODEL_PATHS[type];
      pending = (async () => {
        const available = await this.checkPathAvailable(type, modelUrl);
        if (!available) return null;
        try {
          const gltf = await new Promise<GLTF>((resolve, reject) => {
            this.gltfLoader.load(modelUrl, resolve, undefined, reject);
          });
          const asset = this.normalizeGltfAsset(type, gltf);
          this.gltfCache.set(type, asset);
          return asset;
        } catch {
          this.pathAvailability.set(type, false);
          return null;
        }
      })();
      this.loadingPromises.set(type, pending);
    }

    pending.then((asset) => {
      if (!monsterGroup.parent) {
        placeholderMat.dispose();
        return;
      }
      if (asset) {
        finalizeWithGltf(asset);
      } else {
        finalizeWithRealisticProcedural();
      }
    });

    return monsterGroup;
  }

  public spawnEnemy(killsCount: number, difficultyLevel: number): void {
    this.spawnCount++;
    this.hasActiveWave = true;

    const gate = this.gates[Math.floor(Math.random() * this.gates.length)];
    // 六大類敵人自然輪替登場：
    // 1=噬金迅猛龍(恐龍), 2=荒古暴龍王(恐龍精英), 3=陰冥妖狐(妖怪), 4=幽毒魔蠍妖(妖怪), 5=深淵骨魔將(魔物精英), 6=修羅血翼魔(魔物)
    let monsterKind: MonsterKind;
    if (this.spawnCount % 10 === 0 && killsCount >= 5) {
      monsterKind = 5; // 魔物精英：深淵骨魔將
    } else if (this.spawnCount % 7 === 0 && killsCount >= 4) {
      monsterKind = 2; // 恐龍精英：荒古暴龍王
    } else {
      const pool: MonsterKind[] = [1, 3, 4, 6, 3, 4, 6, 1];
      monsterKind = pool[this.spawnCount % pool.length];
    }

    const isElite = monsterKind === 2 || monsterKind === 5;

    const container = new THREE.Group();
    const contactShadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    contactShadow.scale.setScalar(isElite ? 1.45 : monsterKind === 4 ? 1.25 : 1.0);
    contactShadow.position.y = 0.02;
    container.add(contactShadow);

    const diffHpScale = 1 + (difficultyLevel - 1) * 0.12;
    const diffSpeedScale = 1 + Math.min(0.6, (difficultyLevel - 1) * 0.04);
    const baseHpByKind: Record<MonsterKind, number> = {
      1: 30 + killsCount * 0.5,
      2: 88 + killsCount * 1.5,
      3: 26 + killsCount * 0.45, // 妖狐血薄高敏
      4: 40 + killsCount * 0.65, // 魔蠍甲厚耐打
      5: 98 + killsCount * 1.65, // 深淵骨魔將高血量精英
      6: 34 + killsCount * 0.55, // 修羅血翼魔中血飛行
    };
    const baseSpeedByKind: Record<MonsterKind, number> = {
      1: 2.85,
      2: 2.15,
      3: 3.45,
      4: 2.45,
      5: 2.25,
      6: 3.15,
    };
    const maxHp = Math.round(baseHpByKind[monsterKind] * diffHpScale);
    const speed = (baseSpeedByKind[monsterKind] + Math.min(1.4, killsCount * 0.02)) * diffSpeedScale;

    const entity: EnemyEntity = {
      id: this.nextEnemyId++,
      dinoType: monsterKind,
      mesh: container,
      flashMaterials: [],
      animatedLimbs: [],
      tailPivot: null,
      jawPivot: null,
      wingLeftPivot: null,
      wingRightPivot: null,
      mixer: null,
      animState: 'WALK',
      attackTimer: 0,
      hp: maxHp,
      maxHp,
      speed,
      damage: isElite ? 22 : monsterKind === 4 || monsterKind === 6 ? 15 : 12,
      scoreValue: (isElite ? 350 : 110) + (difficultyLevel - 1) * 20,
      isElite,
      hitFlash: 0,
      walkPhase: Math.random() * Math.PI * 2,
      knockbackVel: new THREE.Vector3(),
      knockbackYVel: 0,
      slowFactor: 1.0,
      suppressionTint: 0,
      freezeTimer: 0,
      box3: new THREE.Box3(),
      disposed: false,
    };

    let monsterGroup: THREE.Group;
    if (monsterKind === 1 || monsterKind === 2) {
      monsterGroup = this.loadRealDinosaurMonster(monsterKind, (_group, loaded) => {
        if (entity.disposed) {
          loaded.mixer?.stopAllAction();
          for (const m of loaded.flashMaterials) m.dispose();
          return;
        }
        entity.flashMaterials = loaded.flashMaterials;
        entity.animatedLimbs = loaded.animatedLimbs;
        entity.tailPivot = loaded.tailPivot;
        entity.jawPivot = loaded.jawPivot;
        entity.mixer = loaded.mixer;
        container.updateMatrixWorld(true);
        entity.box3.setFromObject(monsterGroup);
      });
    } else if (monsterKind === 3) {
      const built = this.createFoxYaoguai();
      monsterGroup = built.root;
      entity.flashMaterials = built.flashMaterials;
      entity.animatedLimbs = built.animatedLimbs;
      entity.tailPivot = built.tailPivot;
      entity.jawPivot = built.jawPivot;
    } else if (monsterKind === 4) {
      const built = this.createScorpionYaoguai();
      monsterGroup = built.root;
      entity.flashMaterials = built.flashMaterials;
      entity.animatedLimbs = built.animatedLimbs;
      entity.tailPivot = built.tailPivot;
    } else if (monsterKind === 5) {
      const built = this.createAbyssalDemonFiend();
      monsterGroup = built.root;
      entity.flashMaterials = built.flashMaterials;
      entity.animatedLimbs = built.animatedLimbs;
      entity.jawPivot = built.jawPivot;
    } else {
      const built = this.createWingedDemonFiend();
      monsterGroup = built.root;
      entity.flashMaterials = built.flashMaterials;
      entity.animatedLimbs = built.animatedLimbs;
      entity.wingLeftPivot = built.wingLeftPivot;
      entity.wingRightPivot = built.wingRightPivot;
    }

    container.add(monsterGroup);

    const jitter = (Math.random() - 0.5) * 1.4;
    container.position.copy(gate.pos);
    if (Math.abs(gate.pos.z) > Math.abs(gate.pos.x)) {
      container.position.x += jitter;
    } else {
      container.position.z += jitter;
    }
    container.lookAt(0, 0, 0);
    this.scene.add(container);

    container.updateMatrixWorld(true);
    entity.box3.setFromObject(monsterGroup);
    this.enemies.push(entity);
  }

  public damageEnemy(enemy: EnemyEntity, amount: number, isCrit: boolean): boolean {
    enemy.hp -= amount;
    enemy.hitFlash = 1.0;
    this.damageText.spawn(enemy.mesh.position, amount, isCrit);
    return enemy.hp <= 0;
  }

  public removeEnemy(index: number): void {
    const enemy = this.enemies[index];
    enemy.disposed = true;
    enemy.mixer?.stopAllAction();
    this.particles.emitDarkExplosion(enemy.mesh.position);
    this.scene.remove(enemy.mesh);
    for (const mat of enemy.flashMaterials) mat.dispose();
    this.enemies.splice(index, 1);
  }

  public update(
    dt: number,
    timeScale: number,
    killsCount: number,
    difficultyLevel: number,
    spawnSpeedMultiplier: number,
    playerPos: THREE.Vector3,
    onPlayerHit: (dmg: number, attackerPos: THREE.Vector3) => void,
  ): void {
    const effectiveDt = dt * timeScale;
    const baseInterval = Math.max(
      0.35,
      GameConfig.enemies.initialSpawnInterval - killsCount * GameConfig.enemies.spawnRampPerKill,
    );
    const interval = Math.max(
      GameConfig.enemies.minSpawnInterval,
      baseInterval / spawnSpeedMultiplier,
    );

    this.spawnTimer -= effectiveDt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = interval;
      this.spawnEnemy(killsCount, difficultyLevel);
    }

    const timeSlowed = timeScale < 0.99;
    const arenaLimit = GameConfig.arena.halfSize - 0.55;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];

      // 物理衝量震退位移 (平滑向外震退 2~3 格，帶騰空彈起落地)
      if (enemy.knockbackVel.lengthSq() > 0.002) {
        enemy.mesh.position.addScaledVector(enemy.knockbackVel, dt);
        enemy.mesh.position.x = THREE.MathUtils.clamp(
          enemy.mesh.position.x,
          -arenaLimit,
          arenaLimit,
        );
        enemy.mesh.position.z = THREE.MathUtils.clamp(
          enemy.mesh.position.z,
          -arenaLimit,
          arenaLimit,
        );
        const damp = Math.exp(-5.4 * dt);
        enemy.knockbackVel.multiplyScalar(damp);
        if (enemy.knockbackVel.lengthSq() < 0.004) {
          enemy.knockbackVel.set(0, 0, 0);
        }
      }

      if (enemy.mesh.position.y > 0 || enemy.knockbackYVel > 0) {
        enemy.mesh.position.y += enemy.knockbackYVel * dt;
        enemy.knockbackYVel -= 22.0 * dt;
        if (enemy.mesh.position.y <= 0) {
          enemy.mesh.position.y = 0;
          enemy.knockbackYVel = 0;
        }
      }

      _toCenter.subVectors(playerPos, enemy.mesh.position);
      _toCenter.y = 0;
      const dist = _toCenter.length();
      const isFrozen = enemy.freezeTimer > 0;
      if (isFrozen) {
        enemy.freezeTimer = Math.max(0, enemy.freezeTimer - dt);
      }
      const moveSpeed = isFrozen ? 0 : enemy.speed * enemy.slowFactor;

      if (!isFrozen) {
        if (enemy.animState === 'WALK') {
          if (dist <= GameConfig.enemies.attackRange && enemy.knockbackVel.lengthSq() < 0.5) {
            enemy.animState = 'ATTACK';
            enemy.attackTimer = 0;
          } else {
            _toCenter.divideScalar(Math.max(dist, 0.001));
            enemy.mesh.position.addScaledVector(_toCenter, moveSpeed * effectiveDt);
            enemy.mesh.lookAt(playerPos.x, 0, playerPos.z);
          }
        } else {
          if (dist > GameConfig.enemies.attackRange + 0.9) {
            enemy.animState = 'WALK';
            enemy.attackTimer = 0;
          } else {
            enemy.mesh.lookAt(playerPos.x, 0, playerPos.z);
            enemy.attackTimer += effectiveDt;
            const lunge = Math.sin(
              (enemy.attackTimer / GameConfig.enemies.attackDuration) * Math.PI,
            );
            if (enemy.knockbackYVel === 0) {
              enemy.mesh.position.y = lunge * 0.45;
            }
            if (enemy.jawPivot) {
              enemy.jawPivot.rotation.x = lunge * 0.62;
            }
            if (enemy.attackTimer >= GameConfig.enemies.attackDuration) {
              onPlayerHit(enemy.damage, enemy.mesh.position.clone());
              this.removeEnemy(i);
              continue;
            }
          }
        }

        if (enemy.mixer) {
          enemy.mixer.update(effectiveDt * enemy.slowFactor);
        } else if (enemy.animatedLimbs.length > 0) {
          enemy.walkPhase += effectiveDt * moveSpeed * 4.6;
          if (enemy.animatedLimbs[0]) {
            enemy.animatedLimbs[0].rotation.x = Math.sin(enemy.walkPhase) * 0.52;
          }
          if (enemy.animatedLimbs[1]) {
            enemy.animatedLimbs[1].rotation.x = -Math.sin(enemy.walkPhase) * 0.52;
          }
          if (enemy.animatedLimbs[2]) {
            enemy.animatedLimbs[2].rotation.x = -Math.sin(enemy.walkPhase) * 0.28;
          }
          if (enemy.animatedLimbs[3]) {
            enemy.animatedLimbs[3].rotation.x = Math.sin(enemy.walkPhase) * 0.28;
          }
          if (enemy.tailPivot) {
            if (enemy.dinoType === 4) {
              // 毒蠍高舉尾鉤前後脅迫擺動
              enemy.tailPivot.rotation.x = Math.sin(enemy.walkPhase * 0.9) * 0.16;
            } else {
              enemy.tailPivot.rotation.y = Math.sin(enemy.walkPhase * 0.85) * 0.28;
            }
          }
          if (enemy.wingLeftPivot && enemy.wingRightPivot) {
            const flap = Math.sin(enemy.walkPhase * 1.4) * 0.48;
            enemy.wingLeftPivot.rotation.y = flap;
            enemy.wingRightPivot.rotation.y = -flap;
            if (enemy.knockbackYVel === 0 && enemy.animState === 'WALK') {
              enemy.mesh.position.y = 0.18 + Math.sin(enemy.walkPhase * 1.4) * 0.14;
            }
          }
          if (enemy.jawPivot && enemy.animState === 'WALK') {
            enemy.jawPivot.rotation.x = Math.max(0, Math.sin(enemy.walkPhase * 0.5)) * 0.16;
          }
        }
      }

      if (enemy.hitFlash > 0) {
        enemy.hitFlash = Math.max(0, enemy.hitFlash - dt * 6.5);
        for (const mat of enemy.flashMaterials) {
          mat.emissive.setRGB(enemy.hitFlash, 0.04 * enemy.hitFlash, 0.04 * enemy.hitFlash);
          mat.emissiveIntensity = 1.6 * enemy.hitFlash;
        }
      } else if (isFrozen) {
        for (const mat of enemy.flashMaterials) {
          mat.emissive.setHex(0xd99b00);
          mat.emissiveIntensity = 0.78;
        }
      } else if (enemy.suppressionTint > 0) {
        const hue = ((enemy.id * 0.23 + performance.now() * 0.0008) % 1 + 1) % 1;
        for (const mat of enemy.flashMaterials) {
          mat.emissive.setHSL(hue, 0.92, 0.36);
          mat.emissiveIntensity = 0.85 * enemy.suppressionTint;
        }
        enemy.suppressionTint = Math.max(0, enemy.suppressionTint - dt * 2.4);
      } else if (timeSlowed) {
        for (const mat of enemy.flashMaterials) {
          mat.emissive.setHex(0x806210);
          mat.emissiveIntensity = 0.55;
        }
      } else {
        const baseEmissive = enemy.isElite ? 0x1a0805 : 0x09160e;
        const baseIntensity = enemy.isElite ? 0.22 : 0.16;
        for (const mat of enemy.flashMaterials) {
          mat.emissive.setHex(baseEmissive);
          mat.emissiveIntensity = baseIntensity;
        }
      }

      // 重置本幀減速狀態（下一幀若仍在逆轉五行陣內會再被覆寫為 0.4）
      enemy.slowFactor = 1.0;

      enemy.mesh.updateMatrixWorld(true);
      enemy.box3.setFromObject(enemy.mesh);
    }
  }

  public clear(): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      enemy.disposed = true;
      enemy.mixer?.stopAllAction();
      this.scene.remove(enemy.mesh);
      for (const mat of enemy.flashMaterials) mat.dispose();
    }
    this.enemies.length = 0;
    this.spawnTimer = 0.6;
    this.spawnCount = 0;
    this.hasActiveWave = false;
  }

  public dispose(): void {
    this.clear();
    this.placeholderGeo.dispose();
    this.torsoGeo.dispose();
    this.bellyGeo.dispose();
    this.neckGeo.dispose();
    this.skullGeo.dispose();
    this.snoutGeo.dispose();
    this.jawGeo.dispose();
    this.browGeo.dispose();
    this.eyeGeo.dispose();
    this.pupilGeo.dispose();
    this.thighGeo.dispose();
    this.shinGeo.dispose();
    this.footGeo.dispose();
    this.armUpperGeo.dispose();
    this.armLowerGeo.dispose();
    this.tailGeo.dispose();
    this.osteodermGeo.dispose();
    this.toothGeo.dispose();
    this.clawGeo.dispose();
    this.foxEarGeo.dispose();
    this.foxTailGeo.dispose();
    this.scorpionTailGeo.dispose();
    this.demonHornGeo.dispose();
    this.demonWingGeo.dispose();
    this.demonTorsoGeo.dispose();
    this.raptorSkinTex.dispose();
    this.rexSkinTex.dispose();
    this.reptileBumpTex.dispose();
    this.foxFurTex.dispose();
    this.scorpionChitinTex.dispose();
    this.demonFleshTex.dispose();
    this.wingDemonTex.dispose();
    this.eyeMatNormal.dispose();
    this.eyeMatElite.dispose();
    this.eyeMatJade.dispose();
    this.eyeMatViolet.dispose();
    this.pupilMat.dispose();
    this.toothMat.dispose();
    this.clawMat.dispose();
    this.hornMat.dispose();
    this.stingerMat.dispose();
    this.shadowGeo.dispose();
    this.shadowMat.dispose();
    this.shadowTex.dispose();
  }
}
