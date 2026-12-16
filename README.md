# fan-org-writer

**「看台手记」球迷组织深度档案写作与自动推送草稿 Skill**。

遵循标准 Agent Skill 结构（`SKILL.md` + `references/` + `scripts/`），主跑在 Muse 上，同时可直接安装到 Antigravity / Claude Code 等支持 Agent Skills 规范的环境复用。

## 核心能力

1. **查重与辅助选题**：先调后端只读清单接口确认已收录的球迷组织，避免写重，也支持根据现有档案查漏补缺。
2. **强制五阶段去 AI 味流水线**：
   - `Step 1` 多语种交叉调研与内部事实建档（保留硬核 Ultras 真实历史、立场与冲突，严禁脑补）；
   - `Step 2` 去百科模板化立意与标题宽度控制（`球队+组织 —— 短定性语`，`<= 24` 汉字宽度）；
   - `Step 3` 参照线上标杆成稿（`Çarşı` / `Green Brigade`）语感写初稿；
   - `Step 4` 独立「毒舌编辑」审校重写，清理 AI 套话、资料源口癖与超长密闭段；
   - `Step 5` 无水印配图筛选 + 本地校验脚本体检 + 推送后台隐藏草稿。
3. **安全草稿闭环**：
   - 推送固定落库为 `isVisible: false` 隐藏草稿，绝不自动发布；
   - 同名隐藏草稿自动覆盖更新，**已上线成稿默认锁死拒绝覆盖（HTTP 409）**；
   - 后端自动拦截水印图库域名并转存本地 `fanorgs/`，抓图失败或找不到干净图时自动落成显眼 `【待补配图】` 占位块。

## 目录结构

```text
fan-org-writer/
├── SKILL.md                        # 主入口与 5 阶段工作流
├── references/
│   ├── style-guide.md              # 标杆提炼的「看台手记」特稿风格手册
│   ├── golden-examples.md          # 标杆成稿拆解与反面案例对照
│   ├── anti-ai-checklist.md        # 毒舌编辑去 AI 味与事实核对清单
│   ├── image-sourcing.md           # Logo 与现场配图筛选规范及占位格式
│   └── api-contract.md             # 后端 Webhook 契约与 curl 兜底示例
└── scripts/
    └── push_draft.mjs              # 零依赖 Node 校验与推送脚本
```

## 安装与配置

### 1. 配置环境变量（勿提交密钥到仓库）

```bash
export FAN_ORG_API_BASE="https://fbapi.w4n63r.top"
export FAN_ORG_WEBHOOK_TOKEN="你的_WEBHOOK_TOKEN"
```

### 2. 安装到 Muse / 本地 Agent

将本仓库克隆或软链到你的 Agent 技能目录即可，例如：

```bash
git clone https://github.com/w4n63r/fan-org-writer.git ~/.agents/skills/fan-org-writer
```

### 3. 本地命令行快速自检

```bash
# 查看后台已收录球迷组织（已上线 + 草稿）
node scripts/push_draft.mjs list

# 校验本地草稿 JSON（检查块类型、标题宽度、水印域名、AI套话与百科口癖）
node scripts/push_draft.mjs validate draft.json

# 仅预检不入库
node scripts/push_draft.mjs push draft.json --dry-run

# 正式推送为后台隐藏草稿
node scripts/push_draft.mjs push draft.json
```

## 持续迭代建议

每当你对后台草稿做完人工精修后，可以把“这次顺手删掉的 AI 表达”或“新满意的一篇标杆片段”补充回 `references/anti-ai-checklist.md` 或 `references/golden-examples.md`，Skill 的成稿质量会越跑越贴近你的手感。
