/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：大模型统一调用层（中间层核心）。
 *       1) API Key 只存在于服务端 .env，前端永远拿不到；
 *       2) 统一封装普通对话 / 流式对话 / 多模态视觉三类调用；
 *       3) 统一超时控制、错误码映射与控制台取证日志。
 *
 * 统一响应约定（由控制器负责包装）：{ code: 0, msg: 'ok', data: {...} }
 */
const yn_PROVIDER_TABLE = {
  siliconflow: {
    name: '硅基流动',
    key: process.env.LLM_API_KEY || process.env.SILICONFLOW_API_KEY || '',
    base: (process.env.LLM_BASE_URL || 'https://api.siliconflow.cn/v1').replace(/\/+$/, ''),
    model: process.env.LLM_MODEL || 'deepseek-ai/DeepSeek-V4-Flash',
    vlm: process.env.LLM_VLM_MODEL || 'Qwen/Qwen3-VL-8B-Instruct'
  },
  qiniu: {
    name: '七牛云',
    key: process.env.QINIU_API_KEY || '',
    base: (process.env.QINIU_BASE_URL || 'https://api.qnaigc.com/v1').replace(/\/+$/, ''),
    model: process.env.QINIU_MODEL || 'qwen/qwen3.8-flash-next',
    vlm: process.env.QINIU_VLM_MODEL || process.env.LLM_VLM_MODEL || 'Qwen/Qwen3-VL-8B-Instruct'
  }
};

// 错误码：便于前端与报告中说明失败原因
const yn_ERROR_CODES = {
  NO_KEY: 5001,      // 未配置密钥
  UPSTREAM: 5002,    // 上游接口失败
  TIMEOUT: 5003,     // 超时
  EMPTY: 5004,       // 空回复
  BAD_REQUEST: 4001  // 参数错误
};

function yn_getProvider(name) {
  const id = name === 'qiniu' ? 'qiniu' : 'siliconflow';
  // 注意：展开后再补 id，避免把 .env 中的 API Key 当成服务商标识返回给前端
  return { ...yn_PROVIDER_TABLE[id], id };
}

function yn_assertProvider(provider) {
  // 占位符（含中文或示例字样）视为未配置，避免把中文塞进 HTTP 头导致请求直接崩溃
  const yn_isPlaceholder = !provider.key || /[\u4e00-\u9fa5]/.test(provider.key) || /你的|示例|placeholder|xxx/i.test(provider.key);
  if (yn_isPlaceholder) {
    const err = new Error('服务端未配置 ' + provider.name + ' 的 API Key，请在 backend/.env 中填写真实密钥');
    err.code = yn_ERROR_CODES.NO_KEY;
    throw err;
  }
}

function yn_upstreamMessage(result) {
  if (!result) return '未知错误';
  if (result.error && result.error.message) return String(result.error.message);
  if (typeof result.error === 'string') return result.error;
  if (result.msg) return String(result.msg);
  if (result.message) return String(result.message);
  try {
    return JSON.stringify(result).slice(0, 300);
  } catch (e) {
    return '未知错误';
  }
}

/**
 * 普通（非流式）对话补全
 * @returns {Promise<{content:string, usage:object|null, model:string, provider:string, status:number}>}
 */
