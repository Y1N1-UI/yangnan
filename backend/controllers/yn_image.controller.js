/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：票据/账单截图识别控制器。
 *       上传支付宝账单截图或收银小票 → 视觉模型输出结构化 JSON → 校验 → 入库。
 *       这是「自选题目 + 结构化输出」的结合：先给字段约定，再让模型填。
 */
const multer = require('multer');
const yn_pool = require('../config/yn_db');
const { yn_visionCompletion, yn_extractJson } = require('../services/yn_llm');
const { YN_BILL_CATEGORIES } = require('../services/yn_bill_service');

const yn_imageMimes = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp'];

const yn_upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: function (req, file, cb) {
    if (yn_imageMimes.includes(file.mimetype)) cb(null, true);
    else cb(new Error('仅支持 png / jpg / gif / webp / bmp 图片'));
  }
});

const YN_TICKET_PROMPT = [
  '你是支付宝的票据识别助手，请识别图片中的消费凭证（收银小票、账单截图、发票、转账截图）。',
  '',
  '【输出格式】只输出一个 JSON 对象，不要解释文字，不要 Markdown 代码块：',
  '{',
  '  "type": "收银小票 / 账单截图 / 转账截图 / 发票 / 其他",',
  '  "merchant": "商家或收款方名称，无法识别填 未知",',
  '  "amount": "数字，总金额，无法识别填 0",',
  '  "date": "YYYY-MM-DD，无法识别填空字符串",',
  '  "category": "餐饮/交通/购物/居住/娱乐/医疗/教育/人情/工资/理财/其他 之一",',
  '  "items": [ { "name": "商品名", "price": 数字 } ],',
  '  "confidence": "0~1 的数字",',
  '  "need_review": "布尔值，图片模糊或金额不确定时为 true",',
  '  "description": "一句话概括这张图的内容"',
  '}',
  '',
  '【规则】',
  '1. 不要编造图片中不存在的商家、金额或日期。',
  '2. amount 与 items 的合计对不上时，以图片上打印的合计金额为准，并把 need_review 设为 true。',
  '3. category 只能从给定枚举中选择。'
].join('\n');

function yn_validateTicket(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: ['不是 JSON 对象'] };
  }
  const errors = [];
  const amount = Number(data.amount);
  if (!isFinite(amount) || amount < 0) errors.push('amount 必须是不小于 0 的数字');
  if (!YN_BILL_CATEGORIES.includes(data.category)) data.category = '其他';
  const confidence = Number(data.confidence);
  return {
    ok: errors.length === 0,
    errors,
    data: {
      type: String(data.type || '其他').slice(0, 20),
      merchant: String(data.merchant || '未知').slice(0, 60),
      amount: isFinite(amount) ? Number(amount.toFixed(2)) : 0,
      date: String(data.date || '').slice(0, 10),
      category: data.category,
      items: Array.isArray(data.items)
        ? data.items.slice(0, 20).map(function (it) {
            return { name: String((it && it.name) || '').slice(0, 40), price: Number((it && it.price) || 0) };
          })
        : [],
      confidence: isFinite(confidence) ? Number(confidence.toFixed(2)) : 0.5,
      need_review: Boolean(data.need_review) || !isFinite(confidence) || confidence < 0.6,
      description: String(data.description || '').slice(0, 150)
    }
  };
}

async function yn_recognizeImage(req, res) {
  try {
    if (!req.file) return res.json({ code: 4001, msg: '请选择要识别的票据图片', data: null });

    const dataUrl = 'data:' + req.file.mimetype + ';base64,' + req.file.buffer.toString('base64');
    const originalName = Buffer.from(req.file.originalname || 'ticket.png', 'latin1').toString('utf8');
    console.log('【票据识别】文件：' + originalName + '，大小：' + req.file.size + ' 字节');

    const messages = [
      { role: 'system', content: YN_TICKET_PROMPT },
      {
        role: 'user',
        content: [
          { type: 'text', text: '请识别这张票据并输出约定的 JSON。' },
          { type: 'image_url', image_url: { url: dataUrl } }
        ]
      }
    ];

    const result = await yn_visionCompletion({ messages, maxTokens: 800 });
    let parsed = yn_extractJson(result.content);
    let check = yn_validateTicket(parsed);

    // 首次输出非法时，带提示重试一次
    if (!check.ok) {
      console.error('【票据识别】首次校验失败：' + check.errors.join(' | ') + '，开始重试');
      const retryMessages = messages.concat([
        { role: 'assistant', content: result.content },
        { role: 'user', content: '上面的输出不是合法 JSON 或金额字段有误。请只输出约定的 JSON 对象，不要任何多余文字。' }
      ]);
      const retry = await yn_visionCompletion({ messages: retryMessages, maxTokens: 800 });
      parsed = yn_extractJson(retry.content);
      check = yn_validateTicket(parsed);
    }

    if (!check.ok) {
      return res.json({
        code: 5002,
        msg: '票据识别结果未通过校验，请换一张更清晰的图片',
        data: { errors: check.errors, raw: parsed ? JSON.stringify(parsed) : result.content }
      });
    }

    const extract = check.data;
    try {
      await yn_pool.query(
        'INSERT INTO yn_image_logs (yn_filename, yn_mimetype, yn_filesize, yn_description, yn_extract) VALUES (?, ?, ?, ?, ?)',
        [originalName, req.file.mimetype, req.file.size, extract.description || result.content.slice(0, 200), JSON.stringify(extract)]
      );
    } catch (e) {
      console.error('【票据识别】入库失败：', e.message);
    }

    res.json({
      code: 0,
      msg: '识别成功',
      data: { extract: extract, description: extract.description, model: result.model }
    });
  } catch (err) {
    console.error('【票据识别】异常：', err.message);
    const tip = err.status === 429 ? '请求过于频繁，请稍后再试' : '票据识别失败：' + err.message;
    res.json({ code: Number(err.code || 1), msg: tip, data: null });
  }
}

module.exports = { yn_upload, yn_recognizeImage };
