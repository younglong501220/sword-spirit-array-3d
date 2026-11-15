import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameConfig } from './config';
import type { GateDef } from './enemies';
import { ProceduralTextures } from './textures';

export function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class SceneManager {
  private container: HTMLElement;
  public isSoftwareGl: boolean;
  public pixelRatio: number;
  private contextLost = false;

  private disposableGeometries: THREE.BufferGeometry[] = [];
  private disposableMaterials: THREE.Material[] = [];
  private disposableTextures: THREE.Texture[] = [];

  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public renderer: THREE.WebGLRenderer;
  public controls: OrbitControls;
  private envRT: THREE.WebGLRenderTarget;

  private centerLight: THREE.PointLight;
  private flashLight: THREE.PointLight;
  public raycastGround: THREE.Mesh;
  public gates: GateDef[];
  public reticle: THREE.Group;
  private reticleOuterMat: THREE.MeshBasicMaterial;
  private reticleInnerMat: THREE.MeshBasicMaterial;

  private shakeTimeLeft = 0;
  private shakeDuration = 0.001;
  private shakeIntensity = 0;
  private activeShakeOffset = new THREE.Vector3();

  private onResizeBound: () => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;

  constructor(container: HTMLElement) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.pixelRatio = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06090e);
    this.scene.fog = new THREE.FogExp2(0x06090e, 0.015);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(height, 1);

    this.camera = new THREE.PerspectiveCamera(44, aspect, 0.5, 160);
    const distScale = aspect < 1.35 ? 1.35 / Math.max(aspect, 0.7) : 1.0;
    const initialHeight = 20.5 * distScale;
    this.camera.position.set(0, initialHeight, initialHeight);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // 軌道鏡頭控制器：右鍵拖曳或 Shift+左鍵 360°旋轉，滾輪縮放，左鍵保留給發射飛劍
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 30;
    this.controls.maxPolarAngle = Math.PI / 2.1;
    this.controls.enablePan = false;
    this.controls.mouseButtons = {
      LEFT: null as unknown as THREE.MOUSE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    this.controls.target.set(0, 0, 0);
    this.controls.update();

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmremGenerator.dispose();

    const lights = this.setupLights();
    this.centerLight = lights.centerLight;
    this.flashLight = lights.flashLight;

    const arena = this.buildBattlefield();
    this.raycastGround = arena.raycastGround;
    this.gates = arena.gates;
    const reticleObj = this.buildReticle();
    this.reticle = reticleObj.group;
    this.reticleOuterMat = reticleObj.outerMat;
    this.reticleInnerMat = reticleObj.innerMat;

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.onResizeBound = () => this.onResize();
    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
    };
    this.onContextRestoredBound = () => {
      this.contextLost = false;
    };
    window.addEventListener('resize', this.onResizeBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound);
  }

  public setShiftOrbit(enabled: boolean): void {
    this.controls.mouseButtons.LEFT = enabled
      ? THREE.MOUSE.ROTATE
      : (null as unknown as THREE.MOUSE);
  }

  public setReticleTheme(
    mode: 'qingzhu' | 'xuanyin' | 'zhenling' | 'wuxing' | 'elemental',
  ): void {
    if (mode === 'xuanyin') {
      this.reticleOuterMat.color.setHex(0xb938ff);
      this.reticleInnerMat.color.setHex(0xff2a3c);
      this.centerLight.color.setHex(0x8b2cf5);
    } else if (mode === 'zhenling') {
      this.reticleOuterMat.color.setHex(0xffd84d);
      this.reticleInnerMat.color.setHex(0xfff4b0);
      this.centerLight.color.setHex(0xffb700);
    } else if (mode === 'wuxing') {
      this.reticleOuterMat.color.setHex(0x22f3e6);
      this.reticleInnerMat.color.setHex(0xffd84d);
      this.centerLight.color.setHex(0x3b82f6);
    } else if (mode === 'elemental') {
      this.reticleOuterMat.color.setHex(0xff6b2b);
      this.reticleInnerMat.color.setHex(0xffd84d);
      this.centerLight.color.setHex(0xff6b2b);
    } else {
      this.reticleOuterMat.color.setHex(0x58fcec);
      this.reticleInnerMat.color.setHex(0xffd84d);
      this.centerLight.color.setHex(0x58fcec);
    }
  }

  public triggerCameraShake(intensity = 0.55, duration = 0.4): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(duration, 0.05);
    this.shakeTimeLeft = Math.max(this.shakeTimeLeft, duration);
  }

  public updateCameraFollow(playerPos: THREE.Vector3): void {
    // 先還原上一幀震動偏移，確保 OrbitControls 不會產生永久鏡頭漂移
    if (this.activeShakeOffset.lengthSq() > 0) {
      this.camera.position.sub(this.activeShakeOffset);
      this.controls.target.sub(this.activeShakeOffset);
      this.activeShakeOffset.set(0, 0, 0);
    }

    this.controls.target.copy(playerPos);
    this.controls.update();

    if (this.shakeTimeLeft > 0) {
      const decay = Math.min(1, this.shakeTimeLeft / this.shakeDuration);
      const amp = this.shakeIntensity * decay * decay;
      this.activeShakeOffset.set(
        (Math.random() - 0.5) * 2 * amp,
        (Math.random() - 0.5) * 1.6 * amp,
        (Math.random() - 0.5) * 2 * amp,
      );
      this.camera.position.add(this.activeShakeOffset);
      this.controls.target.add(this.activeShakeOffset);
    }
  }

  private setupLights(): { centerLight: THREE.PointLight; flashLight: THREE.PointLight } {
    const hemi = new THREE.HemisphereLight(0x88b4cc, 0x161210, 0.7);
    this.scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xfff4e0, 1.25);
    dirLight.position.set(14, 24, 12);
    dirLight.castShadow = !this.isSoftwareGl;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 65;
    const d = 16;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.bias = -0.0005;
    dirLight.shadow.normalBias = 0.02;
    this.scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x58fcec, 0.45);
    rimLight.position.set(-16, 12, -16);
    this.scene.add(rimLight);

    const centerLight = new THREE.PointLight(0x58fcec, 1.35, 14);
    centerLight.position.set(0, 2.5, 0);
    this.scene.add(centerLight);

    const flashLight = new THREE.PointLight(0xffd84d, 0, 12);
    flashLight.position.set(0, 3, 0);
    this.scene.add(flashLight);

    return { centerLight, flashLight };
  }

  private buildBattlefield(): { raycastGround: THREE.Mesh; gates: GateDef[] } {
    const size = GameConfig.arena.size;
    const half = GameConfig.arena.halfSize;

    const outerFloorGeo = new THREE.PlaneGeometry(140, 140);
    outerFloorGeo.rotateX(-Math.PI / 2);
    const outerFloorMat = new THREE.MeshStandardMaterial({
      color: 0x0b120e,
      roughness: 0.94,
      metalness: 0.04,
    });
    const outerFloor = new THREE.Mesh(outerFloorGeo, outerFloorMat);
    outerFloor.position.y = -1.5;
    outerFloor.receiveShadow = true;
    this.scene.add(outerFloor);
    this.disposableGeometries.push(outerFloorGeo);
    this.disposableMaterials.push(outerFloorMat);

    // 暗黑枯草叢 (InstancedMesh，可接收並投射血祭紅光陰影)
    const grassGeo = new THREE.ConeGeometry(0.16, 0.72, 4);
    grassGeo.translate(0, 0.36, 0);
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0x1e3022,
      roughness: 0.88,
      metalness: 0.05,
    });
    const grassCount = 140;
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    grassInst.castShadow = true;
    grassInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < grassCount; i++) {
      const a = (i / grassCount) * Math.PI * 2 + (i % 7) * 0.09;
      const dist = 13.0 + (i % 9) * 1.35;
      const scaleH = 0.65 + (i % 4) * 0.28;
      dummy.position.set(Math.cos(a) * dist, -1.5, Math.sin(a) * dist);
      dummy.rotation.set((i % 3) * 0.12 - 0.12, a, ((i + 1) % 3) * 0.1 - 0.1);
      dummy.scale.set(0.9 + (i % 3) * 0.25, scaleH * 1.9, 0.9 + (i % 3) * 0.25);
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);
    }
    grassInst.computeBoundingSphere();
    this.scene.add(grassInst);
    this.disposableGeometries.push(grassGeo);
    this.disposableMaterials.push(grassMat);

    // 戰場邊緣魔道木石柵欄 (避開四方妖門出口，可承接與投射動態紅光陰影)
    const fencePostGeo = new THREE.BoxGeometry(0.24, 1.35, 0.24);
    const fenceRailGeo = new THREE.BoxGeometry(2.1, 0.14, 0.12);
    const fenceMat = new THREE.MeshStandardMaterial({
      color: 0x251e1b,
      roughness: 0.85,
      metalness: 0.12,
    });
    const postPositions: Array<{ x: number; z: number; rotY: number }> = [];
    const offsets = [-10.2, -7.8, -5.4, -3.2, 3.2, 5.4, 7.8, 10.2];
    for (const off of offsets) {
      postPositions.push({ x: off, z: -half + 0.15, rotY: 0 });
      postPositions.push({ x: off, z: half - 0.15, rotY: 0 });
      postPositions.push({ x: -half + 0.15, z: off, rotY: Math.PI / 2 });
      postPositions.push({ x: half - 0.15, z: off, rotY: Math.PI / 2 });
    }
    const postInst = new THREE.InstancedMesh(fencePostGeo, fenceMat, postPositions.length);
    postInst.castShadow = true;
    postInst.receiveShadow = true;
    postPositions.forEach((p, idx) => {
      dummy.position.set(p.x, 0.65, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);
    });
    postInst.computeBoundingSphere();
    this.scene.add(postInst);

    const railPairs: Array<{ x: number; z: number; rotY: number }> = [];
    const railCenters = [-9.0, -6.6, -4.3, 4.3, 6.6, 9.0];
    for (const rc of railCenters) {
      railPairs.push({ x: rc, z: -half + 0.15, rotY: 0 });
      railPairs.push({ x: rc, z: half - 0.15, rotY: 0 });
      railPairs.push({ x: -half + 0.15, z: rc, rotY: Math.PI / 2 });
      railPairs.push({ x: half - 0.15, z: rc, rotY: Math.PI / 2 });
    }
    const railInst = new THREE.InstancedMesh(fenceRailGeo, fenceMat, railPairs.length * 2);
    railInst.castShadow = true;
    railInst.receiveShadow = true;
    let rIdx = 0;
    for (const rp of railPairs) {
      for (const ry of [0.42, 0.96]) {
        dummy.position.set(rp.x, ry, rp.z);
        dummy.rotation.set(0, rp.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        railInst.setMatrixAt(rIdx++, dummy.matrix);
      }
    }
    railInst.computeBoundingSphere();
    this.scene.add(railInst);
    this.disposableGeometries.push(fencePostGeo, fenceRailGeo);
    this.disposableMaterials.push(fenceMat);

    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x151a22,
      roughness: 0.88,
      metalness: 0.12,
    });
    const rockCount = 28;
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;
    for (let i = 0; i < rockCount; i++) {
      const a = (i / rockCount) * Math.PI * 2 + (i % 3) * 0.12;
      const dist = 17.5 + (i % 5) * 3.8;
      const sx = 1.2 + (i % 4) * 0.7;
      const sy = 1.0 + (i % 3) * 1.1;
      dummy.position.set(Math.cos(a) * dist, -1.5 + sy * 0.45, Math.sin(a) * dist);
      dummy.rotation.set((i * 0.7) % 1, a, (i * 0.3) % 1);
      dummy.scale.set(sx, sy, sx * 0.85);
      dummy.updateMatrix();
      rockInst.setMatrixAt(i, dummy.matrix);
    }
    rockInst.computeBoundingSphere();
    this.scene.add(rockInst);
    this.disposableGeometries.push(rockGeo);
    this.disposableMaterials.push(rockMat);

    const platformGeo = new THREE.BoxGeometry(size, 1.4, size);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const floorTex = ProceduralTextures.createArenaFloorTexture(maxAniso);
    const platformMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.85,
      metalness: 0.15,
    });
    const platform = new THREE.Mesh(platformGeo, platformMat);
    platform.position.y = -0.7;
    platform.receiveShadow = true;
    this.scene.add(platform);

    const rimGeo = new THREE.BoxGeometry(size + 0.8, 0.8, size + 0.8);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x0e1217,
      roughness: 0.9,
      metalness: 0.25,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = -1.1;
    rim.receiveShadow = true;
    this.scene.add(rim);

    const grid = new THREE.GridHelper(size, GameConfig.arena.gridDivisions, 0x2f6b6a, 0x24303c);
    grid.position.y = 0.02;
    this.scene.add(grid);

    const rayPlaneGeo = new THREE.PlaneGeometry(size * 1.4, size * 1.4);
    rayPlaneGeo.rotateX(-Math.PI / 2);
    const rayPlaneMat = new THREE.MeshBasicMaterial({ visible: false });
    const raycastGround = new THREE.Mesh(rayPlaneGeo, rayPlaneMat);
    raycastGround.position.y = 0;
    this.scene.add(raycastGround);

    this.disposableGeometries.push(platformGeo, rimGeo, rayPlaneGeo, grid.geometry);
    this.disposableMaterials.push(platformMat, rimMat, rayPlaneMat);
    if (Array.isArray(grid.material)) {
      this.disposableMaterials.push(...grid.material);
    } else {
      this.disposableMaterials.push(grid.material);
    }
    this.disposableTextures.push(floorTex);

    const gates: GateDef[] = [
      { pos: new THREE.Vector3(0, 0, -11.4), rotY: 0 },
      { pos: new THREE.Vector3(0, 0, 11.4), rotY: Math.PI },
      { pos: new THREE.Vector3(-11.4, 0, 0), rotY: Math.PI / 2 },
      { pos: new THREE.Vector3(11.4, 0, 0), rotY: -Math.PI / 2 },
    ];
    gates.forEach((g) => this.createGateMesh(g.pos, g.rotY));
    return { raycastGround, gates };
  }

  private createGateMesh(pos: THREE.Vector3, rotY: number): void {
    const gateGroup = new THREE.Group();
    gateGroup.position.copy(pos);
    gateGroup.rotation.y = rotY;

    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x222730,
      roughness: 0.82,
      metalness: 0.18,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x38283c,
      roughness: 0.5,
      metalness: 0.45,
    });

    const pillarGeo = new THREE.BoxGeometry(0.65, 2.6, 0.65);
    const leftPillar = new THREE.Mesh(pillarGeo, stoneMat);
    leftPillar.position.set(-1.35, 1.3, 0);
    leftPillar.castShadow = true;
    leftPillar.receiveShadow = true;

    const rightPillar = new THREE.Mesh(pillarGeo, stoneMat);
    rightPillar.position.set(1.35, 1.3, 0);
    rightPillar.castShadow = true;
    rightPillar.receiveShadow = true;

    const plinthGeo = new THREE.BoxGeometry(0.9, 0.3, 0.9);
    const leftPlinth = new THREE.Mesh(plinthGeo, capMat);
    leftPlinth.position.set(-1.35, 0.15, 0);
    const rightPlinth = new THREE.Mesh(plinthGeo, capMat);
    rightPlinth.position.set(1.35, 0.15, 0);

    const lintelGeo = new THREE.BoxGeometry(3.6, 0.55, 0.85);
    const lintel = new THREE.Mesh(lintelGeo, stoneMat);
    lintel.position.set(0, 2.75, 0);
    lintel.castShadow = true;

    const crestGeo = new THREE.BoxGeometry(1.4, 0.3, 0.5);
    const crest = new THREE.Mesh(crestGeo, capMat);
    crest.position.set(0, 3.16, 0);

    const portalGeo = new THREE.PlaneGeometry(2.1, 2.4);
    const portalMat = new THREE.MeshBasicMaterial({
      color: 0x7b1fa2,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const portal = new THREE.Mesh(portalGeo, portalMat);
    portal.position.set(0, 1.25, 0);

    gateGroup.add(leftPillar, rightPillar, leftPlinth, rightPlinth, lintel, crest, portal);
    this.scene.add(gateGroup);
    this.disposableGeometries.push(pillarGeo, plinthGeo, lintelGeo, crestGeo, portalGeo);
    this.disposableMaterials.push(stoneMat, capMat, portalMat);
  }

  private buildReticle(): {
    group: THREE.Group;
    outerMat: THREE.MeshBasicMaterial;
    innerMat: THREE.MeshBasicMaterial;
  } {
    const reticle = new THREE.Group();
    const outerGeo = new THREE.RingGeometry(0.45, 0.56, 24);
    outerGeo.rotateX(-Math.PI / 2);
    const outerMat = new THREE.MeshBasicMaterial({
      color: 0x58fcec,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outerRing = new THREE.Mesh(outerGeo, outerMat);

    const innerGeo = new THREE.RingGeometry(0.12, 0.2, 4);
    innerGeo.rotateX(-Math.PI / 2);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xffd84d,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerDiamond = new THREE.Mesh(innerGeo, innerMat);

    reticle.add(outerRing, innerDiamond);
    reticle.position.set(0, 0.04, 4);
    this.scene.add(reticle);
    this.disposableGeometries.push(outerGeo, innerGeo);
    this.disposableMaterials.push(outerMat, innerMat);
    return { group: reticle, outerMat, innerMat };
  }

  public triggerFlash(pos: THREE.Vector3, intensity = 3.2): void {
    this.flashLight.position.set(pos.x, pos.y + 1.2, pos.z);
    this.flashLight.intensity = intensity;
  }

  public update(dt: number, elapsed: number): void {
    this.reticle.rotation.y = elapsed * 2.2;
    const pulse = 1 + Math.sin(elapsed * 6) * 0.08;
    this.reticle.scale.set(pulse, 1, pulse);
    this.centerLight.intensity = 1.25 + Math.sin(elapsed * 3.5) * 0.2;
    if (this.flashLight.intensity > 0) {
      this.flashLight.intensity = Math.max(0, this.flashLight.intensity - dt * 18);
    }
    if (this.shakeTimeLeft > 0) {
      this.shakeTimeLeft = Math.max(0, this.shakeTimeLeft - dt);
      if (this.shakeTimeLeft === 0) {
        this.shakeIntensity = 0;
      }
    }
  }

  public onResize(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(height, 1);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.pixelRatio);
  }

  public render(): void {
    if (this.contextLost) return;
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    window.removeEventListener('resize', this.onResizeBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);
    this.controls.dispose();
    this.envRT.dispose();
    this.disposableGeometries.forEach((g) => g.dispose());
    this.disposableMaterials.forEach((m) => m.dispose());
    this.disposableTextures.forEach((t) => t.dispose());
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    this.renderer.dispose();
  }
}
