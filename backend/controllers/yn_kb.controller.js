/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：支付宝帮助中心知识库控制器。
 *       上传解析（txt/md/pdf/doc/docx/ppt/pptx）→ 分块入库 → 文件管理 → RAG 问答（带引用来源）。
 */
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const yn_pool = require('../config/yn_db');
const { yn_parseFile, yn_splitChunks } = require('../services/yn_kb_parser');
const { yn_searchChunks } = require('../services/yn_kb_retriever');
const { yn_chatCompletion } = require('../services/yn_llm');

const yn_uploadDir = path.join(__dirname, '..', 'uploads', 'yn_kb');
fs.mkdirSync(yn_uploadDir, { recursive: true });

const yn_allowed = ['.txt', '.md', '.pdf', '.doc', '.docx', '.ppt', '.pptx'];

const yn_storage = multer.diskStorage({
  destination: function (req, file, cb) { cb(null, yn_uploadDir); },
  filename: function (req, file, cb) {
    const fixed = yn_fixName(file);
    const ext = path.extname(fixed);
    const base = path.basename(fixed, ext).replace(/[\\/:*?"<>|]/g, '');
    cb(null, base + '_' + Date.now() + ext);
  }
});

const yn_upload = multer({
  storage: yn_storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: function (req, file, cb) {
    if (yn_allowed.includes(path.extname(file.originalname).toLowerCase())) {
      cb(null, true);
    } else {
      cb(new Error('仅支持 txt / md / pdf / doc / docx / ppt / pptx 格式'));
    }
  }
});

// 文件名修复：multer 以 latin1 解析中文名，需要转回 utf8
function yn_fixName(file) {
  const raw = String((file && file.originalname) || 'knowledge.txt');
  const ext = path.extname(raw);
  const base = path.basename(raw, ext);
  const fixed = Buffer.from(base, 'latin1').toString('utf8');
  // 若转换结果出现乱码替换符，说明本身就是正确的 UTF-8，保留原值
  return (fixed.includes('\uFFFD') ? base : fixed) + ext;
}

async function yn_uploadKbFiles(req, res) {
  if (!req.files || !req.files.length) {
    return res.json({ code: 1, msg: '请选择要上传的文件', data: null });
  }
  const results = [];

  for (const file of req.files) {
    const ext = path.extname(file.originalname).toLowerCase();
    const originalName = yn_fixName(file);
    try {
      console.log('【知识库】开始解析：' + originalName);
      const text = await yn_parseFile(file.path, ext);
      const chunks = yn_splitChunks(text);
      if (!chunks.length) throw new Error('未解析到有效文本内容');

      const [r] = await yn_pool.query(
        "INSERT INTO yn_kb_files (yn_filename, yn_filetype, yn_filesize, yn_chunk_count, yn_status, yn_source) VALUES (?, ?, ?, ?, '已完成', '上传')",
        [originalName, ext.slice(1), file.size, chunks.length]
      );
      const fileId = r.insertId;
      for (let i = 0; i < chunks.length; i++) {
        await yn_pool.query('INSERT INTO yn_kb_chunks (yn_file_id, yn_seq, yn_content) VALUES (?, ?, ?)', [fileId, i + 1, chunks[i]]);
      }
      console.log('【知识库】解析完成：' + originalName + '，共 ' + chunks.length + ' 个分块');
      results.push({ filename: originalName, chunks: chunks.length, ok: true });
    } catch (err) {
      console.error('【知识库】解析失败：' + originalName + '，' + err.message);
      await yn_pool.query(
        "INSERT INTO yn_kb_files (yn_filename, yn_filetype, yn_filesize, yn_chunk_count, yn_status, yn_source) VALUES (?, ?, ?, 0, ?, '上传')",
        [originalName, ext.slice(1), file.size, '失败：' + err.message.slice(0, 85)]
      );
      try { fs.unlinkSync(file.path); } catch (e) { /* ignore */ }
      results.push({ filename: originalName, ok: false, error: err.message });
    }
  }
  res.json({ code: 0, msg: '上传处理完成', data: results });
}

async function yn_getKbFiles(req, res) {
  try {
    const [rows] = await yn_pool.query(
      'SELECT yn_id, yn_filename, yn_filetype, yn_filesize, yn_chunk_count, yn_status, yn_source, yn_created_at FROM yn_kb_files ORDER BY yn_id DESC'
    );
    res.json({ code: 0, msg: '查询成功', data: rows });
  } catch (err) {
    console.error('【知识库】查询文件列表失败：', err.message);
    res.json({ code: 1, msg: '查询失败：' + err.message, data: [] });
  }
}

async function yn_deleteKbFile(req, res) {
  try {
    const [rows] = await yn_pool.query('SELECT * FROM yn_kb_files WHERE yn_id = ?', [req.params.id]);
    if (!rows.length) return res.json({ code: 1, msg: '文件不存在', data: null });

    await yn_pool.query('DELETE FROM yn_kb_files WHERE yn_id = ?', [req.params.id]);

    // 清理磁盘文件（上传文件名带时间戳）
    const prefix = rows[0].yn_filename.replace(/(\.[^.]+)$/, '_');
    const ext = rows[0].yn_filename.slice(rows[0].yn_filename.lastIndexOf('.'));
    try {
      const candidates = fs.readdirSync(yn_uploadDir).filter(function (n) {
        return n.startsWith(prefix) && n.endsWith(ext);
      });
      candidates.forEach(function (n) { fs.unlinkSync(path.join(yn_uploadDir, n)); });
    } catch (e) { /* 磁盘清理失败不影响删除 */ }

    console.log('【知识库】删除文件：' + rows[0].yn_filename);
    res.json({ code: 0, msg: '删除成功', data: null });
  } catch (err) {
    console.error('【知识库】删除失败：', err.message);
    res.json({ code: 1, msg: '删除失败：' + err.message, data: null });
  }
}

// RAG 问答：检索 Top-K 分块 → 拼装提示词 → 调模型 → 返回答案与引用
async function yn_kbAsk(req, res) {
  try {
    const question = String((req.body && req.body.question) || '').trim();
    const provider = (req.body && req.body.provider) === 'qiniu' ? 'qiniu' : 'siliconflow';
    if (!question) return res.json({ code: 4001, msg: '问题不能为空', data: null });
    if (question.length > 500) return res.json({ code: 4001, msg: '问题过长（上限 500 字）', data: null });

    const hits = await yn_searchChunks(yn_pool, question, 4);

    const contextText = hits.length
      ? hits.map(function (h, i) {
          return '【资料' + (i + 1) + '｜来源：' + h.yn_file + ' 第' + h.yn_seq + '段】\n' + h.yn_content;
        }).join('\n\n')
      : '（知识库中未检索到相关内容）';

    const systemPrompt = [
      '你是「支付宝帮助中心」的智能问答助手（课程演示，非支付宝官方）。',
      '请优先依据下面提供的知识库资料回答用户问题，并在回答末尾用“依据：资料1、资料2”的形式标注使用的资料编号。',
      '如果资料不足以回答，请明确说明“知识库中暂无相关内容”，可以补充一般性建议，但不能编造支付宝的具体规则与数字。',
      '涉及资金安全时提醒用户以支付宝 App 页面为准，或联系官方客服 95188。',
      '回答使用简体中文，分点作答，不超过 300 字。',
      '',
      '—— 知识库资料 ——',
      contextText
    ].join('\n');

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: question }
    ];

    const result = await yn_chatCompletion({
      provider,
      messages,
      temperature: 0.3,
      maxTokens: 900
    });

    res.json({
      code: 0,
      msg: '回答成功',
      data: {
        answer: result.content.trim(),
        sources: hits.map(function (h) {
          return { file: h.yn_file, seq: h.yn_seq, score: h.yn_score };
        }),
        model: result.model,
        usage: result.usage
      }
    });
  } catch (err) {
    console.error('【知识库问答】异常：', err.message);
    const tip = err.status === 429 ? '请求过于频繁，请稍后再试' : 'AI 接口调用失败：' + err.message;
    res.json({ code: Number(err.code || 1), msg: tip, data: null });
  }
}

module.exports = { yn_upload, yn_uploadKbFiles, yn_getKbFiles, yn_deleteKbFile, yn_kbAsk };
