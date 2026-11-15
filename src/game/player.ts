import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GameConfig } from './config';
import { ProceduralTextures } from './textures';

export type PlayerAppearanceMode = 'voxel' | 'sculpted' | 'custom_glb';

interface CharacterModelUserData {
  type: PlayerAppearanceMode;
  rightArmPivot?: THREE.Group;
  leftArmPivot?: THREE.Group;
  flashMaterials: THREE.MeshStandardMaterial[];
  mixer: THREE.AnimationMixer | null;
  disposeResources: () => void;
}

/**
 * 方案 1：【純代碼精緻像素積木風（不外接模型）】
 * 呈現《凡人修仙傳》韓立特徵：
 * - 膚色臉部、黑褐色長髮、頭頂「黃色束髮帶」
 * - 玄青色與深綠色交錯修仙長袍與寬袖
 * - 右腰側懸掛「翠綠色掌天瓶」
 */
export function createPlayer(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'HanLi_Voxel';

  const matSkin = new THREE.MeshStandardMaterial({ color: 0xf0c29c, roughness: 0.68 });
  const matHair = new THREE.MeshStandardMaterial({ color: 0x241812, roughness: 0.85 });
  const matBand = new THREE.MeshStandardMaterial({
    color: 0xf5c518,
    emissive: 0x4a3800,
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.2,
  });
  const matEye = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 });
  const matRobeDark = new THREE.MeshStandardMaterial({
    color: 0x112d30,
    emissive: 0x06201a,
    emissiveIntensity: 0.25,
    roughness: 0.72,
    metalness: 0.1,
  });
  const matRobeGreen = new THREE.MeshStandardMaterial({
    color: 0x1c5942,
    emissive: 0x0a3822,
    emissiveIntensity: 0.3,
    roughness: 0.68,
    metalness: 0.1,
  });
  const matTrimCyan = new THREE.MeshStandardMaterial({
    color: 0x2e8577,
    emissive: 0x0e3b35,
    emissiveIntensity: 0.25,
    roughness: 0.45,
    metalness: 0.2,
  });
  const matBoots = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.85 });
  const matBottle = new THREE.MeshStandardMaterial({
    color: 0x10e068,
    emissive: 0x086b32,
    emissiveIntensity: 0.75,
    roughness: 0.18,
    metalness: 0.3,
  });

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [
    matSkin,
    matHair,
    matBand,
    matEye,
    matRobeDark,
    matRobeGreen,
    matTrimCyan,
    matBoots,
    matBottle,
  ];
  const flashMaterials = [matRobeDark, matRobeGreen, matTrimCyan];

  const addBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    parent: THREE.Object3D = group,
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    ownedGeometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // 1. 靴子與玄青／深綠交錯長袍下擺 (y: 0.0 ~ 0.80)
  addBox(0.24, 0.24, 0.28, matBoots, -0.15, 0.12, 0.02);
  addBox(0.24, 0.24, 0.28, matBoots, 0.15, 0.12, 0.02);
  addBox(0.68, 0.56, 0.42, matRobeDark, 0, 0.52, 0);
  addBox(0.32, 0.58, 0.44, matRobeGreen, 0.08, 0.53, 0.01);
  addBox(0.1, 0.56, 0.45, matTrimCyan, -0.09, 0.52, 0.015);
  addBox(0.72, 0.12, 0.44, matTrimCyan, 0, 0.26, 0);

  // 2. 軀幹與修仙道袍上衣 (y: 0.80 ~ 1.48)
  addBox(0.64, 0.68, 0.36, matRobeGreen, 0, 1.14, 0);
  addBox(0.34, 0.68, 0.38, matRobeDark, -0.16, 1.14, 0.01);
  addBox(0.12, 0.58, 0.39, matTrimCyan, 0.02, 1.18, 0.015, 0, 0, -0.16);
  addBox(0.68, 0.13, 0.4, matTrimCyan, 0, 0.84, 0);
  addBox(0.14, 0.1, 0.42, matBand, 0, 0.84, 0.01);

  // 3. 雙臂寬袖與雙手
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.42, 1.4, 0);
  addBox(0.22, 0.56, 0.28, matRobeDark, 0, -0.28, 0, 0, 0, 0.06, leftArmPivot);
  addBox(0.14, 0.14, 0.14, matSkin, -0.02, -0.6, 0.02, 0, 0, 0, leftArmPivot);
  group.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.42, 1.4, 0);
  addBox(0.22, 0.56, 0.28, matRobeGreen, 0, -0.28, 0, 0, 0, -0.06, rightArmPivot);
  addBox(0.14, 0.14, 0.14, matSkin, 0.02, -0.6, 0.02, 0, 0, 0, rightArmPivot);
  group.add(rightArmPivot);

  // 4. 右腰前側「翠綠色掌天瓶」
  addBox(0.14, 0.24, 0.14, matBottle, 0.37, 0.75, 0.13);
  addBox(0.07, 0.08, 0.07, matBottle, 0.37, 0.9, 0.13);
  addBox(0.05, 0.09, 0.05, matBand, 0.37, 0.86, 0.13);

  // 5. 頭部、膚色臉部、黑褐色長髮與「黃色束髮帶」
  addBox(0.18, 0.12, 0.18, matSkin, 0, 1.52, 0);
  addBox(0.46, 0.44, 0.44, matSkin, 0, 1.78, 0);
  addBox(0.06, 0.06, 0.03, matEye, -0.11, 1.79, 0.22);
  addBox(0.06, 0.06, 0.03, matEye, 0.11, 1.79, 0.22);
  addBox(0.11, 0.03, 0.03, matHair, -0.11, 1.85, 0.22, 0, 0, 0.08);
  addBox(0.11, 0.03, 0.03, matHair, 0.11, 1.85, 0.22, 0, 0, -0.08);

  addBox(0.5, 0.14, 0.48, matHair, 0, 1.98, -0.01);
  addBox(0.5, 0.48, 0.12, matHair, 0, 1.76, -0.21);
  addBox(0.44, 0.56, 0.1, matHair, 0, 1.32, -0.23, 0.08, 0, 0);
  addBox(0.09, 0.26, 0.1, matHair, -0.23, 1.76, 0.16);
  addBox(0.09, 0.26, 0.1, matHair, 0.23, 1.76, 0.16);

  addBox(0.17, 0.19, 0.17, matHair, 0, 2.11, -0.04);
  addBox(0.2, 0.06, 0.2, matBand, 0, 2.05, -0.04);
  addBox(0.05, 0.2, 0.03, matBand, -0.06, 1.96, -0.17, 0.25, 0, 0.22);

  const userData: CharacterModelUserData = {
    type: 'voxel',
    rightArmPivot,
    leftArmPivot,
    flashMaterials,
    mixer: null,
    disposeResources: () => {
      ownedGeometries.forEach((g) => g.dispose());
      ownedMaterials.forEach((m) => m.dispose());
    },
  };
  group.userData = userData;

  return group;
}

