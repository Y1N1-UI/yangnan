# 接口清单（yn_interface.md）

- 项目：支付宝 AI 智能服务演示
- 姓名：杨楠 | 学号：24001010531
- 基础地址：`http://localhost:8531`
- 接口前缀：`/api`
- 更新时间：2026-12-05
- 统一响应：`{ "code": 0, "msg": "提示信息", "data": {...} }`，`code = 0` 为成功

## 错误码约定

| code | 含义 |
| --- | --- |
| 0 | 成功 |
| 4001 | 请求参数不合法（空内容、超长、格式错误） |
| 404 | 接口不存在 |
| 5001 | 服务端未配置模型 API Key |
| 5002 | 上游模型调用失败 / 结构化输出未通过校验 |
| 5003 | 模型请求超时 |
| 5004 | 模型返回空内容 |

---

## 1. 健康检查

`GET /api/yn_health`

响应示例：

```json
{
  "code": 0,
  "msg": "ok",
  "data": {
    "project": "支付宝 AI 智能服务演示",
    "student": "杨楠",
    "sno": "24001010531",
    "port": 8531,
    "model": "deepseek-ai/DeepSeek-V4-Flash"
  }
}
```

## 2. 数据库连接测试

`POST /api/yn_db_connect`

请求：

```json
{ "yn_username": "root", "yn_password": "yang123456" }
```

响应：

```json
{ "code": 0, "msg": "数据库连接成功", "data": { "version": "8.0.36", "user": "root" } }
```

### 2.1 服务端数据库健康检查

`GET /api/yn_database/health`

用于报告截图与部署自检：不提交用户名密码，直接读取服务端连接池。

```json
{ "code": 0, "msg": "数据库连接正常", "data": { "version": "8.0.40", "database": "yn_db", "tables": 9 } }
```

失败时 `code=1`，`msg` 为具体连接错误（如 Access denied、Unknown database）。

## 3. 支付资讯

`GET /api/yn_news`

响应 `data` 为数组，每项：

```json
{
  "yn_id": 1,
  "yn_title": "支付宝 AI 生活管家上线：一句话完成缴费与账单查询",
  "yn_summary": "...",
  "yn_source": "支付宝开放平台",
  "yn_publish_date": "2026-11-30T00:00:00.000Z",
  "yn_category": "AI服务"
}
```

## 4. 生活服务图文

`GET /api/yn_gallery`

响应 `data` 为数组，每项含 `yn_id`、`yn_title`、`yn_desc`、`yn_image`、`yn_created_at`。

---

## 5. 会话管理

### 5.1 会话列表

`GET /api/yn_chat/sessions`

响应：

```json
{
  "code": 0,
  "msg": "查询成功",
  "data": [
    {
      "yn_id": 1,
      "yn_title": "余额宝收益怎么算",
      "yn_provider": "siliconflow",
      "yn_summary": "",
      "yn_summary_upto_id": 0,
      "yn_created_at": "2026-12-05T02:00:00.000Z",
      "yn_updated_at": "2026-12-05T02:10:00.000Z"
    }
  ]
}
```

### 5.2 新建会话

`POST /api/yn_chat/sessions`

请求：

```json
{ "title": "新对话", "provider": "siliconflow" }
```

响应 `data`：`{ "yn_id": 12, "yn_title": "新对话", "yn_provider": "siliconflow" }`

### 5.3 重命名会话

`PATCH /api/yn_chat/sessions/:id`

请求：`{ "title": "花呗还款咨询" }`

响应：`{ "code": 0, "msg": "重命名成功", "data": null }`

### 5.4 删除会话

`DELETE /api/yn_chat/sessions/:id`

删除会话并级联删除其消息（外键 `ON DELETE CASCADE`）。

### 5.5 历史消息

`GET /api/yn_chat/sessions/:id/messages`

响应：

```json
{
  "code": 0,
  "msg": "查询成功",
  "data": [
    { "yn_id": 1, "yn_role": "user", "yn_content": "余额宝的收益是怎么计算的？", "yn_provider": null, "yn_created_at": "..." },
    { "yn_id": 2, "yn_role": "assistant", "yn_content": "余额宝按持有的货币基金计算收益……", "yn_provider": "siliconflow", "yn_created_at": "..." }
  ]
}
```

