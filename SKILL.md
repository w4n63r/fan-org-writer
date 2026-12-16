---
name: fan-org-writer
description: >-
  Research, write, de-AI-ify, verify clean images for, and push football fan
  organization (Ultras / terrace culture) feature articles to the Terrace Notes
  backend as hidden drafts. Use when the user names a football supporter group
  to profile, asks to draft a fan organization archive article, or asks which
  classic supporter groups have not been covered yet.
---

# 看台手记 · 球迷组织深度档案 Skill

用于为「看台手记」小程序与微信公众号生产**低 AI 味、事实扎实、硬核克制的球迷组织深度特稿**，自动完成查重、跨语种建档、标杆成稿、毒舌编辑脱水改写、无水印配图实测，并推送为后台**隐藏草稿（`isVisible: false`）**供人工终审发布。

## 环境变量（严禁在仓库、临时文件或回复中明文写入密钥）

- `FAN_ORG_API_BASE`：后端基础地址（如 `https://fbapi.w4n63r.top`，末尾无斜杠）
- `FAN_ORG_WEBHOOK_TOKEN`：Webhook 鉴权 Token（Bearer 或 `X-Webhook-Token`）

---

## 模式 A：选题查重与推荐

当用户问“写过哪些组织”“还有哪些经典 Ultras 没写”或给出候选名单时：
1. 运行 `node ./scripts/push_draft.mjs list`（无 Node 时按 [references/api-contract.md](./references/api-contract.md) 用 `curl` 调 `GET /api/fan-orgs/webhook/list`）。
2. 列出已上线与草稿中的组织，结合地域和文化光谱差异推荐 5～8 个未收录且故事性强的候选组织。

---

## 模式 B：单篇深度成稿（强制产物驱动 6 步流水线）

**严禁“搜完直接一口气生成 JSON 推送”。**每一步必须产出明确的中间产物再进入下一步（临时文件放 `tmp/`，已加入 `.gitignore`）：

### Step 1 · 查重与跨语种事实建档 → 产出 `tmp/<slug>.facts.md`
1. **先查重**：调用 `list` 接口确认目标组织状态。若已上线（`isVisible: true`），**立即停止并告知用户**（后端默认 `409` 锁死保护已上线成稿）；仅当用户明确要求另存副本时才继续。
2. **跨语种一手调研**：对照 [references/content-blueprint.md](./references/content-blueprint.md) 的「必写 6 项 + 选写 3 项」，检索英/母语维基、主流外媒深描（The Guardian / VICE / Copa90 / These Football Times 等）或国内权威体育史料。
3. **落盘事实档案 `tmp/<slug>.facts.md`**：记录至少 5 条带真实 URL 的关键事实、成立背景、看台区、1～2 条核心口号/横幅原文及翻译、政治/冲突原貌与近年现状；明确标注不确定信息的限定词（如“约”“据报道”），**严禁把俱乐部史当球迷组织史**。

### Step 2 · 去模板化立意、标题与杂志排版策划
阅读 [references/style-guide.md](./references/style-guide.md) 与 [references/magazine-layout.md](./references/magazine-layout.md)，敲定：
- **字段规则**：海外组织 `name` 填外文原名（如 `Çarşı`）、`enName` 填简洁中文译名（如 `恰尔希`）；国内组织 `name` 填中文名，`enName` 填英文名或留空。
- **标题公式**：`articleTitle` 按 `[球队简称][组织名] —— [4～9字核心定性]` 拟定，等效宽度 **`<= 24` 汉字**。
- **杂志视觉编排**：按组织灵魂定 **2～4 个具象叙事幕**（禁“起源/文化/组织运作/争议/结尾”套壳），在文首配 1 张 `profile_card` 组织档案卡，按需穿插 1～2 张 `pull` 看台宣言引语、0～1 条 `stat_strip` 硬数字条、0～1 条 `timeline` 极简年表、0～2 张 `aside` 背景注以及 4～6 处现场图，严格遵守**防卡片粘连铁律**。

### Step 3 · 对标范文写初稿 → 产出 `tmp/<slug>.draft.v1.json`
1. 阅读 [references/golden-examples.md](./references/golden-examples.md)，按平实纪实语感起草 `tmp/<slug>.draft.v1.json`。
2. 合理运用 10 种杂志渲染块（`profile_card / heading / paragraph / quote / stat_strip / timeline / aside / image / gallery / divider`），把 **75% 以上篇幅留给干净正文与纪实图**，总块数控制在 24～44 块。

### Step 4 · 「毒舌编辑」诊断与受控脱水重写 → 产出 `tmp/<slug>.draft.final.json`
阅读 [references/anti-ai-checklist.md](./references/anti-ai-checklist.md)，强制切换审稿角色：
1. **先诊断**：找出 `draft.v1.json` 中最明显的 **3～5 处病灶**（AI 套话、伪对立/三连排比/段尾金句点题癖、英文翻译腔与长定语、模糊归因、资料源口癖、>175 字长段或译名漂移）。
2. **受控脱水重写**：遵循“只做减法、锁定事实与确定度、保留硬核 Ultras 真实立场与冲突”原则逐段改写，输出 `tmp/<slug>.draft.final.json`（仅对明显触碰微信底线的直白仇恨口号做克制转述）。

### Step 5 · 无水印搜图与真实可用性硬校验
1. 按 [references/image-sourcing.md](./references/image-sourcing.md) 搜集高清无水印 Logo 与 4～6 张现场图，写好新闻纪实图注（严禁出现“维基百科配图”）。
2. 运行 **`node ./scripts/push_draft.mjs validate tmp/<slug>.draft.final.json --check-images`**：
   - 有硬错误（禁用小标题、资料源口癖、水印域名、非法块）必须改稿；
   - 若某张外链图实测 403/404/非图片/分辨率过低，**优先当场换找另一张干净高清图**；实在找不到干净图则改为显眼占位块：
     `{"type":"quote","text":"【待补配图】具体场景与画面描述（建议搜索词：xxx）"}`

### Step 6 · 推送隐藏草稿与输出编辑回执
1. 运行 `node ./scripts/push_draft.mjs push tmp/<slug>.draft.final.json`（无 Node 环境按 `api-contract.md` 用 `curl` 推送），强制落库为 `isVisible: false`。
2. 向用户输出**简明 5 项回执**（不必在对话贴全文）：
   - 后台草稿 ID、操作类型（新建/更新草稿）、`articleTitle` 与块数/字数统计；
   - **Step 4 去 AI 味实际删改摘要（3～5 条具体改动）**；
   - 已自动转存成功的图 vs **待补配图清单（附英文/母语搜索词）**；
   - 核心事实出处 URL 列表（5～10 条）；
   - 建议用户进后台终审把关的敏感表述或存疑事实。
