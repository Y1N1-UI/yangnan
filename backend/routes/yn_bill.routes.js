/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：智能账单分析路由（结构化输出）
 */
const express = require('express');
const yn_router = express.Router();
const { yn_parseBill, yn_listBills } = require('../controllers/yn_bill.controller');

yn_router.post('/yn_bill/parse', yn_parseBill);
yn_router.get('/yn_bill/list', yn_listBills);

module.exports = yn_router;
