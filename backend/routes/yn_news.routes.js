/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：支付宝资讯路由
 */
const express = require('express');
const yn_router = express.Router();
const { yn_getNewsList } = require('../controllers/yn_news.controller');

yn_router.get('/yn_news', yn_getNewsList);

module.exports = yn_router;
