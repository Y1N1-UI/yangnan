/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：支付宝语音助手控制器。
 *       第一步：语音转文字（硅基流动 SenseVoice 主力 → 七牛 omni 兜底，两级降级）。
 *       第二步：把文字解析为「转账/缴费/查账单」等意图的结构化 JSON（校验 + 重试）。
 */
const path = require('path');
const multer = require('multer');
const yn_pool = require('../config/yn_db');
const { yn_chatCompletion, yn_extractJson } = require('../services/yn_llm');

const yn_qiniuKey = process.env.QINIU_API_KEY || '';
const yn_qiniuBase = (process.env.QINIU_BASE_URL || 'https://api.qnaigc.com/v1').replace(/\/+$/, '');
const yn_qiniuOmniModel = process.env.QINIU_OMNI_MODEL || 'qwen/qwen3.8-omni-flash';
const yn_sfKey = process.env.LLM_API_KEY || '';
const yn_sfBase = (process.env.LLM_BASE_URL || 'https://api.siliconflow.cn/v1').replace(/\/+$/, '');
const yn_sfAsrModel = 'FunAudioLLM/SenseVoiceSmall';

const yn_audioExt = ['.mp3', '.wav', '.m4a', '.ogg', '.webm', '.aac', '.flac'];

const yn_upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: function (req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (yn_audioExt.includes(ext) || (file.mimetype || '').startsWith('audio/')) cb(null, true);
    else cb(new Error('仅支持 mp3 / wav / m4a / ogg / webm / aac / flac 音频'));
  }
});

async function yn_tryTranscriptions(base, key, model, file) {
  const form = new FormData();
  form.append('model', model);
  form.append('file', new Blob([file.buffer], { type: file.mimetype || 'audio/wav' }), file.originalname || 'audio.wav');
  const response = await fetch(base + '/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key },
    body: form
  });
  const result = await response.json().catch(() => null);
  console.log('【语音识别】transcriptions @ ' + model + ' -> HTTP ' + response.status);
  if (response.ok && result && typeof result.text === 'string' && result.text) {
    return { text: result.text, provider: model };
  }
  throw new Error((result && result.error && result.error.message) || 'transcriptions 失败');
}

async function yn_tryOmni(base, key, model, file) {
  const b64 = file.buffer.toString('base64');
  const m = (file.originalname || '').match(/\.(\w+)$/);
  const format = (m ? m[1] : 'wav').toLowerCase();
  const response = await fetch(base + '/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({
      model: model,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: '请逐字转录这段音频的内容，只输出文字本身。' },
          { type: 'input_audio', input_audio: { data: 'data:audio/' + format + ';base64,' + b64 } }
        ]
      }]
    })
  });
  const result = await response.json().catch(() => null);
  console.log('【语音识别】chat/input_audio @ ' + model + ' -> HTTP ' + response.status);
  if (response.ok && result && result.choices && result.choices[0] && result.choices[0].message && result.choices[0].message.content) {
    return { text: result.choices[0].message.content.trim(), provider: model + '（omni）' };
  }
  throw new Error((result && result.error && result.error.message) || 'omni 转录失败');
}

// 意图解析：把口述内容变成可执行的结构
const YN_INTENT_PROMPT = [
  '你是支付宝 AI 管家的语音指令解析模块。把用户口述内容解析为结构化 JSON。',
  '',
  '【输出结构】只输出 JSON，不要解释：',
  '{',
  '  "intent": "transfer / pay_bill / check_bill / check_balance / recharge / other 之一",',
  '  "amount": "数字，没有则为 0",',
  '  "target": "收款人或缴费户号，没有则空字符串",',
  '  "bill_type": "水电燃气/话费/宽带/其他，没有则空字符串",',
  '  "reply": "给用户的一句确认话术，如“确认向张三转账 100 元吗？”",',
  '  "need_confirm": "布尔值，涉及资金变动必须为 true",',
  '  "confidence": "0~1"',
  '}',
  '',
  '【规则】',
  '1. 任何转账、缴费、充值意图都必须 need_confirm=true，并说清金额与对象。',
  '2. 金额没听清时 amount 填 0，reply 中要求用户补充金额。',
  '3. 与支付无关的话（闲聊、查询知识）intent 填 other，reply 用一句话回应。'
].join('\n');

