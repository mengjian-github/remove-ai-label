# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-28 · 站点的权益恢复与支付履约只认本站、同单、同档和已付事件的回调：首个合法回调恢复权益，未付或测试回执不开通，并保留历史权益、去重、失败重试和全退撤权。 — owner's words: "只认本站、同单、同档和已付事件，首个合法回调能恢复权益，未付或测试回执不得开通，保留历史权益、去重、失败重试和全退撤权。" — why: 操作者要求把本地额度、购买恢复与支付履约修正合入六文件改动，且恢复逻辑必须严格防未付与测试回执误开通。 (from owner)
- 2026-12-28 · 站点保留当前定价、旧订阅、首页、隐私信息、本地免费处理与原文件大小上限，不随这次改动变更。 — owner's words: "保留当前定价、旧订阅、首页、隐私信息、本地免费处理与原文件大小上限。" — why: 操作者明确要求在合入修正时保留这些现有决定。 (from owner)

## Never do
_(none yet)_

## Product decisions
- 2026-12-23 · Maker chose build: Every TypeScript error in the tree is cleared and `next build` passes (tsc --noEmit: zero errors). The excerpt is partial ("…and 26 more") — run the typecheck y — why: The build check fails on ~35 TypeScript errors across the app/ and components/ trees: pages import symbols the component modules never exported (SiteEvents, ToolPanel, Cta, Quote, homeMeta, youtubeEmbedSrc, ContactPageCopy, Layout default), (from run_1a1d229c-007)

## Open issues
- 2026-12-26 · QA keeps finding: site-outcome:unreachable: / did not open (navigation timeout) — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_0bff56cb-764-infra-qa)

## Lessons
- 2026-12-23 · A build check that fails with a wall of TS2305/TS2613/TS2322 errors (pages importing symbols components don't export, mismatched prop contracts) is a build-layer fault: route it to build with the full error list and a na — why: Run ver_1a1d229c-007 failed the sandbox gate on ~35 mechanical export/prop mismatches across 15 files; the plan, copy and design were all intact and only the code did not compile. (from run_1a1d229c-007)