/**
 * 方案 2 內建擬真劍仙型態：【LatheGeometry / TubeGeometry 程序化道袍韓立】
 * 免外部檔案即可流暢渲染，同時保留自訂 .glb 上傳取代能力
 */
export function createSculptedHanLi(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'HanLi_Sculpted';

  const matSkin = new THREE.MeshStandardMaterial({ color: 0xefc099, roughness: 0.65 });
  const matHair = new THREE.MeshStandardMaterial({ color: 0x1e140e, roughness: 0.85 });
  const matBand = new THREE.MeshStandardMaterial({
    color: 0xffd12e,
    emissive: 0x4a3500,
    emissiveIntensity: 0.3,
    roughness: 0.28,
    metalness: 0.65,
  });
  const matRobeOuter = new THREE.MeshStandardMaterial({
    color: 0x102f33,
    emissive: 0x051c17,
    emissiveIntensity: 0.25,
    roughness: 0.72,
    metalness: 0.12,
  });
  const matRobeInner = new THREE.MeshStandardMaterial({
    color: 0x1e6046,
    emissive: 0x093521,
    emissiveIntensity: 0.3,
    roughness: 0.58,
    metalness: 0.15,
  });
  const matSash = new THREE.MeshStandardMaterial({
    color: 0x359688,
    emissive: 0x10453f,
    emissiveIntensity: 0.28,
    roughness: 0.35,
    metalness: 0.35,
  });
  const matBottle = new THREE.MeshStandardMaterial({
    color: 0x14ea6e,
    emissive: 0x0a7a38,
    emissiveIntensity: 0.85,
    roughness: 0.15,
    metalness: 0.35,
  });

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [
    matSkin,
    matHair,
    matBand,
    matRobeOuter,
    matRobeInner,
    matSash,
    matBottle,
  ];
  const flashMaterials = [matRobeOuter, matRobeInner, matSash];

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };

  // 流線型修仙長袍下擺 (LatheGeometry)
  const skirtPoints = [
    new THREE.Vector2(0.46, 0.02),
    new THREE.Vector2(0.42, 0.35),
    new THREE.Vector2(0.32, 0.72),
    new THREE.Vector2(0.28, 0.92),
    new THREE.Vector2(0.34, 1.38),
    new THREE.Vector2(0.16, 1.52),
  ];
  const robeGeo = track(new THREE.LatheGeometry(skirtPoints, 16));
  const robeMesh = new THREE.Mesh(robeGeo, matRobeOuter);
  robeMesh.castShadow = true;
  robeMesh.receiveShadow = true;
  group.add(robeMesh);

  // 內襯深綠交領道袍
  const chestGeo = track(new THREE.CylinderGeometry(0.29, 0.3, 0.58, 12));
  const chestMesh = new THREE.Mesh(chestGeo, matRobeInner);
  chestMesh.position.set(0, 1.18, 0.05);
  chestMesh.castShadow = true;
  group.add(chestMesh);

  // 腰封與金扣
  const sashGeo = track(new THREE.CylinderGeometry(0.31, 0.32, 0.14, 16));
  const sashMesh = new THREE.Mesh(sashGeo, matSash);
  sashMesh.position.set(0, 0.9, 0);
  group.add(sashMesh);

  const buckleGeo = track(new THREE.OctahedronGeometry(0.08, 0));
  const buckleMesh = new THREE.Mesh(buckleGeo, matBand);
  buckleMesh.position.set(0, 0.9, 0.31);
  buckleMesh.scale.set(1.1, 1.1, 0.45);
  group.add(buckleMesh);

  // 翠綠掌天瓶（LatheGeometry 葫蘆/小綠瓶輪廓）
  const bottlePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.06, 0.01),
    new THREE.Vector2(0.08, 0.09),
    new THREE.Vector2(0.04, 0.18),
    new THREE.Vector2(0.025, 0.24),
    new THREE.Vector2(0.04, 0.27),
  ];
  const bottleGeo = track(new THREE.LatheGeometry(bottlePts, 12));
  const bottleMesh = new THREE.Mesh(bottleGeo, matBottle);
  bottleMesh.position.set(0.35, 0.68, 0.14);
  bottleMesh.castShadow = true;
  group.add(bottleMesh);

  // 雙臂寬袖（設 Pivot 以便施法劍訣）
  const sleeveGeo = track(new THREE.CylinderGeometry(0.11, 0.18, 0.56, 10));
  const handGeo = track(new THREE.SphereGeometry(0.085, 10, 10));

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.37, 1.38, 0);
  const lSleeve = new THREE.Mesh(sleeveGeo, matRobeOuter);
  lSleeve.position.set(0, -0.26, 0);
  lSleeve.rotation.z = 0.12;
  lSleeve.castShadow = true;
  const lHand = new THREE.Mesh(handGeo, matSkin);
  lHand.position.set(-0.04, -0.56, 0.04);
  leftArmPivot.add(lSleeve, lHand);
  group.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.37, 1.38, 0);
  const rSleeve = new THREE.Mesh(sleeveGeo, matRobeInner);
  rSleeve.position.set(0, -0.26, 0);
  rSleeve.rotation.z = -0.12;
  rSleeve.castShadow = true;
  const rHand = new THREE.Mesh(handGeo, matSkin);
  rHand.position.set(0.04, -0.56, 0.04);
  rightArmPivot.add(rSleeve, rHand);
  group.add(rightArmPivot);

  // 頭顱、髮髻、黃色束髮冠帶、飄逸背髮
  const headGeo = track(new THREE.SphereGeometry(0.22, 16, 14));
  const headMesh = new THREE.Mesh(headGeo, matSkin);
  headMesh.position.set(0, 1.76, 0.02);
  headMesh.scale.set(0.95, 1.08, 0.98);
  headMesh.castShadow = true;
  group.add(headMesh);

  const hairCapGeo = track(new THREE.SphereGeometry(0.235, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58));
  const hairCap = new THREE.Mesh(hairCapGeo, matHair);
  hairCap.position.set(0, 1.79, 0);
  hairCap.rotation.x = -0.22;
  group.add(hairCap);

  const bunGeo = track(new THREE.CylinderGeometry(0.075, 0.09, 0.18, 12));
  const bunMesh = new THREE.Mesh(bunGeo, matHair);
  bunMesh.position.set(0, 2.06, -0.04);
  group.add(bunMesh);

  const crownBandGeo = track(new THREE.TorusGeometry(0.095, 0.026, 8, 16));
  crownBandGeo.rotateX(Math.PI / 2);
  const crownBand = new THREE.Mesh(crownBandGeo, matBand);
  crownBand.position.set(0, 2.02, -0.04);
  group.add(crownBand);

  const hairTailGeo = track(new THREE.ConeGeometry(0.18, 0.72, 8));
  hairTailGeo.rotateX(Math.PI);
  const hairTail = new THREE.Mesh(hairTailGeo, matHair);
  hairTail.position.set(0, 1.5, -0.2);
  hairTail.rotation.x = 0.16;
  hairTail.scale.set(1.1, 1.0, 0.45);
  group.add(hairTail);

  // 黃色飄帶尾（TubeGeometry 弧線）
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, 2.01, -0.12),
    new THREE.Vector3(-0.14, 1.84, -0.25),
    new THREE.Vector3(-0.22, 1.62, -0.32),
  ]);
  const ribbonGeo = track(new THREE.TubeGeometry(ribbonCurve, 10, 0.022, 6, false));
  const ribbonMesh = new THREE.Mesh(ribbonGeo, matBand);
  group.add(ribbonMesh);

  const userData: CharacterModelUserData = {
    type: 'sculpted',
    rightArmPivot,
    leftArmPivot,
    flashMaterials,
    mixer: null,
    disposeResources: () => {
      ownedGeometries.forEach((g) => g.dispose());
      ownedMaterials.forEach((m) => m.dispose());
    },
  };
  group.userData = userData;
  return group;
}