---

## 6. AI 管家对话

### 6.1 普通对话（JSON）

`POST /api/yn_chat`

请求：

```json
{
  "sessionId": 1,
  "message": "花呗这个月要还多少？",
  "provider": "siliconflow"
}
```

说明：`sessionId` 可为空/不存在，此时后端自动新建会话；`provider` 取 `siliconflow`（默认）或 `qiniu`。

响应：

```json
{
  "code": 0,
  "msg": "回复成功",
  "data": {
    "sessionId": 1,
    "reply": "在「花呗 - 我的账单」可以看到本期应还金额……",
    "provider": "siliconflow",
    "model": "deepseek-ai/DeepSeek-V4-Flash",
    "usage": { "prompt_tokens": 320, "completion_tokens": 96, "total_tokens": 416 },
    "compressed": false,
    "summary": "",
    "recentCount": 8
  }
}
```

### 6.2 流式对话（SSE）

`POST /api/yn_chat/stream`

请求体同上，响应头 `Content-Type: text/event-stream`，事件格式：

```
data: {"type":"meta","sessionId":1,"title":"花呗还款","provider":"siliconflow"}

data: {"type":"delta","content":"在「花呗"}

data: {"type":"delta","content":" - 我的账单」中……"}

data: {"type":"done","sessionId":1,"reply":"完整回复","provider":"siliconflow","model":"deepseek-ai/DeepSeek-V4-Flash","compressed":true,"summary":"用户咨询花呗还款……"}
```

事件类型：

| type | 说明 |
| --- | --- |
| meta | 本轮会话信息（前端可据此更新会话 ID） |
| compress | 历史对话已压缩为摘要，携带 `summary` |
| delta | 增量文本 |
| done | 生成完成，携带完整 `reply` |
| error | 生成失败，携带 `code` 与 `msg` |

前端中断：`fetch` 使用 `AbortController`，点击「停止生成」即断开连接；服务端本轮完成后仍会把回复落库，刷新页面可回放。

---

## 7. 知识库（RAG）

### 7.1 上传并解析

`POST /api/yn_kb/upload`（`multipart/form-data`）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| yn_files | file[] | 最多 5 个，支持 txt/md/pdf/doc/docx/ppt/pptx，单个 ≤20MB |

响应：

```json
{
  "code": 0,
  "msg": "上传处理完成",
  "data": [
    { "filename": "花呗常见问题.txt", "chunks": 3, "ok": true },
    { "filename": "坏文件.xyz", "ok": false, "error": "仅支持 txt / md / pdf / doc / docx / ppt / pptx 格式" }
  ]
}
```

解析流程：按扩展名提取纯文本 → 按约 400 字切分 → `yn_kb_files` 记录文件 → `yn_kb_chunks` 逐条写入分块。

### 7.2 文件列表

`GET /api/yn_kb/files`

响应 `data` 每项：`yn_id`、`yn_filename`、`yn_filetype`、`yn_filesize`、`yn_chunk_count`、`yn_status`、`yn_source`、`yn_created_at`。

### 7.3 删除文件

`DELETE /api/yn_kb/files/:id`

删除文件记录，外键级联删除全部分块，并清理上传目录中的物理文件。

### 7.4 RAG 问答

`POST /api/yn_kb/ask`

请求：

```json
{ "question": "花呗逾期一天会上征信吗？", "provider": "siliconflow" }
```

响应：

```json
{
  "code": 0,
  "msg": "回答成功",
  "data": {
    "answer": "一般不会立刻上征信……\n依据：资料1",
    "sources": [
      { "file": "花呗使用与还款说明.txt", "seq": 2, "score": 9 },
      { "file": "常见问题FAQ.txt", "seq": 1, "score": 4 }
    ],
    "model": "deepseek-ai/DeepSeek-V4-Flash",
    "usage": { "total_tokens": 512 }
  }
}
```

