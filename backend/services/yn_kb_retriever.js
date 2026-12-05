/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：知识库检索服务（RAG 的 R）。
 *       中文按 2 字滑窗切词 + 英文整词，命中次数计分；文件名命中额外加权；
 *       返回得分最高的 Top-K 分块，供拼装提示词与标注引用来源。
 */

function yn_tokenize(question) {
  const terms = new Set();
  // 英文/数字整词
  (question.match(/[A-Za-z0-9_]+/g) || []).forEach(function (w) {
    if (w.length >= 2) terms.add(w.toLowerCase());
  });
  // 中文 2 字滑窗（"花呗还款" -> 花呗/呗还/还款）
  const cnRuns = question.match(/[\u4e00-\u9fa5]+/g) || [];
  cnRuns.forEach(function (run) {
    if (run.length === 1) {
      terms.add(run);
    } else {
      for (let i = 0; i < run.length - 1; i++) terms.add(run.slice(i, i + 2));
    }
  });
  return Array.from(terms);
}

function yn_countHit(content, term, cap) {
  let idx = 0;
  let count = 0;
  const lower = content.toLowerCase();
  while ((idx = lower.indexOf(term, idx)) !== -1 && count < cap) {
    count++;
    idx += term.length;
  }
  return count;
}

async function yn_searchChunks(pool, question, topN) {
  topN = topN || 4;
  const terms = yn_tokenize(question);
  console.log('【RAG 检索】问题：' + question);
  console.log('【RAG 检索】分词：' + terms.join(' / '));

  const [rows] = await pool.query(
    'SELECT c.yn_id, c.yn_file_id, c.yn_seq, c.yn_content, f.yn_filename ' +
      'FROM yn_kb_chunks c JOIN yn_kb_files f ON f.yn_id = c.yn_file_id ' +
      "WHERE f.yn_status = '已完成'"
  );

  const scored = rows.map(function (row) {
    let score = 0;
    terms.forEach(function (t) {
      score += yn_countHit(row.yn_content, t, 5);
      if (row.yn_filename.toLowerCase().indexOf(t) !== -1) score += 3; // 标题命中加权
    });
    return {
      yn_id: row.yn_id,
      yn_file: row.yn_filename,
      yn_seq: row.yn_seq,
      yn_content: row.yn_content,
      yn_score: score
    };
  });

  const hits = scored
    .filter(function (s) { return s.yn_score > 0; })
    .sort(function (a, b) { return b.yn_score - a.yn_score; })
    .slice(0, topN);

  console.log('【RAG 检索】候选分块 ' + rows.length + ' 个，命中 ' + hits.length + ' 个，得分：' + hits.map(function (h) { return h.yn_score; }).join(','));
  return hits;
}

module.exports = { yn_tokenize, yn_searchChunks };
