import React, { useState, useEffect, useMemo } from "react";
import { 
  TrendingUp, 
  TrendingDown, 
  Download, 
  RefreshCw, 
  Calendar, 
  Settings2, 
  CheckCircle2, 
  AlertTriangle, 
  HelpCircle, 
  Database, 
  Sliders, 
  Layers, 
  ChevronRight,
  TrendingUp as TrendUpIcon,
  Search,
  BookOpen,
  Activity,
  Menu,
  X
} from "lucide-react";
import { SessionRow, TickerFetchResult, BinanceWallsResult, PolymarketOddItem } from "./types";
import IntradayChart from "./components/IntradayChart";
import CompositeProfile from "./components/CompositeProfile";
import IntradayOpinion from "./components/IntradayOpinion";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { OfflineIndicator } from "./components/OfflineIndicator";

const DEFAULT_TICKERS = ["BTC-USD", "ETH-USD", "MES", "AAPL", "NVDA", "MSFT", "AMZN", "META", "GOOGL"];

const DEFAULT_TICKER_NAMES: Record<string, string> = {
  "BTC-USD": "Bitcoin USD Index",
  "ETH-USD": "Ethereum USD Index",
  "MES": "Micro E-mini S&P 500 Futures",
  "AAPL": "Apple Inc. Common Stock",
  "NVDA": "NVIDIA Corporation Stock",
  "MSFT": "Microsoft Corporation Stock",
  "AMZN": "Amazon.com, Inc. Stock",
  "META": "Meta Platforms, Inc. Stock",
  "GOOGL": "Alphabet Inc. Class A Stock",
  "GOOG": "Alphabet Inc. Class C Stock",
  "ES": "E-mini S&P 500 Futures",
  "NQ": "E-mini Nasdaq 100 Futures",
  "YM": "Dow Jones Industrial Futures",
  "RTY": "E-mini Russell 2000 Futures",
  "TSLA": "Tesla, Inc. Common Stock",
  "NFLX": "Netflix, Inc. Common Stock",
  "AMD": "Advanced Micro Devices, Inc.",
  "QQQ": "Invesco QQQ Trust ETF",
  "SPY": "SPDR S&P 500 ETF Trust",
};

