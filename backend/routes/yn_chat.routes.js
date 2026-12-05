/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：支付宝 AI 管家路由：会话管理 + 普通对话 + 流式对话（SSE）
 */
const express = require('express');
const yn_router = express.Router();
const {
  yn_listSessions,
  yn_createSession,
  yn_renameSession,
  yn_deleteSession,
  yn_getMessages,
  yn_sendChat,
  yn_streamChat
} = require('../controllers/yn_chat.controller');

yn_router.get('/yn_chat/sessions', yn_listSessions);
yn_router.post('/yn_chat/sessions', yn_createSession);
yn_router.patch('/yn_chat/sessions/:id', yn_renameSession);
yn_router.delete('/yn_chat/sessions/:id', yn_deleteSession);
yn_router.get('/yn_chat/sessions/:id/messages', yn_getMessages);

yn_router.post('/yn_chat', yn_sendChat);
yn_router.post('/yn_chat/stream', yn_streamChat);

module.exports = yn_router;
