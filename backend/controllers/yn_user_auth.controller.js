/*
 * 姓名：杨楠 | 学号：24001010531 | 时间：2026-12-08 | 大模型：GLM-5.3-Flash
 * 说明：前台用户注册 / 登录控制器（真实接口）。
 *       GET  /api/yn_auth/captcha  获取图形验证码（SVG 图片 + captcha_id，服务端校验）
 *       POST /api/yn_auth/register 注册（手机号 + 密码 sha256 加盐加密存储 + 图形验证码校验）
 *       POST /api/yn_auth/login    登录（签发 token，登录态保持）
 *       GET  /api/yn_auth/me       当前登录用户信息（校验 token）
 */
const crypto = require('crypto');
const yn_pool = require('../config/yn_db');

const YN_TOKEN_HOURS = 24;
const YN_CAPTCHA_TTL = 5 * 60 * 1000; // 验证码 5 分钟有效

/* 图形验证码内存仓库：{ captcha_id: { code, expire_at } } */
const yn_captcha_store = new Map();

/* 清理过期验证码 */
function yn_cleanCaptcha() {
  const now = Date.now();
  for (const [k, v] of yn_captcha_store) {
    if (v.expire_at < now) yn_captcha_store.delete(k);
  }
}

/* sha256(盐 + 明文) —— 与后台管理员同一算法，密码绝不落明文 */
function yn_hashPassword(yn_salt, yn_password) {
  return crypto.createHash('sha256').update(yn_salt + yn_password).digest('hex');
}

function yn_maskPhone(yn_phone) {
  return String(yn_phone).slice(0, 3) + ' **** **' + String(yn_phone).slice(-2);
}

/* ---------- 生成图形验证码（SVG 手绘干扰线 + 逐字旋转，无需任何第三方库） ---------- */
function yn_captchaSvg(yn_code) {
  const W = 120, H = 44;
  const colors = ['#1677ff', '#1c6df2', '#e0533d', '#16a34a', '#8b5cf6'];
  let svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">';
  svg += '<rect width="' + W + '" height="' + H + '" fill="#f0f1f4" rx="12"/>';
  // 干扰线 3 条
  for (let i = 0; i < 3; i++) {
    const x1 = Math.random() * W, y1 = Math.random() * H, x2 = Math.random() * W, y2 = Math.random() * H;
    svg += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) +
      '" stroke="' + colors[Math.floor(Math.random() * colors.length)] + '" stroke-width="1.4" opacity="0.45"/>';
  }
  // 干扰点 18 个
  for (let i = 0; i < 18; i++) {
    svg += '<circle cx="' + (Math.random() * W).toFixed(1) + '" cy="' + (Math.random() * H).toFixed(1) +
      '" r="1.2" fill="#9aa3ad" opacity="0.6"/>';
  }
  // 逐字符：随机字号 / 旋转 / 颜色
  const step = W / (yn_code.length + 1);
  for (let i = 0; i < yn_code.length; i++) {
    const rot = (Math.random() * 36 - 18).toFixed(1);
    const color = colors[Math.floor(Math.random() * colors.length)];
    const size = 22 + Math.floor(Math.random() * 6);
    svg += '<text x="' + (step * (i + 1)).toFixed(1) + '" y="' + (H / 2 + 8) +
      '" text-anchor="middle" font-size="' + size + '" font-weight="700" fill="' + color +
      '" transform="rotate(' + rot + ' ' + (step * (i + 1)).toFixed(1) + ' ' + (H / 2) + ')" ' +
      'font-family="Arial,sans-serif">' + yn_code[i] + '</text>';
  }
  svg += '</svg>';
  return svg;
}

async function yn_getCaptcha(req, res) {
  try {
    yn_cleanCaptcha();
    // 去掉易混淆字符：I / O / 0 / 1
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
    const id = crypto.randomBytes(16).toString('hex');
    yn_captcha_store.set(id, { code: code, expire_at: Date.now() + YN_CAPTCHA_TTL });
    const image = 'data:image/svg+xml;base64,' + Buffer.from(yn_captchaSvg(code)).toString('base64');
    console.log('【用户注册】下发图形验证码：' + code);
    res.json({ code: 0, msg: '验证码获取成功', data: { captcha_id: id, image: image, ttl: 300 } });
  } catch (err) {
    console.error('【用户注册】验证码异常：', err.message);
    res.json({ code: 1, msg: '验证码获取失败：' + err.message, data: null });
  }
}

