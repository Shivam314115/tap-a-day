# Local-First On-Device AI, OCR & Journal Insights Architecture

**Goal:** Summarize user reflections, scan attached photos/receipts with OCR, and compute rich personal journaling statistics **offline, privately, and fast—even on low-end 3–4 GB Android phones** without OOM crashes or hallucinations.

---

## 1. Core Architectural Principle: Separate the 3 Workloads

Never force a single generative LLM or heavy Vision-Language Model (VLM) to perform math, OCR, and narrative generation simultaneously on mobile. Instead, split into three optimized stages:

| Workload | Execution Engine | Memory Overhead | Accuracy / Reliability |
| :--- | :--- | :--- | :--- |
| **User Statistics** | Pure deterministic SQLite queries (`statsService.ts`) | ~0 MB extra | **100% exact**, `< 5ms` |
| **Photo OCR** | Dedicated lightweight mobile OCR (`@react-native-ml-kit/text-recognition` / Apple Vision when linked, sequential `1280px` downscaled pass) | ~15–40 MB transient | High accuracy on signs, notes, receipts |
| **Summaries & Q&A** | Hybrid: **Fast TF-IDF/TextRank Extractive Engine** (always available, 0 MB download) + **Opt-in Quantized SLM (`llama.rn` GGUF)** on eligible devices (`>= 4 GB / 6 GB RAM`) | `0 MB` (Extractive) or `~500 MB–1.6 GB` (SLM) | Deterministic stats + grounded RAG snippets |

---

## 2. Why We Do NOT Fine-Tune Per-User Weights on Phones

- **No on-device backpropagation/fine-tuning:** Training weights on a mobile phone causes thermal throttling, drains battery, risks OOM crashes, and makes "Forget / Delete Memory" nearly impossible cleanly.
- **Local RAG (`ragRetriever.ts`) beats fine-tuning:** All written notes, titles, places, and scanned photo `ocr_text` live locally in SQLite (`tapaday.db`). At summary or Q&A time, `ragRetriever.ts` scores and compresses only the highest-signal sentences within a strict character/token budget and passes exact SQLite stats alongside them.
- **Immediate deletion & zero leaks:** Deleting a memory or photo immediately removes its text and OCR data from future summaries and search results.

---

## 3. Low-End Phone & Thermal Optimizations

1. **Real Physical RAM Detection (`src/platform/deviceCapabilities/` via `expo-device`):**
   - Inspects `Device.totalMemory` on Android/iOS instead of guessing `null`.
   - `low_end` (`<= 4 GB` RAM): runs `0 MB`-overhead SQLite stats + TextRank/BM25 summaries cleanly.
   - `mid_tier` (`4.2–5.8 GB`): allows compact `SmolLM2 360M` / `Qwen 2.5 0.5B` (`minRamMb: 3500`–`4096`).
   - `high_tier` (`>= 5.8 GB` for `Llama 3.2 1B`). The downloadable catalog is limited to `SmolLM2 360M`, `Qwen 2.5 0.5B`, and `Llama 3.2 1B`; Qwen 2.5 1.5B is not offered. If RAM cannot be read, SLM downloads and inference are disabled and the deterministic engine remains available.
2. **Thermal Control (`llamaBridge.ts`):**
   - Caps inference to `n_threads: 2`, `n_ctx: 1024`, and `n_predict: 160` tokens, and **automatically releases (`unloadAsync()`) model weights after generation completes** so CPUs like Snapdragon/MediaTek mid-range chips do not overheat on `Llama 3.2 1B`.
3. **Pre-OCR Downscaling, Local File Copy & Note-Aware Context Synthesis (`src/features/ocr/ocrService.ts`, `imageContextGenerator.ts`):**
   - Downscales photos to a temporary `file://` JPEG (`maxWidth: 1280`, avoiding Android `content://` URI failures), invokes `@react-native-ml-kit/text-recognition` with the required **`(imageUri, 'Latin')` 2-argument Java bridge signature**, and cleans up temp files immediately.
   - Combines scanned `ocr_text` + photo caption + **that day's written notes, title, mood, and place** to generate `ai_context` (context of the image in words using both visual OCR text and journal notes!), saved onto `local_memory_items.ai_context` and indexed in offline search.
