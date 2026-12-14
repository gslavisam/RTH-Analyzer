import React, { useMemo, useState, useEffect } from "react";
import { 
  TrendingUp, 
  TrendingDown, 
  Layers, 
  Sliders, 
  CheckCircle2, 
  AlertTriangle, 
  Activity, 
  BarChart4, 
  Calendar,
  Zap,
  Sparkles,
  Brain,
  RefreshCw,
  Bot
} from "lucide-react";
import { SessionRow, IntradayBar, AIProviderId } from "../types";
import { AIProviderSelector } from "./AIProviderSelector";

interface CompositeProfileProps {
  ticker: string;
  tickerName: string;
  sessions: SessionRow[];
}

export default function CompositeProfile({ ticker, tickerName, sessions }: CompositeProfileProps) {
  const [numBins, setNumBins] = useState<number>(50);
  const [showSessionLines, setShowSessionLines] = useState<boolean>(true);
  const [showHvnLvn, setShowHvnLvn] = useState<boolean>(true);
  const [showValueAreaShading, setShowValueAreaShading] = useState<boolean>(true);
  const [hoveredBin, setHoveredBin] = useState<any | null>(null);

  // AI Provider & Opinion State & Caching
  const [aiProvider, setAiProvider] = useState<AIProviderId>("auto");
  const [aiModel, setAiModel] = useState<string>("");
  const cacheKey = `rth_ai_opinion_${ticker}_${sessions.length}_${aiProvider}_${aiModel || "default"}`;
  const [opinion, setOpinion] = useState<string | null>(() => {
    try {
      return localStorage.getItem(cacheKey);
    } catch (e) {
      return null;
    }
  });
  const [usedProviderLabel, setUsedProviderLabel] = useState<string | null>(() => {
    try {
      return localStorage.getItem(`${cacheKey}_meta`);
    } catch (e) {
      return null;
    }
  });
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setLoading(false);
    try {
      const cached = localStorage.getItem(cacheKey);
      setOpinion(cached);
      setUsedProviderLabel(localStorage.getItem(`${cacheKey}_meta`));
    } catch (e) {
      setOpinion(null);
      setUsedProviderLabel(null);
    }
  }, [cacheKey]);

  // 1. Flatten all bars
  const allBars = useMemo(() => {
    return sessions.flatMap(s => s.bars || []);
  }, [sessions]);

  // 2. Find min & max prices across the entire period
  const { minPrice, maxPrice, totalVolume, totalSessionVolume, avgVolumePerSession } = useMemo(() => {
    if (allBars.length === 0) {
      return { minPrice: 0, maxPrice: 0, totalVolume: 0, totalSessionVolume: 0, avgVolumePerSession: 0 };
    }
    let min = Infinity;
    let max = -Infinity;
    let totVol = 0;
    for (const b of allBars) {
      if (b.low < min) min = b.low;
      if (b.high > max) max = b.high;
      totVol += b.volume;
    }

    let totSessVol = 0;
    sessions.forEach(s => {
      totSessVol += s.volume;
    });

    return { 
      minPrice: min, 
      maxPrice: max, 
      totalVolume: totVol, 
      totalSessionVolume: totSessVol,
      avgVolumePerSession: sessions.length > 0 ? totSessVol / sessions.length : 0 
    };
  }, [allBars, sessions]);

  // 3. Generate Composite Volume Profile
  const profileData = useMemo(() => {
    if (allBars.length === 0 || minPrice === maxPrice) {
      return { bins: [], maxBinVolume: 0, compositePocPrice: 0, compositeVah: 0, compositeVal: 0, pocBinIdx: -1 };
    }

    const binWidth = (maxPrice - minPrice) / numBins || 1;
    const bins = Array.from({ length: numBins }, (_, idx) => {
      const lowLimit = minPrice + idx * binWidth;
      const highLimit = lowLimit + binWidth;
      return {
        idx,
        low: lowLimit,
        high: highLimit,
        volume: 0,
        isPoc: false,
        isInValueArea: false
      };
    });

    // Populate volumes
    for (const b of allBars) {
      const binIdx = Math.min(
        numBins - 1,
        Math.max(0, Math.floor((b.close - minPrice) / binWidth))
      );
      bins[binIdx].volume += b.volume;
    }

    // Find POC bin
    let maxBinVolume = 0;
    let pocBinIdx = 0;
    for (let i = 0; i < bins.length; i++) {
      if (bins[i].volume > maxBinVolume) {
        maxBinVolume = bins[i].volume;
        pocBinIdx = i;
      }
    }
    bins[pocBinIdx].isPoc = true;
    const compositePocPrice = (bins[pocBinIdx].low + bins[pocBinIdx].high) / 2;

    // Standard 70% Value Area algorithm on composite bins
    const targetVolume = totalVolume * 0.70;
    let currentVolume = bins[pocBinIdx].volume;
    bins[pocBinIdx].isInValueArea = true;

    let L = pocBinIdx;
    let R = pocBinIdx;

    while (currentVolume < targetVolume && (L > 0 || R < bins.length - 1)) {
      let volBelow = 0;
      if (L > 0) {
        volBelow += bins[L - 1].volume;
        if (L > 1) volBelow += bins[L - 2].volume;
      }

      let volAbove = 0;
      if (R < bins.length - 1) {
        volAbove += bins[R + 1].volume;
        if (R < bins.length - 2) volAbove += bins[R + 2].volume;
      }

      if (L === 0) {
        R++;
        currentVolume += bins[R].volume;
        bins[R].isInValueArea = true;
      } else if (R === bins.length - 1) {
        L--;
        currentVolume += bins[L].volume;
        bins[L].isInValueArea = true;
      } else {
        if (volAbove >= volBelow) {
          R++;
          currentVolume += bins[R].volume;
          bins[R].isInValueArea = true;
        } else {
          L--;
          currentVolume += bins[L].volume;
          bins[L].isInValueArea = true;
        }
      }
    }

    const compositeVal = bins[L].low;
    const compositeVah = bins[R].high;

    return {
      bins,
      maxBinVolume,
      compositePocPrice,
      compositeVah,
      compositeVal,
      pocBinIdx
    };
  }, [allBars, minPrice, maxPrice, numBins, totalVolume]);

  // 4. Detect High Volume Nodes (HVN) and Low Volume Nodes (LVN)
  const keyNodes = useMemo(() => {
    if (profileData.bins.length < 5) return { hvns: [], lvns: [] };
    const { bins } = profileData;

    const detectedHvns: { price: number; volume: number; pct: number }[] = [];
    const detectedLvns: { price: number; volume: number; pct: number }[] = [];

    // Simple peak and valley detection on volume array
    for (let i = 2; i < bins.length - 2; i++) {
      const prev2 = bins[i - 2].volume;
      const prev1 = bins[i - 1].volume;
      const curr = bins[i].volume;
      const next1 = bins[i + 1].volume;
      const next2 = bins[i + 2].volume;

      const midPrice = (bins[i].low + bins[i].high) / 2;
      const pct = (curr / (totalVolume || 1)) * 100;

      // Peak conditions
      if (curr > prev1 && curr > next1 && curr > prev2 && curr > next2) {
        detectedHvns.push({ price: midPrice, volume: curr, pct });
      }
      // Valley conditions
      if (curr < prev1 && curr < next1 && curr < prev2 && curr < next2 && curr > 0) {
        detectedLvns.push({ price: midPrice, volume: curr, pct });
      }
    }

    // Sort nodes to return the top most significant ones
    const hvns = detectedHvns.sort((a, b) => b.volume - a.volume).slice(0, 3);
    const lvns = detectedLvns.sort((a, b) => a.volume - b.volume).slice(0, 3);

    return { hvns, lvns };
  }, [profileData, totalVolume]);

  // 5. Determine distribution profile shape
  const distributionType = useMemo(() => {
    if (keyNodes.hvns.length === 0) return "Normal Distribution";
    if (keyNodes.hvns.length === 1) return "Balanced Single Distribution";
    
    // Check if the distance between top 2 HVNs is significant
    const topHvns = [...keyNodes.hvns].sort((a, b) => b.volume - a.volume);
    if (topHvns.length >= 2) {
      const priceDiffRatio = Math.abs(topHvns[0].price - topHvns[1].price) / (maxPrice - minPrice || 1);
      if (priceDiffRatio > 0.15) {
        return "Double Distribution (Highly Segmented)";
      }
    }
    
    return "Multi-Distribution (Imbalanced Trend Profile)";
  }, [keyNodes, maxPrice, minPrice]);

  // Handler to fetch AI opinion from backend
  const generateOpinion = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/generate-opinion", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          ticker,
          tickerName,
          poc: profileData.compositePocPrice,
          vah: profileData.compositeVah,
          val: profileData.compositeVal,
          totalVolume,
          avgVolume: avgVolumePerSession,
          distributionType,
          hvns: keyNodes.hvns,
          lvns: keyNodes.lvns,
          numSessions: sessions.length,
          provider: aiProvider,
          model: aiModel || undefined
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Došlo je do greške prilikom generisanja analize.");
      }

      if (data.success && data.opinion) {
        setOpinion(data.opinion);
        const metaLabel = data.providerUsed
          ? `${data.providerUsed}${data.modelUsed ? ` · ${data.modelUsed}` : ""}`
          : null;
        setUsedProviderLabel(metaLabel);
        try {
          localStorage.setItem(cacheKey, data.opinion);
          if (metaLabel) {
            localStorage.setItem(`${cacheKey}_meta`, metaLabel);
          }
        } catch (e) {
          console.warn("Neuspelo čuvanje AI analize u lokalnoj memoriji:", e);
        }
      } else {
        throw new Error("API nije vratio ispravno mišljenje.");
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Greška pri komunikaciji sa serverom.");
    } finally {
      setLoading(false);
    }
  };

  // Helper parser for markdown lists & formatting in Serbian trading style
  const parseInlineBold = (text: string) => {
    const regex = /\*\*(.*?)\*\*/g;
    const elements: React.ReactNode[] = [];
    let lastIndex = 0;
    let match;
    let key = 0;
    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        elements.push(text.substring(lastIndex, match.index));
      }
      elements.push(
        <strong key={key++} className="text-emerald-400 font-bold font-mono px-0.5 bg-emerald-500/5 rounded">
          {match[1]}
        </strong>
      );
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < text.length) {
      elements.push(text.substring(lastIndex));
    }
    return elements.length > 0 ? elements : text;
  };

  const renderMarkdown = (text: string) => {
    if (!text) return null;
    return text.split("\n").map((line, idx) => {
      // Headers
      if (line.startsWith("### ")) {
        return (
          <h4 key={idx} className="text-xs font-bold text-white mt-4 mb-2 font-mono uppercase tracking-wider text-emerald-400 border-l-2 border-emerald-500 pl-2">
            {line.replace("### ", "")}
          </h4>
        );
      }
      if (line.startsWith("## ")) {
        return (
          <h3 key={idx} className="text-sm font-bold text-amber-400 mt-5 mb-3 border-b border-zinc-900 pb-1 font-mono uppercase flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
            {line.replace("## ", "")}
          </h3>
        );
      }
      if (line.startsWith("# ")) {
        return (
          <h2 key={idx} className="text-base font-extrabold text-white mt-6 mb-4 font-mono uppercase border-b border-zinc-800 pb-2">
            {line.replace("# ", "")}
          </h2>
        );
      }
      // Bullet lists
      if (line.startsWith("- ") || line.startsWith("* ")) {
        const content = line.substring(2);
        return (
          <div key={idx} className="flex items-start gap-2 text-xs text-zinc-300 my-1.5 pl-4">
            <span className="text-emerald-500 select-none mt-1">▪</span>
            <span className="leading-relaxed">{parseInlineBold(content)}</span>
          </div>
        );
      }
      // Numbered Lists
      const numMatch = line.match(/^(\d+)\.\s(.*)/);
      if (numMatch) {
        return (
          <div key={idx} className="flex items-start gap-2 text-xs text-zinc-300 my-1.5 pl-4">
            <span className="text-emerald-500 font-bold select-none mt-0.5 font-mono">{numMatch[1]}.</span>
            <span className="leading-relaxed">{parseInlineBold(numMatch[2])}</span>
          </div>
        );
      }
      // Blank lines
      if (line.trim() === "") {
        return <div key={idx} className="h-2" />;
      }
      // Normal paragraph
      return (
        <p key={idx} className="text-xs text-zinc-300 leading-relaxed my-2">
          {parseInlineBold(line)}
        </p>
      );
    });
  };

  if (sessions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-96 border border-zinc-800 bg-zinc-950/45 rounded-xl text-zinc-500 font-sans p-8">
        <Activity className="w-12 h-12 mb-3 stroke-[1] text-zinc-600 animate-pulse" />
        <h3 className="text-sm font-semibold uppercase text-zinc-400">No Historical Data Loaded</h3>
        <p className="text-xs text-zinc-600 mt-1 max-w-sm text-center">
          Please make sure the main instrument has been successfully loaded with daily sessions first to generate the macro Composite Volume Profile.
        </p>
      </div>
    );
  }

  // Dimension helpers for Composite Chart
  const svgWidth = 900;
  const svgHeight = 450;
  const paddingLeft = 60;
  const paddingRight = 180; // space for the horizontal profile bars on the right
  const paddingTop = 30;
  const paddingBottom = 40;

  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;

  const priceRange = maxPrice - minPrice || 1;
  const chartMax = maxPrice + priceRange * 0.02;
  const chartMin = minPrice - priceRange * 0.02;
  const chartRange = chartMax - chartMin;

  // Coordinate converters
  const getX = (index: number) => {
    if (sessions.length <= 1) return paddingLeft + chartWidth / 2;
    // sessions are ordered from newest to oldest in currentRows, so reverse them for chronological view
    return paddingLeft + (index / (sessions.length - 1)) * chartWidth;
  };

  const getY = (price: number) => {
    return paddingTop + chartHeight - ((price - chartMin) / chartRange) * chartHeight;
  };

  const reversedSessions = [...sessions].reverse();

  return (
    <div id="composite-analytics-wrapper" className="space-y-6 animate-fadeIn">
      {/* MACRO CONFIG & INFORMATION */}
      <div className="bg-[#0E0E10] border border-[#222] p-4 rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-white uppercase flex items-center gap-2 font-mono">
            <Layers className="w-4 h-4 text-emerald-400" />
            Composite Profile Engine
          </h3>
          <p className="text-xs text-zinc-400 mt-1">
            Aggregating all intraday bar volume across {sessions.length} sessions for <span className="text-emerald-400 font-semibold">{ticker}</span> ({tickerName}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-zinc-500 font-medium">Profile Resolution:</span>
            <div className="flex items-center gap-2">
              <input 
                type="range" 
                min="20" 
                max="100" 
                step="5"
                value={numBins} 
                onChange={(e) => setNumBins(Number(e.target.value))}
                className="w-24 h-1 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
              <span className="font-mono text-emerald-400 font-semibold w-8 text-right">{numBins} bins</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-l border-zinc-800 pl-4">
            <button
              onClick={() => setShowSessionLines(!showSessionLines)}
              className={`px-2 py-1 rounded border text-[10px] font-bold tracking-wider transition-all uppercase ${
                showSessionLines 
                  ? "bg-zinc-800 text-emerald-400 border-emerald-500/30" 
                  : "bg-zinc-900 text-zinc-500 border-zinc-800"
              }`}
            >
              Overlay Sessions
            </button>
            <button
              onClick={() => setShowHvnLvn(!showHvnLvn)}
              className={`px-2 py-1 rounded border text-[10px] font-bold tracking-wider transition-all uppercase ${
                showHvnLvn 
                  ? "bg-zinc-800 text-teal-400 border-teal-500/30" 
                  : "bg-zinc-900 text-zinc-500 border-zinc-800"
              }`}
              title="Prikaži/sakrij nivoe visoke (HVN) i niske (LVN) koncentracije volumena na grafikonu"
            >
              HVN/LVN Lines
            </button>
            <button
              onClick={() => setShowValueAreaShading(!showValueAreaShading)}
              className={`px-2 py-1 rounded border text-[10px] font-bold tracking-wider transition-all uppercase ${
                showValueAreaShading 
                  ? "bg-zinc-800 text-amber-400 border-amber-500/30" 
                  : "bg-zinc-900 text-zinc-500 border-zinc-800"
              }`}
              title="Prikaži/sakrij osenčen prostor vrednosti (Value Area) u pozadini grafikona"
            >
              Value Shading
            </button>
          </div>
        </div>
      </div>

      {/* COMPOSITE STATS BENTO GRID */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0E0E10] border border-[#222] p-4 rounded-xl flex flex-col justify-between">
          <div>
            <div className="text-[9px] text-zinc-500 uppercase font-bold mb-1 tracking-wider">Composite POC Price</div>
            <div className="text-xl font-mono text-amber-400 font-bold">{profileData.compositePocPrice.toFixed(2)}</div>
          </div>
          <div className="text-[10px] text-zinc-400 mt-2 font-mono bg-amber-500/5 border border-amber-500/10 px-2 py-1 rounded">
            Najprometnija cena (najveći volumen)
          </div>
        </div>

        <div className="bg-[#0E0E10] border border-[#222] p-4 rounded-xl flex flex-col justify-between">
          <div>
            <div className="text-[9px] text-zinc-500 uppercase font-bold mb-1 tracking-wider">Composite Value Area (VAH/VAL)</div>
            <div className="text-md font-mono text-emerald-400 font-bold flex items-center gap-1">
              <span>{profileData.compositeVah.toFixed(2)}</span>
              <span className="text-zinc-500 font-light">-</span>
              <span>{profileData.compositeVal.toFixed(2)}</span>
            </div>
          </div>
          <div className="text-[10px] text-zinc-400 mt-2 font-mono bg-emerald-500/5 border border-emerald-500/10 px-2 py-1 rounded">
            Zona gde je razmenjeno 70% obima
          </div>
        </div>

        <div className="bg-[#0E0E10] border border-[#222] p-4 rounded-xl flex flex-col justify-between">
          <div>
            <div className="text-[9px] text-zinc-500 uppercase font-bold mb-1 tracking-wider">Total Cumulative RTH Volume</div>
            <div className="text-xl font-mono text-zinc-300 font-bold">{(totalVolume / 1000000).toFixed(2)}M</div>
          </div>
          <div className="text-[10px] text-zinc-500 mt-2 font-mono">
            Avg per day: {(avgVolumePerSession / 1000).toFixed(1)}k
          </div>
        </div>

        <div className="bg-[#0E0E10] border border-[#222] p-4 rounded-xl flex flex-col justify-between">
          <div>
            <div className="text-[9px] text-zinc-500 uppercase font-bold mb-1 tracking-wider">Composite Distribution Shape</div>
            <div className="text-sm font-semibold text-white tracking-tight flex items-center gap-1.5 uppercase mt-1">
              <Zap className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{distributionType}</span>
            </div>
          </div>
          <div className="text-[10px] text-zinc-400 mt-2 font-mono bg-emerald-500/5 border border-emerald-500/10 px-2 py-1 rounded">
            Karakter i ravnoteža tržišta u periodu
          </div>
        </div>
      </div>

      {/* COMPOSITE CHART & LISTINGS */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        
        {/* CHART PORT (COL SPAN 8) */}
        <div className="xl:col-span-8 bg-[#0E0E10] border border-[#222] rounded-xl p-5 flex flex-col justify-between min-h-[500px] shadow-2xl relative">
          
          <div className="flex items-center justify-between border-b border-zinc-900 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <BarChart4 className="w-4 h-4 text-emerald-500" />
              <span className="text-xs uppercase font-bold tracking-widest text-zinc-300">Composite Volume Profile Overlay</span>
            </div>
            <span className="text-[10px] text-zinc-500 font-mono">
              X-Axis: Chronological Sessions | Y-Axis: Price (USD)
            </span>
          </div>

          <div className="relative flex-1">
            {/* Legend inside chart */}
            <div className="absolute top-2 left-4 bg-zinc-950/80 border border-zinc-800 rounded px-2.5 py-1.5 text-[10px] text-zinc-400 space-y-1 z-10 font-mono backdrop-blur">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-0.5 bg-amber-400 inline-block"></span>
                <span>Composite POC: {profileData.compositePocPrice.toFixed(2)}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-0.5 border-t border-dashed border-emerald-500 inline-block"></span>
                <span>Composite VAH: {profileData.compositeVah.toFixed(2)}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-0.5 border-t border-dashed border-rose-500 inline-block"></span>
                <span>Composite VAL: {profileData.compositeVal.toFixed(2)}</span>
              </div>
              {showSessionLines && (
                <div className="flex items-center gap-2 border-t border-zinc-900 pt-1 mt-1">
                  <span className="w-2.5 h-0.5 border-t border-dashed border-[#fbbf24] inline-block"></span>
                  <span>Daily Session POC (Povezano)</span>
                </div>
              )}
            </div>

            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full h-auto select-none overflow-visible"
              id="composite-profile-svg"
            >
              {/* 3. Value Area Shading in Background */}
              {showValueAreaShading && (
                <rect
                  x={paddingLeft}
                  y={getY(profileData.compositeVah)}
                  width={chartWidth}
                  height={Math.abs(getY(profileData.compositeVal) - getY(profileData.compositeVah))}
                  fill="rgba(16, 185, 129, 0.04)"
                  stroke="rgba(16, 185, 129, 0.08)"
                  strokeWidth="1"
                />
              )}

              {/* Grids / Background guides */}
              {Array.from({ length: 5 }).map((_, i) => {
                const fraction = i / 4;
                const price = chartMin + fraction * chartRange;
                const y = getY(price);
                return (
                  <g key={i}>
                    <line
                      x1={paddingLeft}
                      y1={y}
                      x2={paddingLeft + chartWidth}
                      y2={y}
                      stroke="#1F1F22"
                      strokeWidth="0.8"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={paddingLeft - 8}
                      y={y + 3}
                      className="text-[9px] font-mono text-zinc-300 font-semibold fill-current"
                      textAnchor="end"
                    >
                      {price.toFixed(1)}
                    </text>
                  </g>
                );
              })}

              {/* Time reference tags */}
              {reversedSessions.map((s, idx) => {
                if (idx % Math.ceil(reversedSessions.length / 5) === 0 || idx === reversedSessions.length - 1) {
                  const x = getX(idx);
                  return (
                    <g key={idx}>
                      <line
                        x1={x}
                        y1={paddingTop}
                        x2={x}
                        y2={paddingTop + chartHeight}
                        stroke="#1F1F22"
                        strokeWidth="0.8"
                      />
                      <text
                        x={x}
                        y={paddingTop + chartHeight + 15}
                        className="text-[9px] font-mono text-zinc-300 fill-current"
                        textAnchor="middle"
                      >
                        {s.date.substring(5)}
                      </text>
                    </g>
                  );
                }
                return null;
              })}

              {/* DRAW COMPOSITE VOLUME PROFILE BINS (on the right margin) */}
              {profileData.bins.map((bin, idx) => {
                const yLow = getY(bin.low);
                const yHigh = getY(bin.high);
                const binH = Math.abs(yLow - yHigh);
                const barLength = profileData.maxBinVolume > 0 
                  ? (bin.volume / profileData.maxBinVolume) * paddingRight 
                  : 0;

                const xStart = paddingLeft + chartWidth;
                const isHovered = hoveredBin?.idx === bin.idx;

                let fillHex = "rgba(63, 63, 70, 0.25)"; // bg-zinc-700/25 default
                let borderHex = "rgba(82, 82, 91, 0.4)"; // border-zinc-600/40
                
                if (bin.isInValueArea) {
                  fillHex = bin.isPoc 
                    ? "rgba(245, 158, 11, 0.35)" // poc in VA
                    : "rgba(16, 185, 129, 0.18)"; // normal VA
                  borderHex = bin.isPoc
                    ? "rgba(245, 158, 11, 0.7)"
                    : "rgba(16, 185, 129, 0.4)";
                } else if (bin.isPoc) {
                  fillHex = "rgba(245, 158, 11, 0.35)";
                  borderHex = "rgba(245, 158, 11, 0.7)";
                }

                if (isHovered) {
                  fillHex = bin.isPoc ? "rgba(245, 158, 11, 0.6)" : "rgba(16, 185, 129, 0.4)";
                }

                return (
                  <rect
                    key={idx}
                    x={xStart}
                    y={yHigh}
                    width={Math.max(2, barLength)}
                    height={Math.max(1, binH - 0.5)}
                    fill={fillHex}
                    stroke={borderHex}
                    strokeWidth="0.5"
                    className="transition-all duration-100 cursor-pointer"
                    onMouseEnter={() => setHoveredBin(bin)}
                    onMouseLeave={() => setHoveredBin(null)}
                  />
                );
              })}

              {/* Connect Daily Session POC points with a dashed yellow line */}
              {showSessionLines && (() => {
                const points = reversedSessions
                  .map((s, idx) => {
                    if (!s.poc) return null;
                    return { x: getX(idx), y: getY(s.poc) };
                  })
                  .filter((p): p is { x: number; y: number } => p !== null);

                if (points.length < 2) return null;

                const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");

                return (
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#fbbf24"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                    opacity="0.8"
                  />
                );
              })()}

              {/* OVERLAY SESSIONS ON CHART */}
              {showSessionLines && reversedSessions.map((s, idx) => {
                const x = getX(idx);
                const yHigh = getY(s.high);
                const yLow = getY(s.low);
                const yOpen = getY(s.open);
                const yClose = getY(s.close);
                const isGreen = s.close >= s.open;

                return (
                  <g key={idx} className="opacity-70 hover:opacity-100 transition-opacity">
                    {/* Daily Range vertical line */}
                    <line
                      x1={x}
                      y1={yHigh}
                      x2={x}
                      y2={yLow}
                      stroke={isGreen ? "#10b981" : "#ef4444"}
                      strokeWidth="1.5"
                    />
                    {/* Daily Value Area marker if available */}
                    <line
                      x1={x - 4}
                      y1={getY(s.vah_profile)}
                      x2={x + 4}
                      y2={getY(s.vah_profile)}
                      stroke="#10b981"
                      strokeWidth="1"
                      opacity="0.6"
                    />
                    <line
                      x1={x - 4}
                      y1={getY(s.val_profile)}
                      x2={x + 4}
                      y2={getY(s.val_profile)}
                      stroke="#ef4444"
                      strokeWidth="1"
                      opacity="0.6"
                    />
                    {/* Open / Close tick indicators */}
                    <circle
                      cx={x}
                      cy={yOpen}
                      r="2"
                      fill="#06b6d4"
                    />
                    <circle
                      cx={x}
                      cy={yClose}
                      r="2"
                      fill="#8b5cf6"
                    />
                    {/* Daily POC Marker */}
                    {s.poc && (
                      <line
                        x1={x - 4}
                        y1={getY(s.poc)}
                        x2={x + 4}
                        y2={getY(s.poc)}
                        stroke="#fbbf24"
                        strokeWidth="2"
                        opacity="0.95"
                      />
                    )}
                  </g>
                );
              })}

              {/* OVERLAY COMPOSITE POC, VAH, VAL HORIZONTAL LINES */}
              {/* VAH */}
              <line
                x1={paddingLeft}
                y1={getY(profileData.compositeVah)}
                x2={paddingLeft + chartWidth + paddingRight}
                y2={getY(profileData.compositeVah)}
                stroke="#10b981"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                opacity="0.8"
              />
              <text
                x={paddingLeft + chartWidth + 5}
                y={getY(profileData.compositeVah) - 4}
                className="text-[9px] font-mono font-bold text-[#10b981]"
              >
                C-VAH: {profileData.compositeVah.toFixed(2)}
              </text>

              {/* VAL */}
              <line
                x1={paddingLeft}
                y1={getY(profileData.compositeVal)}
                x2={paddingLeft + chartWidth + paddingRight}
                y2={getY(profileData.compositeVal)}
                stroke="#ef4444"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                opacity="0.8"
              />
              <text
                x={paddingLeft + chartWidth + 5}
                y={getY(profileData.compositeVal) + 11}
                className="text-[9px] font-mono font-bold text-[#ef4444]"
              >
                C-VAL: {profileData.compositeVal.toFixed(2)}
              </text>

              {/* POC */}
              <line
                x1={paddingLeft}
                y1={getY(profileData.compositePocPrice)}
                x2={paddingLeft + chartWidth + paddingRight}
                y2={getY(profileData.compositePocPrice)}
                stroke="#f59e0b"
                strokeWidth="2"
                opacity="0.9"
              />
              <text
                x={paddingLeft + 10}
                y={getY(profileData.compositePocPrice) - 4}
                className="text-[9px] font-mono font-bold text-[#f59e0b] bg-zinc-950 px-1 py-0.2 rounded animate-fadeIn"
              >
                C-POC: {profileData.compositePocPrice.toFixed(2)}
              </text>

              {/* 2. HVN / LVN Lines on chart */}
              {showHvnLvn && keyNodes.hvns
                .filter(node => Math.abs(node.price - profileData.compositePocPrice) > (maxPrice - minPrice) * 0.015)
                .slice(0, 2)
                .map((node, idx) => (
                  <g key={`chart-hvn-${idx}`} className="animate-fadeIn">
                    <line
                      x1={paddingLeft}
                      y1={getY(node.price)}
                      x2={paddingLeft + chartWidth + (paddingRight * 0.4)}
                      y2={getY(node.price)}
                      stroke="#10b981"
                      strokeWidth="1"
                      strokeDasharray="2 3"
                      opacity="0.45"
                    />
                    <text
                      x={paddingLeft + 120 + (idx * 110)}
                      y={getY(node.price) - 3}
                      className="text-[8px] font-mono font-bold text-emerald-400 opacity-60 bg-[#0E0E10]/80 px-1 rounded"
                    >
                      HVN #{idx+1}: {node.price.toFixed(2)}
                    </text>
                  </g>
                ))}

              {showHvnLvn && keyNodes.lvns.slice(0, 2).map((node, idx) => (
                <g key={`chart-lvn-${idx}`} className="animate-fadeIn">
                  <line
                    x1={paddingLeft}
                    y1={getY(node.price)}
                    x2={paddingLeft + chartWidth + (paddingRight * 0.4)}
                    y2={getY(node.price)}
                    stroke="#f43f5e"
                    strokeWidth="1"
                    strokeDasharray="2 3"
                    opacity="0.45"
                  />
                  <text
                    x={paddingLeft + chartWidth - 120 - (idx * 110)}
                    y={getY(node.price) - 3}
                    className="text-[8px] font-mono font-bold text-rose-400 opacity-60 bg-[#0E0E10]/80 px-1 rounded"
                  >
                    LVN #{idx+1}: {node.price.toFixed(2)}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          {/* Hovered Bin detail tooltip */}
          {hoveredBin ? (
            <div className="mt-2 bg-zinc-900/60 border border-zinc-800 rounded p-2 flex items-center justify-between text-xs font-mono text-zinc-300">
              <div className="flex items-center gap-3">
                <span>Range: <strong className="text-white">{hoveredBin.low.toFixed(2)} - {hoveredBin.high.toFixed(2)}</strong></span>
                <span>Volume: <strong className="text-emerald-400">{hoveredBin.volume.toLocaleString()}</strong></span>
                <span>Share: <strong className="text-zinc-400">{((hoveredBin.volume / totalVolume) * 100).toFixed(1)}%</strong></span>
              </div>
              <div className="flex gap-2">
                {hoveredBin.isPoc && <span className="text-[9px] font-bold uppercase bg-amber-500/10 text-amber-400 px-1.5 py-0.2 rounded border border-amber-500/20">Point of Control (POC)</span>}
                {hoveredBin.isInValueArea && <span className="text-[9px] font-bold uppercase bg-emerald-500/10 text-emerald-400 px-1.5 py-0.2 rounded border border-emerald-500/20">In Value Area</span>}
              </div>
            </div>
          ) : (
            <div className="mt-2 text-center text-[10px] text-zinc-600 font-mono select-none">
              Prođi mišem preko stupaca obima sa desne strane za uvid u volumetrijske podatke opsega.
            </div>
          )}
        </div>

        {/* SIDE PANELS: KEY LEVELS & VOLUME NODES (COL SPAN 4) */}
        <div className="xl:col-span-4 flex flex-col space-y-6">
          
          {/* HIGH VOLUME NODES PANEL */}
          <div className="bg-[#0E0E10] border border-[#222] p-5 rounded-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3 border-b border-zinc-900 pb-2">
                <span className="text-xs font-bold text-white uppercase flex items-center gap-2 font-mono">
                  <span className="w-2 h-2 bg-emerald-400 rounded-full"></span>
                  High Volume Nodes (HVN)
                </span>
                <span className="text-[9px] text-zinc-500 uppercase font-mono">Rezonanca / Podrška</span>
              </div>
              
              <p className="text-[11px] text-zinc-400 leading-relaxed mb-4">
                HVN nivoi predstavljaju magnete za cenu. To su cene na kojima je došlo do najveće razmene ugovora, ukazujući na zone visoke likvidnosti i konsenzusa (support/resistance).
              </p>

              <div className="space-y-3">
                {keyNodes.hvns.map((node, i) => (
                  <div key={i} className="bg-zinc-900/40 border border-zinc-900 p-3 rounded-lg flex items-center justify-between hover:border-zinc-800 transition-all">
                    <div>
                      <div className="text-[11px] text-zinc-500 uppercase font-bold font-mono">Node #{i+1} Price</div>
                      <div className="text-md font-bold text-emerald-400 font-mono mt-0.5">{node.price.toFixed(2)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-zinc-500 font-mono">Concentration</div>
                      <div className="text-sm font-bold text-white font-mono mt-0.5">{node.pct.toFixed(2)}% <span className="text-[10px] text-zinc-500 font-normal">vol</span></div>
                    </div>
                  </div>
                ))}
                {keyNodes.hvns.length === 0 && (
                  <div className="text-center py-4 text-xs text-zinc-600 font-mono">
                    Nije pronađen nijedan značajan HVN vrh.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* LOW VOLUME NODES PANEL */}
          <div className="bg-[#0E0E10] border border-[#222] p-5 rounded-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3 border-b border-zinc-900 pb-2">
                <span className="text-xs font-bold text-white uppercase flex items-center gap-2 font-mono">
                  <span className="w-2 h-2 bg-rose-500 rounded-full"></span>
                  Low Volume Nodes (LVN)
                </span>
                <span className="text-[9px] text-zinc-500 uppercase font-mono font-semibold">Odbijanje / Praznine</span>
              </div>
              
              <p className="text-[11px] text-zinc-400 leading-relaxed mb-4">
                LVN nivoi predstavljaju zone odbijanja. Cena obično brzo prolazi kroz ove raspone jer nema interesovanja za trgovinu, često formirajući praznine likvidnosti.
              </p>

              <div className="space-y-3">
                {keyNodes.lvns.map((node, i) => (
                  <div key={i} className="bg-zinc-900/40 border border-zinc-900 p-3 rounded-lg flex items-center justify-between hover:border-zinc-800 transition-all">
                    <div>
                      <div className="text-[11px] text-zinc-500 uppercase font-bold font-mono">Node #{i+1} Price</div>
                      <div className="text-md font-bold text-rose-400 font-mono mt-0.5">{node.price.toFixed(2)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-zinc-500 font-mono">Concentration</div>
                      <div className="text-sm font-bold text-white font-mono mt-0.5">{node.pct.toFixed(3)}% <span className="text-[10px] text-zinc-500 font-normal">vol</span></div>
                    </div>
                  </div>
                ))}
                {keyNodes.lvns.length === 0 && (
                  <div className="text-center py-4 text-xs text-zinc-600 font-mono">
                    Nije pronađen nijedan značajan LVN prazan prostor.
                  </div>
                )}
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* AI VOLUMETRIC ANALYSIS PANEL */}
      <div className="bg-[#0E0E10] border border-[#222] p-6 rounded-xl relative overflow-hidden shadow-2xl mt-6">
        {/* Decorative glowing gradient backdrop */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none -mr-32 -mt-32"></div>
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-amber-500/5 rounded-full blur-3xl pointer-events-none -ml-32 -mb-32"></div>

        <div className="relative flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-zinc-900 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white uppercase font-mono flex items-center gap-2 flex-wrap">
                <span>Kompozitno AI Volumetrijsko Mišljenje —</span>
                <span className="text-emerald-400 font-bold">{ticker}</span>
                <span className="text-zinc-500 text-xs">({sessions.length} Sesija)</span>
                <span className="text-[9px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded font-bold tracking-widest uppercase">
                  {usedProviderLabel || (aiProvider === "auto" ? "Auto Multi-AI" : aiProvider)}
                </span>
              </h3>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Stručni osvrt veštačke inteligencije na bazi obračunatih parametara, HVN/LVN čvorova i teorije aukcije.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <AIProviderSelector
              provider={aiProvider}
              model={aiModel}
              onProviderChange={(nextProvider, defaultModel) => {
                setAiProvider(nextProvider);
                setAiModel(nextProvider === "auto" ? "" : defaultModel);
              }}
              onModelChange={setAiModel}
            />

            {opinion && !loading && (
              <button
                onClick={generateOpinion}
                className="px-4 py-2 rounded-lg bg-zinc-900 text-zinc-300 hover:text-white border border-zinc-800 hover:border-zinc-700 text-xs font-semibold font-mono flex items-center gap-2 cursor-pointer transition-all shrink-0 animate-fadeIn"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Regeneriši Analizu
              </button>
            )}
          </div>
        </div>

        {/* Dynamic States */}
        {loading ? (
          <div className="space-y-4 py-4 animate-pulse">
            <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
              <Bot className="w-4 h-4 animate-bounce" />
              <span>AI model analizira strukturu volumena, lokaciju POC-a i HVN/LVN čvorove...</span>
            </div>
            <div className="h-4 bg-zinc-900 rounded w-1/3"></div>
            <div className="space-y-2">
              <div className="h-3 bg-zinc-900/60 rounded w-full"></div>
              <div className="h-3 bg-zinc-900/60 rounded w-5/6"></div>
              <div className="h-3 bg-zinc-900/60 rounded w-4/5"></div>
            </div>
            <div className="h-4 bg-zinc-900 rounded w-1/4 pt-4"></div>
            <div className="space-y-2">
              <div className="h-3 bg-zinc-900/60 rounded w-full"></div>
              <div className="h-3 bg-zinc-900/60 rounded w-11/12"></div>
            </div>
          </div>
        ) : error ? (
          <div className="bg-red-500/5 border border-red-500/10 p-4 rounded-xl flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-xs font-bold text-red-400 uppercase font-mono">Došlo je do greške</h4>
              <p className="text-xs text-zinc-400 leading-relaxed">{error}</p>
              <button
                onClick={generateOpinion}
                className="mt-3 px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 hover:border-red-500/30 rounded text-[10px] font-bold tracking-wider uppercase transition-all cursor-pointer"
              >
                Pokušaj ponovo
              </button>
            </div>
          </div>
        ) : opinion ? (
          <div className="bg-zinc-950/40 border border-zinc-900/50 p-5 rounded-xl space-y-4 max-w-none text-zinc-300 font-sans shadow-inner leading-relaxed">
            {renderMarkdown(opinion)}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center py-10">
            <div className="w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-3">
              <Brain className="w-6 h-6 text-zinc-500" />
            </div>
            <h4 className="text-xs font-bold text-zinc-400 uppercase font-mono tracking-wider">
              Nema generisane analize
            </h4>
            <p className="text-xs text-zinc-500 max-w-md mt-1 mb-5">
              Kliknite na dugme ispod kako bi veštačka inteligencija detaljno interpretirala ovaj Composite Volume Profile i ponudila taktički trading plan.
            </p>
            <button
              onClick={generateOpinion}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-black text-xs font-bold font-mono flex items-center gap-2 cursor-pointer shadow-lg hover:shadow-emerald-500/10 transition-all uppercase tracking-wider scale-100 active:scale-95"
            >
              <Brain className="w-4 h-4" />
              Generiši AI Analizu Tržišta
            </button>
          </div>
        )}
      </div>

    </div>
  );
}