/**
 * 方案 2 進階：從使用者本機選取的 .glb ArrayBuffer 即時載入並標準化韓立模型 (零 404)
 */
export function createPlayerFromGLBBuffer(buffer: ArrayBuffer): Promise<THREE.Group> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.parse(
      buffer,
      '',
      (gltf) => {
        const playerGroup = new THREE.Group();
        playerGroup.name = 'HanLi_CustomGLB';
        const model = gltf.scene;

        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        const targetHeight = 2.15;
        const scale = targetHeight / Math.max(size.y, 0.001);
        model.scale.setScalar(scale);

        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        if (!scaledBox.isEmpty()) {
          model.position.y -= scaledBox.min.y;
        }

        const loadedFlashMats: THREE.MeshStandardMaterial[] = [];
        const geometriesToDispose: THREE.BufferGeometry[] = [];
        const materialsToDispose: THREE.Material[] = [];

        model.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            if (mesh.geometry) geometriesToDispose.push(mesh.geometry);
            if (mesh.material) {
              if (Array.isArray(mesh.material)) {
                mesh.material.forEach((m) => {
                  materialsToDispose.push(m);
                  if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
                    loadedFlashMats.push(m as THREE.MeshStandardMaterial);
                  }
                });
              } else {
                materialsToDispose.push(mesh.material);
                if ((mesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
                  loadedFlashMats.push(mesh.material as THREE.MeshStandardMaterial);
                }
              }
            }
          }
        });

        playerGroup.add(model);

        let mixer: THREE.AnimationMixer | null = null;
        if (gltf.animations && gltf.animations.length > 0) {
          mixer = new THREE.AnimationMixer(model);
          mixer.clipAction(gltf.animations[0]).play();
        }

        const userData: CharacterModelUserData = {
          type: 'custom_glb',
          flashMaterials: loadedFlashMats,
          mixer,
          disposeResources: () => {
            mixer?.stopAllAction();
            geometriesToDispose.forEach((g) => g.dispose());
            materialsToDispose.forEach((m) => m.dispose());
          },
        };
        playerGroup.userData = userData;
        resolve(playerGroup);
      },
      reject,
    );
  });
}

