# FACTS.md — environment facts (names only, never secret values)

| Fact | Value |
|---|---|
| Repo | own git repo; `origin` = `https://github.com/snowshine0216/daybook-planner.git`; work branch `feat/llm-coach` |
| Parent folder | `~/Documents/Repository` is a different repo (StarCards). Never touch or commit there |
| Node | v24.14.1 via nvm (`source ~/.nvm/nvm.sh`) |
| Chrome | `/Applications/Google Chrome.app` (headless screenshots, see below) |
| Playwright | not installed yet (T0) |
| Qwen model | `qwen3.8-flash` on DashScope, OpenAI-compatible, base `DASHSCOPE_BASE_URL` (= `https://dashscope.aliyuncs.com/compatible-mode/v1`), key `DASHSCOPE_API_KEY`. Thinking on by default; `enable_thinking:false` turns it off |
| DeepSeek model | `deepseek-flash` (DeepSeek-V4.1-Flash, 1M ctx, effort low/high/max), base `https://api.deepseek.com`, key `DEEPSEEK_API_KEY` |
| Where keys live | `DASHSCOPE_API_KEY`, `DEEPSEEK_API_KEY` in `~/.zshrc`; `DASHSCOPE_BASE_URL` in sibling `.env` files, e.g. `../agent-eval-lab/.env` |
| Load env | `source ~/.zshrc; set -a; source ../agent-eval-lab/.env; set +a` |
| Model ids verified | 2026-12-15 via `GET /models` + JSON-mode call on both |
| Prices | NOT yet verified. Fill `config/prices.json` from the provider pricing pages in T2 (source URL + date per row) |
| Headless screenshot | `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --window-size=1440,1250 --virtual-time-budget=4000 --screenshot=out.png file://…` |
