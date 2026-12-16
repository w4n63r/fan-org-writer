# 看台手记后端 Webhook 接口契约

所有接口均需在请求头携带鉴权 Token（二选一）：
- `Authorization: Bearer <FAN_ORG_WEBHOOK_TOKEN>`
- `X-Webhook-Token: <FAN_ORG_WEBHOOK_TOKEN>`

---

## 1. 只读查重与选题清单

`GET ${FAN_ORG_API_BASE}/api/fan-orgs/webhook/list`

可选查询参数：
- `q`：按组织名、英文名、标题或球队名模糊搜索
- `visible`：`all`（默认）| `1`（仅已上线）| `0`（仅隐藏草稿）

返回示例：
```json
{
  "code": 200,
  "message": "success",
  "data": {
    "total": 4,
    "items": [
      {
        "id": 2,
        "name": "Çarşı",
        "enName": "恰尔希",
        "articleTitle": "贝西克塔斯恰尔希 —— 把看台当成社会讲台",
        "teamName": "贝西克塔斯足球俱乐部",
        "isVisible": true,
        "blockCount": 24,
        "updatedAt": "2026-12-02T08:16:01.774Z"
      }
    ]
  }
}
```

---

## 2. 推送球迷组织隐藏草稿

`POST ${FAN_ORG_API_BASE}/api/fan-orgs/webhook`  
`Content-Type: application/json`

### 请求体 Schema
```json
{
  "name": "Green Brigade",
  "enName": "绿旅",
  "teamName": "凯尔特人足球俱乐部",
  "articleTitle": "凯尔特人绿旅 —— 看台上的政治",
  "coverUrl": "https://upload.wikimedia.org/...",
  "contentBlocks": [
    { "type": "profile_card", "kicker": "ARCHIVE PROFILE", "title": "组织档案", "items": [{ "label": "成立年份", "value": "2006 年夏" }] },
    { "type": "heading", "level": 2, "index": "01", "kicker": "ORIGIN", "text": "叙事章节标题", "align": "left" },
    { "type": "paragraph", "text": "正文段落...", "align": "left", "lead": true },
    { "type": "quote", "variant": "pull", "text": "看台口号原文", "translation": "中文译文", "source": "出处" },
    { "type": "stat_strip", "items": [{ "value": "132 dB", "label": "看台噪音" }, { "value": "11 年", "label": "终审无罪" }] },
    { "type": "timeline", "title": "关键年表", "items": [{ "date": "2014.12", "text": "首次开庭" }, { "date": "2024.12", "text": "终审无罪" }] },
    { "type": "aside", "label": "背景注", "title": "专词解释", "text": "简明背景说明" },
    { "type": "image", "url": "https://upload.wikimedia.org/...", "caption": "纪实图注" },
    { "type": "gallery", "images": [{ "url": "https://..." }, { "url": "https://..." }], "caption": "双图图注" },
    { "type": "divider" }
  ],
  "sources": ["https://en.wikipedia.org/...", "https://www.theguardian.com/..."],
  "notes": "需人工复核的敏感表述或存疑点",
  "dryRun": false,
  "allowDuplicateDraft": false
}
```

### 后端安全与自动处理行为
1. **强制隐藏草稿**：无论新建还是更新，落库恒为 `isVisible: false, isPinned: false`，绝不自动发布上线。
2. **防误覆盖**：
   - 匹配到已有**隐藏草稿** → 原地覆盖更新，返回 `200`（`action: "updated_draft"`）；
   - 匹配到已有**已上线成稿** → 默认返回 **`409 Conflict`**（`action: "conflict_published"`）拒绝覆盖；仅当传 `allowDuplicateDraft: true` 时新建独立草稿副本（`201`）；
   - 未匹配 → 新建隐藏草稿（`201`, `action: "created"`）。
3. **服务端兜底**：支持全部 10 种杂志块校验与文本规整、自动执行中文空格/标点/175 字长段切分、自动匹配 `teamId`；外链图片下载失败或命中水印黑名单时，自动降级为 `【待补配图】` `quote` 块并在 `data.failedImages` 中返回原因，绝不整篇报错丢稿。

---

## 3. 无 Node 环境时的 `curl` 兜底命令

```bash
# 1) 查重清单
curl -sS -H "Authorization: Bearer $FAN_ORG_WEBHOOK_TOKEN" \
  "$FAN_ORG_API_BASE/api/fan-orgs/webhook/list"

# 2) 推送草稿（可先在 JSON 里设 "dryRun": true 做预检）
curl -sS -X POST "$FAN_ORG_API_BASE/api/fan-orgs/webhook" \
  -H "Authorization: Bearer $FAN_ORG_WEBHOOK_TOKEN" \
  -H "Content-Type: application/json" \
  --data-binary @draft.json
```
