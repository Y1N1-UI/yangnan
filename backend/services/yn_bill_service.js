/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：智能账单分析（Harness Engineering 结构化输出服务）。
 *       流程：先约定 JSON 结构 → 编写 system prompt + few-shot → 调用模型
 *             → 抽取 JSON → 字段/类型校验 → 失败带错误信息重试 1 次 → 兜底返回原始文本。
 */
const { yn_chatCompletion, yn_extractJson } = require('./yn_llm');

// 1) 先确定数据契约：分类枚举、方向枚举、字段类型
const YN_BILL_CATEGORIES = ['餐饮', '交通', '购物', '居住', '娱乐', '医疗', '教育', '人情', '工资', '理财', '其他'];
const YN_BILL_DIRECTIONS = ['支出', '收入'];

const YN_BILL_SCHEMA_HINT = [
  '{',
  '  "records": [',
  '    {',
  '      "date": "YYYY-MM-DD，无法确定则使用 today",',
  '      "merchant": "商家或对方名称，字符串，未知填 未知",',
  '      "amount": "数字，单位元，必须大于 0",',
  '      "direction": "支出 或 收入",',
  '      "category": "餐饮/交通/购物/居住/娱乐/医疗/教育/人情/工资/理财/其他 之一",',
  '      "tags": ["标签1", "标签2"],',
  '      "confidence": "0~1 的数字，表示本条识别置信度",',
  '      "need_review": "布尔值，置信度低于 0.6 时为 true"',
  '    }',
  '  ],',
  '  "total_income": "数字，所有收入合计",',
  '  "total_expense": "数字，所有支出合计",',
  '  "summary": "一句话总结本期消费特点"',
  '}'
].join('\n');

const YN_BILL_SYSTEM_PROMPT = [
  '你是「支付宝 AI 管家」中的智能账单分析助手，负责把用户口语化的消费描述转成结构化 JSON。',
  '',
  '【任务】从用户文本中抽取每一笔交易，输出符合约定结构的 JSON。',
  '',
  '【输出结构】只输出 JSON，不要输出解释、不要使用 Markdown 代码块。',
  YN_BILL_SCHEMA_HINT,
  '',
  '【规则】',
  '1. amount 只保留数字，不带"元"字；必须大于 0。',
  '2. 文本中出现的相对日期（昨天、前天、今天、上周五）请换算成具体日期；今天的日期是 {TODAY}。',
  '3. category 只能取枚举值之一；餐饮=吃饭/咖啡/外卖，交通=打车/地铁/加油，居住=房租/水电，工资=收入。',
  '4. direction 为"收入"时，category 用"工资"或"理财"；其余默认"支出"。',
  '5. 信息缺失（如日期、商家）不要编造，date 缺失用今天，merchant 缺失用"未知"，并降低 confidence。',
  '6. 一笔文本里有多笔交易时，全部列出。',
  '',
  '【少样本示例】',
  '输入：昨天在星巴克买拿铁花了 32 元，晚上打车 28.6 元，今天发工资 8500。',
  '输出：{"records":[{"date":"{YESTERDAY}","merchant":"星巴克","amount":32,"direction":"支出","category":"餐饮","tags":["咖啡","线下"],"confidence":0.95,"need_review":false},{"date":"{YESTERDAY}","merchant":"网约车","amount":28.6,"direction":"支出","category":"交通","tags":["打车"],"confidence":0.9,"need_review":false},{"date":"{TODAY}","merchant":"公司","amount":8500,"direction":"收入","category":"工资","tags":["工资"],"confidence":0.95,"need_review":false}],"total_income":8500,"total_expense":60.6,"summary":"以日常餐饮与通勤支出为主，本期收入为工资。"}'
].join('\n');

