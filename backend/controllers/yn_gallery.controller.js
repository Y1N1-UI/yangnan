/*
 * 姓名：杨楠 | 学号：24001010531 | 时间：2026-12-08 | 大模型：GLM-5.3-Flash
 * 说明：生活服务图文控制器。
 *       GET /api/yn_gallery      图文列表（支持 keyword 关键词搜索：标题/描述）
 *       GET /api/yn_gallery/:id  图文详情
 */
const yn_pool = require('../config/yn_db');

const yn_getGalleryList = async (req, res) => {
  try {
    const keyword = String(req.query.keyword || '').trim();
    let sql = 'SELECT yn_id, yn_title, yn_desc, yn_image, yn_created_at FROM yn_gallery';
    const params = [];
    if (keyword) {
      sql += ' WHERE yn_title LIKE ? OR yn_desc LIKE ?';
      params.push('%' + keyword + '%', '%' + keyword + '%');
    }
    sql += ' ORDER BY yn_id ASC';
    const [rows] = await yn_pool.query(sql, params);
    console.log('查询图文列表成功，关键词 "' + keyword + '"，共', rows.length, '条');
    res.json({ code: 0, msg: '查询成功', data: rows });
  } catch (err) {
    console.error('查询图文列表失败：', err.message);
    res.json({ code: 1, msg: '查询失败：' + err.message, data: [] });
  }
};

// 图文详情
const yn_getGalleryDetail = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.json({ code: 4001, msg: '无效的图文 ID', data: null });
    const [rows] = await yn_pool.query(
      'SELECT yn_id, yn_title, yn_desc, yn_image, yn_created_at FROM yn_gallery WHERE yn_id = ? LIMIT 1',
      [id]
    );
    if (!rows.length) return res.json({ code: 4004, msg: '图文不存在', data: null });
    console.log('查询图文详情成功：id=' + id);
    res.json({ code: 0, msg: '查询成功', data: rows[0] });
  } catch (err) {
    console.error('查询图文详情失败：', err.message);
    res.json({ code: 1, msg: '查询失败：' + err.message, data: null });
  }
};

module.exports = { yn_getGalleryList, yn_getGalleryDetail };
