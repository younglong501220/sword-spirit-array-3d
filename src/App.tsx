import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Crown,
  Flame,
  Mountain,
  Music,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { type ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';
import { GuideModal } from './components/GuideModal';
import { PerformanceChart, type TelemetryPoint } from './components/PerformanceChart';
import { ACHIEVEMENT_DEFINITIONS, type AchievementDef } from './game/achievements';
import { GameConfig } from './game/config';
import {
  GameEngine,
  type HudSnapshot,
  type SpellMode,
  type TransformForm,
} from './game/engine';
import type { PlayerAppearanceMode } from './game/player';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  kills: 0,
  hp: GameConfig.player.maxHp,
  maxHp: GameConfig.player.maxHp,
  fps: 60,
  spellMode: 'qingzhu',
  transformForm: 'fansheng',
  pressureProgress: 0,
  ultimateCooldown: 0,
  arrayStability: 0,
  arrayCoins: 0,
  magneticCharge: 100,
  fireballTripleUnlocked: false,
  windBuffRemaining: 0,
  talismanCooldown: 0,
  boulderCooldown: 0,
  resentment: 0,
  bloodCharge: 100,
  swordReady: GameConfig.swords.defaultCount,
  swordTotal: GameConfig.swords.defaultCount,
  swordBatch: 12,
  difficultyLevel: 1,
  spawnSpeedMultiplier: 1.0,
  elapsedSeconds: 0,
  noDamageSeconds: 0,
  timeScale: 1.0,
  isPaused: false,
  isGameOver: false,
};