async function yn_parseIntent(text) {
  let errors = [];
  for (let attempt = 1; attempt <= 2; attempt++) {
    const messages = [
      { role: 'system', content: YN_INTENT_PROMPT },
      { role: 'user', content: '用户说：' + text }
    ];
    if (attempt === 2) {
      messages.push({ role: 'user', content: '上一次输出未通过校验：' + errors.join('；') + '。请只输出合法 JSON。' });
    }
    const result = await yn_chatCompletion({
      provider: 'siliconflow',
      messages,
      temperature: attempt === 1 ? 0.3 : 0.1,
      maxTokens: 300
    });
    const json = yn_extractJson(result.content);
    const okIntents = ['transfer', 'pay_bill', 'check_bill', 'check_balance', 'recharge', 'other'];
    if (json && okIntents.includes(json.intent)) {
      const yn_amount = Number(json.amount) || 0;
      const yn_target = String(json.target || '').slice(0, 40);
      const yn_billType = String(json.bill_type || '').slice(0, 20);
      let yn_reply = String(json.reply || '').trim().slice(0, 100);

      // 兜底话术：避免模型漏填 reply 时前端出现空白确认卡
      if (!yn_reply) {
        if (json.intent === 'transfer') {
          yn_reply = yn_amount > 0
            ? '确认向' + (yn_target || '对方') + '转账 ' + yn_amount + ' 元吗？'
            : '请补充要向' + (yn_target || '对方') + '转账的金额。';
        } else if (json.intent === 'pay_bill') {
          yn_reply = yn_amount > 0
            ? '确认缴纳' + (yn_billType || '生活费用') + ' ' + yn_amount + ' 元吗？'
            : '请补充本次' + (yn_billType || '生活费用') + '的缴费金额。';
        } else if (json.intent === 'recharge') {
          yn_reply = yn_amount > 0 ? '确认为 ' + (yn_target || '本机号码') + ' 充值 ' + yn_amount + ' 元吗？' : '请补充充值金额。';
        } else if (json.intent === 'check_bill') {
          yn_reply = '为你查询最近账单，可在「账单」页查看明细。';
        } else if (json.intent === 'check_balance') {
          yn_reply = '为你查询账户余额，具体金额以支付宝页面为准。';
        } else {
          yn_reply = '我主要负责支付相关操作，可以帮你转账、缴费或查账单。';
        }
      }

      return {
        ok: true,
        intent: {
          intent: json.intent,
          amount: yn_amount,
          target: yn_target,
          bill_type: yn_billType,
          reply: yn_reply,
          need_confirm: json.intent === 'other' ? false : true,
          confidence: Number(json.confidence) || 0.8
        },
        raw: result.content
      };
    }
    errors = ['intent 字段缺失或不在枚举范围内'];
  }
  return { ok: false, intent: null, errors, raw: '' };
}

async function yn_recognizeSpeech(req, res) {
  try {
    if (!req.file) return res.json({ code: 4001, msg: '请上传或录制音频', data: null });

    console.log('【语音助手】文件：' + req.file.originalname + '，类型：' + req.file.mimetype + '，大小：' + req.file.size + ' 字节');

    const chain = [
      { name: yn_sfAsrModel, run: function () { return yn_tryTranscriptions(yn_sfBase, yn_sfKey, yn_sfAsrModel, req.file); } },
      { name: yn_qiniuOmniModel, run: function () { return yn_tryOmni(yn_qiniuBase, yn_qiniuKey, yn_qiniuOmniModel, req.file); } }
    ];

    let lastErr = '未知错误';
    let asr = null;
    for (const step of chain) {
      try {
        asr = await step.run();
        console.log('【语音助手】识别成功，模型：' + asr.provider + '，文字：' + asr.text);
        break;
      } catch (e) {
        lastErr = e.message;
        console.error('【语音助手】链路 ' + step.name + ' 不可用：' + lastErr);
      }
    }
    if (!asr) return res.json({ code: 5002, msg: '语音识别调用失败：' + lastErr, data: null });

    const parsed = await yn_parseIntent(asr.text);
    const originalName = Buffer.from(req.file.originalname || 'audio.wav', 'latin1').toString('utf8');

    try {
      await yn_pool.query(
        'INSERT INTO yn_speech_logs (yn_filename, yn_filesize, yn_text, yn_intent_json, yn_asr_provider) VALUES (?, ?, ?, ?, ?)',
        [originalName, req.file.size, asr.text, parsed.ok ? JSON.stringify(parsed.intent) : null, asr.provider]
      );
    } catch (e) {
      console.error('【语音助手】入库失败：', e.message);
    }

    res.json({
      code: 0,
      msg: '识别成功',
      data: {
        text: asr.text,
        asrProvider: asr.provider,
        intent: parsed.intent,
        intentOk: parsed.ok,
        errors: parsed.ok ? [] : parsed.errors
      }
    });
  } catch (err) {
    console.error('【语音助手】异常：', err.message);
    res.json({ code: 1, msg: '服务器异常：' + err.message, data: null });
  }
}

module.exports = { yn_upload, yn_recognizeSpeech };
