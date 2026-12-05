/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：支付宝帮助中心知识库路由
 */
const express = require('express');
const yn_router = express.Router();
const { yn_upload, yn_uploadKbFiles, yn_getKbFiles, yn_deleteKbFile, yn_kbAsk } = require('../controllers/yn_kb.controller');

yn_router.post('/yn_kb/upload', yn_upload.array('yn_files', 5), yn_uploadKbFiles);
yn_router.get('/yn_kb/files', yn_getKbFiles);
yn_router.delete('/yn_kb/files/:id', yn_deleteKbFile);
yn_router.post('/yn_kb/ask', yn_kbAsk);

module.exports = yn_router;
