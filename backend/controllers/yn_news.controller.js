/*
 * 姓名：杨楠 | 学号：24001010531 | 时间：2026-12-08 | 大模型：GLM-5.3-Flash
 * 说明：支付宝资讯控制器。
 *       GET /api/yn_news      资讯列表（支持 keyword 关键词搜索：标题/摘要/来源）
 *       GET /api/yn_news/:id  资讯详情
 */
const yn_pool = require('../config/yn_db');

const yn_getNewsList = async (req, res) => {
  try {
    const keyword = String(req.query.keyword || '').trim();
    let sql = 'SELECT yn_id, yn_title, yn_summary, yn_source, yn_publish_date, yn_category FROM yn_news';
    const params = [];
    if (keyword) {
      sql += ' WHERE yn_title LIKE ? OR yn_summary LIKE ? OR yn_source LIKE ?';
      params.push('%' + keyword + '%', '%' + keyword + '%', '%' + keyword + '%');
    }
    sql += ' ORDER BY yn_publish_date DESC, yn_id DESC';
    const [rows] = await yn_pool.query(sql, params);
    console.log('查询新闻列表成功，关键词 "' + keyword + '"，共', rows.length, '条');
    res.json({ code: 0, msg: '查询成功', data: rows });
  } catch (err) {
    console.error('查询新闻列表失败：', err.message);
    res.json({ code: 1, msg: '查询失败：' + err.message, data: [] });
  }
};

// 资讯详情（列表页点击进入详情页时调用）
const yn_getNewsDetail = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.json({ code: 4001, msg: '无效的资讯 ID', data: null });
    const [rows] = await yn_pool.query(
      'SELECT yn_id, yn_title, yn_summary, yn_source, yn_publish_date, yn_category FROM yn_news WHERE yn_id = ? LIMIT 1',
      [id]
    );
    if (!rows.length) return res.json({ code: 4004, msg: '资讯不存在', data: null });
    console.log('查询新闻详情成功：id=' + id);
    res.json({ code: 0, msg: '查询成功', data: rows[0] });
  } catch (err) {
    console.error('查询新闻详情失败：', err.message);
    res.json({ code: 1, msg: '查询失败：' + err.message, data: null });
  }
};

module.exports = { yn_getNewsList, yn_getNewsDetail };
