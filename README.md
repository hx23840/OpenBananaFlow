# OpenBananaFlow

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![Powered by Nano Banana 3](https://img.shields.io/badge/Powered%20by-Nano%20Banana%203-FFE629?labelColor=18181c)](https://awesomenanobanana3.com/OpenBananaFlow/)

**Open-source, local-first Google Flow-style interactive object & layer AI image editor powered by Nano Banana 3 (`gemini-nano-banana-3`).**

No waitlist. No regional restrictions. 100% browser-local BYOK (Bring Your Own Key) — plus instant **Demo Mode** so you can test the full click-to-select, HEX recolor, transparent layer extraction, and multi-layer `.psd` export workflow in seconds.

> **No API Key?** Try the hosted studio with zero setup at **[awesomenanobanana3.com/OpenBananaFlow/](https://awesomenanobanana3.com/OpenBananaFlow/)**.

---

## Features

| Capability | Description |
| :--- | :--- |
| **3-Pass E-Commerce Detail Detection** | Automatically detects fine-grained clickable details (garments, accessories, props, typography, backgrounds) via `gemini-2.5-flash` with strict JSON schema, plus **Magic Wand** point-click, **Box**, **Brush**, and **Right-Click overlapping layer picker**. |
| **Floating 4-Pill Action Bar** | Contextual toolbar anchored above any selected detail: **Inline Prompt Edit** (with `+` reference image), **Layer Cutout (`Remove BG` / `Extract` / `Split Subject + BG`)**, **HSV + HEX Color Picker**, and **Erase / Inpaint**. |
| **Exact HEX Recoloring (`#0F766E`)** | Drag the 2D HSV picker with silhouette-masked live preview, then click `Done` to send a region-grounded Nano Banana 3 request preserving natural lighting, folds, and white patterns. |
| **Native RGBA & Full-Scene Layer Split** | Calls official Gemini Nano Banana 3 (`v1beta/interactions`) native 4-channel RGBA transparency & full-scene layer decomposition (`Split`), with automatic edge de-fringing and visual object auto-naming. |
| **Photoshop-Style Floating Studio Panel** | Collapsible glass drawer (`Tab`) with **Elements** (category filters, search, batch split to RGBA layers), **Layers** (Opacity, Blend Modes, Z-order, Rename, Move/Scale on canvas, Background toggle), and non-destructive **History** with **Before/After Compare**. |
| **Multi-Layer `.psd` Export** | Exports the base image + all RGBA layers with preserved names, opacity, blend modes, visibility, transforms, and trimmed bounds into a genuine Adobe Photoshop `.psd` file (`ag-psd`). |
| **BYOK Multi-Provider & Privacy** | Supports **Google Gemini Official API** (`gemini-nano-banana-3`, `gemini-3.1-flash-image-preview`, `gemini-3-pro-image-preview`) and **APIMart / OpenAI-Compatible** endpoints. Keys stay strictly in `localStorage`. |

---

## Quickstart

```bash
git clone https://github.com/hx23840/OpenBananaFlow.git
cd OpenBananaFlow
npm install
npm run dev
```

Open `http://localhost:5173`:
1. Try clicking any object on the built-in **Demo Studio Photo** (e.g., *Red Polka-Dot Top*, *Glass Table Lamp*) to test zero-bleed HEX recolor, editorial text overlay, prop replacement, RGBA layer splitting, and `.psd` export immediately.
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