interface GhostTrailItem {
  group: THREE.Group;
  mat: THREE.MeshBasicMaterial;
  age: number;
  lifetime: number;
  active: boolean;
}

export class HanLiPlayer {
  private scene: THREE.Scene;
  public hp: number = GameConfig.player.maxHp;
  public maxHp: number = GameConfig.player.maxHp;
  private hitFlash = 0;
  private castPulse = 0;
  public styleMode: PlayerAppearanceMode = 'voxel';

  public group: THREE.Group;
  public box3 = new THREE.Box3();
  private moveTrailTimer = 0;
  private dashVel = new THREE.Vector3();
  private scheduledGhostTimers: number[] = [];
  private ghostPool: GhostTrailItem[] = [];
  private ghostGeos: THREE.BufferGeometry[] = [];

  private auraMat: THREE.MeshBasicMaterial;
  private auraMesh: THREE.Mesh;
  private timeWheelGroup: THREE.Group;
  private timeWheelMat: THREE.MeshBasicMaterial;
  private timeWheelAlpha = 0;
  private characterModel: THREE.Group | null = null;

  private baseGeometries: THREE.BufferGeometry[];
  private baseMaterials: THREE.Material[];
  private baseTextures: THREE.Texture[];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.position.set(0, 0, 0);

    const shadowTex = ProceduralTextures.createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(2.2, 2.2);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.position.y = 0.02;

