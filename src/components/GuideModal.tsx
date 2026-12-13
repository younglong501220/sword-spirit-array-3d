import { BookOpen, Compass, Crown, Flame, ShieldAlert, Skull, Swords, X } from 'lucide-react';
import { useState } from 'react';

interface GuideModalProps {
  open: boolean;
  onClose: () => void;
}

type GuideTab = 'compendium' | 'gameplay' | 'enemies';

export function GuideModal({ open, onClose }: GuideModalProps) {
  const [tab, setTab] = useState<GuideTab>('compendium');

  if (!open) return null;

  return (
    <div className="interactive-ui fixed inset-0 z-50 flex items-center justify-center bg-[#04080e]/82 p-4">
      <div className="w-[min(95vw,920px)] max-h-[89vh] flex flex-col bg-[#0c141c]/98 border border-[#58fcec]/35 rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.88)] overflow-hidden">
        {/* 頂部標題列 */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-[#58fcec]" />
            <h2 className="font-display-serif text-lg font-bold tracking-wider text-[#e8f7f5]">
              《3D 御劍伏魔錄》修仙指南與圖鑑
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉圖鑑"
            className="h-8 w-8 rounded-lg border border-[#58fcec]/25 bg-white/5 hover:bg-white/12 text-[#58fcec] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 分頁導覽列 */}
        <div className="flex flex-wrap items-center gap-2 px-6 py-3 border-b border-white/10 bg-white/[0.02]">
          <button
            type="button"
            onClick={() => setTab('compendium')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              tab === 'compendium'
                ? 'bg-gradient-to-r from-[#58fcec] to-[#1fb8a6] text-[#041715]'
                : 'bg-white/5 border border-white/10 text-[#cde5e3] hover:bg-white/10'
            }`}
          >
            修仙法術與妖魔圖鑑
          </button>
          <button
            type="button"
            onClick={() => setTab('enemies')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              tab === 'enemies'
                ? 'bg-gradient-to-r from-[#dc2626] to-[#9333ea] text-white'
                : 'bg-white/5 border border-white/10 text-[#cde5e3] hover:bg-white/10'
            }`}
          >
            妖魔荒獸弱點速查 (6種)
          </button>
          <button
            type="button"
            onClick={() => setTab('gameplay')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              tab === 'gameplay'
                ? 'bg-gradient-to-r from-[#ffd84d] to-[#f59e0b] text-[#1c1000]'
                : 'bg-white/5 border border-white/10 text-[#cde5e3] hover:bg-white/10'
            }`}
          >
            基本玩法與按鍵說明
          </button>
        </div>

        {/* 內容捲動區 */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-sm leading-relaxed text-[#cde5e3]">
          {tab === 'compendium' && (
            <div className="space-y-5">
              {/* 五大流派總覽 */}
              <div className="space-y-3.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="text-sm font-extrabold tracking-wider text-[#58fcec]">
                    五大互斥修仙流派：技能機制 × 殺敵特效 × 實戰策略
                  </h3>
                  <span className="text-[11px] text-[#8ea9a8]">
                    底部控制列可隨時無縫切換流派
                  </span>
                </div>

                {/* 1. 青霄劍訣（碧竹流雲劍） */}
                <div className="rounded-xl border border-[#58fcec]/35 bg-[#58fcec]/[0.04] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-[#58fcec] font-bold text-base">
                      <Swords className="w-4 h-4" />
                      <span>一、青霄劍訣（碧竹流雲劍陣 · 預設劍修）</span>
                    </div>
                    <span className="text-xs px-2.5 py-0.5 rounded bg-[#58fcec]/15 text-[#58fcec] font-mono-num">
                      左鍵齊射 · 右鍵/T 時間法則 · 12/36/108把
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    <div className="bg-black/25 rounded-lg p-2.5 border border-white/5 space-y-1">
                      <div className="font-bold text-[#e8f7f5]">技能效果與殺敵表現</div>
                      <p className="text-[#a3c2c0]">
                        • <strong className="text-white">三環護體劍陣：</strong>可切換 12 / 36 / 108 把飛劍隨沈青川走位旋轉，點擊左鍵即朝準心齊射多把飛劍並自動鎖定返航。<br />
                        • <strong className="text-white">破魔天雷爆發：</strong>飛劍貫穿敵身時引動 96 道金色神雷電弧與爆裂火星，暴擊時閃現高亮度電光。<br />
                        • <strong className="text-white">時間法則（T / 右鍵）：</strong>展開腳底金色時間輪盤，將全場妖魔流速降至 0.5x / 0.2x / 0.05x。
                      </p>
                    </div>
                    <div className="bg-black/25 rounded-lg p-2.5 border border-[#58fcec]/20 space-y-1">
                      <div className="font-bold text-[#ffd84d]">實戰殺敵策略</div>
                      <p className="text-[#b5cecc]">
                        • 面對高速突襲的 <strong className="text-[#fbbf24]">陰冥妖狐</strong> 與 <strong className="text-[#c084fc]">修羅血翼魔</strong>，優先切換 <strong className="text-[#58fcec]">108 把滿配劍陣</strong> 擴大單輪齊射覆蓋面。<br />
                        • 當 <strong className="text-[#f87171]">深淵骨魔將</strong> 或 <strong className="text-[#fb923c]">荒古暴龍王</strong> 逼近包夾時，立即按 <kbd className="px-1 rounded bg-white/10">T</kbd> 啟動 0.2x 時間法則緩速敵群，繞背齊射神雷點殺。
                      </p>
                    </div>
                  </div>
                </div>

                {/* 2. 幽冥煞魔功 */}
                <div className="rounded-xl border border-[#a855f7]/35 bg-[#a855f7]/[0.05] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-[#c084fc] font-bold text-base">
                      <Skull className="w-4 h-4" />
                      <span>二、幽冥煞魔功（魔道怨魂血祭流）</span>
                    </div>
                    <span className="text-xs px-2.5 py-0.5 rounded bg-[#a855f7]/15 text-[#e9d5ff] font-mono-num">
                      自動煞氣護體 · 左鍵鬼首 · 右鍵/R 血祭
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    <div className="bg-black/25 rounded-lg p-2.5 border border-white/5 space-y-1">
                      <div className="font-bold text-[#e8f7f5]">技能效果與殺敵表現</div>
                      <p className="text-[#a3c2c0]">
                        • <strong className="text-white">煞氣護體（400 螺線粒子）：</strong>深紫與漆黑粒子沿對數螺線自沈青川腳底高速旋升，自動灼傷貼身妖魔。<br />
                        • <strong className="text-white">幽冥鬼首（左鍵）：</strong>凝聚雙眼泛綠幽火的 3D 巨型鬼首衝向鼠標點撕咬，撞擊即時爆裂。<br />
                        • <strong className="text-white">魔道血祭（右鍵 / R）：</strong>炸開 200 顆 HSL 變色血霧粒子群，並投影暗紅點光源映照戰場與柵欄。
                      </p>
                    </div>
                    <div className="bg-black/25 rounded-lg p-2.5 border border-[#a855f7]/25 space-y-1">
                      <div className="font-bold text-[#fca5a5]">實戰殺敵策略</div>
                      <p className="text-[#b5cecc]">
                        • 利用 <strong className="text-white">WASD 流雲步</strong> 在怪群邊緣繞圈，讓鬼首貫穿直線上成串的 <strong className="text-[#58fcec]">迅猛龍</strong> 與 <strong className="text-[#34d399]">幽毒魔蠍妖</strong>，快速積累怨氣與血祭充能。<br />
                        • 血祭充能 ≥ 50% 時爆破半徑擴增至 6.8 格，引怪聚堆後按 <kbd className="px-1 rounded bg-white/10">R</kbd> 一鍵清場並回充能量循環。
                      </p>
                    </div>
                  </div>
                </div>

                {/* 3. 真靈變身（妖靈與變身神通流） */}
                <div className="rounded-xl border border-[#ffd84d]/35 bg-[#ffd84d]/[0.05] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-[#ffd84d] font-bold text-base">
                      <Crown className="w-4 h-4" />
                      <span>三、真靈變身（金剛明王 / 驚雷十二變）</span>
                    </div>
                    <span className="text-xs px-2.5 py-0.5 rounded bg-[#ffd84d]/15 text-[#fde68a] font-mono-num">
                      1/2/3 換法相 · 4 本命大招 · R 真靈威壓
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    <div className="bg-black/25 rounded-lg p-2.5 border border-white/5 space-y-1">
                      <div className="font-bold text-[#e8f7f5]">技能效果與殺敵表現</div>
                      <p className="text-[#a3c2c0]">
                        • <strong className="text-white">三尊金色法相（1/2/3）：</strong>背後浮現半透明發光金剛明王（三頭六臂）、天鵬或真龍虛影。<br />
                        • <strong className="text-white">真靈威壓（每 2 秒自動 / R）：</strong>向外擴散金色 Billboard 震盪波，以物理衝量將妖魔震飛騰空並落地。<br />
                        • <strong className="text-white">本命大招（4）：</strong>天鵬變齊射 <strong className="text-[#fde68a]">72 道旋轉金色羽刃</strong>；真龍變引發 <strong className="text-[#fde68a]">18 道全場網格地裂與 9 柱升騰金色光柱</strong>。
                      </p>
                    </div>
                    <div className="bg-black/25 rounded-lg p-2.5 border border-[#ffd84d]/25 space-y-1">
                      <div className="font-bold text-[#fde68a]">實戰殺敵策略</div>
                      <p className="text-[#b5cecc]">
                        • <strong className="text-white">雙形態交替清場：</strong>遭遇四面散開的高速妖怪（妖狐／血翼魔）時切 <kbd className="px-1 rounded bg-white/10">2</kbd> 天鵬變放 <kbd className="px-1 rounded bg-white/10">4</kbd> 用 72 羽刃無死角收割；遭遇重甲精英（骨魔將／暴龍王）壓境時切 <kbd className="px-1 rounded bg-white/10">3</kbd> 真龍變踩出地裂金柱爆殺。<br />
                        • 每當敵人逼近攻擊距離，善用自動每 2 秒與手動 <kbd className="px-1 rounded bg-white/10">R</kbd> 震盪波彈開敵陣保持零傷。
                      </p>
                    </div>
                  </div>
                </div>

                {/* 4. 逆轉五行（＋五蘊神光） */}
                <div className="rounded-xl border border-[#22f3e6]/35 bg-[#22f3e6]/[0.04] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-[#22f3e6] font-bold text-base">
                      <Compass className="w-4 h-4" />
                      <span>四、逆轉五行 ＋ 五蘊神光（極座標大陣與反彈護罩）</span>
                    </div>
                    <span className="text-xs px-2.5 py-0.5 rounded bg-[#22f3e6]/15 text-[#a5f3fc] font-mono-num">
                      左鍵布陣 · 自動60°磁力偏折 · R 神光破
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    <div className="bg-black/25 rounded-lg p-2.5 border border-white/5 space-y-1">
                      <div className="font-bold text-[#e8f7f5]">技能效果與殺敵表現</div>
                      <p className="text-[#a3c2c0]">
                        • <strong className="text-white">逆轉五行陣（左鍵）：</strong>即時 GPU 極座標繪製五色法陣（最多 2 座並存），敵人踏入移速強降 60%、全身泛五彩壓制流光並跳出「困陣」持續扣血。<br />
                        • <strong className="text-white">五蘊神光護罩（常駐）：</strong>3D Perlin 噪點護罩球體將遠程魔彈軌跡瞬間 <strong className="text-white">偏折 60° 彈飛</strong>，觸發球面 Shader Ripple 與五彩粒子，反彈命中敵人造成暴擊並掉落大陣金幣。
                      </p>
                    </div>
                    <div className="bg-black/25 rounded-lg p-2.5 border border-[#22f3e6]/25 space-y-1">
                      <div className="font-bold text-[#a5f3fc]">實戰殺敵策略</div>
                      <p className="text-[#b5cecc]">
                        • <strong className="text-white">雙陣重疊卡點：</strong>於沈青川腳邊與前方必經路徑錯落部署兩座逆轉五行陣，讓高移速的 <strong className="text-[#fbbf24]">陰冥妖狐</strong> 陷入 60% 緩速泥淖。<br />
                        • 護罩自動偏折彈幕反殺外圍怪物的同時，待大陣困住大量敵人且神光充能 ≥ 40% 時按 <kbd className="px-1 rounded bg-white/10">R</kbd> 施放「五蘊神光破」集中震殺收尾。
                      </p>
                    </div>
                  </div>
                </div>

                {/* 5. 天地五行原生法術 */}
                <div className="rounded-xl border border-[#ff6b2b]/40 bg-[#ff6b2b]/[0.05] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-[#ff8a3d] font-bold text-base">
                      <Flame className="w-4 h-4" />
                      <span>五、天地五行原生法術（經典五行連招流）</span>
                    </div>
                    <span className="text-xs px-2.5 py-0.5 rounded bg-[#ff6b2b]/20 text-[#fed7aa] font-mono-num">
                      左鍵/1 火彈 · 2 定神 · 3 御風 · 4/R 巨石
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    <div className="bg-black/25 rounded-lg p-2.5 border border-white/5 space-y-1">
                      <div className="font-bold text-[#e8f7f5]">技能效果與殺敵表現</div>
                      <p className="text-[#a3c2c0]">
                        • <strong className="text-[#ff8a3d]">火彈術（左鍵 / 1）：</strong>192 顆方塊 Billboard 火球攜暖橘點光源與 0.1s 尾焰，命中炸開 40 顆火星；<strong className="text-[#ffd84d]">擊殺達 20 隻升級「三連發火彈術」</strong>扇形齊射。<br />
                        • <strong className="text-[#facc15]">定神符（2）：</strong>黃底紅字符籙定身敵人 3 秒，鎖定黃色粒子環並飄出「定！」字。<br />
                        • <strong className="text-[#38bdf8]">御風術（3）：</strong>+100% 移速持續 5 秒，腳底兩側噴發白色風刃。<br />
                        • <strong className="text-[#fbbf24]">巨石術（4 / R / 右鍵）：</strong>高空土系巨石墜落重砸半徑 3.4 格，伴隨土灰煙塵與全螢幕相機劇烈震動。
                      </p>
                    </div>
                    <div className="bg-black/25 rounded-lg p-2.5 border border-[#ff6b2b]/25 space-y-1">
                      <div className="font-bold text-[#fed7aa]">實戰殺敵策略</div>
                      <p className="text-[#b5cecc]">
                        • <strong className="text-white">「定身＋落石」必殺連招：</strong>先對 <strong className="text-[#f87171]">深淵骨魔將</strong> 或 <strong className="text-[#fb923c]">暴龍王</strong> 按 <kbd className="px-1 rounded bg-white/10">2</kbd> 定神符將其釘在原地 3 秒，接 <kbd className="px-1 rounded bg-white/10">4</kbd> 巨石術從天砸扁整團敵群。<br />
                        • 開局先用單發火彈與巨石快速累計至 20 擊殺覺醒「三連發火彈」，並全程穿插 <kbd className="px-1 rounded bg-white/10">3</kbd> 御風術雙倍速拉打風箏。
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* 妖魔快速對策摘要 */}
              <div className="rounded-xl border border-white/15 bg-white/[0.025] p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-bold text-[#ffd84d]">
                  <ShieldAlert className="w-4 h-4" />
                  <span>戰場威脅應對總則（六大敵人分類與對應破局法）</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="bg-black/30 rounded-lg p-2.5 border border-[#f59e0b]/25">
                    <div className="font-bold text-[#fbbf24] mb-1">高敏突襲系（妖狐 / 血翼魔）</div>
                    <p className="text-[#a3c2c0]">
                      移速極快且易繞側襲擊。建議展開「逆轉五行陣」降速 60%，或以天鵬「72 羽刃」、108 劍陣大範圍攔截。
                    </p>
                  </div>
                  <div className="bg-black/30 rounded-lg p-2.5 border border-[#10b981]/25">
                    <div className="font-bold text-[#34d399] mb-1">甲殼中堅系（魔蠍妖 / 迅猛龍）</div>
                    <p className="text-[#a3c2c0]">
                      數量多且魔蠍抗打能力強。適合用幽冥鬼首＋魔道血祭、三連發火彈扇射或真靈威壓擊飛聚怪收割。
                    </p>
                  </div>
                  <div className="bg-black/30 rounded-lg p-2.5 border border-[#ef4444]/30">
                    <div className="font-bold text-[#f87171] mb-1">頭目精英系（骨魔將 / 暴龍王）</div>
                    <p className="text-[#a3c2c0]">
                      高血量、單下重擊傷害 22 點。務必先以「定神符」定身 3 秒或「時間法則 0.2x」緩速，再補「巨石術 / 真龍地裂金柱」重創。
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'enemies' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* 妖怪 1 */}
              <div className="rounded-xl border border-[#f59e0b]/35 bg-[#f59e0b]/[0.05] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#fbbf24]">妖怪① · 陰冥妖狐</span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-[#f59e0b]/20 text-[#fde68a]">
                    高機動突襲 · 速 3.45
                  </span>
                </div>
                <p className="text-xs text-[#b5cecc]">
                  <strong className="text-white">真實外觀：</strong>
                  赤褐銀紋皮毛貼圖、直立狐耳與琥珀豎瞳，身後搖曳三條帶紫焰靈光的蓬鬆狐尾。<br />
                  <strong className="text-[#fde68a]">剋制策略：</strong>
                  血量較輕但全場衝鋒最快，展開「逆轉五行陣」或「天鵬 72 羽刃」可瞬間清剿。
                </p>
              </div>

              {/* 妖怪 2 */}
              <div className="rounded-xl border border-[#10b981]/35 bg-[#10b981]/[0.05] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#34d399]">妖怪② · 幽毒魔蠍妖</span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-[#10b981]/20 text-[#a7f3d0]">
                    甲殼重裝 · 高防禦
                  </span>
                </div>
                <p className="text-xs text-[#b5cecc]">
                  <strong className="text-white">真實外觀：</strong>
                  墨青亮面分節甲殼與凹凸紋理、六足節肢、雙揮舞鋸齒巨鉗與高舉弧形翡翠毒刺尾鉤。<br />
                  <strong className="text-[#a7f3d0]">剋制策略：</strong>
                  護甲厚且傷害較高，建議以「幽冥鬼首＋血祭」、「巨石術」或「真靈威壓」擊退破甲。
                </p>
              </div>

              {/* 魔物 1 */}
              <div className="rounded-xl border border-[#ef4444]/40 bg-[#ef4444]/[0.06] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#f87171]">魔物① · 深淵骨魔將</span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-[#ef4444]/20 text-[#fecaca]">
                    魔界精英 · 350分
                  </span>
                </div>
                <p className="text-xs text-[#b5cecc]">
                  <strong className="text-white">真實外觀：</strong>
                  黑曜魔軀佈滿發光血紋、頭生彎曲雙魔角與背脊森白骨刺、雙手三趾巨爪。<br />
                  <strong className="text-[#fecaca]">剋制策略：</strong>
                  頭目級極高血量與 22 點重擊傷害！推薦「定神符」定身 3 秒後接「巨石術」或「真龍地裂金柱」集火。
                </p>
              </div>

              {/* 魔物 2 */}
              <div className="rounded-xl border border-[#a855f7]/40 bg-[#a855f7]/[0.06] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#c084fc]">魔物② · 修羅血翼魔</span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-[#a855f7]/20 text-[#e9d5ff]">
                    凌空撲襲 · 速 3.15
                  </span>
                </div>
                <p className="text-xs text-[#b5cecc]">
                  <strong className="text-white">真實外觀：</strong>
                  紫紋魔軀與紫晶雙瞳，背後展開雙側扇形血色蝙蝠肉翼持續撲翼低空掠飛。<br />
                  <strong className="text-[#e9d5ff]">剋制策略：</strong>
                  速度快且攻擊距離敏銳，善用「流雲步」或「御風術」拉開身位並以三連發火彈／108 劍陣點殺。
                </p>
              </div>

              {/* 荒獸 1 */}
              <div className="rounded-xl border border-[#58fcec]/25 bg-white/[0.03] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#58fcec]">荒獸① · 噬金迅猛龍</span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-[#58fcec]/15 text-[#a5f3fc]">
                    群湧先鋒
                  </span>
                </div>
                <p className="text-xs text-[#b5cecc]">
                  深綠鱗甲紋理與後足鐮刀爪，成群自四方妖門湧出，最容易用來快速累積「三連發火彈」所需的 20 擊殺數。
                </p>
              </div>

              {/* 荒獸 2 */}
              <div className="rounded-xl border border-[#fb923c]/30 bg-white/[0.03] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#fb923c]">荒獸② · 荒古暴龍王</span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-[#fb923c]/20 text-[#fed7aa]">
                    巨獸精英 · 350分
                  </span>
                </div>
                <p className="text-xs text-[#b5cecc]">
                  暗紅厚重鱗甲與鋸齒巨顎，體型龐大血厚防高，搭配「時間法則 0.2x」或「定神符」即可輕鬆風箏擊殺。
                </p>
              </div>
            </div>
          )}

          {tab === 'gameplay' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
                <h3 className="text-base font-bold text-[#58fcec]">基礎操作與視角控制</h3>
                <ul className="text-xs space-y-1.5 list-disc pl-4 text-[#b5cecc]">
                  <li>
                    <strong className="text-white">人物移動（流雲步）：</strong>
                    使用 <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[#58fcec]">W</kbd>{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[#58fcec]">A</kbd>{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[#58fcec]">S</kbd>{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[#58fcec]">D</kbd>{' '}
                    或方向鍵配合鏡頭視角自由移動；移動及遭到近戰攻擊時會自動施展「流雲步」，身後留下 3 道青色水墨幾何殘影並向安全方向滑開。
                  </li>
                  <li>
                    <strong className="text-white">施放法術：</strong>
                    移動滑鼠瞄準戰場光圈準心，點擊 <strong className="text-[#ffd84d]">滑鼠左鍵</strong> 釋放當前流派主攻技能；依流派按{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[#ffd84d]">1</kbd>~
                    <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[#ffd84d]">4</kbd>、
                    <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-[#ffd84d]">R</kbd> 或右鍵輕點施展輔助與大招。
                  </li>
                  <li>
                    <strong className="text-white">360° 自由鏡頭：</strong>
                    按住 <strong className="text-[#58fcec]">滑鼠右鍵拖曳</strong> 或{' '}
                    <strong className="text-[#58fcec]">Shift + 左鍵拖曳</strong> 可 360° 旋轉俯瞰視角；滾輪縮放遠近，鏡頭始終跟隨沈青川。
                  </li>
                  <li>
                    <strong className="text-white">快捷功能鍵：</strong>
                    <kbd className="px-1.5 py-0.5 rounded bg-white/10">T</kbd> 開關時間法則、
                    <kbd className="px-1.5 py-0.5 rounded bg-white/10">H</kbd> 收合/展開底部陣列、
                    <kbd className="px-1.5 py-0.5 rounded bg-white/10">P</kbd> /{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-white/10">Space</kbd> 暫停遊戲。
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
                <h3 className="text-base font-bold text-[#ffd84d]">清場進階、外觀與效能監控</h3>
                <ul className="text-xs space-y-1.5 list-disc pl-4 text-[#b5cecc]">
                  <li>
                    每當戰場上的當前妖魔波次被徹底清空，難度等級立即提升 <strong className="text-[#ffd84d]">+1</strong>，四方傳送門的出怪速率加快 <strong className="text-[#ffd84d]">+15%</strong>。
                  </li>
                  <li>
                    底部陣列可隨時切換 <strong className="text-[#58fcec]">積木沈青川 / 劍仙沈青川 / 本機 GLB 模型</strong>，並調整暗黑修仙 BGM 音量與音效開關。
                  </li>
                  <li>
                    左上角內建可收合的即時遙測圖表，顯示過去 60 秒的 <strong className="text-[#58fcec]">FPS 幀率</strong> 與 <strong className="text-[#ffd84d]">擊殺數曲線</strong>。
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* 底部確認 */}
        <div className="flex items-center justify-between gap-3 px-6 py-3.5 border-t border-white/10 bg-[#080e14]">
          <span className="text-xs text-[#8ea9a8]">
            提示：於戰場中隨時可依敵群組合切換五大流派，靈活配合流雲步拉打伏魔
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs font-bold tracking-wider text-[#051614] bg-gradient-to-r from-[#58fcec] to-[#20c997] cursor-pointer whitespace-nowrap shrink-0"
          >
            回到戰場
          </button>
        </div>
      </div>
    </div>
  );
}