function yn_today() {
  const d = new Date();
  const pad = function (n) { return n < 10 ? '0' + n : String(n); };
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function yn_yesterday() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const pad = function (n) { return n < 10 ? '0' + n : String(n); };
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

// 把日期占位符替换为真实日期，便于模型换算相对日期
function yn_buildSystemPrompt() {
  return YN_BILL_SYSTEM_PROMPT
    .replace(/\{TODAY\}/g, yn_today())
    .replace(/\{YESTERDAY\}/g, yn_yesterday());
}

// 2) 严格校验：结构、字段、类型、枚举、数值范围
function yn_validateBill(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: ['返回值不是 JSON 对象'] };
  }
  if (!Array.isArray(data.records)) {
    return { ok: false, errors: ['records 必须是数组'] };
  }
  if (!data.records.length) {
    errors.push('records 不能为空');
  }
  if (data.records.length > 20) errors.push('records 单次不超过 20 条');

  const yn_records = [];
  data.records.forEach(function (r, i) {
    const tag = '第 ' + (i + 1) + ' 条';
    if (!r || typeof r !== 'object') {
      errors.push(tag + '：不是对象');
      return;
    }
    const amount = Number(r.amount);
    if (!isFinite(amount) || amount <= 0) errors.push(tag + '：amount 必须是大于 0 的数字');
    if (!YN_BILL_DIRECTIONS.includes(r.direction)) errors.push(tag + '：direction 只能是 支出/收入');
    if (!YN_BILL_CATEGORIES.includes(r.category)) errors.push(tag + '：category 不在枚举范围内');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.date || ''))) errors.push(tag + '：date 必须形如 YYYY-MM-DD');

    const confidence = Number(r.confidence);
    if (!isFinite(confidence) || confidence < 0 || confidence > 1) errors.push(tag + '：confidence 必须在 0~1');

    yn_records.push({
      date: String(r.date || yn_today()),
      merchant: String(r.merchant || '未知').slice(0, 60),
      amount: Number(amount.toFixed(2)),
      direction: r.direction,
      category: r.category,
      tags: Array.isArray(r.tags) ? r.tags.map(function (t) { return String(t).slice(0, 20); }).slice(0, 6) : [],
      confidence: Number((isFinite(confidence) ? confidence : 0.5).toFixed(2)),
      need_review: Boolean(r.need_review) || !isFinite(confidence) || confidence < 0.6
    });
  });

  let totalIncome = Number(data.total_income);
  let totalExpense = Number(data.total_expense);
  const yn_calcIncome = yn_records.filter(function (r) { return r.direction === '收入'; }).reduce(function (s, r) { return s + r.amount; }, 0);
  const yn_calcExpense = yn_records.filter(function (r) { return r.direction === '支出'; }).reduce(function (s, r) { return s + r.amount; }, 0);

  // 合计字段允许模型给出，但若与逐条相加不符则以计算值为准（防止模型算错）
  if (!isFinite(totalIncome) || Math.abs(totalIncome - yn_calcIncome) > 0.01) totalIncome = yn_calcIncome;
  if (!isFinite(totalExpense) || Math.abs(totalExpense - yn_calcExpense) > 0.01) totalExpense = yn_calcExpense;

  return {
    ok: errors.length === 0,
    errors,
    data: {
      records: yn_records,
      total_income: Number(totalIncome.toFixed(2)),
      total_expense: Number(totalExpense.toFixed(2)),
      summary: String(data.summary || '').slice(0, 120)
    }
  };
}

/**
 * 主流程：最多尝试 2 次（首次 + 带错误反馈重试）
 * @returns {Promise<{ok:boolean, data?:object, errors?:array, raw:string, attempts:number}>}
 */
async function yn_parseBillText(text, provider) {
  const yn_text = String(text || '').trim();
  const yn_userContent = '请把下面的账单描述转换为结构化 JSON：\n"""\n' + yn_text + '\n"""';
  let yn_raw = '';
  let yn_lastErrors = [];

  for (let attempt = 1; attempt <= 2; attempt++) {
    const yn_messages = [
      { role: 'system', content: yn_buildSystemPrompt() },
      { role: 'user', content: yn_userContent }
    ];
    if (attempt === 2) {
      yn_messages.push({
        role: 'user',
        content: '上一次输出未通过校验，问题如下：' + yn_lastErrors.join('；') + '。请严格按约定结构重新输出 JSON，不要任何解释文字。'
      });
    }

    const yn_result = await yn_chatCompletion({
      provider,
      messages: yn_messages,
      temperature: attempt === 1 ? 0.4 : 0.1, // 重试时降低随机性
      maxTokens: 900,
      timeout: 60000
    });
    yn_raw = yn_result.content;

    const yn_json = yn_extractJson(yn_raw);
    if (!yn_json) {
      yn_lastErrors = ['输出不是合法 JSON（可能包含解释文字或代码块标记）'];
      console.error('【账单分析】第 ' + attempt + ' 次解析失败：非法 JSON');
      continue;
    }
    const yn_check = yn_validateBill(yn_json);
    if (yn_check.ok) {
      return { ok: true, data: yn_check.data, raw: yn_raw, attempts: attempt };
    }
    yn_lastErrors = yn_check.errors;
    console.error('【账单分析】第 ' + attempt + ' 次校验失败：', yn_lastErrors.join(' | '));
  }

  // 3) 兜底：返回原始输出与错误，前端展示原文供人工复核
  return { ok: false, errors: yn_lastErrors, raw: yn_raw, attempts: 2 };
}

module.exports = {
  YN_BILL_CATEGORIES,
  YN_BILL_DIRECTIONS,
  yn_parseBillText,
  yn_validateBill,
  yn_buildSystemPrompt
};