function createInitialHistory(): TelemetryPoint[] {
  const pts: TelemetryPoint[] = [];
  for (let i = 59; i >= 0; i--) {
    pts.push({
      timeLabel: i === 0 ? '0s' : `-${i}s`,
      fps: 60,
      kills: 0,
    });
  }
  return pts;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const hudLatestRef = useRef<HudSnapshot>(INITIAL_HUD);
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetryPoint[]>(createInitialHistory);

  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [playerStyle, setPlayerStyle] = useState<PlayerAppearanceMode>('voxel');
  const [glbError, setGlbError] = useState<string | null>(null);

  const [bgmMuted, setBgmMuted] = useState(false);
  const [bgmVolume, setBgmVolume] = useState(0.7);
  const [sfxMuted, setSfxMuted] = useState(false);

  const [unlockedIds, setUnlockedIds] = useState<string[]>([]);
  const [achModalOpen, setAchModalOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [achToast, setAchToast] = useState<AchievementDef | null>(null);
  const [waveToastLevel, setWaveToastLevel] = useState<number | null>(null);
  const [damageFlashing, setDamageFlashing] = useState(false);

  const waveTimerRef = useRef<number>(0);
  const dmgTimerRef = useRef<number>(0);
  const achTimerRef = useRef<number>(0);
  const glbErrTimerRef = useRef<number>(0);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new GameEngine(mount, {
      onHudUpdate: (snapshot) => {
        hudLatestRef.current = snapshot;
        setHud(snapshot);
      },
      onWaveClear: (level) => {
        setWaveToastLevel(level);
        window.clearTimeout(waveTimerRef.current);
        waveTimerRef.current = window.setTimeout(() => {
          setWaveToastLevel(null);
        }, 1900);
      },
      onPlayerDamaged: () => {
        setDamageFlashing(true);
        window.clearTimeout(dmgTimerRef.current);
        dmgTimerRef.current = window.setTimeout(() => {
          setDamageFlashing(false);
        }, 160);
      },
      onAchievementUnlocked: (ach) => {
        setUnlockedIds(engine.achievements.getUnlockedIds());
        setAchToast(ach);
        window.clearTimeout(achTimerRef.current);
        achTimerRef.current = window.setTimeout(() => {
          setAchToast(null);
        }, 3600);
      },
    });

    engineRef.current = engine;
    setUnlockedIds(engine.achievements.getUnlockedIds());

    const sampleTimer = window.setInterval(() => {
      const latest = hudLatestRef.current;
      setTelemetryHistory((prev) => {
        const sliced = prev.slice(1);
        const next = sliced.map((item, idx) => ({
          ...item,
          timeLabel: idx === 58 ? '-1s' : `-${59 - idx}s`,
        }));
        next.push({
          timeLabel: '0s',
          fps: latest.fps,
          kills: latest.kills,
        });
        return next;
      });
    }, 1000);

    const handleDockShortcut = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleDockShortcut);

    return () => {
      window.clearInterval(sampleTimer);
      window.removeEventListener('keydown', handleDockShortcut);
      window.clearTimeout(waveTimerRef.current);
      window.clearTimeout(dmgTimerRef.current);
      window.clearTimeout(achTimerRef.current);
      window.clearTimeout(glbErrTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSpellMode = useCallback((mode: SpellMode) => {
    engineRef.current?.setSpellMode(mode);
  }, []);

  const handleCastBloodSacrifice = useCallback(() => {
    engineRef.current?.castBloodSacrifice();
  }, []);

  const handleTransformForm = useCallback((form: TransformForm) => {
    engineRef.current?.setTransformForm(form);
  }, []);

  const handleTriggerZhenLingPulse = useCallback(() => {
    engineRef.current?.triggerZhenLingPulse();
  }, []);

  const handleCastZhenLingUltimate = useCallback(() => {
    engineRef.current?.castZhenLingUltimate();
  }, []);

  const handleCastMagneticBurst = useCallback(() => {
    engineRef.current?.castMagneticBurst();
  }, []);

  const handleCastElementalFireball = useCallback(() => {
    engineRef.current?.castElementalFireball();
  }, []);

  const handleCastElementalTalisman = useCallback(() => {
    engineRef.current?.castElementalTalisman();
  }, []);

  const handleCastElementalWindWalk = useCallback(() => {
    engineRef.current?.castElementalWindWalk();
  }, []);

  const handleCastElementalBoulder = useCallback(() => {
    engineRef.current?.castElementalBoulder();
  }, []);

  const handleSwordCount = useCallback((count: 12 | 36 | 108) => {
    engineRef.current?.setSwordCount(count);
  }, []);

  const handleTimeScale = useCallback((scale: number) => {
    engineRef.current?.setTimeScale(scale);
  }, []);

  const handleAppearance = useCallback((mode: 'voxel' | 'sculpted') => {
    setPlayerStyle(mode);
    setGlbError(null);
    engineRef.current?.setPlayerAppearance(mode);
  }, []);

  const handleGlbFileChange = useCallback(async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !engineRef.current) return;
    try {
      const buffer = await file.arrayBuffer();
      await engineRef.current.loadCustomPlayerGLB(buffer);
      setPlayerStyle('custom_glb');
      setGlbError(null);
    } catch {
      setGlbError('GLB 解析失敗，請確認模型格式');
      window.clearTimeout(glbErrTimerRef.current);
      glbErrTimerRef.current = window.setTimeout(() => setGlbError(null), 3200);
    }
  }, []);

  const handleToggleBgm = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const nextMuted = !engine.sound.bgmMuted;
    engine.sound.setBgmMuted(nextMuted);
    setBgmMuted(nextMuted);
  }, []);

  const handleBgmVolume = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const vol = parseFloat(e.target.value);
    const engine = engineRef.current;
    if (!engine) return;
    if (vol > 0 && engine.sound.bgmMuted) {
      engine.sound.setBgmMuted(false);
      setBgmMuted(false);
    }
    engine.sound.setBgmVolume(vol);
    setBgmVolume(vol);
  }, []);

  const handleToggleSfx = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = !engine.sound.sfxMuted;
    engine.sound.setSfxMuted(next);
    setSfxMuted(next);
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleRestart = useCallback(() => {
    setWaveToastLevel(null);
    setDamageFlashing(false);
    setTelemetryHistory(createInitialHistory());
    engineRef.current?.restart();
  }, []);

  const handleResetAchievements = useCallback(() => {
    engineRef.current?.achievements.resetAll();
    setUnlockedIds([]);
  }, []);

  const hpRatio = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const isLowHp = hpRatio <= 30;
  const isBgmOff = bgmMuted || bgmVolume === 0;
  const isXuanYin = hud.spellMode === 'xuanyin';
  const isZhenLing = hud.spellMode === 'zhenling';
  const isWuXing = hud.spellMode === 'wuxing';
  const isElemental = hud.spellMode === 'elemental';
  const formLabel =
    hud.transformForm === 'fansheng'
      ? '金剛明王（三頭六臂）'
      : hud.transformForm === 'tianpeng'
        ? '驚雷變：天鵬'
        : '驚雷變：真龍';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#06090e] text-[#e8f7f5]">
      {/* 獨立 WebGL 掛載層 */}
      <div
        ref={canvasMountRef}
        className="fixed inset-0 cursor-crosshair"
        aria-label="3D 御劍伏魔戰場"
      />

      {/* 時間法則邊緣金暈 */}
      <div
        className="fixed inset-0 pointer-events-none z-10 transition-opacity duration-300"
        style={{
          opacity: hud.timeScale < 1.0 ? 0.85 : 0,
          background:
            'radial-gradient(circle at center, transparent 58%, rgba(255, 216, 77, 0.18) 100%)',
        }}
      />

      {/* 幽冥煞魔功邊緣暗紫魔氣光暈 */}
      <div
        className="fixed inset-0 pointer-events-none z-10 transition-opacity duration-300"
        style={{
          opacity: isXuanYin ? 0.6 : 0,
          background:
            'radial-gradient(circle at center, transparent 62%, rgba(126, 34, 206, 0.22) 100%)',
        }}
      />

      {/* 妖靈與變身神通流邊緣真靈金輝 */}
      <div
        className="fixed inset-0 pointer-events-none z-10 transition-opacity duration-300"
        style={{
          opacity: isZhenLing ? 0.65 : 0,
          background:
            'radial-gradient(circle at center, transparent 60%, rgba(255, 200, 40, 0.2) 100%)',
        }}
      />

      {/* 逆轉五行+五蘊神光邊緣五彩幻暈 */}
      <div
        className="fixed inset-0 pointer-events-none z-10 transition-opacity duration-300"
        style={{
          opacity: isWuXing ? 0.6 : 0,
          background:
            'radial-gradient(circle at center, transparent 60%, rgba(34, 243, 230, 0.2) 100%)',
        }}
      />

      {/* 天地五行原生法術邊緣熾焰靈暈 */}
      <div
        className="fixed inset-0 pointer-events-none z-10 transition-opacity duration-300"
        style={{
          opacity: isElemental ? 0.58 : 0,
          background:
            'radial-gradient(circle at center, transparent 60%, rgba(255, 107, 43, 0.2) 100%)',
        }}
      />

      {/* 受擊邊緣紅閃 */}
      <div
        className="fixed inset-0 pointer-events-none z-10 transition-opacity duration-150"
        style={{
          opacity: damageFlashing ? 1 : 0,
          background:
            'radial-gradient(circle at center, transparent 48%, rgba(255, 45, 65, 0.58) 100%)',
        }}
      />

      {/* 頂部 HUD */}
      <header className="fixed top-4 left-1/2 -translate-x-1/2 z-20 flex items-stretch gap-3 w-[min(95vw,1040px)] pointer-events-none">
        {/* 左卡：依功法顯示 伏魔積分 / 煞魔怨氣值 / 大陣金幣 */}
        <div
          className={`flex-1 bg-[#0a1016]/90 rounded-xl px-4 py-2.5 shadow-[0_8px_28px_rgba(0,0,0,0.48)] flex flex-col justify-center gap-1 border ${
            isXuanYin
              ? 'border-[#a855f7]/35'
              : isZhenLing
                ? 'border-[#ffd84d]/40'
                : isWuXing
                  ? 'border-[#22f3e6]/40'
                  : isElemental
                    ? 'border-[#ff6b2b]/40'
                    : 'border-[#58fcec]/25'
          }`}
        >
          <div className="flex items-baseline justify-between gap-2 text-xs tracking-wider text-[#8ea9a8]">
            <span>{isXuanYin ? '煞魔怨氣值' : isWuXing ? '大陣金幣' : '伏魔積分'}</span>
            <span className="text-[11px] opacity-80 font-mono-num">
              {isXuanYin
                ? `積分 ${hud.score.toLocaleString()}`
                : isWuXing
                  ? `穩定度 ${hud.arrayStability}%`
                  : isZhenLing
                    ? '真靈神通'
                    : isElemental
                      ? hud.fireballTripleUnlocked
                        ? '三連發火彈'
                        : '天地五行'
                      : 'Score'}
            </span>
          </div>
          <div
            className={`font-mono-num text-[clamp(20px,2.2vw,24px)] font-extrabold tracking-wide ${
              isXuanYin
                ? 'text-[#c084fc]'
                : isWuXing
                  ? 'text-[#22f3e6]'
                  : isElemental
                    ? 'text-[#ff8a3d]'
                    : 'text-[#ffd84d]'
            }`}
          >
            {isXuanYin
              ? hud.resentment.toLocaleString()
              : isWuXing
                ? hud.arrayCoins.toLocaleString()
                : hud.score.toLocaleString()}
          </div>
        </div>

        {/* 中卡：沈青川生命值（＋血祭充能 / 真靈威壓 / 神光充能與陣法穩定度） */}
        <div
          className={`flex-[1.65] bg-[#0a1016]/90 rounded-xl px-4 py-2.5 shadow-[0_8px_28px_rgba(0,0,0,0.48)] flex flex-col justify-center gap-1.5 border ${
            isXuanYin
              ? 'border-[#a855f7]/35'
              : isZhenLing
                ? 'border-[#ffd84d]/40'
                : isWuXing
                  ? 'border-[#22f3e6]/40'
                  : 'border-[#58fcec]/25'
          }`}
        >
          <div className="flex items-baseline justify-between gap-2 text-xs tracking-wider text-[#8ea9a8]">
            <span>沈青川生命值</span>
            <span
              className={`font-mono-num text-sm font-bold whitespace-nowrap ${
                isLowHp ? 'text-[#ff6b7a]' : 'text-[#a7f3d0]'
              }`}
            >
              {isLowHp ? `危急 · ${hud.hp} / ${hud.maxHp}` : `${hud.hp} / ${hud.maxHp}`}
            </span>
          </div>
          <div className="w-full h-2.5 bg-white/10 rounded-full overflow-hidden border border-white/10">
            <div
              className="h-full rounded-full transition-[width] duration-200 ease-out"
              style={{
                width: `${hpRatio}%`,
                background: isLowHp
                  ? 'linear-gradient(90deg, #b91c1c, #ff4757)'
                  : 'linear-gradient(90deg, #10b981, #58fcec)',
              }}
            />
          </div>
          {isXuanYin && (
            <div className="flex items-center gap-2 pt-0.5">
              <span className="text-[11px] text-[#f87171] whitespace-nowrap">血祭充能</span>
              <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-150"
                  style={{
                    width: `${hud.bloodCharge}%`,
                    background: 'linear-gradient(90deg, #991b1b, #ef4444)',
                  }}
                />
              </div>
              <span className="font-mono-num text-[11px] font-bold text-[#fca5a5] w-9 text-right">
                {hud.bloodCharge}%
              </span>
            </div>
          )}
          {isZhenLing && (
            <div className="flex items-center gap-2 pt-0.5">
              <span className="text-[11px] text-[#ffd84d] whitespace-nowrap">真靈威壓 (2s)</span>
              <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-100"
                  style={{
                    width: `${hud.pressureProgress}%`,
                    background: 'linear-gradient(90deg, #d97706, #ffd84d)',
                  }}
                />
              </div>
              <span className="font-mono-num text-[11px] font-bold text-[#fde68a] w-9 text-right">
                {hud.pressureProgress}%
              </span>
            </div>
          )}
          {isWuXing && (
            <div className="flex items-center gap-2 pt-0.5">
              <span className="text-[11px] text-[#22f3e6] whitespace-nowrap">神光充能</span>
              <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-150"
                  style={{
                    width: `${hud.magneticCharge}%`,
                    background:
                      'linear-gradient(90deg, #facc15, #22f3e6, #3b82f6, #ef4444)',
                  }}
                />
              </div>
              <span className="font-mono-num text-[11px] font-bold text-[#a5f3fc] w-9 text-right">
                {hud.magneticCharge}%
              </span>
            </div>
          )}
              {isElemental && (
                <div className="flex items-center gap-2 pt-0.5">
                  <span className="text-[11px] text-[#ff8a3d] whitespace-nowrap">
                    {hud.windBuffRemaining > 0
                      ? `御風疾行 ${hud.windBuffRemaining}s`
                      : hud.fireballTripleUnlocked
                        ? '火彈術：三連發已解鎖'
                        : `三連發進度 (${Math.min(20, hud.kills)}/20)`}
                  </span>
                  <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-[width] duration-150"
                      style={{
                        width:
                          hud.windBuffRemaining > 0
                            ? `${Math.min(100, (hud.windBuffRemaining / 5) * 100)}%`
                            : `${Math.min(100, (hud.kills / 20) * 100)}%`,
                        background:
                          hud.windBuffRemaining > 0
                            ? 'linear-gradient(90deg, #38bdf8, #e0f2fe)'
                            : 'linear-gradient(90deg, #ea580c, #facc15)',
                      }}
                    />
                  </div>
                </div>
              )}
        </div>

        {/* 右卡：擊殺妖獸數 ＋ 即時重玩按鈕 */}
        <div
          className={`flex-1 bg-[#0a1016]/90 rounded-xl px-4 py-2.5 shadow-[0_8px_28px_rgba(0,0,0,0.48)] flex items-center justify-between gap-3 border ${
            isXuanYin
              ? 'border-[#a855f7]/35'
              : isZhenLing
                ? 'border-[#ffd84d]/40'
                : isWuXing
                  ? 'border-[#22f3e6]/40'
                  : isElemental
                    ? 'border-[#ff6b2b]/40'
                    : 'border-[#58fcec]/25'
          }`}
        >
          <div className="flex flex-col justify-center gap-0.5">
            <div className="text-xs tracking-wider text-[#8ea9a8]">擊殺妖獸</div>
            <div
              className={`font-mono-num text-[clamp(20px,2.2vw,24px)] font-extrabold tracking-wide ${
                isXuanYin
                  ? 'text-[#f87171]'
                  : isZhenLing
                    ? 'text-[#ffd84d]'
                    : isWuXing
                      ? 'text-[#22f3e6]'
                      : isElemental
                        ? 'text-[#ff8a3d]'
                        : 'text-[#58fcec]'
              }`}
            >
              {hud.kills.toLocaleString()}
            </div>
          </div>

          <button
            type="button"
            onClick={handleRestart}
            title="立即重新開局"
            className="interactive-ui pointer-events-auto h-9 px-3 rounded-lg border border-white/15 bg-white/5 hover:bg-white/12 text-xs font-bold text-[#cde5e3] hover:text-[#ffd84d] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>重玩</span>
          </button>
        </div>
      </header>

      {/* 上方精緻法相變身技能列（選擇「妖靈與變身神通流」時顯示，含 4 真靈本命大招） */}
      {isZhenLing && (
        <div className="interactive-ui fixed top-[104px] left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 bg-[#0a1016]/92 border border-[#ffd84d]/40 rounded-xl shadow-[0_10px_30px_rgba(0,0,0,0.65)]">
          {(
            [
              { id: 'fansheng', label: '施展：金剛明王（三頭六臂）' },
              { id: 'tianpeng', label: '驚雷變：天鵬' },
              { id: 'zhenlong', label: '驚雷變：真龍' },
            ] as const
          ).map((btn) => {
            const active = hud.transformForm === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => handleTransformForm(btn.id)}
                className={`px-3 py-1.5 text-xs font-extrabold rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 ${
                  active
                    ? 'bg-gradient-to-r from-[#ffd84d] to-[#f59e0b] text-[#1c1000] shadow-[0_0_16px_rgba(255,216,77,0.45)]'
                    : 'bg-white/5 border border-[#ffd84d]/25 text-[#fde68a] hover:bg-[#ffd84d]/15'
                }`}
              >
                <Crown className="w-3.5 h-3.5" />
                <span>{btn.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={handleCastZhenLingUltimate}
            disabled={hud.ultimateCooldown > 0}
            title="鍵盤 4：天鵬變射出72道金色羽刃 / 真龍變引發全螢幕網格地裂與金色光柱"
            className={`px-3 py-1.5 text-xs font-extrabold rounded-lg whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 ${
              hud.ultimateCooldown > 0
                ? 'bg-white/5 border border-white/15 text-[#8ea9a8] cursor-not-allowed'
                : 'bg-gradient-to-r from-[#f59e0b] to-[#ef4444] text-white cursor-pointer shadow-[0_0_16px_rgba(245,158,11,0.5)]'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>
              {hud.ultimateCooldown > 0
                ? `本命大招 (${hud.ultimateCooldown}s)`
                : hud.transformForm === 'tianpeng'
                  ? '本命大招 [4]：72羽刃'
                  : hud.transformForm === 'zhenlong'
                    ? '本命大招 [4]：地裂金柱'
                    : '本命大招 [4]：真魔震壓'}
            </span>
          </button>
        </div>
      )}

      {/* 上方天地五行原生法術快捷列 */}
      {isElemental && (
        <div className="interactive-ui fixed top-[104px] left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 bg-[#0a1016]/92 border border-[#ff6b2b]/40 rounded-xl shadow-[0_10px_30px_rgba(0,0,0,0.65)]">
          <button
            type="button"
            onClick={handleCastElementalFireball}
            title="滑鼠左鍵或鍵盤 1 發射火彈術；擊殺達 20 隻自動升級三連發火彈術"
            className="px-3 py-1.5 text-xs font-extrabold rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 bg-gradient-to-r from-[#ea580c] to-[#f59e0b] text-white shadow-[0_0_14px_rgba(234,88,12,0.45)]"
          >
            <Flame className="w-3.5 h-3.5" />
            <span>
              {hud.fireballTripleUnlocked ? '三連發火彈 [左鍵/1]' : '火彈術 [左鍵/1]'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleCastElementalTalisman}
            disabled={hud.talismanCooldown > 0}
            title="鍵盤 2：發射黃底紅字定神符，命中後定身妖獸 3 秒並飄出「定！」字"
            className={`px-3 py-1.5 text-xs font-extrabold rounded-lg whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 ${
              hud.talismanCooldown > 0
                ? 'bg-white/5 border border-white/15 text-[#8ea9a8] cursor-not-allowed'
                : 'bg-gradient-to-r from-[#facc15] to-[#eab308] text-[#1c1000] cursor-pointer shadow-[0_0_14px_rgba(250,204,21,0.4)]'
            }`}
          >
            <ScrollText className="w-3.5 h-3.5" />
            <span>
              {hud.talismanCooldown > 0 ? `定神符 (${hud.talismanCooldown}s)` : '定神符 [2]'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleCastElementalWindWalk}
            title="鍵盤 3：開啟御風術，移動速度 +100% 持續 5 秒並噴發腳底白色風刃"
            className={`px-3 py-1.5 text-xs font-extrabold rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 ${
              hud.windBuffRemaining > 0
                ? 'bg-gradient-to-r from-[#38bdf8] to-[#bae6fd] text-[#051a24] shadow-[0_0_16px_rgba(56,189,248,0.5)]'
                : 'bg-white/5 border border-[#38bdf8]/40 text-[#bae6fd] hover:bg-[#38bdf8]/15'
            }`}
          >
            <Wind className="w-3.5 h-3.5" />
            <span>
              {hud.windBuffRemaining > 0
                ? `御風疾行 (${hud.windBuffRemaining}s)`
                : '御風術 [3]'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleCastElementalBoulder}
            disabled={hud.boulderCooldown > 0}
            title="鍵盤 4 / R / 右鍵輕點：召喚高空巨石砸落地面，造成大範圍重擊並觸發相機劇烈震動"
            className={`px-3 py-1.5 text-xs font-extrabold rounded-lg whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 ${
              hud.boulderCooldown > 0
                ? 'bg-white/5 border border-white/15 text-[#8ea9a8] cursor-not-allowed'
                : 'bg-gradient-to-r from-[#92400e] to-[#d97706] text-white cursor-pointer shadow-[0_0_14px_rgba(217,119,6,0.45)]'
            }`}
          >
            <Mountain className="w-3.5 h-3.5" />
            <span>
              {hud.boulderCooldown > 0 ? `巨石術 (${hud.boulderCooldown}s)` : '巨石術 [4/R]'}
            </span>
          </button>
        </div>
      )}

      {/* 左上角可收合 60s 幀率與擊殺數趨勢圖 (Recharts) */}
      <PerformanceChart
        data={telemetryHistory}
        currentFps={hud.fps}
        currentKills={hud.kills}
      />

      {/* 清場難度提升提示 */}
      <div
        className={`fixed top-24 left-1/2 -translate-x-1/2 z-20 pointer-events-none transition-all duration-300 ${
          waveToastLevel !== null
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 -translate-y-2'
        }`}
      >
        <div className="px-8 py-2 bg-[#1e140a]/92 border-y border-[#ffd84d]/60 text-[15px] font-extrabold tracking-[0.12em] text-[#ffd84d] whitespace-nowrap">
          妖群盡滅！難度提升 Lv.{waveToastLevel ?? hud.difficultyLevel}（出怪速度 +15%）
        </div>
      </div>

      {/* 成就解鎖通知 */}
      <div
        className={`fixed top-24 right-4 z-20 pointer-events-none transition-all duration-300 ${
          achToast ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-4'
        }`}
      >
        {achToast && (
          <div className="bg-[#0d1620]/95 border border-[#ffd84d]/50 rounded-xl px-4 py-3 shadow-[0_10px_28px_rgba(0,0,0,0.6)] flex items-center gap-3 max-w-[300px]">
            <div className="w-8 h-8 rounded-lg bg-[#ffd84d]/15 border border-[#ffd84d]/40 flex items-center justify-center text-[#ffd84d] shrink-0">
              <Trophy className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[#ffd84d]">
                達成成就 · {achToast.title}
              </div>
              <div className="text-xs text-[#cde5e3]">{achToast.description}</div>
            </div>
          </div>
        )}
      </div>

      {/* 底部可收合控制列 */}
      <div
        className="fixed bottom-4 left-1/2 z-20 w-[min(97vw,1240px)] flex flex-col items-center transition-transform duration-200 ease-out"
        style={{
          transform: dockCollapsed
            ? 'translateX(-50%) translateY(calc(100% - 26px))'
            : 'translateX(-50%) translateY(0)',
        }}
      >
        <button
          type="button"
          onClick={() => setDockCollapsed((p) => !p)}
          title="收合或展開控制列 (快捷鍵 H)"
          className="interactive-ui flex items-center gap-1.5 px-3.5 py-1 text-xs font-medium text-[#a3c2c0] hover:text-[#58fcec] bg-[#0a1016]/92 border border-[#58fcec]/30 border-b-0 rounded-t-lg cursor-pointer whitespace-nowrap shrink-0"
        >
          {dockCollapsed ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
          <span>{dockCollapsed ? '展開陣列' : '收合陣列'}</span>
        </button>

        <div className="interactive-ui w-full bg-[#0a1016]/92 border border-[#58fcec]/30 rounded-xl px-4 py-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.68)] flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* 法術五選一（互斥，預設碧竹流雲劍） */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#8ea9a8] whitespace-nowrap">法術</span>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-white/5 border border-white/10 rounded-lg">
                <button
                  type="button"
                  onClick={() => handleSpellMode('qingzhu')}
                  className={`flex items-center gap-1 px-2 py-1 text-xs font-bold rounded-md cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    hud.spellMode === 'qingzhu'
                      ? 'bg-gradient-to-r from-[#58fcec] to-[#1fb8a6] text-[#041715]'
                      : 'text-[#cde5e3] hover:bg-white/10'
                  }`}
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>碧竹流雲劍</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSpellMode('xuanyin')}
                  className={`flex items-center gap-1 px-2 py-1 text-xs font-bold rounded-md cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    isXuanYin
                      ? 'bg-gradient-to-r from-[#a855f7] to-[#dc2626] text-white'
                      : 'text-[#cde5e3] hover:bg-white/10'
                  }`}
                >
                  <Skull className="w-3.5 h-3.5" />
                  <span>幽冥煞魔功</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSpellMode('zhenling')}
                  className={`flex items-center gap-1 px-2 py-1 text-xs font-bold rounded-md cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    isZhenLing
                      ? 'bg-gradient-to-r from-[#ffd84d] to-[#f59e0b] text-[#1c1000]'
                      : 'text-[#cde5e3] hover:bg-white/10'
                  }`}
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>妖靈變身</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSpellMode('wuxing')}
                  className={`flex items-center gap-1 px-2 py-1 text-xs font-bold rounded-md cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    isWuXing
                      ? 'bg-gradient-to-r from-[#22f3e6] via-[#3b82f6] to-[#facc15] text-[#041715]'
                      : 'text-[#cde5e3] hover:bg-white/10'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>逆轉五行</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSpellMode('elemental')}
                  className={`flex items-center gap-1 px-2 py-1 text-xs font-bold rounded-md cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    isElemental
                      ? 'bg-gradient-to-r from-[#ea580c] via-[#f59e0b] to-[#facc15] text-[#1c0c00]'
                      : 'text-[#cde5e3] hover:bg-white/10'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>天地五行</span>
                </button>
              </div>
            </div>

            {/* 依目前選用法術顯示專屬強化／技能控制 */}
            {hud.spellMode === 'qingzhu' ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#8ea9a8] whitespace-nowrap">劍陣</span>
                <div className="flex items-center gap-1 p-1 bg-white/5 border border-white/10 rounded-lg">
                  {([12, 36, 108] as const).map((tier) => {
                    const active = hud.swordTotal === tier;
                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => handleSwordCount(tier)}
                        className={`px-2.5 py-1 text-xs font-bold rounded-md cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? tier === 108
                              ? 'bg-gradient-to-r from-[#ffd84d] to-[#f39c12] text-[#1c1000]'
                              : 'bg-gradient-to-r from-[#58fcec] to-[#1fb8a6] text-[#041715]'
                            : 'text-[#cde5e3] hover:bg-white/10'
                        }`}
                      >
                        {tier === 108 ? '108把 滿配' : `${tier}把`}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : isXuanYin ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#c084fc] flex items-center gap-1 whitespace-nowrap">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>煞氣護體 400</span>
                </span>
                <button
                  type="button"
                  onClick={handleCastBloodSacrifice}
                  title="於準心釋放 200 顆血霧粒子與暗紅血光投影 (快捷鍵 R 或輕點右鍵)"
                  className={`flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-all ${
                    hud.bloodCharge >= 50
                      ? 'bg-gradient-to-r from-[#dc2626] to-[#991b1b] text-white border border-[#f87171]/60'
                      : 'bg-white/5 border border-[#dc2626]/40 text-[#fca5a5] hover:bg-[#dc2626]/20'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>魔道血祭 ({hud.bloodCharge}%)</span>
                </button>
              </div>
            ) : isZhenLing ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTriggerZhenLingPulse}
                  title="以沈青川為中心立即釋放金色真靈威壓震盪波，震飛萬妖 (快捷鍵 R 或輕點右鍵)"
                  className="flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 bg-gradient-to-r from-[#ffd84d] to-[#f59e0b] text-[#1c1000] border border-[#fde68a]/60 transition-all"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>真靈威壓 (R)</span>
                </button>
              </div>
            ) : isWuXing ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCastMagneticBurst}
                  title="引爆五蘊神光護罩震飛四周妖獸 (快捷鍵 R 或輕點右鍵)"
                  className="flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 bg-gradient-to-r from-[#22f3e6] to-[#3b82f6] text-[#041715] border border-[#a5f3fc]/60 transition-all"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>五蘊神光破 ({hud.magneticCharge}%)</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#ff8a3d] whitespace-nowrap">
                  {hud.fireballTripleUnlocked
                    ? '🔥 三連發火彈已覺醒'
                    : `火彈進階 ${Math.min(20, hud.kills)}/20`}
                </span>
              </div>
            )}

            {/* 沈青川時間法則 */}
            <div className="flex items-center gap-2">
              <span
                className="text-xs text-[#ffd84d] flex items-center gap-1 whitespace-nowrap"
                title="沈青川時間法則 (快捷鍵 T)"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>時間法則</span>
              </span>
              <div className="flex items-center gap-1 p-1 bg-white/5 border border-white/10 rounded-lg">
                {[
                  { scale: 1, label: '1x' },
                  { scale: 0.5, label: '0.5x' },
                  { scale: 0.2, label: '0.2x' },
                  { scale: 0.05, label: '0.05x' },
                ].map((opt) => {
                  const active = Math.abs(hud.timeScale - opt.scale) < 0.001;
                  return (
                    <button
                      key={opt.scale}
                      type="button"
                      onClick={() => handleTimeScale(opt.scale)}
                      className={`px-2 py-1 text-xs font-bold rounded-md cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? opt.scale < 1.0
                            ? 'bg-gradient-to-r from-[#ffd84d] to-[#f39c12] text-[#1c1000]'
                            : 'bg-white/20 text-[#e8f7f5]'
                          : 'text-[#cde5e3] hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 沈青川外觀切換 */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-white/5 border border-white/10 rounded-lg">
                <button
                  type="button"
                  onClick={() => handleAppearance('voxel')}
                  title="方案1：純代碼積木風沈青川（玉靈葫＋銀髮帶＋靛藍長袍）"
                  className={`px-2 py-1 text-xs font-bold rounded-md cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    playerStyle === 'voxel'
                      ? 'bg-gradient-to-r from-[#58fcec] to-[#1fb8a6] text-[#041715]'
                      : 'text-[#cde5e3] hover:bg-white/10'
                  }`}
                >
                  積木沈青川
                </button>
                <button
                  type="button"
                  onClick={() => handleAppearance('sculpted')}
                  title="方案2：純代碼劍仙長袍沈青川"
                  className={`px-2 py-1 text-xs font-bold rounded-md cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    playerStyle === 'sculpted'
                      ? 'bg-gradient-to-r from-[#58fcec] to-[#1fb8a6] text-[#041715]'
                      : 'text-[#cde5e3] hover:bg-white/10'
                  }`}
                >
                  劍仙沈青川
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="選取本機 .glb 模型替換沈青川外型"
                  className={`flex items-center gap-1 px-2 py-1 text-xs font-bold rounded-md cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    playerStyle === 'custom_glb'
                      ? 'bg-gradient-to-r from-[#ffd84d] to-[#f39c12] text-[#1c1000]'
                      : 'text-[#cde5e3] hover:bg-white/10'
                  }`}
                >
                  <Upload className="w-3 h-3" />
                  <span>GLB</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".glb,.gltf"
                  onChange={handleGlbFileChange}
                  className="hidden"
                />
              </div>
            </div>

            {/* 音樂 / 音效 / 成就 / 暫停 */}
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-1.5 h-8 px-2 rounded-lg border border-[#58fcec]/25 bg-white/5">
                <button
                  type="button"
                  onClick={handleToggleBgm}
                  className={`flex items-center gap-1 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    isBgmOff ? 'text-[#8ea9a8]' : 'text-[#58fcec]'
                  }`}
                >
                  <Music className="w-3.5 h-3.5" />
                  <span>{isBgmOff ? '關' : '開'}</span>
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={bgmMuted ? 0 : bgmVolume}
                  onChange={handleBgmVolume}
                  aria-label="背景音樂音量"
                  className="w-12 accent-[#58fcec] cursor-pointer"
                />
              </div>

              <button
                type="button"
                onClick={handleToggleSfx}
                title="靜音/開啟音效"
                className={`h-8 px-2 rounded-lg border flex items-center justify-center cursor-pointer shrink-0 ${
                  sfxMuted
                    ? 'border-white/15 bg-white/5 text-[#8ea9a8]'
                    : 'border-[#58fcec]/25 bg-white/5 text-[#58fcec]'
                }`}
              >
                {sfxMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                title="查看玩法說明、五大法術殺敵效果與妖魔敵人圖鑑"
                className="h-8 px-2.5 rounded-lg border border-[#58fcec]/35 bg-[#58fcec]/10 hover:bg-[#58fcec]/20 text-[#58fcec] text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>玩法圖鑑</span>
              </button>

              <button
                type="button"
                onClick={() => setAchModalOpen(true)}
                className="font-mono-num h-8 px-2.5 rounded-lg border border-[#ffd84d]/35 bg-[#ffd84d]/10 text-[#ffd84d] text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>
                  {unlockedIds.length}/{ACHIEVEMENT_DEFINITIONS.length}
                </span>
              </button>

              <button
                type="button"
                onClick={handleTogglePause}
                title="快捷鍵 P / Space / Esc"
                className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                  hud.isPaused
                    ? 'bg-gradient-to-r from-[#ffd84d] to-[#e67e22] text-[#1c1000]'
                    : 'border border-[#58fcec]/25 bg-white/5 text-[#58fcec]'
                }`}
              >
                {hud.isPaused ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>繼續</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>暫停</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 遙測與操作提示 */}
          <div className="font-mono-num flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10 text-xs text-[#8ea9a8]">
            <div className="flex flex-wrap items-center gap-2.5">
              <span>
                難度 <strong className="text-[#ffd84d]">Lv.{hud.difficultyLevel}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                出怪速率{' '}
                <strong className="text-[#ffd84d]">{hud.spawnSpeedMultiplier.toFixed(2)}x</strong>
              </span>
              <span aria-hidden="true">·</span>
              {hud.spellMode === 'qingzhu' ? (
                <span>
                  護體飛劍{' '}
                  <strong className="text-[#58fcec]">
                    {hud.swordReady} / {hud.swordTotal}
                  </strong>{' '}
                  (單發 {hud.swordBatch})
                </span>
              ) : isXuanYin ? (
                <span>
                  煞魔怨氣 <strong className="text-[#c084fc]">{hud.resentment}</strong> · 血祭{' '}
                  <strong className="text-[#f87171]">{hud.bloodCharge}%</strong>
                </span>
              ) : isZhenLing ? (
                <span>
                  法相 <strong className="text-[#ffd84d]">{formLabel}</strong> · 威壓{' '}
                  <strong className="text-[#fde68a]">{hud.pressureProgress}%</strong>
                </span>
              ) : isWuXing ? (
                <span>
                  陣法穩定度 <strong className="text-[#22f3e6]">{hud.arrayStability}%</strong> · 大陣金幣{' '}
                  <strong className="text-[#ffd84d]">{hud.arrayCoins}</strong>
                </span>
              ) : (
                <span>
                  火彈型態{' '}
                  <strong className="text-[#ff8a3d]">
                    {hud.fireballTripleUnlocked ? '三連發扇射' : '單發火彈'}
                  </strong>{' '}
                  · 御風{' '}
                  <strong className="text-[#38bdf8]">
                    {hud.windBuffRemaining > 0 ? `${hud.windBuffRemaining}s` : '就緒'}
                  </strong>
                </span>
              )}
              <span aria-hidden="true">·</span>
              <span>
                連續無傷 <strong className="text-[#a7f3d0]">{hud.noDamageSeconds}s</strong>
              </span>
              {glbError && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#ff6b7a]">{glbError}</span>
                </>
              )}
            </div>
            <div className="text-[#a3c2c0]">
              {isXuanYin
                ? 'WASD 流雲步移動 · 左鍵幽冥鬼首 · 右鍵輕點/R 魔道血祭 · 右鍵拖曳 360°旋轉 · T 時間法則'
                : isZhenLing
                  ? 'WASD 流雲步 · 每2秒金色震盪波 · 1/2/3 切換法相 · 4 本命大招(72羽刃/地裂金柱) · R 主動震壓'
                  : isWuXing
                    ? 'WASD 流雲步 · 左鍵部署逆轉五行陣(緩速60%) · 五蘊神光罩自動60°偏折彈幕 · R 神光破'
                    : isElemental
                      ? 'WASD 移動 · 左鍵/1 火彈術(20殺三連發) · 2 定神符 · 3 御風術(+100%移速) · 4/R 巨石術(震動)'
                      : 'WASD 流雲步移動 · 左鍵發射飛劍 · 右鍵拖曳/Shift+左鍵 360°旋轉 · 滾輪縮放 · T 時間法則'}
            </div>
          </div>
        </div>
      </div>

      {/* 成就彈窗 */}
      {achModalOpen && (
        <div className="interactive-ui fixed inset-0 z-40 flex items-center justify-center bg-[#04080e]/75">
          <div className="w-[min(92vw,440px)] bg-[#0c141c]/95 border border-[#ffd84d]/40 rounded-2xl p-6 shadow-[0_24px_60px_rgba(0,0,0,0.82)]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display-serif text-lg font-bold text-[#ffd84d] flex items-center gap-2">
                <Trophy className="w-5 h-5" />
                <span>
                  伏魔修仙成就 ({unlockedIds.length}/{ACHIEVEMENT_DEFINITIONS.length})
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setAchModalOpen(false)}
                className="h-8 w-8 rounded-lg border border-[#58fcec]/25 bg-white/5 text-[#58fcec] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-col gap-2.5 mb-5">
              {ACHIEVEMENT_DEFINITIONS.map((ach) => {
                const unlocked = unlockedIds.includes(ach.id);
                return (
                  <div
                    key={ach.id}
                    className={`rounded-xl px-3.5 py-3 border ${
                      unlocked
                        ? 'bg-[#ffd84d]/10 border-[#ffd84d]/45 opacity-100'
                        : 'bg-white/5 border-white/10 opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-bold ${
                          unlocked ? 'text-[#ffd84d]' : 'text-[#cde5e3]'
                        }`}
                      >
                        {ach.title}
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          unlocked ? 'text-[#58fcec]' : 'text-[#8ea9a8]'
                        }`}
                      >
                        {unlocked ? '已達成' : '未達成'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#8ea9a8]">{ach.description}</p>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleResetAchievements}
                className="h-9 px-3 rounded-lg border border-white/15 bg-white/5 text-[#8ea9a8] hover:text-[#e8f7f5] text-xs font-semibold cursor-pointer"
              >
                重設紀錄
              </button>
              <button
                type="button"
                onClick={() => setAchModalOpen(false)}
                className="px-5 py-2 rounded-xl text-sm font-bold tracking-wider text-[#051614] bg-gradient-to-r from-[#58fcec] to-[#20c997] cursor-pointer"
              >
                返回戰場
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 暫停彈窗 */}
      {hud.isPaused && !hud.isGameOver && (
        <div className="interactive-ui fixed inset-0 z-40 flex items-center justify-center bg-[#04080e]/75">
          <div className="w-[min(90vw,380px)] bg-[#0c141c]/95 border border-[#58fcec]/35 rounded-2xl p-7 text-center shadow-[0_24px_60px_rgba(0,0,0,0.82)]">
            <h2 className="font-display-serif text-2xl font-bold tracking-[0.2em] text-[#58fcec] mb-2">
              劍陣封靈・暫停中
            </h2>
            <p className="text-xs text-[#8ea9a8] mb-6">
              點擊下方按鈕或按 P / 空白鍵 / Esc 繼續伏魔
            </p>
            <button
              type="button"
              onClick={handleTogglePause}
              className="w-full py-3 px-6 rounded-xl text-[15px] font-bold tracking-[0.15em] text-[#051614] bg-gradient-to-r from-[#58fcec] to-[#20c997] cursor-pointer"
            >
              繼續御劍
            </button>
          </div>
        </div>
      )}

      {/* 結算彈窗 */}
      {hud.isGameOver && (
        <div className="interactive-ui fixed inset-0 z-40 flex items-center justify-center bg-[#04080e]/80">
          <div className="w-[min(92vw,440px)] bg-[#0c141c]/95 border border-[#58fcec]/35 rounded-2xl p-7 text-center shadow-[0_24px_60px_rgba(0,0,0,0.82)]">
            <div className="text-xs tracking-[0.25em] text-[#ff4757] font-bold mb-1.5">
              陣破靈竭
            </div>
            <h2 className="font-display-serif text-[28px] font-bold text-[#e8f7f5] mb-5">
              沈青川重傷遁走
            </h2>
            <div className="font-mono-num grid grid-cols-2 gap-3 mb-6">
              <div className="col-span-2 bg-white/5 border border-white/10 rounded-xl p-3.5">
                <div className="text-xs text-[#8ea9a8] mb-1">
                  {isXuanYin ? '最終煞魔怨氣值' : '最終伏魔積分'}
                </div>
                <div className="text-[32px] font-extrabold text-[#ffd84d]">
                  {(isXuanYin ? hud.resentment : hud.score).toLocaleString()}
                </div>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
                <div className="text-xs text-[#8ea9a8] mb-1">擊殺妖獸數</div>
                <div className="text-2xl font-extrabold text-[#58fcec]">
                  {hud.kills.toLocaleString()}
                </div>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
                <div className="text-xs text-[#8ea9a8] mb-1">最高難度 · 堅守</div>
                <div className="text-xl font-extrabold text-[#58fcec]">
                  Lv.{hud.difficultyLevel} · {hud.elapsedSeconds}s
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRestart}
              className="w-full py-3 px-6 rounded-xl text-[15px] font-bold tracking-[0.15em] text-[#051614] bg-gradient-to-r from-[#58fcec] to-[#20c997] flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>重新開始</span>
            </button>
          </div>
        </div>
      )}
      {/* 玩法說明與法術敵人圖鑑彈窗 */}
      <GuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
