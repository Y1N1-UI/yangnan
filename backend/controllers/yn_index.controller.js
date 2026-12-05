/*
 * 姓名：杨楠 | 学号：24001010531
 * 时间：2026-12-05 | 大模型：DeepSeek-V4-Flash
 * 说明：健康检查 / 项目元信息接口
 */
const yn_health = (req, res) => {
  res.json({
    code: 0,
    msg: 'ok',
    data: {
      project: '支付宝 App + AI 管家',
      student: '杨楠',
      sno: '24001010531',
      port: Number(process.env.PORT || 8531),
      model: process.env.LLM_MODEL || 'deepseek-ai/DeepSeek-V4-Flash',
      time: new Date().toISOString()
    }
  });
};

module.exports = { yn_health };
