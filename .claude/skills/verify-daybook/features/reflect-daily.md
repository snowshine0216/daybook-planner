# Daily completion summary, Reflect and next-day practice (J19)

## Sub-features
- Non-blocking task completion summary sheet (`#completion-form`) on manual task check, plus Skip without summary.
- Daily Reflect (`Reflect · 每日反思`) with linked task reference context, local thinking tips (`卡住了？给我一个提示`), and explicit next-day experiment opt-in.
- Quiet next-day Day cue (`.practice-cue`) with briefs off and immutable follow-up outcome recording (`试过了` / `没试` / `没遇到这个场景`).
- Mobile `390x844` layout integrity with zero horizontal overflow.

## How to get to it (user POV)
- Add and check off tasks on Day (`#day`).
- Open `Reflect · 反思` from the Day summary header, or click `去记录结果` from the next-day practice cue on Day.

## Driving it with Playwright
Run `.claude/skills/verify-daybook/journey.sh J19` (`verification/journeys/j19-reflect-daily.spec.mjs`).

## Gotchas
- Briefs are explicitly disabled in the synthetic fixture to prove the next-day practice cue does not depend on proactive briefs.
- Canned tip text (such as `黄金思维圈`) must never be written into saved reflection documents.