async function yn_chatCompletion(options) {
  const provider = yn_getProvider(options.provider);
  yn_assertProvider(provider);

  const temperature = typeof options.temperature === 'number' ? options.temperature : 0.7;
  const maxTokens = Number(options.maxTokens || 1024);
  const timeout = Number(options.timeout || 60000);

  console.log('【LLM 请求】服务商：' + provider.name + ' | 模型：' + provider.model + ' | 消息条数：' + options.messages.length);
  console.log(JSON.stringify({ model: provider.model, temperature, max_tokens: maxTokens, messages: options.messages }, null, 2));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(provider.base + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + provider.key
      },
      body: JSON.stringify({
        model: provider.model,
        messages: options.messages,
        temperature,
        max_tokens: maxTokens,
        stream: false
      }),
      signal: controller.signal
    });

    const result = await response.json().catch(() => null);
    console.log('【LLM 响应】HTTP ' + response.status + '：');
    console.log(JSON.stringify(result, null, 2).slice(0, 2000));

    if (!response.ok) {
      const err = new Error(yn_upstreamMessage(result));
      err.code = yn_ERROR_CODES.UPSTREAM;
      err.status = response.status;
      throw err;
    }

    const content =
      result && result.choices && result.choices[0] && result.choices[0].message
        ? result.choices[0].message.content
        : '';
    if (!content) {
      const err = new Error('模型未返回有效内容');
      err.code = yn_ERROR_CODES.EMPTY;
      throw err;
    }

    return {
      content: String(content),
      usage: (result && result.usage) || null,
      model: provider.model,
      provider: provider.id,
      status: response.status
    };
  } catch (e) {
    if (e.name === 'AbortError') {
      const err = new Error('大模型请求超时（' + timeout + 'ms）');
      err.code = yn_ERROR_CODES.TIMEOUT;
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 流式对话补全：逐块回调增量文本
 * @param {object} options { provider, messages, temperature, maxTokens, timeout, onDelta }
 * @returns {Promise<{content:string, provider:string, model:string}>}
 */
async function yn_chatCompletionStream(options) {
  const provider = yn_getProvider(options.provider);
  yn_assertProvider(provider);

  const temperature = typeof options.temperature === 'number' ? options.temperature : 0.7;
  const maxTokens = Number(options.maxTokens || 1024);
  const timeout = Number(options.timeout || 90000);
  const onDelta = typeof options.onDelta === 'function' ? options.onDelta : function () {};

  console.log('【LLM 流式请求】服务商：' + provider.name + ' | 模型：' + provider.model + ' | 消息条数：' + options.messages.length);
  console.log(JSON.stringify({ model: provider.model, temperature, max_tokens: maxTokens, messages: options.messages }, null, 2));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(provider.base + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + provider.key
      },
      body: JSON.stringify({
        model: provider.model,
        messages: options.messages,
        temperature,
        max_tokens: maxTokens,
        stream: true
      }),
      signal: controller.signal
    });

    console.log('【LLM 流式响应】HTTP ' + response.status);

    if (!response.ok) {
      const result = await response.json().catch(() => null);
      const err = new Error(yn_upstreamMessage(result));
      err.code = yn_ERROR_CODES.UPSTREAM;
      err.status = response.status;
      throw err;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let full = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      // SSE 以空行分隔事件
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const json = JSON.parse(payload);
          const delta =
            json && json.choices && json.choices[0] && json.choices[0].delta
              ? json.choices[0].delta.content || ''
              : '';
          if (delta) {
            full += delta;
            onDelta(delta);
          }
        } catch (e) {
          // 单个分片解析失败不影响整体
        }
      }
    }

    console.log('【LLM 流式完成】累计字符数：' + full.length);
    console.log('【LLM 流式响应内容】' + full); // 打印模型返回正文，供报告截图取证
    if (!full) {
      const err = new Error('模型未返回有效内容');
      err.code = yn_ERROR_CODES.EMPTY;
      throw err;
    }
    return { content: full, provider: provider.id, model: provider.model };
  } catch (e) {
    if (e.name === 'AbortError') {
      const err = new Error('大模型流式请求超时（' + timeout + 'ms）');
      err.code = yn_ERROR_CODES.TIMEOUT;
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 多模态视觉调用（票据/截图识别），使用硅基流动视觉模型
 * @param {object} options { messages, maxTokens }
 */
async function yn_visionCompletion(options) {
  const provider = yn_getProvider('siliconflow');
  if (!provider.key) {
    const err = new Error('服务端未配置视觉模型密钥（LLM_API_KEY）');
    err.code = yn_ERROR_CODES.NO_KEY;
    throw err;
  }

  // 视觉模型首次调用可能触发冷启动，超时放宽到 120 秒
  const timeout = Number(options.timeout || 120000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    // 控制台只打印文本部分，base64 图片仅打印长度，避免终端刷屏
    const logMessages = options.messages.map(function (m) {
      if (Array.isArray(m.content)) {
        return {
          role: m.role,
          content: m.content.map(function (part) {
            if (part.type === 'image_url') {
              return { type: 'image_url', image_url: { url: '[base64 图片已省略，长度 ' + String(part.image_url.url).length + ']' } };
            }
            return part;
          })
        };
      }
      return m;
    });
    console.log('【视觉模型请求】模型：' + provider.vlm);
    console.log(JSON.stringify({ model: provider.vlm, messages: logMessages }, null, 2));

    const response = await fetch(provider.base + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + provider.key
      },
      body: JSON.stringify({
        model: provider.vlm,
        messages: options.messages,
        temperature: 0.2,
        max_tokens: Number(options.maxTokens || 800)
      }),
      signal: controller.signal
    });

    const result = await response.json().catch(() => null);
    console.log('【视觉模型响应】HTTP ' + response.status);
    console.log(JSON.stringify(result, null, 2).slice(0, 2000));

    if (!response.ok) {
      const err = new Error(yn_upstreamMessage(result));
      err.code = yn_ERROR_CODES.UPSTREAM;
      err.status = response.status;
      throw err;
    }
    const content =
      result && result.choices && result.choices[0] && result.choices[0].message
        ? result.choices[0].message.content
        : '';
    if (!content) {
      const err = new Error('视觉模型未返回有效内容');
      err.code = yn_ERROR_CODES.EMPTY;
      throw err;
    }
    return { content: String(content), model: provider.vlm, usage: (result && result.usage) || null };
  } catch (e) {
    if (e.name === 'AbortError') {
      const err = new Error('视觉模型请求超时');
      err.code = yn_ERROR_CODES.TIMEOUT;
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// 从模型输出中稳健地抽取 JSON（兼容 ```json 代码块与前后废话）
function yn_extractJson(text) {
  if (!text) return null;
  let str = String(text).trim();
  str = str.replace(/```json/gi, '```').replace(/```/g, '').trim();
  try {
    return JSON.parse(str);
  } catch (e) { /* 继续尝试截取 */ }
  const first = str.indexOf('{');
  const last = str.lastIndexOf('}');
  if (first >= 0 && last > first) {
    try {
      return JSON.parse(str.slice(first, last + 1));
    } catch (e2) { return null; }
  }
  return null;
}

module.exports = {
  yn_ERROR_CODES,
  yn_getProvider,
  yn_chatCompletion,
  yn_chatCompletionStream,
  yn_visionCompletion,
  yn_extractJson
};
