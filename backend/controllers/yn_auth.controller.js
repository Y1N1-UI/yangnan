/*
 * 姓名：杨楠 | 学号：24001010531 | 时间：2026-12-08 | 大模型：GLM-5.3-Flash
 * 说明：后台管理员登录控制器。
 *       POST /api/yn_admin/login  账号密码登录（密码采用 sha256(盐 + 明文) 加密存储）
 *       POST /api/yn_admin/logout 退出登录（注销当前令牌）
 *       登录成功签发随机令牌写入 yn_admin_tokens，有效期 2 小时。
 */
const crypto = require('crypto');
const yn_pool = require('../config/yn_db');

const YN_TOKEN_HOURS = 2;

// 与建库 SQL 保持一致的散列算法：sha256(盐 + 密码明文)
function yn_hashPassword(yn_salt, yn_password) {
  return crypto.createHash('sha256').update(yn_salt + yn_password).digest('hex');
}

// 登录
async function yn_adminLogin(req, res) {
  try {
    const username = String((req.body && req.body.username) || '').trim();
    const password = String((req.body && req.body.password) || '');

    if (!username || !password) {
      return res.json({ code: 4001, msg: '请输入管理员账号和密码', data: null });
    }

    const [rows] = await yn_pool.query(
      'SELECT yn_id, yn_username, yn_password_hash, yn_salt FROM yn_admin_users WHERE yn_username = ? LIMIT 1',
      [username]
    );

    if (!rows.length) {
      console.log('【后台登录】账号不存在：' + username);
      return res.json({ code: 4002, msg: '账号或密码错误', data: null });
    }

    const user = rows[0];
    const hash = yn_hashPassword(user.yn_salt, password);
    if (hash !== user.yn_password_hash) {
      console.log('【后台登录】密码错误：' + username);
      return res.json({ code: 4002, msg: '账号或密码错误', data: null });
    }

    // 签发令牌
    const token = crypto.randomBytes(24).toString('hex');
    await yn_pool.query(
      'INSERT INTO yn_admin_tokens (yn_token, yn_user_id, yn_expire_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? HOUR))',
      [token, user.yn_id, YN_TOKEN_HOURS]
    );
    // 登录时顺手清理过期令牌
    await yn_pool.query('DELETE FROM yn_admin_tokens WHERE yn_expire_at < NOW()');

    console.log('【后台登录】管理员 ' + username + ' 登录成功，令牌有效期 ' + YN_TOKEN_HOURS + ' 小时');
    res.json({
      code: 0,
      msg: '登录成功',
      data: { username: user.yn_username, token: token, expires_hours: YN_TOKEN_HOURS }
    });
  } catch (err) {
    console.error('【后台登录】异常：', err.message);
    res.json({ code: 1, msg: '登录失败：' + err.message, data: null });
  }
}

// 退出登录：删除当前令牌
async function yn_adminLogout(req, res) {
  try {
    if (req.yn_admin && req.yn_admin.token) {
      await yn_pool.query('DELETE FROM yn_admin_tokens WHERE yn_token = ?', [req.yn_admin.token]);
    }
    console.log('【后台登录】管理员已退出登录');
    res.json({ code: 0, msg: '已退出登录', data: null });
  } catch (err) {
    res.json({ code: 1, msg: '退出失败：' + err.message, data: null });
  }
}

// 获取当前登录管理员信息
async function yn_adminMe(req, res) {
  res.json({
    code: 0,
    msg: '已登录',
    data: { username: req.yn_admin.username, login_at: new Date().toISOString() }
  });
}

module.exports = { yn_adminLogin, yn_adminLogout, yn_adminMe, yn_hashPassword };
