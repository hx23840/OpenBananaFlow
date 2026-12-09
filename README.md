# OpenBananaFlow

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![Powered by Nano Banana 3](https://img.shields.io/badge/Powered%20by-Nano%20Banana%203-FFE629?labelColor=18181c)](https://awesomenanobanana3.com)

**Open-source, local-first Google Flow-style interactive object & layer AI image editor powered by Nano Banana 3 (`gemini-nano-banana-3`).**

No waitlist. No regional restrictions. 100% browser-local BYOK (Bring Your Own Key) — plus instant **Demo Mode** so you can test the full click-to-select, HEX recolor, transparent layer extraction, and multi-layer `.psd` export workflow in seconds.

> **No API Key?** Try the hosted studio with zero setup at **[awesomenanobanana3.com](https://awesomenanobanana3.com)**.

---

## Features

| Capability | Description |
| :--- | :--- |
| **Hover & Click Object Selection** | Auto-detects clickable visual objects (garments, products, mugs, bags, text blocks) via Gemini Vision (`gemini-2.5-flash`), plus manual **Box** and **Freehand Brush** mask tools. |
| **Floating 4-Pill Action Bar** | Contextual toolbar anchored right above any selected object: **Inline Prompt Edit** (with `+` reference image), **Layer Cutout (`Remove BG` / `Extract` / `Split Subject + BG`)**, **HSV + HEX Color Picker**, and **Erase / Inpaint**. |
| **Exact HEX Recoloring (`#10B981`)** | Drag the 2D HSV picker with live local canvas tint preview, then click `Done` to send a region-grounded Nano Banana 3 request that preserves natural lighting and fabric folds. |
| **Native RGBA Layer Extraction** | Uses `gemini-nano-banana-3` native `background: "TRANSPARENT"` alpha output to extract clean transparent PNG cutouts and attach them beneath the active version in the right-hand filmstrip. |
| **Non-Destructive Version Filmstrip** | Right-side version history + nested transparent layer thumbnails persisted automatically in browser `IndexedDB`, with **Before/After Compare** and Undo/Redo. |
| **Multi-Layer `.psd` Export** | Exports the active canvas + all visible extracted transparent layers into a genuine Adobe Photoshop `.psd` file (`ag-psd`) directly in the browser. |
| **BYOK Multi-Provider & Privacy** | Supports **Google Gemini Official API** (`gemini-nano-banana-3`, `gemini-3.1-flash-image-preview`, `gemini-3-pro-image-preview`) and **APIMart / OpenAI-Compatible** endpoints (`gpt-image-2.6-sunburst`, etc.). Keys stay strictly in `localStorage`. |

---

## Quickstart

```bash
git clone https://github.com/hx23840/OpenBananaFlow.git
cd OpenBananaFlow
npm install
npm run dev
```

Open `http://localhost:5173`:
1. Try clicking any object on the built-in **Demo Canvas** (e.g., *Cream Top*, *Ceramic Mug*) to test the floating toolbar, HEX picker, layer extraction, and PSD export immediately.
2. Click **Demo Mode → Settings** in the top bar and paste your **Google Gemini API Key** (from [Google AI Studio](https://aistudio.google.com/apikey)) or **APIMart Key** to unlock live **Nano Banana 3** AI edits.

---

## Deploy Anywhere (Static SPA)

`OpenBananaFlow` requires **zero backend**:

```bash
npm run build
```

Deploy the generated `dist/` folder directly to **Cloudflare Pages**, **Vercel**, **Netlify**, or **GitHub Pages**.

---

## Security & Privacy

- **100% Client-Side BYOK**: Your API keys are stored solely in your browser's `localStorage` and are never sent to any intermediary server — requests go directly from your browser to the API endpoint you configure.
- **Local Persistence**: Images, version history, and extracted transparent layers are stored locally in your browser's `IndexedDB`.

---

## License

Licensed under the **Apache License, Version 2.0**. See [LICENSE](./LICENSE) and [NOTICE](./NOTICE) for details.
