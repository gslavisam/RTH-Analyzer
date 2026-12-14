import React, { useState, useEffect } from "react";
import { SessionRow, AIProviderId } from "../types";
import { AIProviderSelector } from "./AIProviderSelector";
import { 
  Sparkles, 
  Brain, 
  RefreshCw, 
  Bot, 
  AlertTriangle 
} from "lucide-react";

interface IntradayOpinionProps {
  session: SessionRow;
  tickerName: string;
  calcMode: "simple" | "profile";
}

export default function IntradayOpinion({ session, tickerName, calcMode }: IntradayOpinionProps) {
  // AI Provider & State & Cache for this specific day
  const [aiProvider, setAiProvider] = useState<AIProviderId>("auto");
  const [aiModel, setAiModel] = useState<string>("");
  const cacheKey = `rth_intraday_opinion_${session.ticker || "UNKNOWN"}_${session.date}_${calcMode}_${aiProvider}_${aiModel || "default"}`;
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

  const generateIntradayOpinion = async () => {
    setLoading(true);
    setError(null);
    try {
      const activeVah = calcMode === "simple" ? session.vah_simple : session.vah_profile;
      const activeVal = calcMode === "simple" ? session.val_simple : session.val_profile;

      const response = await fetch("/api/generate-intraday-opinion", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          ticker: session.ticker || "UNKNOWN",
          tickerName,
          date: session.date,
          open: session.open,
          high: session.high,
          low: session.low,
          close: session.close,
          volume: session.volume,
          poc: session.poc,
          vah: activeVah,
          val: activeVal,
          calcMode,
          provider: aiProvider,
          model: aiModel || undefined
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Došlo je do greške prilikom generisanja dnevne analize.");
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
          console.warn("Neuspelo čuvanje analize u lokalnoj memoriji:", e);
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
      if (line.startsWith("### ")) {
        return (
          <h4 key={idx} className="text-[11px] font-bold text-white mt-3 mb-1.5 font-mono uppercase tracking-wider text-emerald-400 border-l border-emerald-500 pl-1.5 animate-fadeIn">
            {line.replace("### ", "")}
          </h4>
        );
      }
      if (line.startsWith("## ")) {
        return (
          <h3 key={idx} className="text-xs font-bold text-amber-400 mt-4 mb-2 border-b border-zinc-900 pb-1 font-mono uppercase flex items-center gap-1 animate-fadeIn">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
            {line.replace("## ", "")}
          </h3>
        );
      }
      if (line.startsWith("- ") || line.startsWith("* ")) {
        const content = line.substring(2);
        return (
          <div key={idx} className="flex items-start gap-1.5 text-[11px] text-zinc-300 my-1 pl-2 animate-fadeIn">
            <span className="text-emerald-500 select-none mt-1">▪</span>
            <span className="leading-relaxed">{parseInlineBold(content)}</span>
          </div>
        );
      }
      const numMatch = line.match(/^(\d+)\.\s(.*)/);
      if (numMatch) {
        return (
          <div key={idx} className="flex items-start gap-1.5 text-[11px] text-zinc-300 my-1 pl-2 animate-fadeIn">
            <span className="text-emerald-500 font-bold select-none mt-0.5 font-mono">{numMatch[1]}.</span>
            <span className="leading-relaxed">{parseInlineBold(numMatch[2])}</span>
          </div>
        );
      }
      if (line.trim() === "") {
        return <div key={idx} className="h-1" />;
      }
      return (
        <p key={idx} className="text-[11px] text-zinc-300 leading-relaxed my-1 animate-fadeIn">
          {parseInlineBold(line)}
        </p>
      );
    });
  };

  return (
    <div className="bg-[#0E0E10] border border-[#222] p-5 rounded-xl relative overflow-hidden shadow-xl mt-4">
      <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none -mr-16 -mt-16"></div>

      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-zinc-900 pb-3 mb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-emerald-400 animate-pulse shrink-0" />
          <span className="text-xs font-bold text-white uppercase font-mono flex items-center gap-1.5 flex-wrap">
            <span>Dnevno AI Volumetrijsko Mišljenje —</span>
            <span className="text-emerald-400 font-bold">{session.ticker || "UNKNOWN"}</span>
            <span className="text-zinc-400 text-[10px]">({tickerName})</span>
            <span className="text-zinc-500">—</span>
            <span className="text-amber-400 font-bold">{session.date}</span>
            {usedProviderLabel && (
              <span className="text-[9px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded font-semibold uppercase tracking-wider">
                {usedProviderLabel}
              </span>
            )}
          </span>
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
              onClick={generateIntradayOpinion}
              className="text-[10px] text-zinc-400 hover:text-white font-semibold font-mono flex items-center gap-1 cursor-pointer transition-all hover:scale-105 active:scale-95 shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              Regeneriši
            </button>
          )}
        </div>
      </div>

      {/* State displays */}
      {loading ? (
        <div className="space-y-3 py-2 animate-pulse">
          <div className="flex items-center gap-2 text-[11px] font-mono text-emerald-400">
            <Bot className="w-3.5 h-3.5 animate-bounce" />
            <span>AI model analizira aukcijsku strukturu za {session.date}...</span>
          </div>
          <div className="h-2.5 bg-zinc-900 rounded w-5/6"></div>
          <div className="h-2.5 bg-zinc-900/60 rounded w-4/5"></div>
        </div>
      ) : error ? (
        <div className="bg-red-500/5 border border-red-500/10 p-3 rounded-lg flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="text-[11px] font-bold text-red-400 uppercase font-mono block">Greška pri analizi</span>
            <p className="text-[10px] text-zinc-400 leading-normal">{error}</p>
            <button
              onClick={generateIntradayOpinion}
              className="mt-2 px-2 py-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded text-[9px] font-bold tracking-wider uppercase transition-all cursor-pointer"
            >
              Pokušaj ponovo
            </button>
          </div>
        </div>
      ) : opinion ? (
        <div className="bg-zinc-950/45 border border-zinc-900/40 p-4 rounded-lg space-y-2 max-w-none text-zinc-300 font-sans shadow-inner leading-relaxed text-[11px]">
          {renderMarkdown(opinion)}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center text-center py-4">
          <Brain className="w-5 h-5 text-zinc-600 mb-2" />
          <p className="text-[11px] text-zinc-500 max-w-xs mb-3">
            Generišite sažetu ekspertsku analizu aukcije i ključnih dnevnih nivoa za {session.date}.
          </p>
          <button
            onClick={generateIntradayOpinion}
            className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-emerald-400 border border-emerald-500/10 hover:border-emerald-500/20 text-[10px] font-bold font-mono flex items-center gap-1.5 cursor-pointer shadow-md transition-all uppercase tracking-wider scale-100 active:scale-95"
          >
            <Brain className="w-3.5 h-3.5" />
            Generiši AI Analizu Sesije
          </button>
        </div>
      )}
    </div>
  );
}
