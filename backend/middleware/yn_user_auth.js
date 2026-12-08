/*
 * 姓名：杨楠 | 学号：24001010531 | 时间：2026-12-08 | 大模型：GLM-5.3-Flash
 * 说明：前台用户鉴权中间件。
 *       校验 Authorization: Bearer <token>，到 yn_user_tokens 表核对；
 *       未登录 / 过期 / 无效返回统一 JSON（code=401）。
 */
const yn_pool = require('../config/yn_db');

async function yn_user_auth(req, res, next) {
  try {
    const header = String(req.headers.authorization || '');
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

    if (!token) {
      return res.json({ code: 401, msg: '未登录，请先登录', data: null });
    }

    const [rows] = await yn_pool.query(
      'SELECT t.yn_id, t.yn_expire_at, u.yn_phone FROM yn_user_tokens t JOIN yn_users u ON u.yn_id = t.yn_user_id WHERE t.yn_token = ? LIMIT 1',
      [token]
    );

    if (!rows.length) {
      return res.json({ code: 401, msg: '令牌无效，请重新登录', data: null });
    }
    if (new Date(rows[0].yn_expire_at).getTime() < Date.now()) {
      await yn_pool.query('DELETE FROM yn_user_tokens WHERE yn_expire_at < NOW()');
      return res.json({ code: 401, msg: '登录已过期，请重新登录', data: null });
    }

    req.yn_user = { id: rows[0].yn_id, phone: rows[0].yn_phone, token: token };
    next();
  } catch (err) {
    console.error('【用户鉴权】校验异常：', err.message);
    res.json({ code: 1, msg: '鉴权异常：' + err.message, data: null });
  }
}

module.exports = { yn_user_auth };
