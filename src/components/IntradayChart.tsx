import React, { useMemo, useEffect } from "react";
import { SessionRow, IntradayBar, BinanceWallsResult } from "../types";
import { 
  TrendingUp, 
  TrendingDown, 
  Info, 
  BarChart2
} from "lucide-react";

interface IntradayChartProps {
  session: SessionRow;
  calcMode: "simple" | "profile";
  l2Walls?: BinanceWallsResult | null;
  macroPoc?: number | null;
}

export default function IntradayChart({ session, calcMode, l2Walls, macroPoc }: IntradayChartProps) {
  const bars = session.bars || [];

  const [resolution, setResolution] = React.useState<5 | 15 | 30 | 60>(15);
  const [hoveredBar, setHoveredBar] = React.useState<IntradayBar | null>(null);
  const [hoveredBarIdx, setHoveredBarIdx] = React.useState<number | null>(null);

  // Agregacija barova na osnovu izabrane rezolucije
  const aggregatedBars = useMemo(() => {
    if (resolution === 5) return bars;
    
    const groups: { [key: string]: IntradayBar[] } = {};
    const order: string[] = [];

    for (const b of bars) {
      const parts = b.nyTime.split(":");
      if (parts.length < 2) continue;
      const h = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      if (isNaN(h) || isNaN(m)) continue;

      const totalMins = h * 60 + m;
      const intervalStartMins = Math.floor(totalMins / resolution) * resolution;
      
      const intervalH = Math.floor(intervalStartMins / 60);
      const intervalM = intervalStartMins % 60;
      const key = `${String(intervalH).padStart(2, "0")}:${String(intervalM).padStart(2, "0")}`;

      if (!groups[key]) {
        groups[key] = [];
        order.push(key);
      }
      groups[key].push(b);
    }

    return order.map(key => {
      const groupBars = groups[key];
      const sorted = [...groupBars].sort((a, b) => a.time - b.time);
      
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      
      let high = -Infinity;
      let low = Infinity;
      let volume = 0;
      let isPoc = false;

      for (const b of sorted) {
        if (b.high > high) high = b.high;
        if (b.low < low) low = b.low;
        volume += b.volume;
        if (b.isPoc) isPoc = true;
      }

      return {
        time: first.time,
        nyTime: key,
        open: first.open,
        high,
        low,
        close: last.close,
        volume,
        isPoc
      } as IntradayBar;
    });
  }, [bars, resolution]);

  // Reset hovered state if resolution changes
  useEffect(() => {
    setHoveredBar(null);
    setHoveredBarIdx(null);
  }, [resolution]);

  // 1. Determine boundaries
  const { minPrice, maxPrice, totalVolume } = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    let totVol = 0;
    for (const b of bars) {
      if (b.low < min) min = b.low;
      if (b.high > max) max = b.high;
      totVol += b.volume;
    }
    return { minPrice: min, maxPrice: max, totalVolume: totVol };
  }, [bars]);

  // 2. Generate Volume Profile bins
  const volumeProfile = useMemo(() => {
    if (bars.length === 0) return { bins: [], maxBinVolume: 0, pocBinIdx: -1 };
    const numBins = 15;
    const binWidth = (maxPrice - minPrice) / numBins || 1;
    const bins = Array.from({ length: numBins }, (_, idx) => {
      const lowLimit = minPrice + idx * binWidth;
      const highLimit = lowLimit + binWidth;
      return {
        low: lowLimit,
        high: highLimit,
        volume: 0,
        isPocBin: false,
      };
    });

    for (const b of bars) {
      const binIdx = Math.min(
        numBins - 1,
        Math.floor((b.close - minPrice) / binWidth)
      );
      if (binIdx >= 0 && binIdx < numBins) {
        bins[binIdx].volume += b.volume;
      }
    }

    let maxBinVolume = 1;
    for (let i = 0; i < bins.length; i++) {
      if (bins[i].volume > maxBinVolume) {
        maxBinVolume = bins[i].volume;
      }
    }

    // Find the bin that contains the actual session.poc
    let pocBinIdx = -1;
    let minPocDist = Infinity;
    for (let i = 0; i < bins.length; i++) {
      const b = bins[i];
      if (session.poc >= b.low && session.poc <= b.high) {
        pocBinIdx = i;
        break;
      }
      const dist = Math.abs(session.poc - (b.low + b.high) / 2);
      if (dist < minPocDist) {
        minPocDist = dist;
        pocBinIdx = i;
      }
    }

    if (pocBinIdx !== -1) {
      bins[pocBinIdx].isPocBin = true;
    }

    return { bins, maxBinVolume, pocBinIdx };
  }, [bars, minPrice, maxPrice, session.poc]);

  // Set selected VAH/VAL/POC based on mode
  const activeVah = calcMode === "simple" ? session.vah_simple : session.vah_profile;
  const activeVal = calcMode === "simple" ? session.val_simple : session.val_profile;

  const activePoc = session.poc;

  // Add 5% padding to top and bottom of chart
  const priceRange = maxPrice - minPrice || 1;
  const paddingPrice = priceRange * 0.05;
  const chartMax = maxPrice + paddingPrice;
  const chartMin = minPrice - paddingPrice;
  const chartRange = chartMax - chartMin;

  if (bars.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 border border-zinc-800 bg-zinc-950/40 rounded-xl text-zinc-500 font-sans">
        <BarChart2 className="w-10 h-10 mb-2 stroke-[1.5] text-zinc-600" />
        <p className="text-sm">No intraday bars available to visualize</p>
      </div>
    );
  }

  // Dimension helpers for custom SVG drawing
  const svgWidth = 800;
  const svgHeight = 500;
  const paddingRight = 120; // space for price labels and volume profile
  const paddingLeft = 50;   // space for price Y axis
  const paddingTop = 20;
  const paddingBottom = 40; // space for time labels

  const plotWidth = svgWidth - paddingLeft - paddingRight;
  const plotHeight = svgHeight - paddingTop - paddingBottom;

  // Coordinate converter helpers
  const getX = (idx: number) => {
    return paddingLeft + (idx / (aggregatedBars.length - 1 || 1)) * plotWidth;
  };

  const getY = (val: number) => {
    return paddingTop + plotHeight - ((val - chartMin) / chartRange) * plotHeight;
  };

  const showSupportWall = useMemo(() => {
    if (!l2Walls || !l2Walls.success || !l2Walls.supportPrice) return false;
    return l2Walls.supportPrice >= chartMin && l2Walls.supportPrice <= chartMax;
  }, [l2Walls, chartMin, chartMax]);

  const showResistanceWall = useMemo(() => {
    if (!l2Walls || !l2Walls.success || !l2Walls.resistancePrice) return false;
    return l2Walls.resistancePrice >= chartMin && l2Walls.resistancePrice <= chartMax;
  }, [l2Walls, chartMin, chartMax]);

  // Check if session was green or red overall
  const isGreen = session.close >= session.open;
  const sessionChange = session.close - session.open;
  const sessionChangePercent = (sessionChange / session.open) * 100;

  return (
    <div className="border border-zinc-800 bg-zinc-950 rounded-xl p-5 shadow-xl font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-4 border-b border-zinc-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold bg-zinc-800 text-zinc-300 px-2.5 py-0.5 rounded-full font-mono uppercase tracking-wider">
              {session.instrument}
            </span>
            <span className="text-zinc-500 text-xs font-mono">{session.ticker}</span>
            <span className="text-zinc-500 text-xs">|</span>
            <span className="text-zinc-400 text-xs font-mono">{session.date}</span>
          </div>
          <h4 className="text-lg font-semibold text-zinc-100 tracking-tight mt-1 flex items-center gap-2">
            Intraday Regular Trading Hours (RTH) Session
          </h4>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-xs text-zinc-500 font-mono">Session Change</div>
            <div className={`text-sm font-semibold flex items-center justify-end gap-1 font-mono ${isGreen ? "text-emerald-400" : "text-rose-400"}`}>
              {isGreen ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
              {sessionChange >= 0 ? "+" : ""}{sessionChange.toFixed(2)} ({sessionChangePercent.toFixed(2)}%)
            </div>
          </div>
        </div>
      </div>

      {/* Kontrole Rezolucije i Živi HUD Parametri */}
      <div className="mb-4 grid grid-cols-1 md:grid-cols-2 gap-4 items-center justify-between bg-zinc-900/40 border border-zinc-800 p-3 rounded-lg">
        {/* Rezolucija */}
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 font-sans">Rezolucija Svećica:</span>
          <div className="flex bg-zinc-950 p-1 rounded-lg border border-zinc-800">
            {([5, 15, 30, 60] as const).map((res) => (
              <button
                key={res}
                onClick={() => setResolution(res)}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-all font-mono ${
                  resolution === res
                    ? "bg-[#fbbf24] text-zinc-950 shadow font-bold animate-fade-in"
                    : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900"
                }`}
              >
                {res === 5 ? "5m" : `${res}m`}
              </button>
            ))}
          </div>
        </div>

        {/* Živi HUD */}
        <div className="flex items-center md:justify-end">
          {hoveredBar ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-300 font-mono bg-zinc-950 px-3 py-1.5 rounded-lg border border-zinc-800/60 shadow-inner w-full md:w-auto justify-between md:justify-start">
              <span className="text-zinc-500">Vreme: <span className="text-[#fbbf24] font-bold">{hoveredBar.nyTime}</span></span>
              <span>O: <span className="text-zinc-100">{hoveredBar.open.toFixed(2)}</span></span>
              <span>H: <span className="text-emerald-400">{hoveredBar.high.toFixed(2)}</span></span>
              <span>L: <span className="text-rose-400">{hoveredBar.low.toFixed(2)}</span></span>
              <span>C: <span className="text-zinc-100">{hoveredBar.close.toFixed(2)}</span></span>
              <span>Vol: <span className="text-[#fbbf24]">{hoveredBar.volume.toLocaleString()}</span></span>
              {hoveredBar.isPoc && (
                <span className="text-[9px] font-bold uppercase bg-amber-500/10 text-amber-400 px-1.5 py-0.2 rounded border border-amber-500/20">POC</span>
              )}
            </div>
          ) : (
            <div className="text-xs text-zinc-500 italic flex items-center gap-1.5 font-sans">
              <Info className="w-3.5 h-3.5 text-zinc-500" />
              Pređite mišem preko grafikona za detalje svake svećice
            </div>
          )}
        </div>
      </div>

      {/* Legend Row - moved from absolute overlay to dedicated horizontal row to prevent occluding the chart */}
      <div className="mb-4 bg-zinc-900/30 border border-zinc-900 rounded-lg px-3 py-2 flex flex-wrap items-center justify-center sm:justify-start gap-x-5 gap-y-2 text-[11px] text-zinc-400">
        <div className="text-[10px] uppercase font-bold text-zinc-500 font-mono tracking-wider mr-1">Legend:</div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-[#06b6d4] rounded-full inline-block"></span>
          <span className="font-medium text-zinc-300">Session Open</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-[#8b5cf6] rounded-full inline-block"></span>
          <span className="font-medium text-zinc-300">Session Close</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-4 h-0.5 border-t border-dashed border-[#10b981] inline-block"></span>
          <span className="font-medium text-zinc-300">VAH (Value Area High)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-4 h-0.5 border-t border-dashed border-[#ef4444] inline-block"></span>
          <span className="font-medium text-zinc-300">VAL (Value Area Low)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-4 h-0.5 bg-[#f59e0b] inline-block"></span>
          <span className="text-[#f59e0b] font-bold">POC (Point of Control)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3.5 h-2 bg-zinc-800 border border-zinc-700/80 rounded inline-block"></span>
          <span className="font-medium text-zinc-300">Volume Profile Bin</span>
        </div>
      </div>

      <div>
        {/* Intraday SVG Chart */}
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-auto select-none overflow-visible"
        >
          {/* Grid lines (horizontal) */}
          {Array.from({ length: 5 }).map((_, idx) => {
            const val = chartMin + (chartRange / 4) * idx;
            const yCoord = getY(val);
            return (
              <g key={idx}>
                <line
                  x1={paddingLeft}
                  y1={yCoord}
                  x2={paddingLeft + plotWidth}
                  y2={yCoord}
                  stroke="#27272a"
                  strokeWidth="1"
                  strokeDasharray="2,4"
                />
                <text
                  x={paddingLeft - 8}
                  y={yCoord + 4}
                  fill="#71717a"
                  fontSize="10"
                  textAnchor="end"
                  className="font-mono"
                >
                  {val.toFixed(2)}
                </text>
              </g>
            );
          })}

          {/* Volume Profile Bars (rendered on the right side of the plot area) */}
          {volumeProfile.bins.map((bin, idx) => {
            const yLow = getY(bin.low);
            const yHigh = getY(bin.high);
            const height = Math.abs(yLow - yHigh);
            const width = (bin.volume / (volumeProfile.maxBinVolume || 1)) * 90; // maximum 90px width
            const xCoord = paddingLeft + plotWidth - width;
            
            return (
              <rect
                key={idx}
                x={xCoord}
                y={Math.min(yLow, yHigh)}
                width={width}
                height={height - 1}
                fill={bin.isPocBin ? "rgba(245, 158, 11, 0.28)" : "rgba(161, 161, 170, 0.16)"}
                stroke={bin.isPocBin ? "rgba(245, 158, 11, 0.6)" : "rgba(161, 161, 170, 0.35)"}
                strokeWidth="1"
              />
            );
          })}

          {/* VAH, VAL, POC horizontal indicators */}
          {/* VAH */}
          <line
            x1={paddingLeft}
            y1={getY(activeVah)}
            x2={paddingLeft + plotWidth + 30}
            y2={getY(activeVah)}
            stroke="#10b981"
            strokeWidth="1.5"
            strokeDasharray="4,2"
          />
          <text
            x={paddingLeft + plotWidth + 35}
            y={getY(activeVah) + 3}
            fill="#10b981"
            fontSize="10"
            fontWeight="600"
            className="font-mono"
          >
            VAH: {activeVah.toFixed(2)}
          </text>

          {/* VAL */}
          <line
            x1={paddingLeft}
            y1={getY(activeVal)}
            x2={paddingLeft + plotWidth + 30}
            y2={getY(activeVal)}
            stroke="#ef4444"
            strokeWidth="1.5"
            strokeDasharray="4,2"
          />
          <text
            x={paddingLeft + plotWidth + 35}
            y={getY(activeVal) + 3}
            fill="#ef4444"
            fontSize="10"
            fontWeight="600"
            className="font-mono"
          >
            VAL: {activeVal.toFixed(2)}
          </text>

          {/* POC */}
          <line
            x1={paddingLeft}
            y1={getY(activePoc)}
            x2={paddingLeft + plotWidth + 30}
            y2={getY(activePoc)}
            stroke="#f59e0b"
            strokeWidth="2"
          />
          <rect
            x={paddingLeft + plotWidth + 33}
            y={getY(activePoc) - 7}
            width={65}
            height={14}
            rx="3"
            fill="#f59e0b"
          />
          <text
            x={paddingLeft + plotWidth + 33 + 32}
            y={getY(activePoc) + 4}
            fill="#09090b"
            fontSize="9"
            fontWeight="bold"
            textAnchor="middle"
            className="font-mono"
          >
            POC {activePoc.toFixed(2)}
          </text>

          {/* Binance Order Book Walls overlay (if within chart scope) */}
          {showSupportWall && l2Walls && l2Walls.supportPrice && (
            <g>
              <line
                x1={paddingLeft}
                y1={getY(l2Walls.supportPrice)}
                x2={paddingLeft + plotWidth}
                y2={getY(l2Walls.supportPrice)}
                stroke="#10b981"
                strokeWidth="1.2"
                strokeDasharray="3,3"
              />
              <text
                x={paddingLeft + 10}
                y={getY(l2Walls.supportPrice) - 4}
                fill="#10b981"
                fontSize="8"
                fontWeight="bold"
                className="font-mono opacity-70"
              >
                L2 BID WALL: ${l2Walls.supportPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </text>
            </g>
          )}

          {showResistanceWall && l2Walls && l2Walls.resistancePrice && (
            <g>
              <line
                x1={paddingLeft}
                y1={getY(l2Walls.resistancePrice)}
                x2={paddingLeft + plotWidth}
                y2={getY(l2Walls.resistancePrice)}
                stroke="#ef4444"
                strokeWidth="1.2"
                strokeDasharray="3,3"
              />
              <text
                x={paddingLeft + 10}
                y={getY(l2Walls.resistancePrice) - 4}
                fill="#ef4444"
                fontSize="8"
                fontWeight="bold"
                className="font-mono opacity-70"
              >
                L2 ASK WALL: ${l2Walls.resistancePrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </text>
            </g>
          )}

          {/* Session Open Indicator */}
          <circle cx={getX(0)} cy={getY(session.open)} r="4" fill="#06b6d4" />
          <text
            x={getX(0) + 8}
            y={getY(session.open) - 5}
            fill="#06b6d4"
            fontSize="9"
            fontWeight="bold"
          >
            OPEN
          </text>

          {/* Session Close Indicator */}
          <circle cx={getX(aggregatedBars.length - 1)} cy={getY(session.close)} r="4" fill="#8b5cf6" />
          <text
            x={getX(aggregatedBars.length - 1) - 8}
            y={getY(session.close) - 5}
            fill="#8b5cf6"
            fontSize="9"
            fontWeight="bold"
            textAnchor="end"
          >
            CLOSE
          </text>

          {/* Draw Intraday Candles / Bars */}
          {aggregatedBars.map((bar, idx) => {
            const x = getX(idx);
            const yOpen = getY(bar.open);
            const yClose = getY(bar.close);
            const yHigh = getY(bar.high);
            const yLow = getY(bar.low);
            const isBarGreen = bar.close >= bar.open;

            // Width of candle base depending on total bar count
            const candleWidth = Math.max(2, Math.floor(plotWidth / aggregatedBars.length) - 1);

            return (
              <g key={idx}>
                {/* Wick */}
                <line
                  x1={x}
                  y1={yHigh}
                  x2={x}
                  y2={yLow}
                  stroke={bar.isPoc ? "#f59e0b" : isBarGreen ? "#10b981" : "#ef4444"}
                  strokeWidth={bar.isPoc ? "2" : "1.2"}
                />
                {/* Body */}
                <rect
                  x={x - candleWidth / 2}
                  y={Math.min(yOpen, yClose)}
                  width={candleWidth}
                  height={Math.max(1.5, Math.abs(yOpen - yClose))}
                  fill={bar.isPoc ? "#f59e0b" : isBarGreen ? "rgba(16, 185, 129, 0.85)" : "rgba(239, 68, 68, 0.85)"}
                  stroke={bar.isPoc ? "#f59e0b" : isBarGreen ? "#10b981" : "#ef4444"}
                  strokeWidth={bar.isPoc ? "1" : "0.5"}
                  rx="0.5"
                />
              </g>
            );
          })}

          {/* X Axis Time Labels */}
          {aggregatedBars.map((bar, idx) => {
            // Label every few bars
            const step = Math.ceil(aggregatedBars.length / 5);
            if (idx % step === 0 || idx === aggregatedBars.length - 1) {
              const xCoord = getX(idx);
              return (
                <g key={idx}>
                  <line
                    x1={xCoord}
                    y1={paddingTop + plotHeight}
                    x2={xCoord}
                    y2={paddingTop + plotHeight + 5}
                    stroke="#3f3f46"
                    strokeWidth="1"
                  />
                  <text
                    x={xCoord}
                    y={paddingTop + plotHeight + 18}
                    fill="#71717a"
                    fontSize="9"
                    textAnchor="middle"
                    className="font-mono"
                  >
                    {bar.nyTime}
                  </text>
                </g>
              );
            }
            return null;
          })}

          {/* Vertikalna isprekidana žuta linija vodilja za hovered svećicu */}
          {hoveredBarIdx !== null && (
            <line
              x1={getX(hoveredBarIdx)}
              y1={paddingTop}
              x2={getX(hoveredBarIdx)}
              y2={paddingTop + plotHeight}
              stroke="#fbbf24"
              strokeWidth="1"
              strokeDasharray="3,3"
              opacity="0.6"
              pointerEvents="none"
            />
          )}

          {/* Nevidljivi overlay stubovi za praćenje hovera na celom grafikonu */}
          {aggregatedBars.map((bar, idx) => {
            const x = getX(idx);
            const stepWidth = plotWidth / (aggregatedBars.length - 1 || 1);
            const colWidth = idx === 0 || idx === aggregatedBars.length - 1 ? stepWidth / 2 : stepWidth;
            const colX = idx === 0 ? x : x - stepWidth / 2;

            return (
              <rect
                key={`hover-col-${idx}`}
                x={colX}
                y={paddingTop}
                width={colWidth}
                height={plotHeight}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => {
                  setHoveredBar(bar);
                  setHoveredBarIdx(idx);
                }}
                onMouseLeave={() => {
                  setHoveredBar(null);
                  setHoveredBarIdx(null);
                }}
              />
            );
          })}
        </svg>
      </div>

      <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4 bg-zinc-900/50 border border-zinc-800/80 p-4 rounded-xl">
        <div className="flex flex-col">
          <span className="text-[11px] text-zinc-500 uppercase tracking-wider">Session Range</span>
          <span className="text-sm font-semibold text-zinc-200 mt-1 font-mono">
            {(session.high - session.low).toFixed(2)}
          </span>
          <span className="text-[10px] text-zinc-500 font-mono mt-0.5">
            High: {session.high.toFixed(2)} | Low: {session.low.toFixed(2)}
          </span>
        </div>

        <div className="flex flex-col">
          <span className="text-[11px] text-zinc-500 uppercase tracking-wider">
            {calcMode === "simple" ? "Value Area Width (Simple)" : "Value Area Width (70%)"}
          </span>
          <span className="text-sm font-semibold text-zinc-200 mt-1 font-mono">
            {(activeVah - activeVal).toFixed(2)}
          </span>
          <span className="text-[10px] text-zinc-500 font-mono mt-0.5">
            VAH: {activeVah.toFixed(2)} | VAL: {activeVal.toFixed(2)}
          </span>
        </div>

        <div className="flex flex-col">
          <span className="text-[11px] text-zinc-500 uppercase tracking-wider">POC Location</span>
          <span className="text-sm font-semibold text-zinc-200 mt-1 font-mono">
            {(((session.poc - session.low) / (session.high - session.low || 1)) * 100).toFixed(0)}%
          </span>
          <span className="text-[10px] text-zinc-500 mt-0.5">
            Height from day's low
          </span>
        </div>

        <div className="flex flex-col">
          <span className="text-[11px] text-zinc-500 uppercase tracking-wider">Total Session Volume</span>
          <span className="text-sm font-semibold text-zinc-200 mt-1 font-mono">
            {session.volume.toLocaleString()}
          </span>
          <span className="text-[10px] text-zinc-500 mt-0.5">
            Regular Hours (RTH) only
          </span>
        </div>
      </div>

      <div className="mt-4 flex items-start gap-2 bg-amber-950/25 border border-amber-800/40 p-3 rounded-lg text-xs text-amber-300">
        <Info className="w-4 h-4 mt-0.5 shrink-0 text-amber-400" />
        <div>
          <strong className="text-amber-200 block mb-0.5 font-medium">Educational Market Profile Tip:</strong>
          {calcMode === "simple" ? (
            <span>
              In <strong>Simplified Mode</strong>, VAH is the absolute session High, and VAL is the absolute session Low. Point of Control (POC) is the exact interval price where volume was highest.
            </span>
          ) : (
            <span>
              In <strong>Volume Profile Mode</strong>, the 70% Value Area represents the price band where 70% of the day's volume was traded. Professional traders use VAH and VAL as dynamic support and resistance, while the POC represents the day's fair price equilibrium.
            </span>
          )}
        </div>
      </div>

      {/* BINANCE L2 ORDER BOOK / SYNTHETIC LIQUIDITY WIDGET */}
      {l2Walls && (
        <div id="binance-l2-depth" className="mt-5 border border-zinc-800 bg-[#0C0C0E] rounded-xl overflow-hidden shadow-2xl">
          <div className="px-4 py-3 bg-[#111113] border-b border-zinc-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full animate-pulse ${l2Walls.isSynthetic ? "bg-sky-400" : "bg-emerald-500"}`}></span>
              <span className="text-[11px] font-bold uppercase tracking-widest text-zinc-300 font-mono">
                {l2Walls.isSynthetic ? "Institucionalni Profil Likvidnosti (L2 Dubina)" : "Knjiga Naloga Uživo (Binance L2 Depth)"}
              </span>
            </div>
            {l2Walls.success && (
              <span className={`text-[9px] font-mono border px-2 py-0.5 rounded font-bold uppercase ${
                l2Walls.isSynthetic 
                  ? "text-sky-400 bg-sky-500/10 border-sky-500/20" 
                  : "text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
              }`}>
                {l2Walls.isSynthetic ? "Sintetički L2 Profil" : `${l2Walls.symbol} Konekcija Aktivna`}
              </span>
            )}
          </div>

          {!l2Walls.success ? (
            <div className="p-4 text-xs text-zinc-500 leading-relaxed">
              <p>{l2Walls.message}</p>
              <p className="text-[10px] text-zinc-600 mt-2 font-sans">
                Napomena: L2 dubina i "zidovi" se automatski sintetišu na bazi učitanih nivoa sesije ako nema direktne kripto konekcije na Binance.
              </p>
            </div>
          ) : (
            <div className="p-4 flex flex-col space-y-4">
              {/* Main walls summary boxes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Support Wall */}
                <div className="bg-[#121215] border border-emerald-500/15 p-3.5 rounded-lg flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-zinc-500 uppercase tracking-wider block font-bold font-sans">
                      {l2Walls.isSynthetic ? "Glavni Support Bazen" : "Glavni Support (Zid Kupovine)"}
                    </span>
                    <span className="text-lg font-extrabold text-emerald-400 font-mono block mt-1">
                      ${l2Walls.supportPrice?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                    </span>
                    <span className="text-[10px] text-zinc-400 font-mono mt-0.5 block">
                      {l2Walls.isSynthetic ? "Sintetisani obim" : "Najveći nalog"}: {Math.round(l2Walls.supportVolume || 0).toLocaleString()} {l2Walls.isSynthetic ? "kontrakata" : "Qty"}
                    </span>
                  </div>
                  <div className="w-10 h-10 rounded bg-emerald-500/5 flex items-center justify-center text-emerald-400 font-extrabold text-sm border border-emerald-500/10 select-none">
                    BID
                  </div>
                </div>

                {/* Resistance Wall */}
                <div className="bg-[#121215] border border-rose-500/15 p-3.5 rounded-lg flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-zinc-500 uppercase tracking-wider block font-bold font-sans">
                      {l2Walls.isSynthetic ? "Glavni Resistance Bazen" : "Glavni Resistance (Zid Prodaje)"}
                    </span>
                    <span className="text-lg font-extrabold text-rose-400 font-mono block mt-1">
                      ${l2Walls.resistancePrice?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                    </span>
                    <span className="text-[10px] text-zinc-400 font-mono mt-0.5 block">
                      {l2Walls.isSynthetic ? "Sintetisani obim" : "Najveći nalog"}: {Math.round(l2Walls.resistanceVolume || 0).toLocaleString()} {l2Walls.isSynthetic ? "kontrakata" : "Qty"}
                    </span>
                  </div>
                  <div className="w-10 h-10 rounded bg-rose-500/5 flex items-center justify-center text-rose-400 font-extrabold text-sm border border-rose-500/10 select-none">
                    ASK
                  </div>
                </div>
              </div>

              {/* Order depth table */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 border-t border-zinc-800/80 pt-4">
                {/* BIDS (Buy Depth) */}
                <div className="flex flex-col">
                  <div className="text-[10px] uppercase font-bold text-emerald-500 mb-2 font-mono flex justify-between px-1">
                    <span>{l2Walls.isSynthetic ? "Kupovna Likvidnost (Bids)" : "Najveći Kupovni Nalozi (Bids)"}</span>
                    <span>Obim / Dubina</span>
                  </div>
                  <div className="space-y-1 font-mono text-[11px]">
                    {l2Walls.topBids?.map((bid, i) => (
                      <div 
                        key={i} 
                        className={`flex justify-between items-center px-2.5 py-1 rounded-md transition-all ${
                          bid.isWall 
                            ? "bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-bold" 
                            : "bg-[#111113] hover:bg-[#151518] text-zinc-400 border border-transparent"
                        }`}
                      >
                        <span className={bid.isWall ? "text-emerald-300" : "text-emerald-400/80"}>
                          ${bid.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                          {bid.isWall && <span className="ml-2 text-[8px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-1 py-0.2 rounded font-bold uppercase tracking-tight">{l2Walls.isSynthetic ? "Support Zid" : "Support Zid"}</span>}
                        </span>
                        <span className="text-zinc-300 font-medium">{Math.round(bid.volume).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* ASKS (Sell Depth) */}
                <div className="flex flex-col">
                  <div className="text-[10px] uppercase font-bold text-rose-500 mb-2 font-mono flex justify-between px-1">
                    <span>{l2Walls.isSynthetic ? "Prodajna Likvidnost (Asks)" : "Najveći Prodajni Nalozi (Asks)"}</span>
                    <span>Obim / Dubina</span>
                  </div>
                  <div className="space-y-1 font-mono text-[11px]">
                    {l2Walls.topAsks?.map((ask, i) => (
                      <div 
                        key={i} 
                        className={`flex justify-between items-center px-2.5 py-1 rounded-md transition-all ${
                          ask.isWall 
                            ? "bg-rose-500/10 border border-rose-500/25 text-rose-300 font-bold" 
                            : "bg-[#111113] hover:bg-[#151518] text-zinc-400 border border-transparent"
                        }`}
                      >
                        <span className={ask.isWall ? "text-rose-300" : "text-rose-500/80"}>
                          ${ask.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                          {ask.isWall && <span className="ml-2 text-[8px] bg-rose-500/20 text-rose-400 border border-rose-500/30 px-1 py-0.2 rounded font-bold uppercase tracking-tight">{l2Walls.isSynthetic ? "Resistance Zid" : "Resistance Zid"}</span>}
                        </span>
                        <span className="text-zinc-300 font-medium">{Math.round(ask.volume).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Informative Footer */}
              <div className="text-[10px] text-zinc-500 border-t border-zinc-800/50 pt-2.5 px-1 leading-relaxed">
                {l2Walls.isSynthetic ? (
                  <span>
                    💡 <strong>Sintetički L2 Profil Likvidnosti:</strong> Pošto real-time Level 2 (knjiga naloga) za CME fjučerse (npr. MES) i US akcije (npr. AAPL) zahteva profesionalne licencirane i plaćene feedove, ovaj profil je matematički modelovan i sintetisan na bazi loaded RTH sesije koristeći Point of Control (POC), Value Area (VAH/VAL), dnevni raspon (High/Low) i standardne Pivot nivoe gde se limit nalozi na tržištima prirodno grupišu.
                  </span>
                ) : (
                  <span>
                    ⚡ <strong>Live Binance Order Book Feed:</strong> Podaci o dubini tržišta i nivoima kupovine/prodaje se povlače uživo sa Binance API-ja u realnom vremenu (svakih 15s).
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
