/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：数据库连接测试路由
 */
const express = require('express');
const yn_router = express.Router();
const { yn_testConnection, yn_health } = require('../controllers/yn_database.controller');

yn_router.post('/yn_db_connect', yn_testConnection);
yn_router.get('/yn_database/health', yn_health);

module.exports = yn_router;