4. **Token-Budgeted Context Compression & Fingerprint Caching (`local_ai_summaries`, Migration `006`/`007`):**
   - Compresses selected RAG sentences strictly within device token/char limits and caches period recaps by source fingerprint.

---

## 4. Schema Changes (`Migration 006`)

- `local_memory_items` additions:
  - `ocr_text TEXT` — normalized extracted image text, indexed automatically by `localMemoryRepository.searchMemories()`.
  - `ocr_status TEXT NOT NULL DEFAULT 'none'` (`'none' | 'pending' | 'done' | 'failed'`).
  - `ocr_updated_at TEXT`.
- `local_ai_summaries` table:
  - `id TEXT PRIMARY KEY`, `period_type TEXT NOT NULL`, `period_key TEXT NOT NULL`, `summary_text TEXT NOT NULL`, `source_fingerprint TEXT NOT NULL`, `engine TEXT NOT NULL`, `model_id TEXT`, `created_at TEXT NOT NULL`.

---

## 5. Implementation Components & Verification

- `src/platform/deviceCapabilities/index.ts` — RAM/architecture classification & native capability probes.
- `src/platform/ocr/index.ts` — Pluggable native OCR adapter (`@react-native-ml-kit/text-recognition` dynamic bridge + `Expo Go`/Web graceful unavailable status).
- `src/platform/localAi/index.ts` — Quantized `.gguf` model catalog, Wi-Fi model manager in `tapaday_models/`, and safe `llama.rn` bridge + auto-unload.
- `src/features/ocr/ocrService.ts` — Downscaling, sequential OCR queue, persistence to `local_memory_items.ocr_text`, and batch photo indexing.
- `src/features/insights/statsService.ts` — Deterministic SQLite analytics (streaks, moods, word counts, places, monthly/weekly activity, active hours/weekdays).
- `src/features/insights/ragRetriever.ts` — Token-budgeted TF-IDF + BM25 sentence retriever & context packer.
- `src/features/insights/summarizerEngine.ts` — Unified hybrid generator (cached periods + grounded Q&A using SLM when loaded & extractive TextRank everywhere).
- `app/insights.tsx` — Paper Notebook Insights, Stats, Weekly/Monthly/Yearly AI Recap, Ask My Diary Q&A, OCR batch scanner, and Offline AI Model Manager.

## Useful Local AI/OCR Extensions

These fit the current private, on-device design and can be delivered incrementally:

- **Editable receipt/event extraction:** OCR can suggest dates, totals, names, and places in a preview; the user confirms before anything is added to a journal entry.
- **Citation-first answers:** Keep returning matching dates and short source excerpts with every diary answer so users can verify each response against their own notes or scanned text.
- **OCR quality controls:** Let users correct recognized text, rescan a photo, and exclude an image from search without deleting the attachment.
- **Local duplicate detection:** Compare normalized OCR text and image fingerprints to suggest likely duplicate receipt or note scans before indexing.
- **Private-data hints:** Detect likely phone numbers, email addresses, or payment identifiers in OCR and offer local redaction before sharing an exported entry.

Avoid emotion diagnosis or automatic claims about text-free photo scenes. Those need validation beyond OCR and a carefully gated vision model; keep OCR/context and explicit user confirmation as the source of truth.

## Review-first journal actions

The Write screen can summarize selected local source text, suggest a title/tags, extract candidate tasks/dates, or draft first-person journal prose from typed notes, OCR text, and checklist content. The user chooses sources, reviews and edits the result, explicitly applies it, and then saves the entry. Suggestions are bounded and fall back to deterministic local extraction when an eligible SLM is unavailable. The draft cannot infer events beyond the selected source material.

On-device voice transcription is not available yet: the app has audio recording/playback but no integrated local ASR model/runtime. Do not present a transcript action as working until an offline ASR option is implemented and tested on target Android hardware.
