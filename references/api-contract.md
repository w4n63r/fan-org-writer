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
    { "type": "paragraph", "text": "正文段落...", "align": "left" },
    { "type": "image", "url": "https://upload.wikimedia.org/...", "caption": "纪实图注" },
    { "type": "gallery", "images": [{ "url": "https://..." }, { "url": "https://..." }], "caption": "双图图注" },
    { "type": "quote", "text": "引语或【待补配图】占位提示" },
    { "type": "heading", "level": 2, "text": "具象叙事小标题", "align": "left" },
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
3. **服务端兜底**：自动过滤 `callout` 块、执行中文空格/标点/175 字长段切分、自动匹配 `teamId`；外链图片下载失败或命中水印黑名单时，自动降级为 `【待补配图】` `quote` 块并在 `data.failedImages` 中返回原因，绝不整篇报错丢稿。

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
