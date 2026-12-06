# RTH Session Analyzer

RTH Session Analyzer is a full-stack, professional-grade market data visualization and regular trading hours (RTH) analytical tool. It enables traders, analysts, and developers to easily explore historical market data, calculate precise Market Profile parameters (Value Area High/Low, Point of Control), view intraday orderbook dynamics, and consult live Polymarket sentiment forecasts—all in a unified, clean slate-themed dashboard.

## Key Features

- **Regular Trading Hours (RTH) Focus:** Filters and analyzes regular trading sessions for US futures and indices (e.g., MES, ES, NQ, MYM) with high precision.
- **Advanced Market Profile Calculations:** Auto-calculates core Market Profile attributes:
  - **VAH (Value Area High):** Upper bound of the 70% volume concentration area.
  - **VAL (Value Area Low):** Lower bound of the 70% volume concentration area.
  - **POC (Point of Control):** Price level with the single highest volume concentration during the session.
- **Intraday Heatmap & Chart:** High-fidelity interactive SVG rendering of intraday trading periods, now optimized with pre-selected **15-minute default resolution** and cleaner cursor-tracked metadata in the upper header.
- **On-Demand Polymarket Prediction Odds:** Check current trading forecast probabilities directly from Polymarket with optional manual refresh states, complete with exact publication timestamps formatted nicely.
- **Auto-Configuring Query Boundaries:** Dynamic date inputs initialized automatically to pull past historical data from the **last 31 days up until yesterday** (`Today - 31` to `Today - 1`), preventing off-session/live date gaps.
- **Clean slate interface:** Beautiful, high-contrast, professional-grade slate interface with responsive animations built on top of React 19, Tailwind CSS v4, and Lucide icons.

---

## Tech Stack & Architecture

The application is structured as a robust **Full-Stack (Express + Vite)** application:

- **Frontend:**
  - **React 19** with functional components and modern React Hooks.
  - **Tailwind CSS v4** for clean, responsive utilities.
  - **Motion (from `motion/react`)** for smooth, non-intrusive interactive transitions.
  - **Lucide React** for crisp, vectorized iconography.
- **Backend:**
  - **Express Server** (`server.ts`) acting as an API proxy. Keep secrets hidden securely from the browser.
  - **TypeScript Integration** via `tsx` (for fast development execution) and compiled cleanly via `esbuild` to single-bundle CommonJS outputs.
  - **Google Gemini API** (`@google/genai`) used server-side for analytical intelligence.

---

## Directory Structure

```text
├── api/
│   └── index.ts           # Serverless Express API entry point (used by Vercel & imported by server.ts)
├── server.ts              # Local/Cloud Run full-stack entry point (mounts Vite or static dist/)
├── vercel.json            # Vercel build & /api/* rewrite configuration
├── src/
│   ├── main.tsx           # React Application entry point
│   ├── App.tsx            # Main visual wrapper, controls state, layout & Polymarket fetching
│   ├── types.ts           # Unified TypeScript definitions for market data & APIs
│   ├── components/        # Isolated, modular presentation modules
│   │   ├── IntradayChart.tsx   # Interactive session timeline, POC, VAH, VAL SVG chart
│   │   ├── IntradayOpinion.tsx # Automated AI analyzer & notes
│   │   └── CompositeProfile.tsx# Macro structural overview
│   └── index.css          # Global Tailwind declarations & custom scrollbar settings
├── package.json           # Scripts, dependencies and esbuild packaging routines
└── metadata.json          # AI Studio container metadata config
```

---

## Getting Started

### Prerequisites

Ensure you have [Node.js](https://nodejs.org/) installed (v18+ recommended) along with standard package managers.

### Installation

1. Clone or download this project workspace directory.
2. Install the necessary development dependencies:
   ```bash
   npm install
   ```

### Configuration

For complete functionality, create a `.env` file in the root folder using `.env.example` as a guideline:

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-4-hydrogen
```

*Note: Your `GEMINI_API_KEY` is kept safe server-side and is never sent to or exposed in client browser network logs. `GEMINI_MODEL` is optional and defaults to `gemini-4-hydrogen`.*

### Deploying to Vercel

1. Push the repository to GitHub and import it in Vercel (`vercel.json` automatically configures `vite build`, `dist` output, and `/api/*` routing to `api/index.ts`).
2. In Vercel **Project Settings → Environment Variables**, add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`, default `gemini-4-hydrogen`), then redeploy.

### Development Mode

Start the Express development proxy server (utilizes Vite middleware internally):

```bash
npm run dev
```

The application will launch on port `3000` (accessible at `http://localhost:3000`).

### Production Build

To build and run the optimized production bundle:

```bash
# Compile client-side static assets and bundle the backend TypeScript file
npm run build

# Start the compiled self-contained CommonJS server
npm run start
```

---

## License

This project is licensed under private workspace terms. All rights reserved.
