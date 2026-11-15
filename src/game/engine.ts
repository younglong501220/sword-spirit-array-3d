import * as THREE from 'three';
import { type AchievementDef, AchievementTracker } from './achievements';
import { SoundEngine } from './audio';
import { GameConfig } from './config';
import { DamageTextSystem } from './damageText';
import { type ElementalHitResult, ElementalSystem } from './elemental';
import { type DinosaurType, EnemyManager } from './enemies';
import { LightningArcSystem } from './lightning';
import { BillboardParticleSystem } from './particles';
import { HanLiPlayer } from './player';
import { SceneManager } from './scene';
import { SwordFormation } from './swords';
import { type WuXingHitResult, WuXingSystem } from './wuxing';
import { type XuanYinHitResult, XuanYinSystem } from './xuanyin';
import { type TransformForm, type ZhenLingHitResult, ZhenLingSystem } from './zhenling';

export type SpellMode = 'qingzhu' | 'xuanyin' | 'zhenling' | 'wuxing' | 'elemental';
export type { TransformForm };

export interface HudSnapshot {
  score: number;
  kills: number;
  hp: number;
  maxHp: number;
  fps: number;
  spellMode: SpellMode;
  transformForm: TransformForm;
  pressureProgress: number;
  ultimateCooldown: number;
  arrayStability: number;
  arrayCoins: number;
  magneticCharge: number;
  fireballTripleUnlocked: boolean;
  windBuffRemaining: number;
  talismanCooldown: number;
  boulderCooldown: number;
  resentment: number;
  bloodCharge: number;
  swordReady: number;
  swordTotal: 12 | 36 | 108;
  swordBatch: number;
  difficultyLevel: number;
  spawnSpeedMultiplier: number;
  elapsedSeconds: number;
  noDamageSeconds: number;
  timeScale: number;
  isPaused: boolean;
  isGameOver: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onWaveClear: (level: number) => void;
  onPlayerDamaged: () => void;
  onAchievementUnlocked: (ach: AchievementDef) => void;
}

const _hitPos = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);

export class GameEngine {
  private callbacks: EngineCallbacks;
  public sceneMgr: SceneManager;
  private particles: BillboardParticleSystem;
  private lightning: LightningArcSystem;
  private damageText: DamageTextSystem;
  public player: HanLiPlayer;
  private swordFormation: SwordFormation;
  private xuanYin: XuanYinSystem;
  private zhenLing: ZhenLingSystem;
  private wuXing: WuXingSystem;
  private elemental: ElementalSystem;
  private enemyMgr: EnemyManager;
  public sound: SoundEngine;
  public achievements: AchievementTracker;

  private raycaster = new THREE.Raycaster();
  private mouseNDC = new THREE.Vector2(0, 0);
  private cursorWorld = new THREE.Vector3(0, 0, 4);
  private pressedKeys = new Set<string>();

  private spellMode: SpellMode = 'qingzhu';
  private score = 0;
  private kills = 0;
  private resentment = 0;
  private bloodCharge = 100;
  private elapsed = 0;
  private noDamageSeconds = 0;
  private difficultyLevel = 1;
  private spawnSpeedMultiplier = 1.0;
  private timeScale = 1.0;
  private isPaused = false;
  private isGameOver = false;

  private fps = 60;
  private fpsFrames = 0;
  private fpsLastSample = performance.now();

  private frameId = 0;
  private timeoutId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private lastHudEmit = 0;

