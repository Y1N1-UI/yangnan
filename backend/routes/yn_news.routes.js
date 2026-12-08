/*
 * 姓名：杨楠 | 学号：24001010531 | 时间：2026-12-08 | 大模型：GLM-5.3-Flash
 * 说明：支付宝资讯路由（列表支持关键词搜索，另提供详情）
 */
const express = require('express');
const yn_router = express.Router();
const { yn_getNewsList, yn_getNewsDetail } = require('../controllers/yn_news.controller');

yn_router.get('/yn_news', yn_getNewsList);
yn_router.get('/yn_news/:id', yn_getNewsDetail);

module.exports = yn_router;
