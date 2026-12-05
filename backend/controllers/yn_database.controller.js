/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：数据库连接测试控制器，使用前端提交的用户名/密码尝试连接 MySQL
 */
const mysql = require('mysql2/promise');
const yn_pool = require('../config/yn_db');

const yn_testConnection = async (req, res) => {
  const yn_username = req.body.yn_username;
  const yn_password = req.body.yn_password;

  // 参数校验
  if (!yn_username || yn_password === undefined || yn_password === null) {
    return res.json({ code: 1, msg: '用户名和密码不能为空', data: {} });
  }

  try {
    // 仅测试服务器级连接，不指定具体数据库
    const yn_conn = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      user: yn_username,
      password: yn_password,
    });

    const [rows] = await yn_conn.query('SELECT VERSION() AS version');
    await yn_conn.end();

    console.log('数据库连接成功，MySQL 版本：', rows[0].version);
    res.json({
      code: 0,
      msg: '数据库连接成功',
      data: { version: rows[0].version, user: yn_username },
    });
  } catch (err) {
    console.error('数据库连接失败：', err.message);
    res.json({ code: 1, msg: '数据库连接失败：' + err.message, data: {} });
  }
};

// 服务端自身连接池健康检查：版本、当前库、表数量
const yn_health = async (req, res) => {
  try {
    const [rows] = await yn_pool.query('SELECT VERSION() AS version, DATABASE() AS dbname');
    const [tables] = await yn_pool.query(
      "SELECT COUNT(*) AS total FROM information_schema.tables WHERE table_schema = 'yn_db'"
    );
    res.json({
      code: 0,
      msg: '数据库连接正常',
      data: { version: rows[0].version, database: rows[0].dbname, tables: tables[0].total }
    });
  } catch (err) {
    console.error('数据库健康检查失败：', err.message);
    res.json({ code: 1, msg: '数据库连接失败：' + err.message, data: {} });
  }
};

module.exports = { yn_testConnection, yn_health };
