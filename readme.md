# 支付宝 App 移动端 + AI 管家（LLM 应用设计课程项目）

> 姓名：杨楠　学号：24001010531　班级：计算机 24005
> 选题：支付宝 app　端口：**8531**（学号后三位 531）
> 说明：课程作业演示，与支付宝官方无关，不接入任何真实支付业务。

## 一、项目定位

在原有移动端支付宝 App 页面（首页 / 理财 / 视频）的基础上，新增 **AI 管家入口** 与完整的 AI 能力，
把“静态页面模拟”升级为“前端 + 中间层 + 大模型 + 数据库”的 LLM 应用：

- **表现层**：原生 HTML/CSS/JS 移动端页面，无第三方 UI 库、无 CDN，保留原有 `yang_` 样式体系；
- **AI 入口**：首页蓝色 AI 管家横幅、理财页顶部 AI 头像、视频页顶栏 AI 图标，三处都可进入 `ai.html`；
- **中间层**：Node.js + Express，`/api` 统一前缀，API Key 只放在 `backend/.env`；
- **模型服务**：硅基流动 `deepseek-ai/DeepSeek-V4-Flash`（主）+ 七牛 `qwen/qwen3.8-flash-next`（服务商切换）；
- **数据层**：MySQL 8.0，库名 `yn_db`，9 张业务表，内置 8 份支付宝帮助文档。

## 二、页面与 AI 能力

| 页面 / 能力 | 说明 | 对应考核点 |
| --- | --- | --- |
| `index.html` 首页 | 原有支付宝首页 + 顶部 AI 管家横幅入口 | AI 入口 |
| `licai.html` 理财页 | 原有理财页，左上 AI 头像改为进入 AI 管家 | AI 入口 |
| `video.html` 视频页 | 原有视频页，顶栏新增 AI 图标 | AI 入口 |
| `ai.html` AI 管家 | 移动端对话主页面 | 多轮对话、流式输出 |
| 对话持久化 | 会话与消息写 `yn_chat_sessions` / `yn_chat_messages`，刷新后可恢复 | 多轮上下文 |
| 摘要压缩 | 超过 14 条消息时，把早期对话压缩为 ≤200 字摘要，保留最近 8 条原文 | 上下文管理 |
| 工具箱 · 智能账单 | 自然语言 → 固定 JSON，后端校验 / 重试 / 兜底 / 入库 | 结构化输出 |
| 工具箱 · 帮助中心 | 8 份内置文档分块入库，2 字滑窗检索 Top-4，回答带引用来源 | RAG |
| 工具箱 · 票据识别 | 上传小票/截图，视觉模型输出 JSON 并校验 | 多模态 |
| 工具箱 · 语音指令 | 录音或上传音频 → ASR → 意图 JSON（涉及资金强制确认） | 多模态 |
| 服务商切换 | AI 页右上角 DeepSeek / Qwen 一键切换 | 提示词与模型对比 |

## 三、目录结构

```
yn531-alipay-ai/
├── frontend/                     # 移动端前端（由后端静态托管）
│   ├── index.html                # 支付宝首页（含 AI 管家入口横幅）
│   ├── licai.html                # 理财页（AI 头像入口）
│   ├── video.html                # 视频页（顶栏 AI 图标入口）
│   ├── ai.html                   # AI 管家（对话 + 四个工具面板）
│   ├── css/
│   │   ├── index.css / licai.css / video.css   # 原有页面样式
│   │   ├── ai-entry.css          # 首页 / 视频页 AI 入口样式
│   │   └── ai.css                # AI 管家页面样式
│   ├── js/
│   │   ├── ai-entry.js           # AI 入口跳转
│   │   └── ai.js                 # SSE 流式对话、账单/知识库/票据/语音
│   ├── image/ font/              # 原有素材与图标字体
├── backend/
│   ├── app.js                    # Express 入口，端口 8531，静态托管 ../frontend
│   ├── .env.example              # 环境变量模板（复制为 .env）
│   ├── yn_db.sql                 # 建库建表 + 9 张表测试数据 + 8 份知识库文档
│   ├── yn_interface.md           # 接口文档（含 SSE 事件与错误码）
│   ├── yn_database.md            # 数据库说明
│   ├── config/ controllers/ routes/ services/
├── docs/
│   ├── 实验报告填写要点.md        # 报告各栏文案 + 截图清单 + 测试用例
│   └── 支付宝帮助中心/            # 可手动上传的示例知识文档
├── readme.md / AGENTS.md / yangnan_prompt.md
├── yn_start_backend.bat / .sh
```

## 四、运行步骤

### 1. 准备环境

- Node.js 18+（指导书要求 Node 24，本项目在 Node 22 下验证通过）
- MySQL 8.0，已启动

