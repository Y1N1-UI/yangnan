/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：支付宝 AI 管家会话服务。
 *       核心能力：会话/消息持久化、历史回放、Token 预算裁剪、早期对话摘要压缩。
 *       压缩策略：保留最近 8 条原文；更早的消息由大模型压缩为一段不超过 200 字的摘要，
 *                 摘要与「已压缩到的消息 ID」一起写入会话表，避免重复压缩。
 */
const yn_pool = require('../config/yn_db');
const { yn_chatCompletion } = require('./yn_llm');

// 支付宝业务场景的系统提示词（角色 + 任务 + 约束 + 输出格式 + 少样本）
const YN_CHAT_SYSTEM_PROMPT = [
  '你是「支付宝 AI 管家」，本课程项目中模拟的支付宝智能客服助手（演示用途，非支付宝官方）。',
  '',
  '【业务范围】账户与登录、收付款与转账、花呗/借呗、余额宝、生活缴费、账单查询、账户安全、优惠活动。',
  '',
  '【回答要求】',
  '1. 使用简体中文，先给结论再给操作步骤，分点不超过 5 条，一般不超过 200 字。',
  '2. 涉及金额、费率、限额等具体数字时，必须说明“以支付宝 App 页面显示为准”，不得编造精确数字。',
  '3. 不确定的问题，引导用户打开支付宝「我的 - 客服」或拨打官方客服 95188。',
  '4. 语气亲切专业，可少量使用 emoji（不超过 2 个）。',
  '',
  '【安全红线】',
  '1. 绝不向用户索要登录密码、支付密码、短信验证码、银行卡 CVV。',
  '2. 不提供套现、刷单、代还款、买卖账户等违规操作建议。',
  '3. 遇到“客服让你转账到安全账户”“刷单返利”等说法，必须提醒这是典型诈骗话术。',
  '',
  '【少样本示例】',
  '用户：花呗逾期一天会上征信吗？',
  '助手：一般不会立刻上征信。花呗有 1-3 天还款宽限期，宽限期内还清视为按时还款；超过宽限期会产生逾期记录并可能影响芝麻信用，长期逾期才会上报征信。建议在「花呗 - 我的账单」查看具体还款日，以页面显示为准。',
  '',
  '【上下文摘要】如果下面提供了历史对话摘要，请把它当作已确认的背景信息，不要重复询问。'
].join('\n');

const YN_KEEP_RECENT = 8;          // 保留最近多少条原文
const YN_COMPRESS_TRIGGER = 14;    // 消息条数超过该值触发压缩
const YN_RECENT_CHAR_BUDGET = 4000;// 最近消息的总字符预算

async function yn_listSessions() {
  const [rows] = await yn_pool.query(
    'SELECT yn_id, yn_title, yn_provider, yn_summary, yn_summary_upto_id, yn_created_at, yn_updated_at FROM yn_chat_sessions ORDER BY yn_updated_at DESC, yn_id DESC'
  );
  return rows;
}

async function yn_createSession(title, provider) {
  const yn_title = String(title || '新对话').slice(0, 40);
  const [r] = await yn_pool.query(
    'INSERT INTO yn_chat_sessions (yn_title, yn_provider) VALUES (?, ?)',
    [yn_title, provider === 'qiniu' ? 'qiniu' : 'siliconflow']
  );
  return { yn_id: r.insertId, yn_title, yn_provider: provider === 'qiniu' ? 'qiniu' : 'siliconflow' };
}

async function yn_getSession(sessionId) {
  const [rows] = await yn_pool.query('SELECT * FROM yn_chat_sessions WHERE yn_id = ?', [sessionId]);
  return rows[0] || null;
}

async function yn_renameSession(sessionId, title) {
  const yn_title = String(title || '').trim().slice(0, 40);
  if (!yn_title) throw new Error('会话名称不能为空');
  const [r] = await yn_pool.query('UPDATE yn_chat_sessions SET yn_title = ? WHERE yn_id = ?', [yn_title, sessionId]);
  return r.affectedRows > 0;
}

async function yn_deleteSession(sessionId) {
  const [r] = await yn_pool.query('DELETE FROM yn_chat_sessions WHERE yn_id = ?', [sessionId]);
  return r.affectedRows > 0;
}

async function yn_getMessages(sessionId) {
  const [rows] = await yn_pool.query(
    'SELECT yn_id, yn_role, yn_content, yn_provider, yn_created_at FROM yn_chat_messages WHERE yn_session_id = ? ORDER BY yn_id ASC',
    [sessionId]
  );
  return rows;
}

async function yn_appendMessage(sessionId, role, content, provider) {
  const [r] = await yn_pool.query(
    'INSERT INTO yn_chat_messages (yn_session_id, yn_role, yn_content, yn_provider) VALUES (?, ?, ?, ?)',
    [sessionId, role === 'assistant' ? 'assistant' : 'user', String(content), provider || null]
  );
  await yn_pool.query('UPDATE yn_chat_sessions SET yn_provider = ?, yn_updated_at = NOW() WHERE yn_id = ?', [provider || 'siliconflow', sessionId]);
  return { yn_id: r.insertId, role, content: String(content), yn_provider: provider || null };
}

