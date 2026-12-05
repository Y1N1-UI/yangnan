/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：健康检查路由
 */
const express = require('express');
const yn_router = express.Router();
const { yn_health } = require('../controllers/yn_index.controller');

yn_router.get('/yn_health', yn_health);

module.exports = yn_router;
