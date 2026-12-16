---
name: fan-org-writer
description: >-
  Research, write, de-AI-ify, source clean images for, and push football fan
  organization (Ultras / terrace culture) feature articles to the Terrace Notes
  backend as hidden drafts. Use when the user names a football supporter group
  to profile, asks to draft a fan organization archive article, or asks which
  classic supporter groups have not been covered yet.
---

# 看台手记 · 球迷组织深度档案 Skill

用于生成面向「看台手记」小程序与微信公众号的**球迷组织（Ultras / 看台文化）深度特稿**，自动完成查重、跨语种调研、去 AI 味二遍审校、无水印配图筛选，并将成品推送为后台**隐藏草稿（`isVisible: false`）**供人工终审发布。

## 环境变量约定（严禁在任何文件或日志中明文写入密钥）

- `FAN_ORG_API_BASE`：后端基础地址（如 `https://fbapi.w4n63r.top`，末尾不带斜杠）
- `FAN_ORG_WEBHOOK_TOKEN`：Webhook 鉴权 Token（支持 Bearer 或 `X-Webhook-Token`）

---

## 模式 A：选题查重与推荐

当用户问“写过哪些组织”“还有哪些经典 Ultras 没写”或提供候选名单时：
1. 运行 `node ./scripts/push_draft.mjs list`（无 Node 环境时按 [references/api-contract.md](./references/api-contract.md) 用 `curl` 调 `GET /api/fan-orgs/webhook/list`）。
2. 列出已上线与草稿中的组织，结合地区/风格差异推荐 5～8 个未收录且故事性强的候选组织，等待用户拍板。

---

## 模式 B：单篇深度成稿（强制 5 阶段串行流水线）

**禁止一步直接联网后一口气写完推送。**必须严格按以下 5 步执行：

### Step 1 · 查重与深度事实建档
1. **先查重**：调用 `list` 接口确认目标组织状态。
   - 若已上线（`isVisible: true`），**立刻停止并告知用户**（后端默认锁死保护已上线成稿）；仅当用户明确要求另建草稿副本时才继续。
   - 若已有隐藏草稿（`isVisible: false`），可正常更新该草稿。
2. **多语种交叉调研**：检索英文/母语维基、主流外媒深度报道（The Guardian / VICE / Copa90 / These Football Times 等）、俱乐部与球迷组织一手记录、中文可靠社区资料。
3. **建立内部事实档案**（保存在推理过程或临时草稿笔记中，不写入正文）：
   - 原名与中文译名、所属球队全称、成立时间与时代背景、大本营看台名称；
   - 核心口号/横幅/Tifo 原文与准确翻译、视觉徽标含义、比赛日仪式；
   - 真实政治/社会立场、与俱乐部/当局关系、标志性冲突或公益事件、近 2～3 年最新动向；
   - **严格区分俱乐部历史与球迷组织历史**，每条关键事实记录可核验出处 URL；查无实据宁可不写，绝不脑补。

### Step 2 · 去模板化立意与节奏策划
1. 阅读 [references/style-guide.md](./references/style-guide.md)，确定：
   - **字段规则**：海外组织 `name` 填外文原名（如 `Çarşı`、`Green Brigade`），`enName` 填简洁中文译名（如 `恰尔希`、`绿旅`）；国内组织 `name` 填中文名，`enName` 填英文名或留空。
   - **标题公式**：`articleTitle` 必须遵循 `[球队简称][组织名] —— [4～9字核心定性短语]`，等效宽度 **`<= 24` 个汉字**（兼顾小程序列表双行拆分与详情页单行防截断）。
2. **拒绝百科模板**：不要按“起源 / 文化 / 组织运作 / 争议 / 结尾”机械切块。围绕该组织最鲜明的灵魂定一条流畅的特稿叙事线，规划 24～42 个内容块（约 2,600～5,000 字）与 4～6 处图文呼吸点。

### Step 3 · 参照标杆写初稿
1. 完整阅读 [references/golden-examples.md](./references/golden-examples.md)，贴合标杆的平实纪实语感、场景细节与图注写法起草。
2. `contentBlocks` **仅允许 6 种渲染块**：`paragraph`、`image`、`gallery`、`quote`、`heading`、`divider`（严禁输出小程序不渲染的 `callout`）。
3. 首选自然流畅的无小标题长特稿（如标杆 `Çarşı` / `Green Brigade`）；如确需分节，全篇最多 2～3 个具象叙事小标题。

### Step 4 · 独立「毒舌编辑」审校重写（去 AI 味核心）
完整阅读 [references/anti-ai-checklist.md](./references/anti-ai-checklist.md)，切换审稿视角逐段改写：
1. 删除所有 AI 抒情套话、拔高句、空泛结尾升华段。
2. 清除所有暴露资料源的口癖（如“维基百科列出”“按某词条记述”“这里只写…不写成定论”“（维基百科配图）”）。
3. 拆解超长密闭段落（单段控制在 70～170 字），砍掉超过 4 项的报菜名式人名/地名/年份堆砌，确保全篇译名完全统一。
4. 反向核对事实档案：无出处的年份/数字/引语直接删去；**保留硬核 Ultras 的真实历史、政治与冲突全貌**，仅对直白违禁仇恨词做克制转述，不做鸡汤洗白。

### Step 5 · 无水印配图筛选、本地校验与推送草稿
1. 按 [references/image-sourcing.md](./references/image-sourcing.md) 搜集高清无水印 Logo 与 4～6 张现场图；**严禁使用 Getty / Alamy / Shutterstock / VCG 等水印图库域名**。找不到干净图的配图位，直接插入显眼占位块：
   `{"type":"quote","text":"【待补配图】具体场景与画面描述（建议搜索词：xxx）"}`
2. 将草稿 JSON 写入临时文件，先运行校验再推送：
   - `node ./scripts/push_draft.mjs validate <draft.json>`（有硬错误必须先改稿再推）
   - `node ./scripts/push_draft.mjs push <draft.json>`（无 Node 环境则按 [references/api-contract.md](./references/api-contract.md) 用 `curl` 推送）
3. **向用户输出简明编辑回执**（无需在对话里贴整篇几千字全文）：
   - 后台草稿 ID、操作类型（新建/更新草稿）、`articleTitle` 与总块数；
   - 已自动转存成功的图片清单 vs **待补配图清单（附英文搜图关键词）**；
   - 核心事实出处 URL 列表（5～10 条）；
   - 需用户在后台终审重点把关的敏感表述或存疑事实。
