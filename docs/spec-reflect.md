# Reflect in Daybook · proposal for review

APPROVED · 18 December 2026 (Snow: "agree") · [Delivery plan](../tasks/plan-reflect.md) · Extends [Daybook](SPEC.md) and [recurring tasks](spec-scheduling-v2.md).

## The habit to build

Finish a block of work, notice one decision, try one change, then check what happened. A useful entry can be one sentence. A missed day creates no catch-up queue.

| When | What Daybook offers | Example of what I write |
|---|---|---|
| I check off 准备评审 | Two optional text boxes | **做了什么**　写完两个方案。 **还没完成**　还没确认对方最看重什么。 |
| That evening | Pick the task in **Reflect · 每日反思** | 我以为对方要更详细的方案。讲了十分钟，才发现他只想确认风险。 |
| I choose one change | **下次遇到 ＿＿，我先 ＿＿。** | 下次有人让我二选一，我先问「这次最想解决什么问题？」 |
| Next day | A quiet reminder on Day and a check in Reflect | **试过了**　先问了目标，三分钟就排除了一个方案。 |
| At week's end | See the attempt next to its outcome | **有效的前提**　双方对目标有分歧时，先确认目标。下周在家庭讨论中也试一次。 |

**Success test** — Can I start with a checked task, write one change in my own words, see it the next day and find out during the weekly review whether I tried it? Counting completed forms would miss that outcome.

## Proposed scope and build order

| Capability | Responsibility | Depends on |
|---|---|---|
| `completion` | Capture a result and loose ends for one task occurrence | Existing task toggle and editor |
| `reflect` | Offer daily prompts, optional deeper questions and a nine-cell journal in Review | Existing period reviews, optional context from `completion` |
| `practice` | Bring one experiment back tomorrow and record what happened | `reflect` |
| `retrospective` | Review evidence over a week or month and decide what to repeat | `completion`, `reflect`, `practice` |

Start with completion and the short daily form. Prove the short daily path through tomorrow before expanding the grid and longer reviews.

## 1. Mark done

- Keep the existing one-click task check. Once the write succeeds, show a compact, non-blocking editor with the task title, **做了什么？**, **还有什么没完成？**, **Save** and **Skip**. Offer both fields immediately. Either can be empty. Skip leaves the task done. No forced typing, timer or takeover of the keyboard.
- Example distinction in the editor — “这次工作时段已结束。任务本身还没做完？可重新打开或延期。” Done keeps its current full progress credit. Writing unfinished work creates no task and changes no hours. A user who needs more time can reopen and use Defer.
- Revisit from the task editor or its entry in Review. Edit or clear without checking the task again. Keep the last saved text on reopen, hide it from completed lists while open, and offer it for revision on re-completion. One summary per occurrence. Deleting a task removes its attached summary, while independently saved reflections survive.
- Apply to every manual task check, including compact cards, recurring occurrences and Inbox. Coach-applied completions can be annotated later. No interruptions during bulk actions. Week/month goal checks and milestone checks keep their current behavior.

## 2. A short way into Reflect

Keep the existing **Review → Day / Week / Month** navigation. Offer **Reflect · 反思** beside Capture a note and beside the Day summary. Open the selected local date, with the date visible. Preserve any unfinished note. In Review keep the familiar **Quick** fields for wins, blockers and focus. Offer **Reflect** and **九宫格** alongside Quick on Day. All three can coexist for one date. Week and Month offer Quick and **阶段回顾**.

The first screen of Reflect is a short writing page. Use the planner's paper background and brick-red accent for the current question. Show the prompt above the answer so it stays visible while typing. Use Chinese prompts and existing English navigation. Start with the following.

> **昨日承诺**　昨天答应别人的事，做到了吗？没做到的话，卡在哪里？下次答应前要确认什么？
>
> **一件小事**　发生了什么？结果怎样？
>
> **原先的假设**　当时我以为只要怎么做，就会怎样？哪里和预期不同？
>
> **下一次**　下次遇到 ＿＿，我先 ＿＿。

Keep 昨日承诺 as a collapsible check. Show any previous experiment separately. The other three prompts fit the everyday path. Save any subset. A small task picker shows that day's completion summaries, open work and deferral reasons for reference. Choosing a task links it and shows its context beside the questions. Never insert task text into the answers. Allow an unrelated event or a day with no tasks.

### 深入想一想

Expand only the stage you need. The short answers remain in place. Each row adds questions without asking for the same answer twice.

| Stage | Further prompts |
|---|---|
| 还原事实 | 旁观者能看到什么？表面问题背后，真正需要解决的是什么？ |
| 看见当时的自己 | 身体有什么反应？我想反驳、退缩，还是急着给答案？当时想达到什么目标？哪些压力或遗漏影响了判断？ |
| 找到差距 | 哪个事实与原先的假设冲突？只改变一个条件，哪个最可能改变结果？以前、书里或别的领域有类似例子吗？背后有什么共通规律？ |
| 校正假设 | 现在我认为，在什么条件下，什么做法更可能有效？下一次看见什么结果，才算有帮助？把具体动作写回「下一次」。 |