  private rightDownPos: { x: number; y: number } | null = null;

  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onWindowBlurBound: () => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
    this.sceneMgr = new SceneManager(container);
    this.particles = new BillboardParticleSystem(this.sceneMgr.scene, this.sceneMgr.pixelRatio);
    this.lightning = new LightningArcSystem(this.sceneMgr.scene, 96);
    this.damageText = new DamageTextSystem(this.sceneMgr.scene);
    this.player = new HanLiPlayer(this.sceneMgr.scene);
    this.swordFormation = new SwordFormation(this.sceneMgr.scene, this.particles, this.lightning);
    this.xuanYin = new XuanYinSystem(
      this.sceneMgr.scene,
      this.sceneMgr.pixelRatio,
      this.sceneMgr.isSoftwareGl,
    );
    this.zhenLing = new ZhenLingSystem(
      this.sceneMgr.scene,
      this.sceneMgr.pixelRatio,
      this.particles,
      this.sceneMgr.isSoftwareGl,
    );
    this.enemyMgr = new EnemyManager(
      this.sceneMgr.scene,
      this.sceneMgr.gates,
      this.particles,
      this.damageText,
    );
    this.wuXing = new WuXingSystem(
      this.sceneMgr.scene,
      this.particles,
      this.damageText,
    );
    this.elemental = new ElementalSystem(
      this.sceneMgr.scene,
      this.sceneMgr.pixelRatio,
      this.particles,
      this.damageText,
    );
    this.sound = new SoundEngine();
    this.achievements = new AchievementTracker((ach) => {
      this.callbacks.onAchievementUnlocked(ach);
    });

    this.onPointerMoveBound = (e: PointerEvent) => {
      if (this.isPaused || this.isGameOver) return;
      this.updateMouseRay(e);
    };

    this.onPointerDownBound = (e: PointerEvent) => {
      this.sound.startAmbientBgm();
      this.sceneMgr.setShiftOrbit(e.shiftKey);

      const target = e.target as HTMLElement | null;
      if (target?.closest?.('button, input, label, .interactive-ui')) return;

      if (e.button === 2) {
        this.rightDownPos = { x: e.clientX, y: e.clientY };
        return;
      }

      if (this.isGameOver || this.isPaused) return;

      // 按住 Shift + 左鍵時交給 OrbitControls 進行 360° 旋轉
      if (e.button === 0 && e.shiftKey) {
        return;
      }

      if (e.button !== 0) return;

      this.updateMouseRay(e);
      this.player.faceTarget(this.cursorWorld);

      if (this.spellMode === 'qingzhu') {
        const launched = this.swordFormation.launchBatch(
          this.cursorWorld,
          this.player.group.position,
        );
        if (launched) {
          this.sound.playSwordLaunch(this.swordFormation.batchCount);
          this.emitHud(true);
        }
      } else if (this.spellMode === 'xuanyin') {
        this.xuanYin.spawnGhostHead(this.cursorWorld, this.player.group.position);
        this.resentment += 12;
        this.bloodCharge = Math.min(100, this.bloodCharge + 8);
        this.sound.playGhostHeadCast();
        this.emitHud(true);
      } else if (this.spellMode === 'zhenling') {
        this.triggerZhenLingPulse(this.cursorWorld);
      } else if (this.spellMode === 'wuxing') {
        this.wuXing.deployArray(
          this.cursorWorld,
          this.enemyMgr.enemies,
          (hit) => this.handleWuXingHit(hit),
        );
        this.sound.playWuXingCast();
        this.emitHud(true);
      } else {
        this.castElementalFireball(this.cursorWorld);
      }
    };

    this.onPointerUpBound = (e: PointerEvent) => {
      if (e.button === 2 && this.rightDownPos) {
        const dx = e.clientX - this.rightDownPos.x;
        const dy = e.clientY - this.rightDownPos.y;
        this.rightDownPos = null;
        // 僅在右鍵輕點（未拖曳旋轉鏡頭）時觸發法術／時間法則
        if (dx * dx + dy * dy < 25 && !this.isGameOver && !this.isPaused) {
          const target = e.target as HTMLElement | null;
          if (!target?.closest?.('button, input, label, .interactive-ui')) {
            if (this.spellMode === 'xuanyin') {
              this.castBloodSacrifice(this.cursorWorld);
            } else if (this.spellMode === 'zhenling') {
              this.triggerZhenLingPulse(this.player.group.position);
            } else if (this.spellMode === 'wuxing') {
              this.castMagneticBurst();
            } else if (this.spellMode === 'elemental') {
              this.castElementalBoulder(this.cursorWorld);
            } else {
              this.toggleTimeLaw();
            }
          }
        }
      }
    };

