# FACTS.md — environment facts (names only, never secret values)

| Fact | Value |
|---|---|
| Repo | own git repo; `origin` = `https://github.com/snowshine0216/daybook-planner.git`; work branch `feat/llm-coach` |
| Parent folder | `~/Documents/Repository` is a different repo (StarCards). Never touch or commit there |
| Node | v24.14.1 via nvm (`source ~/.nvm/nvm.sh`) |
| Chrome | `/Applications/Google Chrome.app` (headless screenshots, see below) |
| Playwright | `@playwright/test` 1.66.0 dev dep, system Chrome (`channel: 'chrome'`), install with `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` |
| Qwen model | `qwen3.8-flash` on DashScope, OpenAI-compatible, base `DASHSCOPE_BASE_URL` (= `https://dashscope.aliyuncs.com/compatible-mode/v1`), key `DASHSCOPE_API_KEY`. Thinking on by default; `enable_thinking:false` turns it off |
| DeepSeek model | `deepseek-flash` (DeepSeek-V4.1-Flash, 1M ctx, effort low/high/max), base `https://api.deepseek.com`, key `DEEPSEEK_API_KEY` |
| Where keys live | Your own `.env` in this repo (gitignored; Snow fills it from `.env.example`, chosen 2026-12-16). Fallback: `DEEPSEEK_API_KEY` in `~/.zshrc`, `DASHSCOPE_*` in `../agent-eval-lab/.env` |
| Load env | Automatic: `npm start` / `eval` / `verify` / `traces` use `node --env-file-if-exists=.env`; `playwright.config.mjs` loads `.env`. Shell variables win. Without a `.env`: `source ~/.zshrc; set -a; source ../agent-eval-lab/.env; set +a` |
| Model ids verified | 2026-12-15 via `GET /models` + JSON-mode call on both |
| Prices | `config/prices.json`, checked 2026-12-15 from the official pages (URLs inside). deepseek-flash has peak/off-peak (Beijing Mon-Fri 09-12, 14-18 = 2×). qwen3.8-flash cached-input price unpublished → billed at input price (upper bound). Both providers count reasoning tokens inside `completion_tokens` (verified on live usage) |
| LLM replay | `DAYBOOK_LLM_REPLAY=<file or folder>` answers from recordings through the real gateway (traces written, `appVersion: replay:…`). Journeys use `verification/journeys/replay/` |
| Record a replay | `node scripts/record-replay.mjs <name>` (env loaded) reads `replay/<name>.source.mjs`, one live traced call → `replay/<name>.json` |
| Live smoke | `node scripts/smoke-llm.mjs` (env loaded) → one trace per model in `data/traces/`, summary in `verification/smoke/` |
| Headless screenshot | `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --window-size=1440,1250 --virtual-time-budget=4000 --screenshot=out.png file://…` |
