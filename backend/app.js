/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：支付宝 AI 智能服务演示项目后端入口。
 *       Express + CORS + 静态托管 + /api 路由，端口 8531（学号后三位 531）。
 */
require('dotenv').config();
require('dns').setDefaultResultOrder('ipv4first'); // 部分校园网 IPv6 不通，优先 IPv4

const path = require('path');
const express = require('express');
const cors = require('cors');

const yn_indexRoutes = require('./routes/yn_index.routes');
const yn_databaseRoutes = require('./routes/yn_database.routes');
const yn_newsRoutes = require('./routes/yn_news.routes');
const yn_galleryRoutes = require('./routes/yn_gallery.routes');
const yn_chatRoutes = require('./routes/yn_chat.routes');
const yn_kbRoutes = require('./routes/yn_kb.routes');
const yn_billRoutes = require('./routes/yn_bill.routes');
const yn_imageRoutes = require('./routes/yn_image.routes');
const yn_speechRoutes = require('./routes/yn_speech.routes');
const yn_adminRoutes = require('./routes/yn_admin.routes');
const yn_userAuthRoutes = require('./routes/yn_user_auth.routes');

const yn_app = express();

// 跨域：课程作业演示，开放全部来源
yn_app.use(cors());

// 请求体解析（图片 base64 与账单长文本需要更大的上限）
yn_app.use(express.json({ limit: '10mb' }));
yn_app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 前端静态资源（原生 HTML/CSS/JS）
yn_app.use(express.static(path.join(__dirname, '..', 'frontend')));

// 所有业务接口统一以 /api 为前缀
yn_app.use('/api', yn_indexRoutes);
yn_app.use('/api', yn_databaseRoutes);
yn_app.use('/api', yn_newsRoutes);
yn_app.use('/api', yn_galleryRoutes);
yn_app.use('/api', yn_chatRoutes);
yn_app.use('/api', yn_kbRoutes);
yn_app.use('/api', yn_billRoutes);
yn_app.use('/api', yn_imageRoutes);
yn_app.use('/api', yn_speechRoutes);
yn_app.use('/api', yn_adminRoutes);
yn_app.use('/api', yn_userAuthRoutes);

// 统一兜底：未匹配接口
yn_app.use('/api', (req, res) => {
  res.json({ code: 404, msg: '接口不存在：' + req.method + ' ' + req.originalUrl, data: null });
});

// 统一错误处理：multer 文件校验失败等
yn_app.use((err, req, res, next) => {
  console.error('【全局异常】', err.message);
  res.json({ code: 1, msg: err.message || '服务器异常', data: null });
});

const yn_PORT = Number(process.env.PORT || 8531);
yn_app.listen(yn_PORT, () => {
  console.log('====================================================');
  console.log('支付宝 AI 智能服务演示项目已启动');
  console.log('访问地址：http://localhost:' + yn_PORT);
  console.log('接口前缀：/api    姓名：杨楠    学号：24001010531');
  console.log('====================================================');
});
