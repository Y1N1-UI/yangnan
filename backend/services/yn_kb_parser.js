/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：知识库文件解析服务，支持 txt/md、pdf、doc/docx、ppt/pptx，输出纯文本
 */
const mammoth = require('mammoth');
const WordExtractor = require('word-extractor');
const JSZip = require('jszip');

// 从 pptx（zip 包）的幻灯片 XML 中提取 <a:t> 文本
async function yn_parsePptx(yn_buffer) {
  const yn_zip = await JSZip.loadAsync(yn_buffer);
  const yn_slideNames = Object.keys(yn_zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/)[1], 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/)[1], 10);
      return na - nb;
    });
  if (!yn_slideNames.length) {
    throw new Error('pptx 中未找到幻灯片内容');
  }
  let yn_text = '';
  for (let i = 0; i < yn_slideNames.length; i++) {
    const yn_xml = await yn_zip.files[yn_slideNames[i]].async('string');
    const yn_matches = yn_xml.match(/<a:t>([\s\S]*?)<\/a:t>/g) || [];
    const yn_lines = yn_matches
      .map((m) => m.replace(/<\/?a:t>/g, '').trim())
      .filter(Boolean);
    yn_text += '【幻灯片 ' + (i + 1) + '】\n' + yn_lines.join('\n') + '\n';
  }
  return yn_text.trim();
}

// 从旧版 .ppt 二进制中尽力提取可读文本（UTF-16LE 与 ASCII 字符串）
function yn_parsePpt(yn_buffer) {
  function yn_extractRuns(yn_str) {
    // 提取长度达标且含中文/字母的可读片段
    return yn_str.match(/[\u4e00-\u9fa5A-Za-z0-9，。！？；：""''、,.!?:;'"\- ]{4,}/g) || [];
  }
  const yn_utf16Runs = yn_extractRuns(yn_buffer.toString('utf16le'));
  const yn_asciiRuns = yn_extractRuns(yn_buffer.toString('latin1'));
  const yn_seen = new Set();
  const yn_lines = [];
  yn_utf16Runs.concat(yn_asciiRuns).forEach((r) => {
    const t = r.trim();
    if (t.length >= 4 && !yn_seen.has(t)) {
      yn_seen.add(t);
      yn_lines.push(t);
    }
  });
  if (!yn_lines.length) {
    throw new Error('未能从 ppt 中提取到文本内容');
  }
  return yn_lines.join('\n');
}

// 按扩展名解析文件，返回纯文本
async function yn_parseFile(yn_filePath, yn_ext) {
  const yn_e = yn_ext.toLowerCase();
  if (yn_e === '.txt' || yn_e === '.md') {
    return require('fs').readFileSync(yn_filePath, 'utf8');
  }
  if (yn_e === '.pdf') {
    // pdf-parse v2 使用 PDFParse 类 API
    const yn_fs = require('fs');
    const { PDFParse } = require('pdf-parse');
    const yn_parser = new PDFParse({ data: yn_fs.readFileSync(yn_filePath) });
    try {
      const yn_pdf = await yn_parser.getText();
      const yn_text = yn_pdf && yn_pdf.text ? yn_pdf.text : '';
      if (!yn_text.trim()) {
        throw new Error('PDF 为扫描件或无文本层，无法解析');
      }
      return yn_text;
    } finally {
      await yn_parser.destroy();
    }
  }
  if (yn_e === '.docx') {
    const yn_result = await mammoth.extractRawText({ path: yn_filePath });
    return yn_result.value;
  }
  if (yn_e === '.doc') {
    const yn_extractor = new WordExtractor();
    const yn_doc = await yn_extractor.extract(yn_filePath);
    return yn_doc.getBody();
  }
  if (yn_e === '.pptx') {
    const yn_buffer = require('fs').readFileSync(yn_filePath);
    return yn_parsePptx(yn_buffer);
  }
  if (yn_e === '.ppt') {
    const yn_buffer = require('fs').readFileSync(yn_filePath);
    return yn_parsePpt(yn_buffer);
  }
  throw new Error('暂不支持的文件类型：' + yn_e);
}

// 将长文本切分为约 400 字的内容分块（按段落聚合）
function yn_splitChunks(yn_text, yn_maxLen) {
  yn_maxLen = yn_maxLen || 400;
  const yn_paras = yn_text
    .replace(/\r\n/g, '\n')
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const yn_chunks = [];
  let yn_cur = '';
  yn_paras.forEach((p) => {
    // 单段超长时按句号硬切
    while (p.length > yn_maxLen) {
      let cut = p.lastIndexOf('。', yn_maxLen);
      if (cut < yn_maxLen * 0.4) cut = yn_maxLen;
      const part = p.slice(0, cut + 1);
      if (yn_cur) { yn_chunks.push(yn_cur); yn_cur = ''; }
      yn_chunks.push(part.trim());
      p = p.slice(cut + 1).trim();
    }
    if (!p) return;
    if ((yn_cur + '\n' + p).length > yn_maxLen) {
      if (yn_cur) yn_chunks.push(yn_cur);
      yn_cur = p;
    } else {
      yn_cur = yn_cur ? yn_cur + '\n' + p : p;
    }
  });
  if (yn_cur) yn_chunks.push(yn_cur);
  return yn_chunks;
}

module.exports = { yn_parseFile, yn_splitChunks };
