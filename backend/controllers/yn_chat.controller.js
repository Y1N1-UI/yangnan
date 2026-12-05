/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：支付宝 AI 管家控制器。
 *       包含：会话列表/新建/重命名/删除、历史消息回放、普通对话、SSE 流式对话。
 *       多轮上下文由 yn_chat_service 负责持久化与压缩，API Key 始终留在服务端。
 */
const yn_service = require('../services/yn_chat_service');
const { yn_chatCompletion, yn_chatCompletionStream } = require('../services/yn_llm');

const YN_MAX_MESSAGE = 4000;

function yn_errorPayload(err) {
  const yn_status = err && err.status;
  let msg = err && err.message ? err.message : '未知错误';
  if (yn_status === 429) msg = '当前服务商请求过于频繁（429），请稍后再试或切换服务商';
  return { code: Number(err && err.code ? err.code : 1), msg: msg, data: null };
}

// ---------- 会话管理 ----------
async function yn_listSessions(req, res) {
  try {
    const rows = await yn_service.yn_listSessions();
    console.log('【会话】查询会话列表，共 ' + rows.length + ' 个');
    res.json({ code: 0, msg: '查询成功', data: rows });
  } catch (err) {
    console.error('【会话】查询失败：', err.message);
    res.json({ code: 1, msg: '查询失败：' + err.message, data: [] });
  }
}

async function yn_createSession(req, res) {
  try {
    const provider = (req.body && req.body.provider) === 'qiniu' ? 'qiniu' : 'siliconflow';
    const row = await yn_service.yn_createSession((req.body && req.body.title) || '新对话', provider);
    console.log('【会话】新建会话：', row);
    res.json({ code: 0, msg: '创建成功', data: row });
  } catch (err) {
    console.error('【会话】创建失败：', err.message);
    res.json({ code: 1, msg: '创建失败：' + err.message, data: null });
  }
}

async function yn_renameSession(req, res) {
  try {
    const ok = await yn_service.yn_renameSession(req.params.id, req.body && req.body.title);
    res.json({ code: ok ? 0 : 1, msg: ok ? '重命名成功' : '会话不存在', data: null });
  } catch (err) {
    res.json({ code: 1, msg: err.message, data: null });
  }
}

async function yn_deleteSession(req, res) {
  try {
    const ok = await yn_service.yn_deleteSession(req.params.id);
    console.log('【会话】删除会话 ' + req.params.id + '：' + (ok ? '成功' : '不存在'));
    res.json({ code: ok ? 0 : 1, msg: ok ? '删除成功' : '会话不存在', data: null });
  } catch (err) {
    res.json({ code: 1, msg: err.message, data: null });
  }
}

async function yn_getMessages(req, res) {
  try {
    const rows = await yn_service.yn_getMessages(req.params.id);
    res.json({ code: 0, msg: '查询成功', data: rows });
  } catch (err) {
    res.json({ code: 1, msg: err.message, data: [] });
  }
}

// ---------- 对话 ----------
function yn_readParams(req) {
  const sessionId = Number(req.body && req.body.sessionId);
  const message = String((req.body && req.body.message) || '').trim();
  const provider = (req.body && req.body.provider) === 'qiniu' ? 'qiniu' : 'siliconflow';
  return { sessionId, message, provider };
}

async function yn_prepareTurn(req, res) {
  const p = yn_readParams(req);
  if (!p.message) {
    res.json({ code: 4001, msg: '消息内容不能为空', data: null });
    return null;
  }
  if (p.message.length > YN_MAX_MESSAGE) {
    res.json({ code: 4001, msg: '消息过长（上限 ' + YN_MAX_MESSAGE + ' 字），请分段发送', data: null });
    return null;
  }
  let session = p.sessionId ? await yn_service.yn_getSession(p.sessionId) : null;
  if (!session) {
    const created = await yn_service.yn_createSession('新对话', p.provider);
    session = await yn_service.yn_getSession(created.yn_id);
  }
  p.session = session;
  return p;
}