    this.onContextMenuBound = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest?.('.interactive-ui')) {
        e.preventDefault();
      }
    };

    this.onKeyDownBound = (e: KeyboardEvent) => {
      this.sound.startAmbientBgm();
      this.pressedKeys.add(e.code);
      if (e.key === 'Shift') {
        this.sceneMgr.setShiftOrbit(true);
      }
      if (this.isGameOver) return;
      if (e.code === 'KeyP' || e.code === 'Space' || e.code === 'Escape') {
        e.preventDefault();
        this.togglePause();
      } else if (e.code === 'KeyT') {
        e.preventDefault();
        this.toggleTimeLaw();
      } else if (e.code === 'KeyR' && !this.isPaused) {
        if (this.spellMode === 'xuanyin') {
          e.preventDefault();
          this.castBloodSacrifice(this.cursorWorld);
        } else if (this.spellMode === 'zhenling') {
          e.preventDefault();
          this.triggerZhenLingPulse(this.player.group.position);
        } else if (this.spellMode === 'wuxing') {
          e.preventDefault();
          this.castMagneticBurst();
        } else if (this.spellMode === 'elemental') {
          e.preventDefault();
          this.castElementalBoulder(this.cursorWorld);
        }
      } else if (this.spellMode === 'zhenling' && !this.isPaused) {
        if (e.code === 'Digit1') this.setTransformForm('fansheng');
        else if (e.code === 'Digit2') this.setTransformForm('tianpeng');
        else if (e.code === 'Digit3') this.setTransformForm('zhenlong');
        else if (e.code === 'Digit4') this.castZhenLingUltimate();
      } else if (this.spellMode === 'elemental' && !this.isPaused) {
        if (e.code === 'Digit1') this.castElementalFireball(this.cursorWorld);
        else if (e.code === 'Digit2') this.castElementalTalisman(this.cursorWorld);
        else if (e.code === 'Digit3') this.castElementalWindWalk();
        else if (e.code === 'Digit4') this.castElementalBoulder(this.cursorWorld);
      }
    };

    this.onKeyUpBound = (e: KeyboardEvent) => {
      this.pressedKeys.delete(e.code);
      if (e.key === 'Shift') {
        this.sceneMgr.setShiftOrbit(false);
      }
    };

    this.onWindowBlurBound = () => {
      this.pressedKeys.clear();
      this.sceneMgr.setShiftOrbit(false);
      this.rightDownPos = null;
    };

    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('contextmenu', this.onContextMenuBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onWindowBlurBound);

    this.emitHud(true);
    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  public setSpellMode(mode: SpellMode): void {
    if (this.spellMode === mode) return;
    this.spellMode = mode;
    this.swordFormation.reset();
    this.swordFormation.setVisible(mode === 'qingzhu');
    this.xuanYin.setActive(mode === 'xuanyin');
    this.zhenLing.setActive(mode === 'zhenling');
    this.wuXing.setActive(mode === 'wuxing');
    this.elemental.setActive(mode === 'elemental');

    if (mode === 'xuanyin') {
      this.player.setAuraColor(0x9333ea);
      this.sceneMgr.setReticleTheme('xuanyin');
      this.sound.playGhostHeadCast();
    } else if (mode === 'zhenling') {
      this.player.setAuraColor(0xffd84d);
      this.sceneMgr.setReticleTheme('zhenling');
      this.sound.playZhenLingTransform();
    } else if (mode === 'wuxing') {
      this.player.setAuraColor(0x22f3e6);
      this.sceneMgr.setReticleTheme('wuxing');
      this.sound.playWuXingCast();
    } else if (mode === 'elemental') {
      this.player.setAuraColor(0xff6b2b);
      this.sceneMgr.setReticleTheme('elemental');
      this.sound.playFireballCast(this.kills >= 20);
    } else {
      this.player.setAuraColor(0x58fcec);
      this.sceneMgr.setReticleTheme('qingzhu');
      this.sound.playSwordLaunch(this.swordFormation.batchCount);
    }
    this.player.triggerCast();
    this.emitHud(true);
  }

  public setTransformForm(form: TransformForm): void {
    if (this.spellMode !== 'zhenling') {
      this.setSpellMode('zhenling');
    }
    this.zhenLing.setForm(form);
    this.player.triggerCast();
    this.sound.playZhenLingTransform();
    this.triggerZhenLingPulse(this.player.group.position);
    this.emitHud(true);
  }

  public triggerZhenLingPulse(origin?: THREE.Vector3): void {
    if (this.isPaused || this.isGameOver || this.spellMode !== 'zhenling') return;
    const pos = origin ? origin.clone() : this.player.group.position.clone();
    this.zhenLing.emitShockwave(pos);
    this.sceneMgr.triggerFlash(pos, 5.2);
    this.sound.playZhenLingWave();
    this.emitHud(true);
  }

  public castZhenLingUltimate(): void {
    if (this.isPaused || this.isGameOver || this.spellMode !== 'zhenling') return;
    const fired = this.zhenLing.castUltimate(
      this.player.group.position,
      this.enemyMgr.enemies,
      (hit) => this.handleZhenLingHit(hit),
    );
    if (fired) {
      this.player.triggerCast();
      this.sceneMgr.triggerFlash(this.player.group.position, 8.5);
      this.sound.playZhenLingUltimate(this.zhenLing.form === 'zhenlong');
      this.emitHud(true);
    }
  }

  public castMagneticBurst(): void {
    if (this.isPaused || this.isGameOver || this.spellMode !== 'wuxing') return;
    this.player.triggerCast();
    this.wuXing.triggerMagneticBurst(
      this.player.group.position,
      this.enemyMgr.enemies,
      (hit) => this.handleWuXingHit(hit),
    );
    this.sceneMgr.triggerFlash(this.player.group.position, 6.0);
    this.sound.playWuXingCast();
    this.emitHud(true);
  }

  public castElementalFireball(targetPos?: THREE.Vector3): void {
    if (this.isPaused || this.isGameOver || this.spellMode !== 'elemental') return;
    const tgt = targetPos ?? this.cursorWorld;
    const triple = this.kills >= 20;
    this.player.faceTarget(tgt);
    this.elemental.castFireball(this.player.group.position, tgt, triple);
    this.sound.playFireballCast(triple);
    this.emitHud(true);
  }

  public castElementalTalisman(targetPos?: THREE.Vector3): void {
    if (this.isPaused || this.isGameOver || this.spellMode !== 'elemental') return;
    const tgt = targetPos ?? this.cursorWorld;
    if (this.elemental.castFreezeTalisman(this.player.group.position, tgt, this.enemyMgr.enemies)) {
      this.player.faceTarget(tgt);
      this.sound.playTalismanCast();
      this.emitHud(true);
    }
  }

  public castElementalWindWalk(): void {
    if (this.isPaused || this.isGameOver || this.spellMode !== 'elemental') return;
    this.player.triggerCast();
    this.elemental.castWindWalk();
    this.sound.playWindWalkCast();
    this.emitHud(true);
  }

  public castElementalBoulder(targetPos?: THREE.Vector3): void {
    if (this.isPaused || this.isGameOver || this.spellMode !== 'elemental') return;
    const tgt = targetPos ?? this.cursorWorld;
    if (this.elemental.castGiantBoulder(tgt)) {
      this.player.faceTarget(tgt);
      this.emitHud(true);
    }
  }

  public castBloodSacrifice(targetPos?: THREE.Vector3): void {
    if (this.isPaused || this.isGameOver || this.spellMode !== 'xuanyin') return;
    const center = targetPos ? targetPos.clone() : this.cursorWorld.clone();
    const isFullCharge = this.bloodCharge >= 50;
    const aoeRadius = isFullCharge ? 6.8 : 4.6;
    const aoeDamage = isFullCharge ? 82 : 44;
    if (isFullCharge) {
      this.bloodCharge = Math.max(0, this.bloodCharge - 50);
    }
    this.resentment += isFullCharge ? 60 : 25;
    this.player.faceTarget(center);
    this.xuanYin.triggerBloodSacrifice(
      center,
      this.enemyMgr.enemies,
      aoeRadius,
      aoeDamage,
      (hit) => this.handleXuanYinHit(hit),
      200,
    );
    this.sound.playBloodSacrifice();
    this.emitHud(true);
  }

  public setPlayerAppearance(mode: 'voxel' | 'sculpted'): void {
    this.player.setAppearance(mode);
  }

  public async loadCustomPlayerGLB(buffer: ArrayBuffer): Promise<void> {
    await this.player.setCustomGLBBuffer(buffer);
  }

  public async loadCustomDinosaurModel(type: DinosaurType, buffer: ArrayBuffer): Promise<void> {
    await this.enemyMgr.registerCustomDinosaurBuffer(type, buffer);
  }

  public setSwordCount(count: 12 | 36 | 108): void {
    this.swordFormation.setSwordCount(count, this.elapsed);
    this.swordFormation.setVisible(this.spellMode === 'qingzhu');
    if (count === 108) this.achievements.unlock('full_array_108');
    this.emitHud(true);
  }

  public setTimeScale(scale: number): void {
    const prev = this.timeScale;
    this.timeScale = scale;
    if (scale !== prev) {
      const slowing = scale < 1.0;
      this.player.triggerCast();
      this.sound.playTimeLawCast(slowing);
      if (slowing) {
        this.sceneMgr.triggerFlash(this.player.group.position, 4.2);
        this.achievements.unlock('time_law_cast');
      }
    }
    this.emitHud(true);
  }

  public toggleTimeLaw(): void {
    this.setTimeScale(this.timeScale < 1.0 ? 1.0 : 0.2);
  }

  public togglePause(): void {
    if (this.isGameOver) return;
    this.isPaused = !this.isPaused;
    this.lastTime = performance.now();
    this.emitHud(true);
  }

  public restart(): void {
    this.score = 0;
    this.kills = 0;
    this.resentment = 0;
    this.bloodCharge = 100;
    this.elapsed = 0;
    this.noDamageSeconds = 0;
    this.difficultyLevel = 1;
    this.spawnSpeedMultiplier = 1.0;
    this.timeScale = 1.0;
    this.isPaused = false;
    this.isGameOver = false;
    this.player.reset();
    this.swordFormation.reset();
    this.swordFormation.setVisible(this.spellMode === 'qingzhu');
    this.xuanYin.clear();
    this.zhenLing.clear();
    this.zhenLing.setActive(this.spellMode === 'zhenling');
    this.wuXing.clear();
    this.wuXing.setActive(this.spellMode === 'wuxing');
    this.elemental.clear();
    this.elemental.setActive(this.spellMode === 'elemental');
    this.enemyMgr.clear();
    this.particles.clear();
    this.lightning.clear();
    this.damageText.clear();
    this.lastTime = performance.now();
    this.emitHud(true);
  }

  private updateMouseRay(e: PointerEvent): void {
    const rect = this.sceneMgr.renderer.domElement.getBoundingClientRect();
    this.mouseNDC.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    this.mouseNDC.y = -((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
    this.raycaster.setFromCamera(this.mouseNDC, this.sceneMgr.camera);
    const hits = this.raycaster.intersectObject(this.sceneMgr.raycastGround);
    if (hits.length > 0) {
      const p = hits[0].point;
      const limit = GameConfig.arena.halfSize - 0.3;
      this.cursorWorld.set(
        Math.max(-limit, Math.min(limit, p.x)),
        0,
        Math.max(-limit, Math.min(limit, p.z)),
      );
      this.sceneMgr.reticle.position.set(this.cursorWorld.x, 0.04, this.cursorWorld.z);
    }
  }

  private handleXuanYinHit(hit: XuanYinHitResult): void {
    const idx = this.enemyMgr.enemies.indexOf(hit.enemy);
    if (idx === -1) return;
    const killed = this.enemyMgr.damageEnemy(hit.enemy, hit.damage, hit.isCrit);
    this.resentment += 18;
    if (killed) {
      this.kills++;
      this.score += hit.enemy.scoreValue;
      this.resentment += hit.enemy.isElite ? 95 : 35;
      this.bloodCharge = Math.min(100, this.bloodCharge + (hit.enemy.isElite ? 28 : 14));
      this.enemyMgr.removeEnemy(idx);
      this.achievements.evaluateCombatMetrics({
        score: this.score,
        kills: this.kills,
        noDamageSeconds: this.noDamageSeconds,
      });
      this.emitHud(true);
    }
  }

  private handleZhenLingHit(hit: ZhenLingHitResult): void {
    const idx = this.enemyMgr.enemies.indexOf(hit.enemy);
    if (idx === -1) return;
    const killed = this.enemyMgr.damageEnemy(hit.enemy, hit.damage, hit.isCrit);
    if (killed) {
      this.kills++;
      this.score += hit.enemy.scoreValue;
      this.enemyMgr.removeEnemy(idx);
      this.achievements.evaluateCombatMetrics({
        score: this.score,
        kills: this.kills,
        noDamageSeconds: this.noDamageSeconds,
      });
      this.emitHud(true);
    }
  }

  private handleWuXingHit(hit: WuXingHitResult): void {
    const idx = this.enemyMgr.enemies.indexOf(hit.enemy);
    if (idx === -1) return;
    const killed = this.enemyMgr.damageEnemy(hit.enemy, hit.damage, hit.isCrit);
    if (killed) {
      this.kills++;
      this.score += hit.enemy.scoreValue;
      this.wuXing.arrayCoins += hit.enemy.isElite ? 120 : 45;
      this.enemyMgr.removeEnemy(idx);
      this.achievements.evaluateCombatMetrics({
        score: this.score,
        kills: this.kills,
        noDamageSeconds: this.noDamageSeconds,
      });
      this.emitHud(true);
    }
  }

  private handleElementalHit(hit: ElementalHitResult): void {
    const idx = this.enemyMgr.enemies.indexOf(hit.enemy);
    if (idx === -1) return;
    const killed = this.enemyMgr.damageEnemy(hit.enemy, hit.damage, hit.isCrit);
    if (killed) {
      this.kills++;
      this.score += hit.enemy.scoreValue;
      this.enemyMgr.removeEnemy(idx);
      this.achievements.evaluateCombatMetrics({
        score: this.score,
        kills: this.kills,
        noDamageSeconds: this.noDamageSeconds,
      });
      this.emitHud(true);
    }
  }

  private resolveSwordCollisions(): void {
    const swords = this.swordFormation.swords;
    const enemies = this.enemyMgr.enemies;
    let stateChanged = false;

    for (let i = 0; i < swords.length; i++) {
      const sword = swords[i];
      if (sword.state !== 'ATTACK') continue;
      for (let j = enemies.length - 1; j >= 0; j--) {
        const enemy = enemies[j];
        if (sword.box3.intersectsBox(enemy.box3)) {
          const isCrit = Math.random() < GameConfig.swords.critChance;
          const variance = 0.88 + Math.random() * 0.24;
          const dmg = Math.round(
            GameConfig.swords.baseDamage *
              variance *
              (isCrit ? GameConfig.swords.critMultiplier : 1),
          );
          _hitPos.copy(sword.mesh.position);
          const killed = this.enemyMgr.damageEnemy(enemy, dmg, isCrit);
          if (killed) {
            this.kills++;
            this.score += enemy.scoreValue;
            this.enemyMgr.removeEnemy(j);
            stateChanged = true;
          }
          this.particles.emitLightningBurst(_hitPos, GameConfig.particles.burstSparkCount);
          this.lightning.spawnImpactBurst(_hitPos);
          this.sceneMgr.triggerFlash(_hitPos, isCrit ? 5.0 : 3.2);
          this.sound.playLightningHit(isCrit);
          this.swordFormation.triggerReturn(sword);
          break;
        }
      }
    }

    if (stateChanged) {
      this.achievements.evaluateCombatMetrics({
        score: this.score,
        kills: this.kills,
        noDamageSeconds: this.noDamageSeconds,
      });
      this.emitHud(true);
    }
  }

  private checkScreenCleared(): void {
    if (this.enemyMgr.hasActiveWave && this.enemyMgr.enemies.length === 0) {
      this.enemyMgr.hasActiveWave = false;
      this.difficultyLevel++;
      this.spawnSpeedMultiplier *= GameConfig.enemies.clearSpeedBoost;
      this.enemyMgr.spawnTimer = Math.min(this.enemyMgr.spawnTimer, 0.42);
      this.sound.playWaveClear();
      this.callbacks.onWaveClear(this.difficultyLevel);
      this.emitHud(true);
    }
  }

  private onPlayerDamaged(damage: number, attackerPos?: THREE.Vector3): void {
    if (this.isGameOver) return;
    this.noDamageSeconds = 0;
    this.player.takeDamage(damage);
    if (attackerPos) {
      // 遭到近戰攻擊時自動施展「羅煙步」，身法飄退並留下 3 個青色水墨殘影
      this.player.triggerLuoYanStep(attackerPos);
    }
    this.sound.playPlayerHit();
    this.callbacks.onPlayerDamaged();
    if (this.player.hp <= 0) {
      this.isGameOver = true;
      this.isPaused = false;
    }
    this.emitHud(true);
  }

  private emitHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 120) return;
    this.lastHudEmit = now;
    this.callbacks.onHudUpdate({
      score: this.score,
      kills: this.kills,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      fps: this.fps,
      spellMode: this.spellMode,
      transformForm: this.zhenLing.form,
      pressureProgress: Math.min(
        100,
        Math.round((this.zhenLing.pressureTimer / this.zhenLing.pressureInterval) * 100),
      ),
      ultimateCooldown: Number(this.zhenLing.ultimateCooldown.toFixed(1)),
      arrayStability: this.wuXing.arrayStability,
      arrayCoins: this.wuXing.arrayCoins,
      magneticCharge: Math.round(this.wuXing.magneticCharge),
      fireballTripleUnlocked: this.kills >= 20,
      windBuffRemaining: Number(this.elemental.windBuffTimer.toFixed(1)),
      talismanCooldown: Number(this.elemental.talismanCooldown.toFixed(1)),
      boulderCooldown: Number(this.elemental.boulderCooldown.toFixed(1)),
      resentment: this.resentment,
      bloodCharge: Math.round(this.bloodCharge),
      swordReady: this.swordFormation.getOrbitingCount(),
      swordTotal: this.swordFormation.totalCount,
      swordBatch: this.swordFormation.batchCount,
      difficultyLevel: this.difficultyLevel,
      spawnSpeedMultiplier: this.spawnSpeedMultiplier,
      elapsedSeconds: Math.floor(this.elapsed),
      noDamageSeconds: Math.floor(this.noDamageSeconds),
      timeScale: this.timeScale,
      isPaused: this.isPaused,
      isGameOver: this.isGameOver,
    });
  }

  private afterDraw(cb: () => void): void {
    try {
      const gl = this.sceneMgr.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.timeoutId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.timeoutId = window.setTimeout(cb, 80);
          }
        };
        this.timeoutId = window.setTimeout(poll, 5);
        return;
      }
    } catch {
      // fallback
    }
    this.timeoutId = window.setTimeout(cb, 80);
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.sceneMgr.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this.fpsFrames++;
    const fpsElapsed = now - this.fpsLastSample;
    if (fpsElapsed >= 500) {
      this.fps = Math.round((this.fpsFrames * 1000) / fpsElapsed);
      this.fpsFrames = 0;
      this.fpsLastSample = now;
    }

    if (!this.isPaused) {
      if (!this.isGameOver) {
        this.elapsed += dt;
        this.noDamageSeconds += dt;
        if (this.spellMode === 'xuanyin') {
          this.bloodCharge = Math.min(100, this.bloodCharge + dt * 6.5);
        }
        this.achievements.evaluateCombatMetrics({
          score: this.score,
          kills: this.kills,
          noDamageSeconds: this.noDamageSeconds,
        });
        // 韓立移動輸入（WASD / 方向鍵，自動配合鏡頭朝向並觸發羅煙步青色殘影）
        let inForward = 0;
        let inRight = 0;
        if (this.pressedKeys.has('KeyW') || this.pressedKeys.has('ArrowUp')) inForward += 1;
        if (this.pressedKeys.has('KeyS') || this.pressedKeys.has('ArrowDown')) inForward -= 1;
        if (this.pressedKeys.has('KeyD') || this.pressedKeys.has('ArrowRight')) inRight += 1;
        if (this.pressedKeys.has('KeyA') || this.pressedKeys.has('ArrowLeft')) inRight -= 1;
        if (inForward !== 0 || inRight !== 0) {
          _camFwd.subVectors(this.player.group.position, this.sceneMgr.camera.position);
          _camFwd.y = 0;
          if (_camFwd.lengthSq() > 0.001) _camFwd.normalize();
          else _camFwd.set(0, 0, -1);
          _camRight.crossVectors(_camFwd, _upAxis).normalize();
          const moveX = _camFwd.x * inForward + _camRight.x * inRight;
          const moveZ = _camFwd.z * inForward + _camRight.z * inRight;
          const speedMult = this.elemental.getSpeedMultiplier();
          this.player.moveInput(moveX, moveZ, dt, speedMult);
          this.elemental.notifyPlayerMoved(this.player.group.position, moveX, moveZ, dt);
        }

        this.player.update(dt, this.elapsed, this.timeScale);
        if (this.spellMode === 'qingzhu') {
          this.swordFormation.update(dt, this.elapsed, this.player.group.position);
          this.resolveSwordCollisions();
        }
        this.xuanYin.update(
          dt,
          this.elapsed,
          this.player.group.position,
          this.enemyMgr.enemies,
          (hit) => this.handleXuanYinHit(hit),
          () => {
            this.sound.playBloodSacrifice();
          },
        );
        this.zhenLing.update(
          dt,
          this.elapsed,
          this.player.group.position,
          this.player.group.rotation.y,
          this.enemyMgr.enemies,
          (hit) => this.handleZhenLingHit(hit),
          () => {
            this.sound.playZhenLingWave();
            this.sceneMgr.triggerFlash(this.player.group.position, 4.8);
          },
        );
        this.wuXing.update(
          dt,
          this.elapsed,
          this.player.group.position,
          this.enemyMgr.enemies,
          (hit) => this.handleWuXingHit(hit),
          () => {
            this.sound.playMagneticDeflect();
          },
          (dmg) => this.onPlayerDamaged(dmg),
        );
        this.elemental.update(
          dt,
          this.elapsed,
          this.player.group.position,
          this.enemyMgr.enemies,
          (hit) => this.handleElementalHit(hit),
          (pos) => {
            this.sceneMgr.triggerFlash(pos, 5.2);
            this.sound.playFireballBoom();
          },
          (pos) => {
            this.sceneMgr.triggerFlash(pos, 7.5);
            this.sceneMgr.triggerCameraShake(0.68, 0.45);
            this.sound.playBoulderImpact();
          },
        );
        this.enemyMgr.update(
          dt,
          this.timeScale,
          this.kills,
          this.difficultyLevel,
          this.spawnSpeedMultiplier,
          this.player.group.position,
          (dmg, attackerPos) => this.onPlayerDamaged(dmg, attackerPos),
        );
        this.checkScreenCleared();
        this.emitHud(false);
      }
      this.sceneMgr.update(dt, this.elapsed);
      this.particles.update(dt);
      this.lightning.update(dt);
      this.damageText.update(dt);
    }

    this.sceneMgr.updateCameraFollow(this.player.group.position);
    this.sceneMgr.render();
    this.scheduleNextTick();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.timeoutId);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('contextmenu', this.onContextMenuBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onWindowBlurBound);
    this.sound.dispose();
    this.enemyMgr.dispose();
    this.elemental.dispose();
    this.wuXing.dispose();
    this.zhenLing.dispose();
    this.xuanYin.dispose();
    this.swordFormation.dispose();
    this.player.dispose();
    this.damageText.dispose();
    this.lightning.dispose();
    this.particles.dispose();
    this.sceneMgr.dispose();
  }
}
