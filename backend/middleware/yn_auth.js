/*
 * 姓名：杨楠 | 学号：24001010531 | 时间：2026-12-08 | 大模型：GLM-5.3-Flash
 * 说明：后台管理鉴权中间件。
 *       校验请求头 Authorization: Bearer <token>，
 *       到 yn_admin_tokens 表核对令牌是否有效且未过期；
 *       未登录或过期一律拦截，返回统一 JSON（code=401）。
 */
const yn_pool = require('../config/yn_db');

async function yn_auth(req, res, next) {
  try {
    const header = String(req.headers.authorization || '');
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

    if (!token) {
      return res.json({ code: 401, msg: '未登录，请先登录后台管理系统', data: null });
    }

    const [rows] = await yn_pool.query(
      'SELECT t.yn_id, t.yn_expire_at, u.yn_username FROM yn_admin_tokens t JOIN yn_admin_users u ON u.yn_id = t.yn_user_id WHERE t.yn_token = ? LIMIT 1',
      [token]
    );

    if (!rows.length) {
      return res.json({ code: 401, msg: '令牌无效，请重新登录', data: null });
    }
    if (new Date(rows[0].yn_expire_at).getTime() < Date.now()) {
      // 顺手清理过期令牌
      await yn_pool.query('DELETE FROM yn_admin_tokens WHERE yn_expire_at < NOW()');
      return res.json({ code: 401, msg: '登录已过期，请重新登录', data: null });
    }

    // 把当前管理员信息挂到请求上，后续控制器可直接使用
    req.yn_admin = { id: rows[0].yn_id, username: rows[0].yn_username, token: token };
    next();
  } catch (err) {
    console.error('【鉴权】校验异常：', err.message);
    res.json({ code: 1, msg: '鉴权异常：' + err.message, data: null });
  }
}

module.exports = { yn_auth };
