/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：生活服务图文路由
 */
const express = require('express');
const yn_router = express.Router();
const { yn_getGalleryList } = require('../controllers/yn_gallery.controller');

yn_router.get('/yn_gallery', yn_getGalleryList);

module.exports = yn_router;