// 首次提问后把「新对话」自动命名为问题前 18 个字
async function yn_autoTitle(sessionId, message) {
  const session = await yn_getSession(sessionId);
  if (!session) return;
  if (session.yn_title && session.yn_title !== '新对话' && session.yn_title !== '新会话') return;
  const yn_title = String(message).replace(/\s+/g, ' ').trim().slice(0, 18) || '新对话';
  await yn_pool.query('UPDATE yn_chat_sessions SET yn_title = ? WHERE yn_id = ?', [yn_title, sessionId]);
}

// 把一段对话交给大模型压缩为摘要
async function yn_summarize(previousSummary, messages) {
  const yn_dialog = messages
    .map(function (m) { return (m.yn_role === 'user' ? '用户：' : '助手：') + m.yn_content; })
    .join('\n')
    .slice(-3000);

  const yn_prompt = [
    '你是对话上下文压缩模块。请把下面的历史对话压缩成一段不超过 200 字的摘要。',
    '必须保留：用户的核心诉求、已确认的关键信息（金额、日期、业务类型）、尚未解决的问题。',
    '不要编造对话中没有的信息，不要输出分析过程，只输出摘要正文。',
    previousSummary ? '【已有摘要】' + previousSummary : '',
    '【待压缩对话】',
    yn_dialog
  ].join('\n');

  const yn_result = await yn_chatCompletion({
    messages: [
      { role: 'system', content: '你是专业的中文对话摘要助手，输出简洁、无冗余。' },
      { role: 'user', content: yn_prompt }
    ],
    temperature: 0.2,
    maxTokens: 260,
    timeout: 45000
  });

  return yn_result.content.replace(/\s+/g, ' ').trim().slice(0, 300);
}

/**
 * 构造本轮上下文：系统提示 + 历史摘要 + 最近若干条原文 + 当前问题
 * @returns {Promise<{messages:Array, compressed:boolean, summary:string, recentCount:number}>}
 */
async function yn_buildContext(session, latestUserMessage) {
  let yn_summary = session.yn_summary || '';
  let yn_uptoId = Number(session.yn_summary_upto_id || 0);
  let yn_compressed = false;

  const yn_all = await yn_getMessages(session.yn_id);

  // 触发条件：消息总量超过阈值，且还有未被摘要覆盖的旧消息
  if (yn_all.length > YN_COMPRESS_TRIGGER) {
    const yn_older = yn_all.slice(0, yn_all.length - YN_KEEP_RECENT);
    const yn_pending = yn_older.filter(function (m) { return m.yn_id > yn_uptoId; });
    if (yn_pending.length >= 4) {
      try {
        const yn_newSummary = await yn_summarize(yn_summary, yn_pending);
        yn_uptoId = yn_older[yn_older.length - 1].yn_id;
        await yn_pool.query(
          'UPDATE yn_chat_sessions SET yn_summary = ?, yn_summary_upto_id = ? WHERE yn_id = ?',
          [yn_newSummary, yn_uptoId, session.yn_id]
        );
        yn_summary = yn_newSummary;
        yn_compressed = true;
        console.log('【上下文压缩】会话 ' + session.yn_id + ' 已压缩 ' + yn_pending.length + ' 条旧消息，摘要：' + yn_newSummary);
      } catch (e) {
        // 压缩失败不阻断对话：降级为按字符预算截取
        console.error('【上下文压缩】失败，降级为字符预算裁剪：', e.message);
      }
    }
  }

  // 摘要之后的消息才是"未压缩原文"
  let yn_recent = yn_all.filter(function (m) { return m.yn_id > yn_uptoId; });
  yn_recent = yn_recent.filter(function (m) { return m.yn_role === 'user' || m.yn_role === 'assistant'; });

  // 字符预算：从最新往回取，保证不超预算
  let yn_budget = YN_RECENT_CHAR_BUDGET;
  const yn_kept = [];
  for (let i = yn_recent.length - 1; i >= 0; i--) {
    const yn_len = String(yn_recent[i].yn_content).length;
    if (yn_len > yn_budget && yn_kept.length > 0) break;
    yn_budget -= yn_len;
    yn_kept.unshift({ role: yn_recent[i].yn_role, content: String(yn_recent[i].yn_content) });
  }

  const yn_system = YN_CHAT_SYSTEM_PROMPT + (yn_summary ? '\n\n【历史对话摘要】\n' + yn_summary : '');
  const yn_messages = [{ role: 'system', content: yn_system }].concat(yn_kept);

  // 当前问题由调用方决定是否已写入历史，避免重复
  if (latestUserMessage) {
    const yn_last = yn_kept[yn_kept.length - 1];
    if (!yn_last || yn_last.role !== 'user' || yn_last.content !== latestUserMessage) {
      yn_messages.push({ role: 'user', content: latestUserMessage });
    }
  }

  return {
    messages: yn_messages,
    compressed: yn_compressed,
    summary: yn_summary,
    recentCount: yn_kept.length
  };
}

module.exports = {
  YN_CHAT_SYSTEM_PROMPT,
  yn_listSessions,
  yn_createSession,
  yn_getSession,
  yn_renameSession,
  yn_deleteSession,
  yn_getMessages,
  yn_appendMessage,
  yn_autoTitle,
  yn_buildContext
};
