/*
 * 姓名：杨楠 | 学号：24001010531 | 时间：2026-12-08 | 大模型：GLM-5.3-Flash
 * 说明：前台用户登录注册路由。
 *       验证码 / 注册 / 登录公开；me 需携带 token。
 */
const express = require('express');
const yn_router = express.Router();
const { yn_user_auth } = require('../middleware/yn_user_auth');
const { yn_getCaptcha, yn_register, yn_login, yn_me } = require('../controllers/yn_user_auth.controller');

yn_router.get('/yn_auth/captcha', yn_getCaptcha);
yn_router.post('/yn_auth/register', yn_register);
yn_router.post('/yn_auth/login', yn_login);
yn_router.get('/yn_auth/me', yn_user_auth, yn_me);

module.exports = yn_router;