/* 校验验证码：一次性使用（无论对错，校验即销毁），不区分大小写 */
function yn_checkCaptcha(id, text) {
  const item = yn_captcha_store.get(String(id || ''));
  yn_captcha_store.delete(String(id || ''));
  if (!item) return false;
  if (item.expire_at < Date.now()) return false;
  return String(text || '').trim().toUpperCase() === item.code;
}

/* ---------- 注册 ---------- */
async function yn_register(req, res) {
  try {
    const phone = String((req.body && req.body.phone) || '').trim();
    const password = String((req.body && req.body.password) || '');
    const captchaId = String((req.body && req.body.captcha_id) || '');
    const captchaText = String((req.body && req.body.captcha_text) || '');

    // 表单校验
    if (!/^1\d{10}$/.test(phone)) {
      return res.json({ code: 4001, msg: '请输入正确的手机号（1 开头的 11 位数字）', data: null });
    }
    if (password.length < 6 || password.length > 20) {
      return res.json({ code: 4001, msg: '密码长度需为 6-20 位', data: null });
    }
    if (!yn_checkCaptcha(captchaId, captchaText)) {
      return res.json({ code: 4002, msg: '图形验证码错误或已过期', data: null });
    }

    // 手机号是否已注册
    const [dup] = await yn_pool.query('SELECT yn_id FROM yn_users WHERE yn_phone = ? LIMIT 1', [phone]);
    if (dup.length) {
      console.log('【用户注册】手机号已注册：' + yn_maskPhone(phone));
      return res.json({ code: 4003, msg: '该手机号已注册，请直接登录', data: null });
    }

    // 密码加密存储：随机盐 + sha256
    const salt = crypto.randomBytes(8).toString('hex');
    const hash = yn_hashPassword(salt, password);
    const [ins] = await yn_pool.query(
      'INSERT INTO yn_users (yn_phone, yn_password_hash, yn_salt, yn_nickname) VALUES (?, ?, ?, ?)',
      [phone, hash, salt, '用户' + phone.slice(-4)]
    );
    console.log('【用户注册】注册成功：' + yn_maskPhone(phone) + '，用户 id=' + ins.insertId + '（密码已加盐散列存储）');
    res.json({ code: 0, msg: '注册成功', data: { phone: phone } });
  } catch (err) {
    console.error('【用户注册】异常：', err.message);
    res.json({ code: 1, msg: '注册失败：' + err.message, data: null });
  }
}

/* ---------- 登录 ---------- */
async function yn_login(req, res) {
  try {
    const phone = String((req.body && req.body.phone) || '').trim();
    const password = String((req.body && req.body.password) || '');

    if (!/^1\d{10}$/.test(phone) || !password) {
      return res.json({ code: 4001, msg: '请输入手机号和密码', data: null });
    }

    const [rows] = await yn_pool.query(
      'SELECT yn_id, yn_phone, yn_nickname, yn_password_hash, yn_salt FROM yn_users WHERE yn_phone = ? LIMIT 1', [phone]
    );
    if (!rows.length || yn_hashPassword(rows[0].yn_salt, password) !== rows[0].yn_password_hash) {
      console.log('【用户登录】登录失败：' + yn_maskPhone(phone || ''));
      return res.json({ code: 4002, msg: '手机号或密码错误', data: null });
    }

    // 签发 token（登录态保持），有效期 24 小时
    const token = crypto.randomBytes(24).toString('hex');
    await yn_pool.query(
      'INSERT INTO yn_user_tokens (yn_token, yn_user_id, yn_expire_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? HOUR))',
      [token, rows[0].yn_id, YN_TOKEN_HOURS]
    );
    await yn_pool.query('DELETE FROM yn_user_tokens WHERE yn_expire_at < NOW()');

    console.log('【用户登录】登录成功：' + yn_maskPhone(phone));
    res.json({
      code: 0,
      msg: '登录成功',
      data: { phone: phone, nickname: rows[0].yn_nickname || '', token: token, expires_hours: YN_TOKEN_HOURS }
    });
  } catch (err) {
    console.error('【用户登录】异常：', err.message);
    res.json({ code: 1, msg: '登录失败：' + err.message, data: null });
  }
}

/* ---------- 当前登录用户 ---------- */
async function yn_me(req, res) {
  res.json({
    code: 0,
    msg: '已登录',
    data: { phone_masked: yn_maskPhone(req.yn_user.phone), user_id: req.yn_user.id }
  });
}

module.exports = { yn_getCaptcha, yn_register, yn_login, yn_me, yn_hashPassword };
