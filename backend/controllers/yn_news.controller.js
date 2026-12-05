/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：支付宝资讯控制器，查询 yn_news 表返回新闻列表
 */
const yn_pool = require('../config/yn_db');

const yn_getNewsList = async (req, res) => {
  try {
    const [rows] = await yn_pool.query(
      'SELECT yn_id, yn_title, yn_summary, yn_source, yn_publish_date, yn_category FROM yn_news ORDER BY yn_publish_date DESC, yn_id DESC'
    );
    console.log('查询新闻列表成功，共', rows.length, '条');
    res.json({ code: 0, msg: '查询成功', data: rows });
  } catch (err) {
    console.error('查询新闻列表失败：', err.message);
    res.json({ code: 1, msg: '查询失败：' + err.message, data: [] });
  }
};

module.exports = { yn_getNewsList };