### 卡住了？给我一个提示

Show one relevant question on request, with **换一个** and **收起**. Cycle locally through the selected stage's questions. Keep guidance out of saved answers, search results. No generated answers, scoring or model calls.

| Use when | Question bank |
|---|---|
| 判断问题 | **黄金思维圈**　先说为什么要做，再想怎么做，最后决定做什么。 **二八法则**　只能做好一个环节，哪个最影响结果？ |
| 观察反应 | **绿灯思维**　先把自己和观点分开。对方的意见里，哪一点值得试？ **以慢为快**　哪一步其实没想明白，值得慢下来？ |
| 修正判断 | **概率**　哪条新证据改变了你的把握？ **系统思考**　谁的反应又影响了你？什么后果要过几天才看得到？ **安全空间**　如果判断错了，给自己留什么余地？ |
| 把信息变成行动 | **临界知识**　这个规律还适用于哪里？读完以后，哪一个动作会改变？ **以教为学**　讲给朋友听，哪一句讲不清？带着这个问题回去读。 |
| 练习和积累 | **刻意练习**　换个场景，怎样再练一次？ **复利**　今天留下什么，能让明天更容易？ **演化与试错**　能先做哪个小实验？根据什么决定保留还是调整？ |

### 九宫格 · 平常的一天也有东西可写

Pick any cell. On desktop show a 3 × 3 overview with short excerpts and a roomy editor for the selected cell. At phone width use a single column in the same order. Empty cells stay optional. The day and the words 昨天 / 今天 refer to the selected date.

| 1 | 2 | 3 |
|---|---|---|
| **每日小记**　天气、心情、身体、起床与就寝 | **今日摘要**　纪念日与最重要的三件事 | **理财与金钱**　收支或账户变化 |
| **昨日成功**　写下最多五件开心或有成就感的小事 | **人际关系**　昨天的收获、今天想联系谁 | **工作 / 创意 / 兴趣**　昨天的进展与今天的灵感 |
| **每日箴言**　昨天的一句话或感悟 | **健康**　昨天的饮食、锻炼与身体感受 | **阅读 / 信息**　文章、链接与想试的做法 |

**对标** lets me replace a cell's heading and question with a personal standard. Offer starters for 积极主动 (“我做了哪件自己能控制的事？”), 要事第一 (“为长期目标，我拒绝了什么？”) and 双赢与倾听 (“我先复述对方的需要了吗？”). Write an example or a gap. On request, save the layout as a default for new entries. Preserve the labels on older entries. A grid cell can inspire the same next action as 深度反思.

## 3. Tomorrow and the next review

- **明天提醒我试一次** explicitly carries one concrete action from either writing mode. Preview the exact date and text before saving. Tomorrow's Day shows one line near the schedule, even with briefs disabled. Open the same check from Reflect. No calendar block, automatic rescheduling, push notification or streak.
- Ask **昨天想试的做法，用上了吗？** Offer **试过了 / 没试 / 没遇到这个场景** and an optional “结果怎样？下一次想调整什么？” Preserve the original wording with the response. A skipped day stays unanswered. It remains available in history without sliding into every subsequent day.
- **阶段回顾** opens with the selected week's or month's existing goals, done/open/deferred facts and a compact list of dated experiments and outcomes. Expand daily reflections, completion notes and grid entries as needed. Month also links to weekly lessons. Include only evidence in the displayed range, label partial weeks and link back to the source. No invented conclusions or automatic success labels.
- Write **目标与结果** (“期待什么，实际怎样？”), **归因与类比** (“当时相信什么？重来会调整什么？别的领域怎么做？”), **有效假设及成立条件**, **被证伪的假设与要避免的行为**, and **下阶段要试的新方法**. One small change is enough. Surface the preceding period's proposed method when opening the next week or month.

## What would count as verified

The [delivery plan](../tasks/plan-reflect.md) requires tests for the behavior above, including seeded fuzzing, bounded state exploration, fault injection, mutation testing and two real browser journeys. Before implementation, register the checks that must run. A missing check leaves the feature unproven, even if all the tests that did run passed.

- A summary stays with its original task occurrence. Editing one section preserves the others. A stale server write cannot replace newer work without a visible conflict.
- Only an explicitly chosen action returns on the following local date. A missed response stays distinct from each of the three answers. The saved answer retains the wording that the user saw.
- Test privacy with unique synthetic text in each new field, including custom grid questions. Verify that the writing survives in the planner and stays out of every sharing path in scope.
- Report the exploration bounds and remaining risks. The model covers selected transitions. It gives no guarantee about unbounded sequences, unsupported storage adapters or the whole app.

## Boundaries for review

Keep all new writing in the current planner store, under existing backup and reset rules. Exclude it from AI context and traces, including when Notebook sharing is on, and from plan JSON and Markdown reports. Full task records currently travel in plan JSON, so test this explicitly. No new permissions, paid calls, dependencies or migration.

The proposal leaves automatic follow-up creation, AI coaching on private reflections, multiple deep events per day, a full template designer and a new habit dashboard out of the first version. The [plan](../tasks/plan-reflect.md) covers data loss, privacy and acceptance checks.
