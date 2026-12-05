# AGENTS.md

## 项目信息
- 项目名称：支付宝 App 移动端 + AI 管家（yn531-alipay-ai）
- 选题：支付宝 app（移动端 UI + AI 管家入口 + RAG + 结构化输出）
- 学生：杨楠 | 学号：24001010531 | 班级：计算机 24005
- 课程：高级网页设计 I · LLM 应用设计

## 项目结构与技术栈
- 前端：`frontend/` 目录
  - 原生 HTML、CSS、JavaScript，禁止使用任何第三方库、框架、CDN 链接
  - 目录结构：`frontend/` 下保留原有 `css/`、`image/`、`font/`，新增 `js/`（`ai-entry.js`、`ai.js`）
  - 原有移动端页面样式为 `index.css` / `licai.css` / `video.css`；AI 入口样式 `ai-entry.css`，AI 页面样式 `ai.css`
- 后端：`backend/` 目录，Node.js + Express，RESTful + MVC 风格
  - 所有接口以 `/api/` 为前缀，端口固定为 **8531**（学号后三位 531）
  - 使用 `express.static` 托管 `frontend/` 静态资源目录
  - 通过 `cors` 中间件开放全部跨域访问，本配置仅用于课程作业
  - 统一响应格式：`{ "code": 0, "msg": "提示信息", "data": {...} }`，`code=0` 表示成功
- 数据库：MySQL 8.0，库名 `yn_db`
  - 凭据写入 `backend/.env`（`DB_USER`、`DB_PASSWORD`、`DB_HOST`、`DB_PORT`、`DB_NAME`）
  - `.env` 加入 `.gitignore`，不得出现在代码和文档中
  - 建表与测试数据见 `backend/yn_db.sql` / `backend/yn_database.md`
- 大模型：OpenAI 兼容接口
  - 主服务商：硅基流动 SiliconFlow，模型 `deepseek-ai/DeepSeek-V4-Flash`
  - 备用服务商：七牛云，模型 `qwen/qwen3.8-flash-next`（用于服务商切换演示）
  - 密钥变量：`LLM_API_KEY`、`LLM_BASE_URL`、`LLM_MODEL`、`LLM_VLM_MODEL`
  - 所有密钥只保存在服务端 `.env`，前端永远不接触

## 命名与注释
- 原有移动端页面沿用 `yang_` 前缀（保持原工程风格，不改动既有页面）
- 新增 AI 模块使用 `ai_` 前缀（`ai.css`、`ai.js`、`ai.html` 中的类名与 ID）
- 数据库表名及字段、后端方法与变量一律以 `yn_` 开头
- 每个文件头部包含注释块：
  `姓名：杨楠 | 学号：24001010531 | 时间：yyyy-mm-dd | 大模型：{本次使用的大模型名称}`

## 记录文件（一律追加写入，禁止覆盖已有内容）
- `yangnan_prompt.md`（项目根目录）：每次向 AI 发出开发指令后，
  追加记录：时间 | 提示词全文 | 大模型名称
- `backend/yn_interface.md`：每次创建或修改接口后，追加：
  接口路径 | HTTP 方法 | 请求参数（含示例）| 响应格式（含 JSON 示例）| 修改时间
- `backend/yn_database.md`：每次建表、改表或插入数据后，
  按执行顺序追加对应 SQL（含测试数据 INSERT），
  要求仅凭此文件即可在新机器上完整重建数据库

## 前端约定
- 服务器返回的数据和错误信息输出到浏览器控制台（`console.log` / `console.error`）
- 新建 HTML 页面后，在 `frontend/index.html` 中追加超链接入口
- 聊天输入框支持 Enter 发送、Shift+Enter 换行；流式回复期间可中断
- 页面底部统一标注：杨楠 · 24001010531，并声明“课程作业演示，与支付宝官方无关”

## 安全约定
- 不在前端暴露任何 API Key；不把 `.env` 提交到 Git
- 项目为演示用途，不接入真实支付、转账、账户体系
- AI 提示词中禁止输出索要密码 / 验证码的内容，涉及金额说明“以支付宝 App 为准”