    const auraGeo = new THREE.RingGeometry(0.84, 0.98, 32);
    auraGeo.rotateX(-Math.PI / 2);
    this.auraMat = new THREE.MeshBasicMaterial({
      color: 0x58fcec,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.auraMesh = new THREE.Mesh(auraGeo, this.auraMat);
    this.auraMesh.position.y = 0.04;

    this.timeWheelGroup = new THREE.Group();
    this.timeWheelGroup.position.y = 0.06;
    this.timeWheelMat = new THREE.MeshBasicMaterial({
      color: 0xffd84d,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const outerWheelGeo = new THREE.RingGeometry(1.75, 1.92, 48);
    outerWheelGeo.rotateX(-Math.PI / 2);
    const innerWheelGeo = new THREE.RingGeometry(1.25, 1.33, 24);
    innerWheelGeo.rotateX(-Math.PI / 2);
    const spokeGeo = new THREE.PlaneGeometry(0.06, 3.6);
    spokeGeo.rotateX(-Math.PI / 2);

    const outerWheel = new THREE.Mesh(outerWheelGeo, this.timeWheelMat);
    const innerWheel = new THREE.Mesh(innerWheelGeo, this.timeWheelMat);
    const spokeA = new THREE.Mesh(spokeGeo, this.timeWheelMat);
    const spokeB = new THREE.Mesh(spokeGeo, this.timeWheelMat);
    spokeB.rotation.y = Math.PI / 2;
    const spokeC = new THREE.Mesh(spokeGeo, this.timeWheelMat);
    spokeC.rotation.y = Math.PI / 4;
    const spokeD = new THREE.Mesh(spokeGeo, this.timeWheelMat);
    spokeD.rotation.y = -Math.PI / 4;
    this.timeWheelGroup.add(outerWheel, innerWheel, spokeA, spokeB, spokeC, spokeD);
    this.timeWheelGroup.visible = false;

    this.group.add(contactShadow, this.auraMesh, this.timeWheelGroup);
    this.setAppearance('voxel');
    this.scene.add(this.group);

    this.baseGeometries = [shadowGeo, auraGeo, outerWheelGeo, innerWheelGeo, spokeGeo];
    this.baseMaterials = [shadowMat, this.auraMat, this.timeWheelMat];
    this.baseTextures = [shadowTex];

    this.initGhostPool();
  }

  private initGhostPool(): void {
    const skirtGeo = new THREE.BoxGeometry(0.68, 0.56, 0.42);
    const torsoGeo = new THREE.BoxGeometry(0.64, 0.68, 0.36);
    const sleeveGeo = new THREE.BoxGeometry(0.22, 0.56, 0.28);
    const headGeo = new THREE.BoxGeometry(0.46, 0.44, 0.44);
    const bunGeo = new THREE.BoxGeometry(0.18, 0.2, 0.18);
    this.ghostGeos.push(skirtGeo, torsoGeo, sleeveGeo, headGeo, bunGeo);

    // 池化 8 個「羅煙步」青色水墨幾何殘影（每次觸發於軌跡後方留下 3 個持續 0.3 秒的殘影）
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x3ef7df,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const g = new THREE.Group();
      const skirt = new THREE.Mesh(skirtGeo, mat);
      skirt.position.set(0, 0.52, 0);
      const torso = new THREE.Mesh(torsoGeo, mat);
      torso.position.set(0, 1.14, 0);
      const lSleeve = new THREE.Mesh(sleeveGeo, mat);
      lSleeve.position.set(-0.42, 1.12, 0);
      lSleeve.rotation.z = 0.08;
      const rSleeve = new THREE.Mesh(sleeveGeo, mat);
      rSleeve.position.set(0.42, 1.12, 0);
      rSleeve.rotation.z = -0.08;
      const head = new THREE.Mesh(headGeo, mat);
      head.position.set(0, 1.78, 0);
      const bun = new THREE.Mesh(bunGeo, mat);
      bun.position.set(0, 2.11, -0.04);
      g.add(skirt, torso, lSleeve, rSleeve, head, bun);
      g.visible = false;
      this.scene.add(g);
      this.ghostPool.push({
        group: g,
        mat,
        age: 0,
        lifetime: 0.3,
        active: false,
      });
    }
  }

  public spawnCyanInkGhost(offsetBack?: THREE.Vector3): void {
    const slot = this.ghostPool.find((item) => !item.active) ?? this.ghostPool[0];
    slot.active = true;
    slot.age = 0;
    slot.lifetime = 0.3;
    slot.mat.opacity = 0.52;
    slot.group.position.copy(this.group.position);
    if (offsetBack) {
      slot.group.position.add(offsetBack);
    }
    slot.group.rotation.y = this.group.rotation.y;
    slot.group.scale.setScalar(1.0);
    slot.group.visible = true;
  }

  /**
   * 羅煙步：移動或遭近戰攻擊時自動施展，身法飄逸滑開並於軌跡後方留下 3 個持續 0.3 秒的青色水墨殘影
   */
  public triggerLuoYanStep(awayFromPos?: THREE.Vector3): void {
    const dir = new THREE.Vector3();
    if (awayFromPos) {
      dir.subVectors(this.group.position, awayFromPos);
      dir.y = 0;
    }
    if (dir.lengthSq() < 0.01) {
      dir.set(-Math.sin(this.group.rotation.y), 0, -Math.cos(this.group.rotation.y));
    } else {
      dir.normalize();
    }

    this.dashVel.copy(dir).multiplyScalar(10.5);
    this.spawnCyanInkGhost();
    this.scheduledGhostTimers.push(0.08, 0.16);
  }

  public moveInput(dirX: number, dirZ: number, dt: number, speedMultiplier = 1.0): boolean {
    if (Math.abs(dirX) < 0.01 && Math.abs(dirZ) < 0.01) return false;
    const len = Math.hypot(dirX, dirZ);
    const nx = dirX / len;
    const nz = dirZ / len;
    const moveSpeed = 6.2 * speedMultiplier;
    const limit = GameConfig.arena.halfSize - 1.2;

    this.group.position.x = THREE.MathUtils.clamp(
      this.group.position.x + nx * moveSpeed * dt,
      -limit,
      limit,
    );
    this.group.position.z = THREE.MathUtils.clamp(
      this.group.position.z + nz * moveSpeed * dt,
      -limit,
      limit,
    );
    this.group.rotation.y = Math.atan2(nx, nz);

    this.moveTrailTimer += dt;
    if (this.moveTrailTimer >= 0.095) {
      this.moveTrailTimer = 0;
      this.spawnCyanInkGhost();
    }
    return true;
  }

  public setAuraColor(hex: number): void {
    this.auraMat.color.setHex(hex);
  }

  public setAppearance(mode: 'voxel' | 'sculpted'): void {
    this.styleMode = mode;
    this.replaceCharacterModel(mode === 'sculpted' ? createSculptedHanLi() : createPlayer());
  }

  public async setCustomGLBBuffer(buffer: ArrayBuffer): Promise<void> {
    const model = await createPlayerFromGLBBuffer(buffer);
    this.styleMode = 'custom_glb';
    this.replaceCharacterModel(model);
  }

  private replaceCharacterModel(nextModel: THREE.Group): void {
    if (this.characterModel) {
      this.group.remove(this.characterModel);
      (this.characterModel.userData as CharacterModelUserData | undefined)?.disposeResources?.();
      this.characterModel = null;
    }
    this.characterModel = nextModel;
    this.group.add(this.characterModel);
  }

  public faceTarget(targetPoint: THREE.Vector3): void {
    const dx = targetPoint.x - this.group.position.x;
    const dz = targetPoint.z - this.group.position.z;
    if (dx * dx + dz * dz > 0.01) {
      this.group.rotation.y = Math.atan2(dx, dz);
    }
    this.triggerCast();
  }

  public triggerCast(): void {
    this.castPulse = 1.0;
  }

  public takeDamage(amount: number): void {
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlash = 1.0;
  }

  public update(dt: number, elapsed: number, timeScale: number): void {
    this.auraMesh.rotation.z = elapsed * 1.4;

    const timeLawActive = timeScale < 0.99;
    this.timeWheelAlpha = THREE.MathUtils.damp(
      this.timeWheelAlpha,
      timeLawActive ? 0.78 : 0,
      7.5,
      dt,
    );
    if (this.timeWheelAlpha > 0.01) {
      this.timeWheelGroup.visible = true;
      this.timeWheelMat.opacity = this.timeWheelAlpha;
      this.timeWheelGroup.rotation.y = -elapsed * 1.1;
      this.timeWheelGroup.scale.setScalar(0.85 + 0.15 * this.timeWheelAlpha);
    } else {
      this.timeWheelGroup.visible = false;
    }

    if (this.characterModel) {
      const ud = this.characterModel.userData as CharacterModelUserData | undefined;
      if (ud?.mixer) {
        ud.mixer.update(dt);
      } else {
        this.characterModel.position.y = Math.sin(elapsed * 3.0) * 0.04;
        if (ud?.rightArmPivot) {
          ud.rightArmPivot.rotation.x = -this.castPulse * 1.05;
        }
        if (ud?.leftArmPivot) {
          ud.leftArmPivot.rotation.x = Math.sin(elapsed * 2.2) * 0.06;
        }
      }

      this.characterModel.updateMatrixWorld(true);
      this.box3.setFromObject(this.characterModel);

      const flashMats = ud?.flashMaterials || [];
      if (this.hitFlash > 0) {
        this.hitFlash = Math.max(0, this.hitFlash - dt * 5);
        for (const mat of flashMats) {
          mat.emissive.setRGB(0.9 * this.hitFlash, 0.1 * (1 - this.hitFlash), 0.1);
          mat.emissiveIntensity = 0.4 + this.hitFlash * 1.4;
        }
      } else {
        const emissiveHex = timeLawActive ? 0x3b2f08 : 0x0a3822;
        const emissivePower = 0.28 + this.castPulse * 0.65;
        for (const mat of flashMats) {
          mat.emissive.setHex(emissiveHex);
          mat.emissiveIntensity = emissivePower;
        }
      }
    }

    if (this.castPulse > 0) {
      this.castPulse = Math.max(0, this.castPulse - dt * 2.8);
    }

    // 羅煙步滑步與排程 3 連青色水墨殘影
    if (this.dashVel.lengthSq() > 0.04) {
      const limit = GameConfig.arena.halfSize - 1.2;
      this.group.position.x = THREE.MathUtils.clamp(
        this.group.position.x + this.dashVel.x * dt,
        -limit,
        limit,
      );
      this.group.position.z = THREE.MathUtils.clamp(
        this.group.position.z + this.dashVel.z * dt,
        -limit,
        limit,
      );
      this.dashVel.multiplyScalar(Math.exp(-7.5 * dt));
    }

    for (let i = this.scheduledGhostTimers.length - 1; i >= 0; i--) {
      this.scheduledGhostTimers[i] -= dt;
      if (this.scheduledGhostTimers[i] <= 0) {
        this.scheduledGhostTimers.splice(i, 1);
        this.spawnCyanInkGhost();
      }
    }

    for (const ghost of this.ghostPool) {
      if (!ghost.active) continue;
      ghost.age += dt;
      if (ghost.age >= ghost.lifetime) {
        ghost.active = false;
        ghost.group.visible = false;
        continue;
      }
      const p = ghost.age / ghost.lifetime;
      ghost.mat.opacity = 0.52 * (1.0 - p);
      ghost.group.scale.setScalar(1.0 + p * 0.08);
    }
  }

  public reset(): void {
    this.hp = this.maxHp;
    this.hitFlash = 0;
    this.castPulse = 0;
    this.group.position.set(0, 0, 0);
    this.group.rotation.y = 0;
    this.dashVel.set(0, 0, 0);
    this.scheduledGhostTimers.length = 0;
    for (const ghost of this.ghostPool) {
      ghost.active = false;
      ghost.group.visible = false;
    }
  }

  public dispose(): void {
    this.scene.remove(this.group);
    (this.characterModel?.userData as CharacterModelUserData | undefined)?.disposeResources?.();
    this.baseGeometries.forEach((g) => g.dispose());
    this.baseMaterials.forEach((m) => m.dispose());
    this.baseTextures.forEach((t) => t.dispose());
    for (const ghost of this.ghostPool) {
      this.scene.remove(ghost.group);
      ghost.mat.dispose();
    }
    this.ghostGeos.forEach((g) => g.dispose());
  }
}
