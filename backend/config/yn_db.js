/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：MySQL 连接池，凭据一律来自 backend/.env
 */
const mysql = require('mysql2/promise');

const yn_pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'yn_db',
  charset: 'utf8mb4',
  allowPublicKeyRetrieval: true, // MySQL8 caching_sha2_password 在无 TLS 环境需要允许获取公钥
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

module.exports = yn_pool;