// 普通对话
async function yn_sendChat(req, res) {
  let p = null;
  try {
    p = await yn_prepareTurn(req, res);
    if (!p) return;

    console.log('【对话】会话 ' + p.session.yn_id + '，用户输入：' + p.message);

    // 先落库用户消息，保证刷新页面也能回放
    await yn_service.yn_appendMessage(p.session.yn_id, 'user', p.message, p.provider);
    await yn_service.yn_autoTitle(p.session.yn_id, p.message);

    // 构造上下文（可能触发历史压缩）
    const ctx = await yn_service.yn_buildContext(p.session, p.message);

    const result = await yn_chatCompletion({
      provider: p.provider,
      messages: ctx.messages,
      temperature: 0.7,
      maxTokens: 1024
    });

    const reply = result.content.trim();
    await yn_service.yn_appendMessage(p.session.yn_id, 'assistant', reply, p.provider);

    res.json({
      code: 0,
      msg: '回复成功',
      data: {
        sessionId: p.session.yn_id,
        reply: reply,
        provider: result.provider,
        model: result.model,
        usage: result.usage,
        compressed: ctx.compressed,
        summary: ctx.summary || '',
        recentCount: ctx.recentCount
      }
    });
  } catch (err) {
    console.error('【对话】失败：', err.message);
    res.json(yn_errorPayload(err));
  }
}

// 流式对话（SSE）：逐字推送，支持前端中断
async function yn_streamChat(req, res) {
  let p = null;
  try {
    p = await yn_prepareTurn(req, res);
    if (!p) return;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    let yn_closed = false;
    res.on('close', function () {
      yn_closed = true;
      console.log('【对话】客户端已断开，停止推送');
    });

    function yn_sse(obj) {
      if (yn_closed) return;
      try {
        res.write('data: ' + JSON.stringify(obj) + '\n\n');
      } catch (e) { /* 忽略断连后的写入错误 */ }
    }

    const events = [];
    yn_sse({ type: 'meta', sessionId: p.session.yn_id, title: p.session.yn_title, provider: p.provider });

    // 用户消息落库
    await yn_service.yn_appendMessage(p.session.yn_id, 'user', p.message, p.provider);
    await yn_service.yn_autoTitle(p.session.yn_id, p.message);

    const ctx = await yn_service.yn_buildContext(p.session, p.message);
    if (ctx.compressed) {
      events.push('历史对话已压缩为摘要');
      yn_sse({ type: 'compress', summary: ctx.summary });
    }

    if (!yn_closed) {
      const result = await yn_chatCompletionStream({
        provider: p.provider,
        messages: ctx.messages,
        temperature: 0.7,
        maxTokens: 1024,
        onDelta: function (delta) {
          events.push(delta);
          yn_sse({ type: 'delta', content: delta });
        }
      });

      const reply = result.content.trim();
      if (reply) {
        await yn_service.yn_appendMessage(p.session.yn_id, 'assistant', reply, p.provider);
      }
      yn_sse({
        type: 'done',
        sessionId: p.session.yn_id,
        reply: reply,
        provider: result.provider,
        model: result.model,
        compressed: ctx.compressed,
        summary: ctx.summary || ''
      });
      console.log('【对话】流式回复完成，共 ' + reply.length + ' 字');
    }
    res.end();
  } catch (err) {
    console.error('【对话】流式失败：', err.message);
    if (!res.headersSent) {
      return res.json(yn_errorPayload(err));
    }
    try {
      res.write('data: ' + JSON.stringify({ type: 'error', code: Number(err.code || 1), msg: err.message }) + '\n\n');
    } catch (e) { /* ignore */ }
    res.end();
  }
}

module.exports = {
  yn_listSessions,
  yn_createSession,
  yn_renameSession,
  yn_deleteSession,
  yn_getMessages,
  yn_sendChat,
  yn_streamChat
};
