/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：票据识别路由
 */
const express = require('express');
const yn_router = express.Router();
const { yn_upload, yn_recognizeImage } = require('../controllers/yn_image.controller');

yn_router.post('/yn_image/recognize', yn_upload.single('yn_image'), yn_recognizeImage);

module.exports = yn_router;
