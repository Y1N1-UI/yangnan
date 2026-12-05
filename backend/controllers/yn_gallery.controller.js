/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：生活服务图文控制器，查询 yn_gallery 表返回图文数据
 */
const yn_pool = require('../config/yn_db');

const yn_getGalleryList = async (req, res) => {
  try {
    const [rows] = await yn_pool.query(
      'SELECT yn_id, yn_title, yn_desc, yn_image, yn_created_at FROM yn_gallery ORDER BY yn_id ASC'
    );
    console.log('查询图文列表成功，共', rows.length, '条');
    res.json({ code: 0, msg: '查询成功', data: rows });
  } catch (err) {
    console.error('查询图文列表失败：', err.message);
    res.json({ code: 1, msg: '查询失败：' + err.message, data: [] });
  }
};

module.exports = { yn_getGalleryList };