export default function App() {
  // State for config
  const [tickers, setTickers] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("rth_analyzer_tickers");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.error("Failed to load tickers from localStorage", e);
    }
    return DEFAULT_TICKERS;
  });

  const [tickerNames, setTickerNames] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem("rth_analyzer_ticker_names");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed === "object" && parsed !== null) {
          return { ...DEFAULT_TICKER_NAMES, ...parsed };
        }
      }
    } catch (e) {
      console.error("Failed to load ticker names from localStorage", e);
    }
    return DEFAULT_TICKER_NAMES;
  });

  const [selectedTicker, setSelectedTicker] = useState<string>(() => {
    try {
      const saved = localStorage.getItem("rth_analyzer_tickers");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed[0];
        }
      }
    } catch (e) {}
    return "MES";
  });

  const [startDate, setStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 31);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  const [endDate, setEndDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  const [chartInterval, setChartInterval] = useState<string>("5m");
  const [calcMode, setCalcMode] = useState<"simple" | "profile">("profile");
  const [activeTab, setActiveTab] = useState<"intraday" | "macro">("intraday");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);
  
  // Data State
  const [allData, setAllData] = useState<Record<string, SessionRow[]>>({});
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedSessionDate, setSelectedSessionDate] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>("");

  // Search/Add Ticker State
  const [newTicker, setNewTicker] = useState<string>("");
  const [tickerError, setTickerError] = useState<string | null>(null);
  const [isValidating, setIsValidating] = useState<boolean>(false);

  // Statistics & Metrics State (calculated based on currently visible/filtered rows)
  const [tickerPriceChanges, setTickerPriceChanges] = useState<Record<string, string>>({});

  // Binance L2 Order Book Walls State
  const [l2Walls, setL2Walls] = useState<BinanceWallsResult | null>(null);
  const [l2Loading, setL2Loading] = useState<boolean>(false);

  // Polymarket Prediction Market Odds State
  const [polyOdds, setPolyOdds] = useState<PolymarketOddItem[]>([]);
  const [polyLoading, setPolyLoading] = useState<boolean>(false);
  const [polyFetched, setPolyFetched] = useState<boolean>(false);

  // Reset Polymarket state when ticker changes so it is loaded on-demand
  useEffect(() => {
    setPolyOdds([]);
    setPolyFetched(false);
  }, [selectedTicker]);

  // Fetch Polymarket Prediction Odds manually
  const handleFetchPolymarketOdds = async () => {
    if (!selectedTicker) return;
    setPolyLoading(true);
    try {
      const url = `/api/polymarket-odds?ticker=${encodeURIComponent(selectedTicker)}`;
      const res = await fetch(url);
      if (res.ok) {
        const result = await res.json();
        if (result.success) {
          setPolyOdds(result.data || []);
        }
      }
      setPolyFetched(true);
    } catch (err) {
      console.error("Failed to fetch Polymarket odds:", err);
    } finally {
      setPolyLoading(false);
    }
  };

  // Query Loading Mode: "selected" (only query active ticker) or "all" (query all list)
  const [fetchMode, setFetchMode] = useState<"all" | "selected">(() => {
    try {
      const saved = localStorage.getItem("rth_analyzer_fetch_mode");
      if (saved === "all" || saved === "selected") {
        return saved;
      }
    } catch (e) {}
    return "selected";
  });

  // Save fetchMode to localStorage
  useEffect(() => {
    localStorage.setItem("rth_analyzer_fetch_mode", fetchMode);
  }, [fetchMode]);

  // Persist tickers to localStorage whenever they change
  useEffect(() => {
    localStorage.setItem("rth_analyzer_tickers", JSON.stringify(tickers));
  }, [tickers]);

  // Fetch function with intelligent caching
  const fetchData = async (forceTickers?: string[], bypassCache = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      // Determine what tickers we should look at
      let targetTickers: string[] = [];
      if (forceTickers) {
        targetTickers = forceTickers;
      } else if (fetchMode === "all") {
        targetTickers = tickers;
      } else {
        targetTickers = selectedTicker ? [selectedTicker] : [];
      }

      if (targetTickers.length === 0) {
        setLoading(false);
        return;
      }

      // Filter out tickers that are already cached in allData, unless bypassCache is true
      const tickersToFetch = bypassCache 
        ? targetTickers 
        : targetTickers.filter(t => !allData[t.toUpperCase()] || allData[t.toUpperCase()].length === 0);

      if (tickersToFetch.length === 0) {
        // All requested tickers are already cached! No need to fetch anything.
        setLoading(false);
        // But make sure a session is selected if needed
        const currentActiveRows = allData[selectedTicker.toUpperCase()] || [];
        if (currentActiveRows.length > 0 && !selectedSessionDate) {
          setSelectedSessionDate(currentActiveRows[0].date);
        }
        return;
      }

      const tickersQuery = tickersToFetch.join(",");
      const url = `/api/fetch-rth?tickers=${encodeURIComponent(tickersQuery)}&startDate=${startDate}&endDate=${endDate}&interval=${chartInterval}`;
      
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`API returned standard error code ${res.status}`);
      }
      
      const data = await res.json();
      
      if (data.errors && data.errors.length > 0 && (!data.results || data.results.length === 0)) {
        throw new Error(data.errors.join(" | "));
      }

      const newDataMap: Record<string, SessionRow[]> = {};
      const changesMap: Record<string, string> = {};

      data.results?.forEach((result: TickerFetchResult) => {
        if (result.success && result.rows) {
          newDataMap[result.ticker.toUpperCase()] = result.rows;
          
          // Calculate overall change percentage for nav list badges
          if (result.rows.length > 0) {
            const firstRow = result.rows[result.rows.length - 1]; // oldest in range
            const lastRow = result.rows[0]; // newest in range
            const totalPct = ((lastRow.close - firstRow.open) / (firstRow.open || 1)) * 100;
            changesMap[result.ticker.toUpperCase()] = `${totalPct >= 0 ? "+" : ""}${totalPct.toFixed(1)}%`;
          } else {
            changesMap[result.ticker.toUpperCase()] = "0.0%";
          }
        } else {
          console.warn(`Failed to fetch for ticker ${result.ticker}: ${result.error}`);
        }
      });

      setAllData(prev => ({ ...prev, ...newDataMap }));
      setTickerPriceChanges(prev => ({ ...prev, ...changesMap }));

      // Resolve active selected ticker's rows (either newly fetched or from existing cache)
      const currentActiveRows = newDataMap[selectedTicker.toUpperCase()] || allData[selectedTicker.toUpperCase()] || [];
      if (currentActiveRows.length > 0) {
        setSelectedSessionDate(currentActiveRows[0].date);
      }
    } catch (err: any) {
      console.error("[App] Fetch failed:", err);
      setErrorMsg(err.message || "Unknown error fetching Yahoo Finance data");
    } finally {
      setLoading(false);
    }
  };

  // Trigger fetch and clear cache when dynamic configuration parameters change (invalidates existing cache)
  useEffect(() => {
    // Clear cache because the requested date range/interval has changed
    setAllData({});
    setTickerPriceChanges({});
    
    // Determine which tickers we should fetch immediately
    const initialTickers = fetchMode === "all" ? tickers : (selectedTicker ? [selectedTicker] : []);
    fetchData(initialTickers, true);
  }, [startDate, endDate, chartInterval]);

  // Trigger fetch for new tickers or selection when tickers, selectedTicker, or fetchMode change
  useEffect(() => {
    fetchData();
  }, [tickers, selectedTicker, fetchMode]);

  // Handle selected ticker change
  useEffect(() => {
    const activeRows = allData[selectedTicker.toUpperCase()] || [];
    if (activeRows.length > 0) {
      // Pick first available row as selected
      setSelectedSessionDate(activeRows[0].date);
    } else {
      setSelectedSessionDate(null);
    }
  }, [selectedTicker, allData]);

  // Handler to search and add a ticker
  const handleAddTicker = async (e: React.FormEvent) => {
    e.preventDefault();
    setTickerError(null);
    
    const cleaned = newTicker.trim().toUpperCase();
    if (!cleaned) return;
    
    if (tickers.map(t => t.toUpperCase()).includes(cleaned)) {
      setTickerError("Already in list");
      return;
    }
    
    setIsValidating(true);
    try {
      const res = await fetch(`/api/validate-ticker?ticker=${encodeURIComponent(cleaned)}`);
      if (!res.ok) {
        throw new Error("Validation endpoint returned error");
      }
      const data = await res.json();
      
      if (data.valid) {
        const confirmedSymbol = data.symbol.toUpperCase();
        
        if (tickers.map(t => t.toUpperCase()).includes(confirmedSymbol)) {
          setTickerError("Already in list");
        } else {
          const updated = [...tickers, confirmedSymbol];
          setTickers(updated);
          
          const resolvedName = data.longName || data.shortName || `${confirmedSymbol} Instrument`;
          const updatedNames = { ...tickerNames, [confirmedSymbol]: resolvedName };
          setTickerNames(updatedNames);
          localStorage.setItem("rth_analyzer_ticker_names", JSON.stringify(updatedNames));

          setSelectedTicker(confirmedSymbol);
          setNewTicker("");
        }
      } else {
        setTickerError(data.error || "Symbol not found on Yahoo Finance");
      }
    } catch (err: any) {
      setTickerError("Failed to validate ticker");
    } finally {
      setIsValidating(false);
    }
  };

  // Handler to remove a ticker
  const handleRemoveTicker = (tickerToRemove: string) => {
    const updated = tickers.filter(t => t.toUpperCase() !== tickerToRemove.toUpperCase());
    setTickers(updated);
    
    // If we deleted the currently selected ticker, select another one
    if (selectedTicker.toUpperCase() === tickerToRemove.toUpperCase()) {
      if (updated.length > 0) {
        setSelectedTicker(updated[0]);
      } else {
        setSelectedTicker("");
      }
    }
  };

  // Filter current rows by search query (date filtering)
  const currentRows = useMemo(() => {
    const rows = allData[selectedTicker.toUpperCase()] || [];
    if (!searchTerm) return rows;
    return rows.filter(r => 
      r.date.includes(searchTerm) || 
      r.instrument.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [allData, selectedTicker, searchTerm]);

  // Find active session
  const activeSession = useMemo(() => {
    if (!selectedSessionDate) return null;
    const rows = allData[selectedTicker.toUpperCase()] || [];
    return rows.find(r => r.date === selectedSessionDate) || null;
  }, [allData, selectedTicker, selectedSessionDate]);

  // Determine if the selected session is the newest/active one
  const isLatestSession = useMemo(() => {
    const rows = allData[selectedTicker.toUpperCase()] || [];
    if (rows.length === 0) return false;
    return selectedSessionDate === rows[0].date;
  }, [allData, selectedTicker, selectedSessionDate]);

  // Calculate Macro Composite POC from currentRows
  const macroPoc = useMemo(() => {
    if (currentRows.length === 0) return null;
    const allBars: any[] = [];
    for (const s of currentRows) {
      if (s.bars) {
        allBars.push(...s.bars);
      }
    }
    if (allBars.length === 0) return null;

    let minPrice = Infinity;
    let maxPrice = -Infinity;
    for (const b of allBars) {
      if (b.low < minPrice) minPrice = b.low;
      if (b.high > maxPrice) maxPrice = b.high;
    }

    if (minPrice === maxPrice) return null;

    const numBins = 50;
    const binWidth = (maxPrice - minPrice) / numBins || 1;
    const bins = Array.from({ length: numBins }, (_, idx) => {
      const lowLimit = minPrice + idx * binWidth;
      const highLimit = lowLimit + binWidth;
      return {
        low: lowLimit,
        high: highLimit,
        volume: 0,
      };
    });

    for (const b of allBars) {
      const binIdx = Math.min(
        numBins - 1,
        Math.max(0, Math.floor((b.close - minPrice) / binWidth))
      );
      bins[binIdx].volume += b.volume;
    }

    let maxBinVolume = 0;
    let pocBinIdx = 0;
    for (let i = 0; i < bins.length; i++) {
      if (bins[i].volume > maxBinVolume) {
        maxBinVolume = bins[i].volume;
        pocBinIdx = i;
      }
    }

    return (bins[pocBinIdx].low + bins[pocBinIdx].high) / 2;
  }, [currentRows]);

  useEffect(() => {
    let active = true;
    const fetchL2Walls = async () => {
      if (!selectedTicker) return;
      setL2Loading(true);
      try {
        let url = `/api/binance-walls?ticker=${encodeURIComponent(selectedTicker)}`;
        if (activeSession) {
          const vah = calcMode === "simple" ? activeSession.vah_simple : activeSession.vah_profile;
          const val = calcMode === "simple" ? activeSession.val_simple : activeSession.val_profile;
          url += `&high=${activeSession.high}&low=${activeSession.low}&close=${activeSession.close}&poc=${activeSession.poc}&vah=${vah}&val=${val}`;
        }
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          if (active) {
            setL2Walls(data);
          }
        }
      } catch (err) {
        console.error("Failed to fetch L2 walls:", err);
      } finally {
        if (active) {
          setL2Loading(false);
        }
      }
    };

    fetchL2Walls();
    
    // Poll every 15 seconds ONLY for live crypto assets on the latest active session
    const tickerUpper = selectedTicker.toUpperCase();
    const isCrypto = tickerUpper.endsWith("-USD") || tickerUpper === "BTC" || tickerUpper === "ETH";
    
    let intervalId: any = null;
    if (isCrypto && isLatestSession) {
      intervalId = setInterval(fetchL2Walls, 15000);
    }

    return () => {
      active = false;
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, [selectedTicker, activeSession, isLatestSession, calcMode]);

  // Calculate statistics for the summary cards
  const stats = useMemo(() => {
    const rows = currentRows;
    if (rows.length === 0) {
      return {
        avgVolume: 0,
        avgRange: 0,
        greenDays: 0,
        redDays: 0,
        winRate: 0,
        avgValueAreaPercent: 0
      };
    }

    let totVolume = 0;
    let totRange = 0;
    let greenCount = 0;
    let redCount = 0;
    let totValueAreaPctSum = 0;

    rows.forEach(r => {
      totVolume += r.volume;
      totRange += (r.high - r.low);
      if (r.close >= r.open) {
        greenCount++;
      } else {
        redCount++;
      }

      // Calculate how much percent of the total range was the Value Area (High Profile - Low Profile)
      const totalDayRange = r.high - r.low || 1;
      const vaRange = calcMode === "simple" ? (r.vah_simple - r.val_simple) : (r.vah_profile - r.val_profile);
      totValueAreaPctSum += (vaRange / totalDayRange) * 100;
    });

    return {
      avgVolume: Math.round(totVolume / rows.length),
      avgRange: totRange / rows.length,
      greenDays: greenCount,
      redDays: redCount,
      winRate: (greenCount / rows.length) * 100,
      avgValueAreaPercent: totValueAreaPctSum / rows.length
    };
  }, [currentRows, calcMode]);

  // Download functionality
  const downloadCSV = () => {
    const rows = allData[selectedTicker.toUpperCase()] || [];
    if (rows.length === 0) return;

    const headers = ["date", "instrument", "ticker", "open", "close", "high", "low", "vah", "val", "poc", "volume", "session_start_local", "session_end_local"];
    const csvContent = [
      headers.join(","),
      ...rows.map(r => {
        const vah = calcMode === "simple" ? r.vah_simple : r.vah_profile;
        const val = calcMode === "simple" ? r.val_simple : r.val_profile;
        return [
          r.date,
          r.instrument,
          r.ticker,
          r.open.toFixed(4),
          r.close.toFixed(4),
          r.high.toFixed(4),
          r.low.toFixed(4),
          vah.toFixed(4),
          val.toFixed(4),
          r.poc.toFixed(4),
          r.volume,
          r.session_start_local,
          r.session_end_local
        ].join(",");
      })
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `rth_sessions_${selectedTicker.toLowerCase()}_${startDate}_${endDate}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const downloadJSON = () => {
    const rows = allData[selectedTicker.toUpperCase()] || [];
    if (rows.length === 0) return;

    const exportRows = rows.map(r => {
      const vah = calcMode === "simple" ? r.vah_simple : r.vah_profile;
      const val = calcMode === "simple" ? r.val_simple : r.val_profile;
      return {
        date: r.date,
        instrument: r.instrument,
        ticker: r.ticker,
        open: r.open,
        close: r.close,
        high: r.high,
        low: r.low,
        vah,
        val,
        poc: r.poc,
        volume: r.volume,
        session_start_local: r.session_start_local,
        session_end_local: r.session_end_local
      };
    });

    const blob = new Blob([JSON.stringify(exportRows, null, 2)], { type: "application/json;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `rth_sessions_${selectedTicker.toLowerCase()}_${startDate}_${endDate}.json`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div id="app-root" className="flex flex-col min-h-screen bg-[#0A0A0B] text-[#D1D1D1] font-sans antialiased overflow-x-hidden selection:bg-emerald-500/30 selection:text-white">
      {/* HEADER */}
      <header id="main-header" className="h-12 shrink-0 border-b border-[#222] flex items-center justify-between px-3 sm:px-6 bg-[#0E0E10] z-20 gap-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(prev => !prev)}
            aria-label={mobileSidebarOpen ? "Zatvori meni instrumenata" : "Otvori meni instrumenata"}
            className="lg:hidden p-1.5 rounded bg-[#161618] border border-zinc-800 text-zinc-300 hover:text-white cursor-pointer"
          >
            {mobileSidebarOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>

          <div className="w-5 h-5 bg-emerald-500 rounded flex items-center justify-center text-black font-extrabold text-[11px] select-none tracking-tighter shrink-0">
            Ω
          </div>
          <h1 className="text-xs font-semibold tracking-wider text-white uppercase flex items-center gap-2 mr-1 sm:mr-3 truncate">
            <span className="hidden sm:inline">RTH Session Analyzer</span>
            <span className="sm:hidden">RTH</span>
            <span className="text-[#555] font-normal italic tracking-normal lowercase text-[10px] hidden md:inline">v2.5.0</span>
          </h1>
          
          <div className="flex items-center gap-1 sm:gap-2 border-l border-[#222] pl-2 sm:pl-3 h-6">
            <button
              id="tab-btn-intraday"
              onClick={() => setActiveTab("intraday")}
              className={`px-2 sm:px-3 py-1 rounded text-[10px] font-bold tracking-wider transition-all uppercase flex items-center gap-1.5 cursor-pointer ${
                activeTab === "intraday" 
                  ? "bg-[#1C1C1E] text-emerald-400 border border-emerald-500/30" 
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <Activity className="w-3 h-3" />
              <span className="hidden sm:inline">Intraday Analyzer</span>
              <span className="sm:hidden">Intraday</span>
            </button>
            <button
              id="tab-btn-macro"
              onClick={() => setActiveTab("macro")}
              className={`px-2 sm:px-3 py-1 rounded text-[10px] font-bold tracking-wider transition-all uppercase flex items-center gap-1.5 cursor-pointer ${
                activeTab === "macro" 
                  ? "bg-[#1C1C1E] text-emerald-400 border border-emerald-500/30" 
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <Layers className="w-3 h-3" />
              <span className="hidden sm:inline">Macro Composite Profile</span>
              <span className="sm:hidden">Composite</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-4 lg:gap-6 text-[10px] uppercase tracking-widest text-[#888] shrink-0">
          <div className="hidden xl:flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Provider:</span>
            <span className="text-zinc-300 font-mono font-semibold">Yahoo Finance API</span>
          </div>

          <div className="hidden md:flex items-center gap-2">
            <span className="text-zinc-500 hidden lg:inline">Value Area Mode:</span>
            <div className="flex bg-[#161618] rounded p-0.5 border border-[#2d2d30]">
              <button 
                id="btn-calc-simple"
                onClick={() => setCalcMode("simple")}
                className={`px-2.5 py-0.5 rounded text-[9px] font-bold tracking-wider transition-all uppercase ${calcMode === "simple" ? "bg-[#27272a] text-amber-400 border border-zinc-700/50" : "text-zinc-500 hover:text-zinc-300"}`}
              >
                Simple High/Low
              </button>
              <button 
                id="btn-calc-profile"
                onClick={() => setCalcMode("profile")}
                className={`px-2.5 py-0.5 rounded text-[9px] font-bold tracking-wider transition-all uppercase ${calcMode === "profile" ? "bg-[#27272a] text-emerald-400 border border-zinc-700/50" : "text-zinc-500 hover:text-zinc-300"}`}
              >
                70% Vol Profile
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <PWAInstallButton />

            <button
              id="btn-export-csv"
              onClick={downloadCSV}
              disabled={loading || currentRows.length === 0}
              className="bg-[#1A1A1C] hover:bg-[#252528] disabled:opacity-40 disabled:hover:bg-[#1A1A1C] px-2 sm:px-3 py-1 border border-[#333] hover:border-[#444] rounded text-white flex items-center gap-1.5 transition-all font-semibold active:scale-95 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span className="hidden sm:inline">CSV</span>
            </button>
            <button
              id="btn-export-json"
              onClick={downloadJSON}
              disabled={loading || currentRows.length === 0}
              className="hidden sm:flex bg-[#1A1A1C] hover:bg-[#252528] disabled:opacity-40 disabled:hover:bg-[#1A1A1C] px-3 py-1 border border-[#333] hover:border-[#444] rounded text-zinc-400 hover:text-white items-center gap-1.5 transition-all font-semibold active:scale-95 cursor-pointer"
            >
              <Database className="w-3 h-3" />
              <span>JSON</span>
            </button>
          </div>
        </div>
      </header>

      {/* BODY WRAPPER */}
      <div className="flex flex-1 overflow-hidden relative">
        {mobileSidebarOpen && (
          <div
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 bg-black/65 backdrop-blur-[1px] z-30 lg:hidden"
          />
        )}

        {/* SIDEBAR */}
        <aside
          id="sidebar-nav"
          className={`${
            mobileSidebarOpen
              ? "fixed inset-y-0 left-0 z-40 flex w-64 shadow-2xl"
              : "hidden lg:flex w-56"
          } shrink-0 border-r border-[#222] bg-[#0C0C0E] flex-col justify-between overflow-y-auto`}
        >
          <div className="flex flex-col pt-3 overflow-y-auto">
            <div className="px-4 py-1.5 text-[10px] uppercase font-bold text-[#555] tracking-widest border-b border-zinc-900 mb-2 flex items-center justify-between">
              <span>Select Instrument</span>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                className="lg:hidden text-zinc-500 hover:text-white p-0.5 cursor-pointer"
                aria-label="Zatvori"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* SEARCH / ADD TICKER FORM */}
            <div className="px-3 mb-3">
              <form onSubmit={handleAddTicker} className="flex gap-1.5">
                <div className="relative flex-1">
                  <input
                    type="text"
                    placeholder="Search & Add symbol..."
                    value={newTicker}
                    onChange={(e) => {
                      setNewTicker(e.target.value);
                      if (tickerError) setTickerError(null);
                    }}
                    className="w-full bg-[#131315] border border-zinc-800 rounded px-2.5 py-1.5 text-xs font-mono text-zinc-200 focus:outline-none focus:border-emerald-500 placeholder-zinc-600 uppercase text-ellipsis"
                    disabled={isValidating}
                  />
                  {isValidating && (
                    <RefreshCw className="w-3 h-3 animate-spin text-emerald-500 absolute right-2.5 top-2.5" />
                  )}
                </div>
                <button
                  type="submit"
                  disabled={isValidating || !newTicker.trim()}
                  className="bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:border-emerald-500/50 disabled:opacity-40 px-2.5 py-1.5 rounded text-[11px] font-bold transition-all cursor-pointer active:scale-95 shrink-0"
                >
                  Add
                </button>
              </form>
              {tickerError && (
                <div className="text-[9px] text-rose-400 font-medium mt-1 pl-1">
                  {tickerError}
                </div>
              )}
            </div>

            {/* QUERY MODE CONTROL */}
            <div className="px-3 mb-4">
              <div className="text-[9px] uppercase font-semibold text-zinc-500 tracking-wider mb-1.5 pl-1 flex items-center justify-between">
                <span>Query Mode</span>
                <span className={`px-1.5 py-0.2 rounded text-[8px] font-mono leading-tight ${fetchMode === "selected" ? "bg-amber-500/10 text-amber-400 border border-amber-500/20" : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"}`}>
                  {fetchMode === "selected" ? "Efficient" : "Batch"}
                </span>
              </div>
              <div className="grid grid-cols-2 bg-[#131315] rounded p-0.5 border border-zinc-800">
                <button
                  type="button"
                  id="btn-fetch-selected"
                  onClick={() => setFetchMode("selected")}
                  className={`py-1 rounded text-[10px] font-bold tracking-tight transition-all uppercase cursor-pointer ${
                    fetchMode === "selected"
                      ? "bg-[#1C1C1E] text-emerald-400 border border-zinc-700/40 font-semibold"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                  title="Only fetch data for the active selected ticker to save bandwidth"
                >
                  Selected
                </button>
                <button
                  type="button"
                  id="btn-fetch-all"
                  onClick={() => setFetchMode("all")}
                  className={`py-1 rounded text-[10px] font-bold tracking-tight transition-all uppercase cursor-pointer ${
                    fetchMode === "all"
                      ? "bg-[#1C1C1E] text-emerald-400 border border-zinc-700/40 font-semibold"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                  title="Pre-fetch and cache data for all tickers in the list"
                >
                  All List
                </button>
              </div>
            </div>

            <div className="flex flex-col space-y-0.5 px-2">
              {tickers.map((ticker) => {
                const isSelected = selectedTicker.toUpperCase() === ticker;
                const changeVal = tickerPriceChanges[ticker] || "--";
                const isPositive = changeVal.startsWith("+");
                const isZero = changeVal === "0.0%" || changeVal === "--";
                const fullName = tickerNames[ticker.toUpperCase()] || "Custom Instrument";

                return (
                  <div
                    key={ticker}
                    id={`ticker-select-${ticker}`}
                    onClick={() => {
                      setSelectedTicker(ticker);
                      setMobileSidebarOpen(false);
                    }}
                    role="button"
                    tabIndex={0}
                    className={`flex flex-col items-start px-3 py-2.5 rounded transition-all group relative w-full cursor-pointer select-none outline-none ${
                      isSelected 
                        ? "bg-[#1A1A1C] text-emerald-400 border-l-2 border-emerald-500 shadow-sm" 
                        : "text-zinc-400 hover:bg-[#111] hover:text-zinc-200"
                    }`}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedTicker(ticker);
                        setMobileSidebarOpen(false);
                      }
                    }}
                  >
                    <div className="flex items-center justify-between w-full pr-5">
                      <span className={`font-mono font-bold text-xs ${isSelected ? "text-white" : "text-zinc-300"}`}>
                        {ticker}
                      </span>
                      <span className={`text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded transition-opacity group-hover:opacity-10 select-none ${
                        isZero 
                           ? "bg-zinc-900 text-zinc-500" 
                           : isPositive 
                           ? "bg-emerald-950/40 text-emerald-400 border border-emerald-900/30" 
                           : "bg-rose-950/40 text-rose-400 border border-rose-900/30"
                      }`}>
                        {changeVal}
                      </span>
                    </div>

                    <span className="text-[10px] text-zinc-500 truncate max-w-[170px] text-left font-normal mt-0.5 group-hover:text-zinc-400">
                      {fullName}
                    </span>
                    
                    {tickers.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveTicker(ticker);
                        }}
                        className="absolute right-2.5 top-2.5 opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-rose-400 p-0.5 rounded transition-all hover:bg-zinc-800 cursor-pointer flex items-center justify-center w-4 h-4"
                        title={`Remove ${ticker}`}
                      >
                        <span className="text-[14px] leading-none font-bold">×</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* QUICK PRESETS / ACTIONS */}
            <div className="mt-6 px-4">
              <div className="text-[10px] uppercase font-bold text-[#555] tracking-widest mb-2">
                Session Hours
              </div>
              <div className="bg-[#111113] border border-zinc-800/60 p-3 rounded text-[11px] font-mono space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Local EST:</span>
                  <span className="text-zinc-300 font-semibold">09:30 - 16:00</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Srbija CET:</span>
                  <span className="text-emerald-500 font-semibold">15:30 - 22:00</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">TZ context:</span>
                  <span className="text-zinc-400">NY (America)</span>
                </div>
              </div>
            </div>
          </div>

          {/* LOWER SIDEBAR CONFIG CARD */}
          <div className="p-4 border-t border-[#1a1a1c] bg-[#09090b]">
            <div className="text-[9px] text-[#666] uppercase tracking-wider font-bold mb-2 flex items-center gap-1">
              <Calendar className="w-3 h-3 text-zinc-500" />
              <span>Query Boundaries</span>
            </div>
            
            <div className="space-y-2.5">
              <div>
                <label className="text-[9px] text-zinc-500 block mb-1">Start Date:</label>
                <input 
                  type="date"
                  id="filter-start-date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full bg-[#161618] border border-zinc-800 rounded px-2 py-1 text-xs font-mono text-zinc-200 focus:outline-none focus:border-zinc-700"
                />
              </div>

              <div>
                <label className="text-[9px] text-zinc-500 block mb-1">End Date:</label>
                <input 
                  type="date"
                  id="filter-end-date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full bg-[#161618] border border-zinc-800 rounded px-2 py-1 text-xs font-mono text-zinc-200 focus:outline-none focus:border-zinc-700"
                />
              </div>

              <div>
                <label className="text-[9px] text-zinc-500 block mb-1">Bar Interval:</label>
                <select 
                  id="filter-interval"
                  value={chartInterval}
                  onChange={(e) => setChartInterval(e.target.value)}
                  className="w-full bg-[#161618] border border-zinc-800 rounded px-2 py-1 text-xs font-mono text-zinc-200 focus:outline-none focus:border-zinc-700"
                >
                  <option value="5m">5 Minutes (Recommended)</option>
                  <option value="15m">15 Minutes</option>
                  <option value="1m">1 Minute</option>
                </select>
              </div>

              <button
                id="btn-refresh"
                onClick={() => fetchData()}
                disabled={loading}
                className="w-full bg-zinc-800 hover:bg-zinc-750 border border-zinc-700 disabled:opacity-50 text-zinc-200 font-bold py-1.5 rounded text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                <span>Reload Data</span>
              </button>
            </div>
          </div>
        </aside>

        {/* MAIN DATA VIEW */}
        <main id="main-content" className="flex-1 flex flex-col p-6 overflow-y-auto bg-[#09090B]">
          
          {/* HEADER ROW OF MAIN CONTAINER */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-5 pb-4 border-b border-zinc-900 gap-4">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-2xl font-light text-white tracking-tight">
                  Historical Session Data: <span className="font-mono font-bold text-emerald-400">{selectedTicker}</span>
                </h2>
                <span className="text-xs text-zinc-400 border-l border-zinc-800 pl-3 font-medium truncate max-w-sm hidden sm:inline">
                  {tickerNames[selectedTicker.toUpperCase()] || "Custom Instrument"}
                </span>
              </div>
              <p className="text-[10px] text-zinc-500 uppercase tracking-widest mt-1.5 flex items-center gap-1">
                <span>RTH trading hours window:</span>
                <span className="font-mono text-zinc-400 font-semibold">09:30 - 16:00 EST</span>
                <span>(In Belgrade: 15:30 - 22:00 CET)</span>
              </p>
            </div>

            {/* Quick stats/filter search */}
            <div className="flex items-center gap-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  id="search-date"
                  placeholder="Filter by date (YYYY-MM)..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="bg-[#0E0E10] border border-[#222] hover:border-zinc-800 rounded-md pl-9 pr-4 py-1.5 text-xs text-zinc-300 font-mono w-56 focus:outline-none focus:border-zinc-700"
                />
              </div>

              <div className="text-right bg-[#0E0E10] border border-[#222] px-3 py-1 rounded">
                <div className="text-[9px] text-[#555] uppercase font-bold">Loaded Count</div>
                <div className="text-xs font-mono text-zinc-300 font-bold">{currentRows.length} sessions</div>
              </div>
            </div>
          </div>

          {/* MAIN ERROR BANNER */}
          {errorMsg && (
            <div className="mb-5 bg-rose-950/40 border border-rose-900/50 p-4 rounded-lg flex items-start gap-3 text-xs text-rose-300 animate-fadeIn">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <div className="flex-1">
                <strong className="font-semibold text-rose-200 block mb-1">Data Retrieval Error</strong>
                <p>{errorMsg}</p>
                <div className="mt-3 flex gap-2">
                  <button 
                    onClick={() => fetchData()}
                    className="bg-rose-900/30 hover:bg-rose-900/50 text-rose-200 border border-rose-800 px-3 py-1 rounded font-semibold transition-all active:scale-95"
                  >
                    Retry Fetching
                  </button>
                  <button 
                    onClick={() => {
                      setStartDate("2026-06-01");
                      setEndDate("2026-06-26");
                      setErrorMsg(null);
                    }}
                    className="bg-zinc-900 text-zinc-400 border border-zinc-800 px-3 py-1 rounded font-semibold hover:text-white transition-all"
                  >
                    Reset Dates
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SKELETON / LOADING LOADER */}
          {loading ? (
            <div className="flex-1 min-h-[350px] border border-[#222] bg-[#0E0E10] rounded-lg flex flex-col items-center justify-center p-8 text-zinc-500">
              <RefreshCw className="w-8 h-8 animate-spin text-emerald-500 mb-3 stroke-[1.5]" />
              <span className="text-xs uppercase tracking-widest font-mono text-zinc-400 animate-pulse">
                Querying Yahoo Finance WebSocket & Chart Engine...
              </span>
              <p className="text-[10px] text-zinc-600 mt-1">Downloading 15-minute intraday bars for calculations</p>
              
              <div className="w-48 bg-zinc-900 h-1 rounded-full overflow-hidden mt-4">
                <div className="bg-emerald-500 h-full animate-progress" style={{ width: "65%" }}></div>
              </div>
            </div>
          ) : currentRows.length === 0 ? (
            <div className="flex-1 min-h-[300px] border border-[#222] bg-[#0E0E10] rounded-lg flex flex-col items-center justify-center p-8 text-zinc-500">
              <HelpCircle className="w-8 h-8 text-zinc-600 mb-2 stroke-[1.5]" />
              <span className="text-xs font-semibold uppercase tracking-widest text-zinc-400">No RTH Session Data Available</span>
              <p className="text-[10px] text-zinc-600 mt-1 max-w-sm text-center">
                Yahoo Finance might not have intraday history for this specific range or symbol. Try widening your dates or selecting a standard equity ticker.
              </p>
              <button 
                onClick={() => fetchData()}
                className="mt-4 bg-[#1A1A1C] text-zinc-300 hover:text-white px-4 py-1.5 border border-zinc-800 rounded text-xs"
              >
                Refresh
              </button>
            </div>
          ) : activeTab === "macro" ? (
            <CompositeProfile 
              ticker={selectedTicker} 
              tickerName={tickerNames[selectedTicker.toUpperCase()] || "Custom Instrument"} 
              sessions={currentRows} 
            />
          ) : (
            <div className="space-y-6">
              {/* PRIMARY HIGH-DENSITY SPLIT PANELS */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                
                {/* LEFT: SESSION HIGHLIGHTS TABLE (SPAN 7) */}
                <div className="xl:col-span-7 flex flex-col space-y-4">
                  <div className="bg-[#0E0E10] border border-[#222] rounded-md overflow-hidden shadow-xl flex flex-col">
                    <div className="px-4 py-3 bg-[#131316] border-b border-[#222] flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-[#888] flex items-center gap-1.5">
                        <Sliders className="w-3.5 h-3.5 text-zinc-500" />
                        Historical Sessions
                      </span>
                      <span className="text-[9px] text-zinc-500 italic">
                        Click any row to display Intraday Volume Profile
                      </span>
                    </div>

                  <div className="overflow-x-auto">
                    <table id="rth-sessions-table" className="w-full text-left border-collapse">
                      <thead className="bg-[#161618] border-b border-[#222] sticky top-0">
                        <tr className="text-[11px] uppercase text-[#666] tracking-wider select-none">
                          <th className="py-2.5 px-3 font-semibold">Date</th>
                          <th className="py-2.5 px-3 font-semibold border-l border-[#222]/60">Open</th>
                          <th className="py-2.5 px-3 font-semibold">Close</th>
                          <th className={`py-2.5 px-3 font-semibold bg-[#171A1C] ${calcMode === "simple" ? "text-amber-400/80" : "text-emerald-400/80"}`}>
                            VAH {calcMode === "simple" ? "(High)" : "(70%)"}
                          </th>
                          <th className={`py-2.5 px-3 font-semibold bg-[#171A1C] ${calcMode === "simple" ? "text-amber-400/80" : "text-red-400/80"}`}>
                            VAL {calcMode === "simple" ? "(Low)" : "(70%)"}
                          </th>
                          <th className="py-2.5 px-3 font-semibold text-zinc-100">POC</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Volume</th>
                        </tr>
                      </thead>
                      <tbody className="font-mono text-[13px] divide-y divide-[#1A1A1C]">
                        {currentRows.map((row) => {
                          const isSelected = selectedSessionDate === row.date;
                          const isGreen = row.close >= row.open;
                          
                          // Format numbers
                          const formattedOpen = row.open.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                          const formattedClose = row.close.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                          
                          const vah = calcMode === "simple" ? row.vah_simple : row.vah_profile;
                          const val = calcMode === "simple" ? row.val_simple : row.val_profile;

                          const formattedVah = vah.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                          const formattedVal = val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                          const formattedPoc = row.poc.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                          
                          return (
                            <tr 
                              key={row.date}
                              id={`row-session-${row.date}`}
                              onClick={() => setSelectedSessionDate(row.date)}
                              className={`group cursor-pointer transition-colors ${
                                isSelected 
                                  ? "bg-zinc-800/60 text-white font-semibold border-l-2 border-emerald-500" 
                                  : "hover:bg-[#151518]/90 text-zinc-400"
                              }`}
                            >
                              <td className={`py-2.5 px-3 text-[13px] ${isSelected ? "text-emerald-400" : "text-[#888]"} font-medium`}>
                                {row.date}
                              </td>
                              <td className="py-2.5 px-3 border-l border-[#222]/40 text-zinc-300">
                                {formattedOpen}
                              </td>
                              <td className={`py-2.5 px-3 font-semibold ${isGreen ? "text-emerald-400" : "text-rose-400"}`}>
                                {formattedClose}
                              </td>
                              <td className="py-2.5 px-3 bg-[#111] opacity-90 text-emerald-400/90 font-medium">
                                {formattedVah}
                              </td>
                              <td className="py-2.5 px-3 bg-[#111] opacity-90 text-rose-400/90 font-medium">
                                {formattedVal}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-white">
                                {formattedPoc}
                              </td>
                              <td className="py-2.5 px-3 text-right text-zinc-500 font-light group-hover:text-zinc-400">
                                {row.volume.toLocaleString()}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                    {/* MINI FOOTER IN TABLE CARD */}
                    <div className="p-3 bg-[#111113] border-t border-[#222] text-[10px] text-zinc-500 flex justify-between items-center">
                      <span>*Values parsed from {chartInterval} interval bar streams</span>
                      <span>Point of Control calculated by maximum volume concentration</span>
                    </div>
                  </div>

                  {/* INTRADAY AI ANALYTICAL OPINION (Below the Table) */}
                  {activeSession && (
                    <IntradayOpinion 
                      session={activeSession} 
                      tickerName={tickerNames[selectedTicker.toUpperCase()] || "Custom Instrument"} 
                      calcMode={calcMode} 
                    />
                  )}
                </div>

                {/* RIGHT: INTRADAY CHROME CHART (SPAN 5) */}
                <div className="xl:col-span-5 flex flex-col space-y-4">
                  {activeSession ? (
                    <IntradayChart session={activeSession} calcMode={calcMode} l2Walls={l2Walls} macroPoc={macroPoc} />
                  ) : (
                    <div className="flex flex-col items-center justify-center h-96 border border-zinc-800 bg-zinc-950/40 rounded-xl text-zinc-500 p-8 text-center">
                      <HelpCircle className="w-12 h-12 mb-2 stroke-[1] text-zinc-600" />
                      <h4 className="text-sm font-semibold text-zinc-400 uppercase">No Session Selected</h4>
                      <p className="text-xs text-zinc-600 mt-1 max-w-xs">
                        Click on any session in the table on the left to show the intraday candlestick chart and volume profile breakdown.
                      </p>
                    </div>
                  )}

                  {/* POLYMARKET PREDICTION ODDS CARD */}
                  <div className="bg-[#0E0E10] border border-[#222] rounded-lg overflow-hidden shadow-xl flex flex-col">
                    <div className="px-4 py-3 bg-[#131316] border-b border-[#222] flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400 flex items-center gap-1.5 font-mono">
                        <Activity className="w-3.5 h-3.5 text-amber-500" />
                        Polymarket Sentiment & Prognoze
                      </span>
                      <div className="flex items-center gap-2">
                        {polyFetched && !polyLoading && (
                          <button
                            onClick={handleFetchPolymarketOdds}
                            className="text-zinc-500 hover:text-amber-400 p-0.5 rounded transition-colors"
                            title="Osveži prognoze"
                          >
                            <RefreshCw className="w-3 h-3" />
                          </button>
                        )}
                        <span className="text-[9px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-1.5 py-0.5 rounded font-mono font-bold">
                          Opciono
                        </span>
                      </div>
                    </div>

                    <div className="p-4 space-y-3">
                      {!polyFetched && !polyLoading ? (
                        <div className="py-6 flex flex-col items-center justify-center text-center space-y-3">
                          <div className="p-2.5 bg-amber-500/5 rounded-full border border-amber-500/10">
                            <Activity className="w-6 h-6 text-amber-500/40" />
                          </div>
                          <div className="space-y-1">
                            <p className="text-xs text-zinc-300 font-medium">Tržišne prognoze i sentiment</p>
                            <p className="text-[10px] text-zinc-500 max-w-[240px] leading-relaxed mx-auto">
                              Učitajte aktivna tržišta klađenja i procente verovatnoće direktno sa Polymarket platforme za {selectedTicker}.
                            </p>
                          </div>
                          <button
                            onClick={handleFetchPolymarketOdds}
                            className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold rounded-md font-mono flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Učitaj prognoze
                          </button>
                        </div>
                      ) : polyLoading ? (
                        <div className="py-8 flex flex-col items-center justify-center space-y-2">
                          <RefreshCw className="w-5 h-5 text-amber-500 animate-spin" />
                          <span className="text-xs text-zinc-500 font-sans">Učitavam predviđanja sa Polymarket-a...</span>
                        </div>
                      ) : polyOdds && polyOdds.length > 0 ? (
                        <div className="divide-y divide-zinc-900">
                          {polyOdds.map((odd, idx) => {
                            // Extract probability percentage
                            const pctValue = parseInt(odd.probability.replace("%", ""), 10);
                            
                            // Style based on percentage
                            let badgeStyle = "bg-amber-500/10 text-amber-400 border-amber-500/20";
                            if (!isNaN(pctValue)) {
                              if (pctValue >= 60) {
                                badgeStyle = "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
                              } else if (pctValue < 40) {
                                badgeStyle = "bg-rose-500/10 text-rose-400 border-rose-500/20";
                              }
                            }

                            return (
                              <a
                                key={idx}
                                href={odd.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block py-2.5 hover:bg-zinc-900/40 transition-colors first:pt-0 last:pb-0"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="space-y-1">
                                    <p className="text-xs text-zinc-300 hover:text-white font-sans font-medium line-clamp-2 leading-relaxed transition-colors">
                                      {odd.question}
                                    </p>
                                    {odd.createdAt && (
                                      <div className="text-[10px] text-zinc-500 font-mono flex items-center gap-1 mt-1">
                                        <span>Postavljeno:</span>
                                        <span className="text-zinc-400">{odd.createdAt}</span>
                                      </div>
                                    )}
                                  </div>
                                  <span className={`px-2 py-0.5 text-xs font-bold font-mono border rounded shrink-0 ${badgeStyle}`}>
                                    {odd.probability}
                                  </span>
                                </div>
                              </a>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-center py-4 text-xs text-zinc-500 italic">
                          Trenutno nema aktivnih Polymarket tržišta za {selectedTicker}.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* METHODOLOGY/CONCEPT EXPLANATION MICRO-CARD */}
                  <div className="bg-[#0E0E10] border border-[#222] p-4 rounded-lg">
                    <h5 className="text-xs font-bold text-white uppercase mb-2 flex items-center gap-1.5 font-mono">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
                      RTH Session Mechanics Serbian (RS)
                    </h5>
                    <div className="text-[11px] text-zinc-400 space-y-2 leading-relaxed">
                      <p>
                        <strong>RTH (Regular Trading Hours):</strong> Predstavlja zvaničnu US berzansku sesiju (od 09:30 do 16:00 po lokalnom vremenu u New York-u, što je u Srbiji 15:30 do 22:00h). Podaci van ovog perioda se isključuju.
                      </p>
                      <p>
                        <strong>Value Area (VAH / VAL):</strong> Predstavlja zonu vrednosti gde se odigralo 70% celokupnog obima trgovanja (Volume) tokom sesije. Naš algoritam skenira barove, identifikuje najaktivniju cenu i širi se u oba smera.
                      </p>
                      <p>
                        <strong>POC (Point of Control):</strong> Cena na kojoj je zabeležen apsolutno najveći obim trgovanja (Volume) tokom regularne sesije. Smatra se najpravednijom cenom tog dana.
                      </p>
                    </div>
                  </div>
                </div>

              </div>

              {/* BOTTOM SECTION: SUMMARY MICRO-CARDS (HIGH DENSITY SPECIFICATION) */}
              <div id="stats-grid" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#0E0E10] border border-[#222] p-4 rounded flex flex-col justify-between">
                  <div>
                    <div className="text-[9px] text-[#555] uppercase font-bold mb-1 tracking-wider">Average Session Volume</div>
                    <div className="text-lg font-mono text-white font-bold">{stats.avgVolume.toLocaleString()}</div>
                  </div>
                  <div className="text-[9px] text-zinc-500 mt-2 font-mono">
                    Based on loaded date range
                  </div>
                </div>

                <div className="bg-[#0E0E10] border border-[#222] p-4 rounded flex flex-col justify-between">
                  <div>
                    <div className="text-[9px] text-[#555] uppercase font-bold mb-1 tracking-wider">Average RTH Range</div>
                    <div className="text-lg font-mono text-zinc-300 font-bold">{stats.avgRange.toFixed(2)}</div>
                  </div>
                  <div className="text-[9px] text-emerald-500 mt-2 font-mono flex items-center gap-1">
                    <TrendingUp className="w-3 h-3 text-emerald-500" />
                    <span>Volatility Indicator</span>
                  </div>
                </div>

                <div className="bg-[#0E0E10] border border-[#222] p-4 rounded flex flex-col justify-between">
                  <div>
                    <div className="text-[9px] text-[#555] uppercase font-bold mb-1 tracking-wider">VA Width Ratio</div>
                    <div className="text-lg font-mono text-zinc-300 font-bold">{stats.avgValueAreaPercent.toFixed(1)}%</div>
                  </div>
                  <div className="text-[9px] text-zinc-500 mt-2">
                    VA Range relative to Daily Range
                  </div>
                </div>

                <div className="bg-emerald-500/5 border border-emerald-500/20 p-4 rounded flex flex-col justify-between">
                  <div>
                    <div className="text-[9px] text-emerald-500 uppercase font-bold mb-1 tracking-wider">Session Status / Direction</div>
                    <div className="text-lg font-bold text-emerald-400 tracking-tight flex items-center gap-1.5 uppercase">
                      {stats.winRate >= 50 ? "BULLISH BIAS" : "BEARISH BIAS"}
                    </div>
                  </div>
                  <div className="text-[9px] text-zinc-400 font-mono mt-2 flex justify-between">
                    <span>Win Rate: {stats.winRate.toFixed(0)}%</span>
                    <span>{stats.greenDays} G / {stats.redDays} R</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* FOOTER */}
      <footer id="main-footer" className="h-8 shrink-0 bg-[#08080A] border-t border-[#222] flex items-center px-3 sm:px-6 justify-between text-[10px] text-[#444] uppercase tracking-widest z-20">
        <div className="truncate">Yahoo Finance API</div>
        <div className="hidden sm:block">Query Range: {startDate} to {endDate}</div>
        <div className="text-[#666] font-mono hidden md:block">Engine: Node-RTH-Quant v4.5</div>
      </footer>

      <OfflineIndicator />
    </div>
  );
}
