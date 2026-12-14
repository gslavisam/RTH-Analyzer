export interface IntradayBar {
  time: number;
  nyTime: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  isPoc: boolean;
}

export interface SessionRow {
  date: string;
  instrument: string;
  ticker: string;
  open: number;
  close: number;
  high: number;
  low: number;
  vah_simple: number;
  val_simple: number;
  vah_profile: number;
  val_profile: number;
  poc: number;
  volume: number;
  session_start_local: string;
  session_end_local: string;
  bars: IntradayBar[];
}

export interface TickerFetchResult {
  ticker: string;
  success: boolean;
  error?: string;
  rows: SessionRow[];
}

export interface BinanceWallItem {
  price: number;
  volume: number;
  isWall: boolean;
}

export interface BinanceWallsResult {
  success: boolean;
  symbol: string;
  isSynthetic?: boolean;
  supportPrice?: number;
  supportVolume?: number;
  resistancePrice?: number;
  resistanceVolume?: number;
  topBids?: BinanceWallItem[];
  topAsks?: BinanceWallItem[];
  message: string;
}

export interface PolymarketOddItem {
  id?: string;
  question: string;
  probability: string;
  probValue?: number | null;
  outcomes?: string[];
  url: string;
  createdAt?: string;
}

export interface PolymarketOddsResult {
  success: boolean;
  data: PolymarketOddItem[];
  fallbackUsed?: boolean;
  isSynthetic?: boolean;
}

export type AIProviderId = "auto" | "gemini" | "groq" | "openrouter";

export interface AIModelOption {
  id: string;
  label: string;
}

export interface AIProviderInfo {
  id: Exclude<AIProviderId, "auto">;
  name: string;
  configured: boolean;
  defaultModel: string;
  models: AIModelOption[];
}
