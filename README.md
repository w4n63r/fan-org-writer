# fan-org-writer

**「看台手记」球迷组织深度档案写作与自动推送草稿 Skill**。

遵循标准 Agent Skill 结构（`SKILL.md` + `references/` + `scripts/`），主跑在 Muse 上，同时可直接安装到 Antigravity / Claude Code / Codex 等支持 Agent Skills 规范的环境复用。

## 核心设计亮点

1. **查重与辅助选题**：写作前先调后端只读清单接口确认已收录的球迷组织，避免写重，也支持结合现有档案推荐未覆盖的经典 Ultras。
2. **强制产物驱动 6 步去 AI 味流水线**：
   - `Step 1` 跨语种一手调研并落盘 `facts.md`（按「必写 6 项 + 选写 3 项」内容蓝图建档，保留硬核 Ultras 真实历史与立场，严禁脑补）；
   - `Step 2` 去百科模板立意与标题宽度校验（`球队+组织 —— 短定性语`，`<= 24` 汉字宽度）；
   - `Step 3` 参照线上标杆成稿（`Çarşı` / `Green Brigade`）产出 `draft.v1.json`；
   - `Step 4` 独立「毒舌编辑」诊断 + 受控脱水重写产出 `draft.final.json`（融合 `Humanizer-zh` 与 `plainspoken-writing` 核心机制：清理 AI 套话、伪对立/段尾点题癖、英文翻译腔、模糊归因与资料源口癖，锁定事实与确定度）；
   - `Step 5` 无水印配图筛选 + `push_draft.mjs validate --check-images` 真实图片连通性与分辨率预检；
   - `Step 6` 推送后台隐藏草稿 + 输出含去味修改摘要和待补图关键词的简明回执。
3. **安全草稿闭环**：
   - 推送固定落库为 `isVisible: false` 隐藏草稿，绝不自动发布；
   - 同名隐藏草稿原地覆盖更新，**已上线成稿默认 `409` 锁死拒绝覆盖**；
   - 后端二次兜底水印域名拦截、本地 `fanorgs/` 转存、中文排版规范化与 175 字长段切分。

## 目录结构

```text
fan-org-writer/
├── SKILL.md                        # 主入口与产物驱动 6 步流水线
├── references/
│   ├── content-blueprint.md        # 必写 6 项 + 选写 3 项内容覆盖蓝图（含国内组织指引）
│   ├── magazine-layout.md          # 10 种「看台志」极简杂志组件与反 PPT 配额铁律
│   ├── style-guide.md              # 标杆提炼的「看台手记」特稿风格手册
│   ├── golden-examples.md          # 标杆成稿拆解与反面案例对照
│   ├── anti-ai-checklist.md        # 毒舌编辑诊断与受控脱水清单（融合 Humanizer-zh / 白描）
│   ├── image-sourcing.md           # Logo 与现场配图筛选规范及占位格式
│   └── api-contract.md             # 后端 Webhook 契约与 curl 兜底示例
└── scripts/
    └── push_draft.mjs              # 零依赖 Node 校验（含实测探图）与推送 CLI
```

## 安装与配置

### 1. 配置环境变量（勿提交密钥到仓库）

```bash
export FAN_ORG_API_BASE="https://fbapi.w4n63r.top"
export FAN_ORG_WEBHOOK_TOKEN="你的_WEBHOOK_TOKEN"
```

### 2. 安装到 Muse / 本地 Agent

```bash
git clone https://github.com/w4n63r/fan-org-writer.git ~/.agents/skills/fan-org-writer
```

### 3. 本地命令行快速自检

```bash
# 查看后台已收录球迷组织（已上线 + 草稿）
node scripts/push_draft.mjs list

# 仅做文本/结构/AI句式/水印域名校验
node scripts/push_draft.mjs validate draft.final.json

# 额外实测所有外链图片的连通性、MIME 类型与像素分辨率（推荐推送前必跑）
node scripts/push_draft.mjs validate draft.final.json --check-images

# 仅服务端预检不入库
node scripts/push_draft.mjs push draft.final.json --dry-run

# 正式推送为后台隐藏草稿
node scripts/push_draft.mjs push draft.final.json
```
