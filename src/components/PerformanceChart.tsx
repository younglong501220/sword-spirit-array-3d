import { Activity, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface TelemetryPoint {
  timeLabel: string;
  fps: number;
  kills: number;
}

interface PerformanceChartProps {
  data: TelemetryPoint[];
  currentFps: number;
  currentKills: number;
}

export function PerformanceChart({
  data,
  currentFps,
  currentKills,
}: PerformanceChartProps) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="interactive-ui fixed top-24 left-4 z-20 w-[268px] max-w-[calc(100vw-2rem)]">
      <div className="bg-[#0a1016]/92 border border-[#58fcec]/28 rounded-xl shadow-[0_10px_28px_rgba(0,0,0,0.58)] overflow-hidden">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs font-semibold text-[#cde5e3] hover:text-[#58fcec] cursor-pointer whitespace-nowrap"
          title="展開或收合 60 秒效能與擊殺趨勢圖"
        >
          <span className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <Activity className="w-3.5 h-3.5 text-[#58fcec]" />
            <span>60s 效能監控</span>
          </span>
          <span className="font-mono-num flex items-center gap-2 text-[11px] shrink-0">
            <span className="text-[#58fcec]">{currentFps} FPS</span>
            <span className="text-[#8ea9a8]" aria-hidden="true">
              ·
            </span>
            <span className="text-[#ffd84d]">{currentKills} 殺</span>
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5 text-[#8ea9a8]" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-[#8ea9a8]" />
            )}
          </span>
        </button>

        {expanded && (
          <div className="px-2.5 pb-2.5 pt-1 border-t border-white/10">
            <div className="h-[118px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={data}
                  margin={{ top: 6, right: 2, left: -24, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="fpsFillGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#58fcec" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#58fcec" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    stroke="rgba(255,255,255,0.06)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="timeLabel"
                    tick={{ fill: '#8ea9a8', fontSize: 10 }}
                    tickLine={false}
                    axisLine={false}
                    interval="preserveStartEnd"
                    minTickGap={24}
                  />
                  <YAxis
                    yAxisId="fps"
                    domain={[0, 'dataMax + 15']}
                    tick={{ fill: '#58fcec', fontSize: 10 }}
                    tickLine={false}
                    axisLine={false}
                    width={46}
                  />
                  <YAxis
                    yAxisId="kills"
                    orientation="right"
                    domain={[0, 'dataMax + 5']}
                    hide
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(10, 16, 22, 0.96)',
                      border: '1px solid rgba(88, 252, 236, 0.35)',
                      borderRadius: '8px',
                      fontSize: '11px',
                      padding: '6px 8px',
                    }}
                    labelStyle={{ color: '#8ea9a8', marginBottom: '2px' }}
                    formatter={(value, name) => [
                      name === 'fps' ? `${value ?? 0} FPS` : `${value ?? 0} 隻`,
                      name === 'fps' ? '幀率' : '累積擊殺',
                    ]}
                  />
                  <Area
                    yAxisId="fps"
                    type="monotone"
                    dataKey="fps"
                    stroke="#58fcec"
                    strokeWidth={1.75}
                    fill="url(#fpsFillGrad)"
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="kills"
                    type="monotone"
                    dataKey="kills"
                    stroke="#ffd84d"
                    strokeWidth={1.75}
                    dot={false}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="font-mono-num flex items-center justify-between text-[10px] text-[#8ea9a8] mt-1 px-0.5">
              <span className="text-[#58fcec]">— 幀率 (FPS)</span>
              <span className="text-[#ffd84d]">— 擊殺趨勢</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