### 2. 导入数据库

```bash
mysql -u root -p < backend/yn_db.sql
```

脚本会创建 `yn_db`、9 张表、写入测试数据和 8 份内置知识库文档。
注意：脚本开头会 `DROP TABLE` 重建，若库中有旧数据请先备份。

### 3. 配置环境变量

```bash
cd backend
copy .env.example .env      # Windows
cp .env.example .env        # macOS / Linux
```

填写：

```ini
DB_USER=root
DB_PASSWORD=你的MySQL密码
DB_HOST=localhost
DB_PORT=3306
DB_NAME=yn_db
PORT=8531

LLM_API_KEY=你的硅基流动Key
LLM_BASE_URL=https://api.siliconflow.cn/v1
LLM_MODEL=deepseek-ai/DeepSeek-V4-Flash
LLM_VLM_MODEL=Qwen/Qwen3-VL-8B-Instruct

QINIU_API_KEY=你的七牛Key
QINIU_BASE_URL=https://api.qnaigc.com/v1
QINIU_MODEL=qwen/qwen3.8-flash-next
QINIU_OMNI_MODEL=qwen/qwen3.8-omni-flash
```

### 4. 安装依赖并启动

```bash
cd backend
npm install
node app.js
```

Windows 也可双击根目录 `yn_start_backend.bat`。

### 5. 访问

浏览器打开 **http://localhost:8531**（后端直接托管移动端首页）：

- 首页点击蓝色「AI 管家」横幅 → `ai.html`
- 理财页点击左上 AI 头像 → `ai.html`
- 视频页点击顶栏 AI 图标 → `ai.html`

建议用 Chrome 开发者工具切换到 iPhone 12 / 390×844 视口查看移动端效果。
AI 页使用 SSE 流式输出，需通过 `http://localhost:8531` 访问；直接双击 HTML 文件会因跨域无法调用接口。

## 五、接口一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/yn_health` | 健康检查（项目信息、端口、模型） |
| GET/POST | `/api/yn_chat/sessions` | 会话列表 / 新建会话 |
| GET | `/api/yn_chat/sessions/:id/messages` | 历史消息回放 |
| PATCH/DELETE | `/api/yn_chat/sessions/:id` | 重命名 / 删除会话 |
| POST | `/api/yn_chat/stream` | **SSE 流式对话**（meta / compress / delta / done / error） |
| POST | `/api/yn_chat` | 普通（非流式）对话 |
| POST | `/api/yn_kb/ask` | 知识库 RAG 问答，返回 answer + sources |
| POST | `/api/yn_bill/parse` | 账单自然语言 → 结构化 JSON + 入库 |
| GET | `/api/yn_bill/list` | 账单记录列表 |
| POST | `/api/yn_image/recognize` | 票据图片 → JSON |
| POST | `/api/yn_speech/recognize` | 音频 → 文字 → 意图 JSON |
| GET | `/api/yn_database/health` | 数据库连接测试 |

完整字段、SSE 事件格式、错误码见 `backend/yn_interface.md`。

## 六、报告与截图

按 `docs/实验报告填写要点.md` 填写报告，重点截图：

1. 首页 AI 管家横幅（AI 入口）
2. AI 管家多轮对话（至少 3 轮）
3. 刷新后恢复历史会话（持久化）
4. 长对话“已自动压缩为摘要”提示
5. 终端 `【LLM 流式请求】`（system prompt + 历史消息）
6. 终端 `【LLM 流式响应】`
7. 帮助中心回答 + 引用来源标签
8. 智能账单汇总 + JSON + 系统提示词
9. 票据识别结果 + JSON
10. 语音识别 + 意图 JSON

## 七、常见问题

| 现象 | 处理 |
| --- | --- |
| 打开页面但 AI 无响应 | 确认 `node app.js` 已启动，访问的是 `http://localhost:8531` 而不是 `file://` |
| 提示“服务端未配置 API Key” | 检查 `backend/.env` 中的 `LLM_API_KEY` 并重启 |
| 对话报数据库错误 | 确认已导入 `yn_db.sql`，`.env` 的 `DB_NAME=yn_db` 与密码正确 |
| 票据识别首次很慢 | 视觉模型冷启动，已把超时放宽到 120 秒，第二次通常 3 秒内 |
| 语音识别失败 | 检查浏览器麦克风权限；也可在面板中选择 wav/mp3 文件 |
| 429 限流 | 切换服务商，或稍后再试 |
| 中文文件名乱码 | 后端已做 latin1→utf8 转码 |

## 八、提交

压缩包命名：`24001010531-杨楠.zip`。
提交前删除 `node_modules`、`backend/.env`（含密钥）与运行日志，保留 `.env.example`。
