import React, { useEffect, useState } from "react";
import { AIProviderId, AIProviderInfo } from "../types";

interface AIProviderSelectorProps {
  provider: AIProviderId;
  model: string;
  onProviderChange: (provider: AIProviderId, defaultModel: string) => void;
  onModelChange: (model: string) => void;
}

const FALLBACK_PROVIDERS: AIProviderInfo[] = [
  {
    id: "gemini",
    name: "Google Gemini",
    configured: true,
    defaultModel: "gemini-4-hydrogen",
    models: [
      { id: "gemini-4-hydrogen", label: "Gemini 4 Flash" },
      { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash Lite" },
      { id: "gemini-4-neon", label: "Gemini 4 Pro" }
    ]
  },
  {
    id: "groq",
    name: "Groq",
    configured: false,
    defaultModel: "llama-3.3-70b-versatile",
    models: [
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B Versatile" },
      { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant" },
      { id: "qwen/qwen3-32b", label: "Qwen 3 32B" },
      { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B" }
    ]
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    configured: false,
    defaultModel: "google/gemini-2.5-flash",
    models: [
      { id: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash" },
      { id: "meta-llama/llama-3.3-70b-instruct:free", label: "Llama 3.3 70B (Free)" },
      { id: "deepseek/deepseek-chat-v3-0324", label: "DeepSeek V3" },
      { id: "openai/gpt-4o-mini", label: "GPT-4o Mini" }
    ]
  }
];

export const AIProviderSelector: React.FC<AIProviderSelectorProps> = ({
  provider,
  model,
  onProviderChange,
  onModelChange
}) => {
  const [providers, setProviders] = useState<AIProviderInfo[]>(FALLBACK_PROVIDERS);

  useEffect(() => {
    let active = true;
    fetch("/api/ai-providers")
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (active && data?.providers) {
          setProviders(data.providers);
        }
      })
      .catch(() => {
        // Offline or unreachable; keep static provider options
      });
    return () => {
      active = false;
    };
  }, []);

  const activeProviderMeta = providers.find(p => p.id === provider);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <select
        aria-label="AI Provajder"
        value={provider}
        onChange={(e) => {
          const nextId = e.target.value as AIProviderId;
          const found = providers.find(p => p.id === nextId);
          onProviderChange(nextId, found ? found.defaultModel : "");
        }}
        className="bg-[#131316] border border-zinc-800 hover:border-zinc-700 rounded px-2 py-1 text-[10px] font-mono text-zinc-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
      >
        <option value="auto">Auto (Fallback)</option>
        {providers.map(p => (
          <option key={p.id} value={p.id}>
            {p.name}{p.configured ? "" : " (Nije podešen)"}
          </option>
        ))}
      </select>

      {provider !== "auto" && activeProviderMeta && (
        <select
          aria-label="AI Model"
          value={model || activeProviderMeta.defaultModel}
          onChange={(e) => onModelChange(e.target.value)}
          className="bg-[#131316] border border-zinc-800 hover:border-zinc-700 rounded px-2 py-1 text-[10px] font-mono text-emerald-400 focus:outline-none focus:border-emerald-500 cursor-pointer max-w-[175px]"
        >
          {activeProviderMeta.models.map(m => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
};
