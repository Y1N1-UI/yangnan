/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：语音助手路由
 */
const express = require('express');
const yn_router = express.Router();
const { yn_upload, yn_recognizeSpeech } = require('../controllers/yn_speech.controller');

yn_router.post('/yn_speech/recognize', yn_upload.single('yn_audio'), yn_recognizeSpeech);

module.exports = yn_router;
