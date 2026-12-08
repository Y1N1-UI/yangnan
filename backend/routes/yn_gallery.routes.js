/*
 * 姓名：杨楠 | 学号：24001010531 | 时间：2026-12-08 | 大模型：GLM-5.3-Flash
 * 说明：生活服务图文路由（列表支持关键词搜索，另提供详情）
 */
const express = require('express');
const yn_router = express.Router();
const { yn_getGalleryList, yn_getGalleryDetail } = require('../controllers/yn_gallery.controller');

yn_router.get('/yn_gallery', yn_getGalleryList);
yn_router.get('/yn_gallery/:id', yn_getGalleryDetail);

module.exports = yn_router;