检索策略：问题按中文 2 字滑窗 + 英文整词切分；对全部分块统计命中次数（单块单词上限 5 次），文件名命中额外 +3；取 Top-4 拼入 system prompt。

---

## 8. 智能账单分析（结构化输出）

### 8.1 解析

`POST /api/yn_bill/parse`

请求：

```json
{ "text": "昨天中午在星巴克买拿铁 32 元\n晚上打车回家 28.6 元\n今天发工资 8500 元" }
```

响应（成功）：

```json
{
  "code": 0,
  "msg": "解析成功（第 1 次通过校验）",
  "data": {
    "records": [
      {
        "yn_id": 21,
        "date": "2026-12-04",
        "merchant": "星巴克",
        "amount": 32,
        "direction": "支出",
        "category": "餐饮",
        "tags": ["咖啡", "线下"],
        "confidence": 0.95,
        "need_review": false
      }
    ],
    "total_income": 8500,
    "total_expense": 60.6,
    "summary": "以日常餐饮与通勤支出为主，本期收入为工资。",
    "attempts": 1,
    "prompt": "你是「支付宝 AI 管家」中的智能账单分析助手……",
    "model": "deepseek-ai/DeepSeek-V4-Flash"
  }
}
```

响应（校验失败兜底）：

```json
{
  "code": 5002,
  "msg": "模型输出未通过结构化校验（已重试 1 次）",
  "data": {
    "errors": ["第 1 条：amount 必须是大于 0 的数字"],
    "raw": "模型原始输出",
    "attempts": 2,
    "prompt": "……"
  }
}
```

校验规则：`records` 必须为非空数组（≤20 条）；`amount` 为 >0 数字；`direction ∈ {支出, 收入}`；`category` 必须在 11 类枚举内；`date` 匹配 `YYYY-MM-DD`；`confidence ∈ [0,1]`；`need_review` 布尔；合计金额以后端逐条累加为准。

### 8.2 记录列表

`GET /api/yn_bill/list?limit=20`

响应 `data` 为 `yn_bill_records` 表记录数组。

---

## 9. 票据识别

`POST /api/yn_image/recognize`（`multipart/form-data`）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| yn_image | file | png/jpg/gif/webp/bmp，≤10MB |

响应：

```json
{
  "code": 0,
  "msg": "识别成功",
  "data": {
    "extract": {
      "type": "收银小票",
      "merchant": "星巴克",
      "amount": 32,
      "date": "2026-12-01",
      "category": "餐饮",
      "items": [{ "name": "拿铁", "price": 32 }],
      "confidence": 0.95,
      "need_review": false,
      "description": "星巴克门店收银小票，合计 32.00 元，含一杯拿铁。"
    },
    "description": "星巴克门店收银小票，合计 32.00 元，含一杯拿铁。",
    "model": "Qwen/Qwen3-VL-8B-Instruct"
  }
}
```

视觉模型使用 `LLM_VLM_MODEL`；首次输出非法 JSON 时带提示重试一次，仍失败返回 `code=5002` 与原始输出。

---

## 10. 语音助手

`POST /api/yn_speech/recognize`（`multipart/form-data`）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| yn_audio | file | mp3/wav/m4a/ogg/webm/aac/flac，≤25MB |

识别链路：硅基流动 `FunAudioLLM/SenseVoiceSmall` → 七牛 `qwen/qwen3.8-omni-flash`，任一成功即返回。

响应：

```json
{
  "code": 0,
  "msg": "识别成功",
  "data": {
    "text": "给张三转一百块钱",
    "asrProvider": "FunAudioLLM/SenseVoiceSmall",
    "intent": {
      "intent": "transfer",
      "amount": 100,
      "target": "张三",
      "bill_type": "",
      "reply": "确认向张三转账 100 元吗？",
      "need_confirm": true,
      "confidence": 0.95
    },
    "intentOk": true,
    "errors": []
  }
}
```

意图枚举：`transfer` / `pay_bill` / `check_bill` / `check_balance` / `recharge` / `other`。
涉及资金变动的意图 `need_confirm` 固定为 `true`，仅解析不执行。
