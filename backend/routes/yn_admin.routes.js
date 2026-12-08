/*
 * 姓名：杨楠 | 学号：24001010531 | 时间：2026-12-08 | 大模型：GLM-5.3-Flash
 * 说明：后台管理路由。
 *       登录接口公开；其余管理接口全部经 yn_auth 鉴权，未登录一律拦截。
 */
const express = require('express');
const yn_router = express.Router();
const { yn_auth } = require('../middleware/yn_auth');
const { yn_adminLogin, yn_adminLogout, yn_adminMe } = require('../controllers/yn_auth.controller');
const { yn_adminList, yn_adminCreate, yn_adminUpdate, yn_adminDelete, yn_adminStats } = require('../controllers/yn_admin.controller');

// ---- 登录相关（无需鉴权） ----
yn_router.post('/yn_admin/login', yn_adminLogin);

// ---- 以下全部需要登录 ----
yn_router.post('/yn_admin/logout', yn_auth, yn_adminLogout);
yn_router.get('/yn_admin/me', yn_auth, yn_adminMe);
yn_router.get('/yn_admin/stats', yn_auth, yn_adminStats);

// ---- 三实体通用 CRUD（news / gallery / bill） ----
yn_router.get('/yn_admin/:entity', yn_auth, yn_adminList);
yn_router.post('/yn_admin/:entity', yn_auth, yn_adminCreate);
yn_router.put('/yn_admin/:entity/:id', yn_auth, yn_adminUpdate);
yn_router.delete('/yn_admin/:entity/:id', yn_auth, yn_adminDelete);

module.exports = yn_router;
