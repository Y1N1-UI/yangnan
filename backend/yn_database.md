# 数据库变更记录（yn_database.md）

- 项目：支付宝 AI 智能服务演示
- 姓名：杨楠 | 学号：24001010531
- 数据库：MySQL 8.0，库名 `yn_db`，字符集 `utf8mb4`
- 更新时间：2026-12-05
- 说明：本文件按执行顺序记录全部建表与测试数据，**仅凭本文件即可在新机器上完整重建数据库**；配套可执行脚本为同目录 `yn_db.sql`。

## 2026-12-05 | 按支付宝选题重构数据库，9 张业务表 + 每表不少于 8 条测试数据

执行方式二选一：

```bash
# 方式一：命令行直接执行
mysql -u root -p < yn_db.sql
```

```sql
-- 方式二：在 Navicat / Workbench 中执行下方完整脚本
-- =====================================================================
-- 支付宝 AI 智能服务演示项目 · 数据库重建脚本（MySQL 8.0）
-- 姓名：杨楠 | 学号：24001010531 | 时间：2026-12-05
-- 说明：直接执行本文件即可创建数据库、全部数据表与测试数据；
--       每张表均插入不少于 8 条贴近支付宝业务的测试数据。
-- 使用：mysql -u root -p < yn_db.sql
-- =====================================================================

CREATE DATABASE IF NOT EXISTS yn_db DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE yn_db;

-- ---------------------------------------------------------------------
-- 1. 支付宝资讯表
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS yn_chat_messages;
DROP TABLE IF EXISTS yn_chat_sessions;
DROP TABLE IF EXISTS yn_kb_chunks;
DROP TABLE IF EXISTS yn_kb_files;
DROP TABLE IF EXISTS yn_bill_records;
DROP TABLE IF EXISTS yn_speech_logs;
DROP TABLE IF EXISTS yn_image_logs;
DROP TABLE IF EXISTS yn_gallery;
DROP TABLE IF EXISTS yn_news;

CREATE TABLE yn_news (
  yn_id INT AUTO_INCREMENT PRIMARY KEY COMMENT '资讯ID',
  yn_title VARCHAR(200) NOT NULL COMMENT '标题',
  yn_summary VARCHAR(500) NOT NULL COMMENT '摘要',
  yn_source VARCHAR(100) NOT NULL COMMENT '来源',
  yn_publish_date DATE NOT NULL COMMENT '发布日期',
  yn_category VARCHAR(50) NOT NULL DEFAULT '支付' COMMENT '分类'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='支付宝资讯表';

INSERT INTO yn_news (yn_title, yn_summary, yn_source, yn_publish_date, yn_category) VALUES
('支付宝 AI 生活管家上线：一句话完成缴费与账单查询', '新版支付宝在首页新增 AI 生活管家入口，用户可用自然语言查询账单、缴纳水电燃气费、预约挂号，系统会先给出确认卡片再执行操作。', '支付宝开放平台', '2026-11-30', 'AI服务'),
('花呗推出「账单分期智能推荐」功能', '花呗账单页新增分期方案对比，按用户当期账单金额展示 3/6/12 期手续费与每期应还，默认关闭，需用户手动确认后生效。', '第一财经', '2026-11-28', '消费金融'),
('数字人民币试点接入更多生活缴费场景', '数字人民币钱包与多个城市的水电燃气、物业、校园卡充值打通，支持在支付宝内直接选择数字人民币子钱包完成支付。', '新华社', '2026-11-26', '数字人民币'),
('蚂蚁森林新增「城市低碳地图」', '蚂蚁森林上线城市低碳地图，记录步行、公交、地铁出行产生的绿色能量，可兑换公益项目，覆盖全国 120 个城市。', '支付宝官方', '2026-11-24', '绿色生活'),
('支付宝跨境支付支持更多境外钱包扫码', '境外游客可用本地钱包扫描支付宝收款码完成支付，已覆盖东南亚、欧洲多地商户，汇率与手续费在支付前明示。', '界面新闻', '2026-11-22', '跨境支付'),
('刷脸支付设备升级：识别速度提升至 0.3 秒', '新一代刷脸支付设备在便利店、食堂等场景铺开，支持戴口罩识别与活体检测，支付前需二次确认金额。', 'IT之家', '2026-11-20', '支付技术'),
('支付宝上线「反诈提醒」实时弹窗', '当检测到向高风险账户转账、屏幕共享中操作等行为时，支付宝会弹出反诈提醒并要求用户二次核验，必要时联动警方劝阻。', '央视新闻', '2026-11-18', '账户安全'),
('余额宝接入更多货币基金，收益实时对比', '余额宝页面新增基金收益对比视图，展示七日年化与万份收益，用户可自主切换产品，切换前提示历史收益不受影响。', '中国证券报', '2026-11-16', '理财'),
('支付宝校园服务升级：一码通行食堂与图书馆', '高校场景支持一个校园码完成食堂消费、图书馆借阅、宿舍门禁，家长可在授权后查看月度消费账单。', '中国教育报', '2026-11-14', '校园生活'),
('生活缴费支持「自动缴费」提醒与限额设置', '水电燃气、话费、宽带支持设置自动缴费与单次限额，扣款前 24 小时推送提醒，扣款失败会重试并通知用户。', '支付宝官方', '2026-11-12', '生活服务');

-- ---------------------------------------------------------------------
-- 2. 生活服务图文表
-- ---------------------------------------------------------------------
CREATE TABLE yn_gallery (
  yn_id INT AUTO_INCREMENT PRIMARY KEY COMMENT '图文ID',
  yn_title VARCHAR(200) NOT NULL COMMENT '标题',
  yn_desc VARCHAR(500) NOT NULL COMMENT '描述',
  yn_image VARCHAR(500) NOT NULL COMMENT '图片地址',
  yn_created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='生活服务图文表';

INSERT INTO yn_gallery (yn_title, yn_desc, yn_image) VALUES
('地铁出行：一码通行全城', '打开支付宝出行码即可扫码进站，支持地铁、公交、轮渡，行程结束后自动扣款并生成月度出行账单。', 'https://picsum.photos/seed/yn-alipay-metro/800/500'),
('医院挂号：线上预约免排队', '在「医疗健康」中选择医院与科室，线上挂号后按时间段就诊，支持医保移动支付与电子发票。', 'https://picsum.photos/seed/yn-alipay-hospital/800/500'),
('水电燃气：账单自动提醒', '绑定户号后可查看用量趋势，设置自动缴费与限额，扣款前推送提醒，避免逾期。', 'https://picsum.photos/seed/yn-alipay-bill/800/500'),
('便利店：刷脸即付', '便利店结账时选择刷脸支付，0.3 秒完成识别，支付前需确认金额，支持发票一键开具。', 'https://picsum.photos/seed/yn-alipay-store/800/500'),
('校园食堂：一个校园码搞定', '校园码打通食堂、超市、图书馆与门禁，家长授权后可查看月度消费明细。', 'https://picsum.photos/seed/yn-alipay-campus/800/500'),
('电影演出：选座购票更优惠', '在「电影演出」中选座购票，会员日与银行立减可叠加，取票码直接入场。', 'https://picsum.photos/seed/yn-alipay-movie/800/500'),
('公交乘车：先乘后付', '公交通道支持先乘后付，按自然月结算，可在账单中查看每次乘车时间与线路。', 'https://picsum.photos/seed/yn-alipay-bus/800/500'),
('公益捐赠：每一笔都可追溯', '通过支付宝公益捐赠可查看项目进展与执行报告，捐赠票据在「我的-账单」中可下载。', 'https://picsum.photos/seed/yn-alipay-charity/800/500');

-- ---------------------------------------------------------------------
-- 3. 知识库表 + 内置支付宝帮助文档（RAG 语料）
-- ---------------------------------------------------------------------
CREATE TABLE yn_kb_files (
  yn_id INT AUTO_INCREMENT PRIMARY KEY COMMENT '知识文件ID',
  yn_filename VARCHAR(255) NOT NULL COMMENT '文件名',
  yn_filetype VARCHAR(20) NOT NULL COMMENT '类型',
  yn_filesize INT NOT NULL DEFAULT 0 COMMENT '大小(字节)',
  yn_chunk_count INT NOT NULL DEFAULT 0 COMMENT '分块数',
  yn_status VARCHAR(20) NOT NULL DEFAULT '解析中' COMMENT '状态',
  yn_source VARCHAR(20) NOT NULL DEFAULT '上传' COMMENT '来源：上传/内置',
  yn_created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='知识库文件表';

CREATE TABLE yn_kb_chunks (
  yn_id INT AUTO_INCREMENT PRIMARY KEY COMMENT '分块ID',
  yn_file_id INT NOT NULL COMMENT '所属文件ID',
  yn_seq INT NOT NULL DEFAULT 1 COMMENT '分块序号',
  yn_content TEXT NOT NULL COMMENT '分块内容',
  KEY idx_file (yn_file_id),
  CONSTRAINT fk_kb_file FOREIGN KEY (yn_file_id) REFERENCES yn_kb_files(yn_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='知识库分块表';

INSERT INTO yn_kb_files (yn_id, yn_filename, yn_filetype, yn_filesize, yn_chunk_count, yn_status, yn_source) VALUES
(1, '支付宝账户安全指南.txt', 'txt', 1180, 2, '已完成', '内置'),
(2, '花呗使用与还款说明.txt', 'txt', 1360, 2, '已完成', '内置'),
(3, '借呗申请与还款说明.txt', 'txt', 860, 1, '已完成', '内置'),
(4, '余额宝收益规则.txt', 'txt', 1240, 2, '已完成', '内置'),
(5, '转账与收付款限额说明.txt', 'txt', 1320, 2, '已完成', '内置'),
(6, '生活缴费与市民中心指南.txt', 'txt', 980, 1, '已完成', '内置'),
(7, '账单查询与消费分类说明.txt', 'txt', 1120, 2, '已完成', '内置'),
(8, '常见问题FAQ.txt', 'txt', 1400, 2, '已完成', '内置');

INSERT INTO yn_kb_chunks (yn_file_id, yn_seq, yn_content) VALUES
(1, 1, '账户安全基础：支付宝不会通过电话、短信、社交软件索要登录密码、支付密码、短信验证码，也不会要求你把钱转到所谓的安全账户。收到此类信息一律视为诈骗，请直接挂断并通过 App 内客服核实。'),
(1, 2, '异常登录处理：如果收到异地登录提醒或发现账单中有陌生交易，应先在「我的-设置-账号与安全」中修改密码并开启设备管理，移除陌生设备；随后在账单详情页点击投诉，必要时拨打 95188 冻结账户。'),
(2, 1, '花呗是什么：花呗是支付宝提供的消费信贷产品，开通后在支持花呗的商户可以先消费后还款。可用额度由系统综合评估给出，页面会显示可用额度、已用额度与账单日、还款日，具体以 App 页面为准。'),
(2, 2, '花呗还款规则：每月账单日出账，还款日前还清本期账单不计利息。逾期一般有 1-3 天宽限期，宽限期内还清视为按时还款；超过宽限期会产生逾期费用并可能影响芝麻信用，长期逾期可能上报征信。还款入口在「花呗-我的账单-立即还款」。'),
(3, 1, '借呗申请与还款：借呗面向部分用户开放，额度、利率与可借期限由系统评估，申请时需要人脸识别与用途确认。借款按日计息，支持提前还款，提前还款是否收取手续费以借款页面展示为准。请勿相信任何“代开借呗、包提额”的中介。'),
(4, 1, '余额宝收益计算：余额宝属于货币基金，收益按持有的基金产品计算。常用口径为万份收益与七日年化收益率，当日收益约等于（已确认金额/10000）× 当日万份收益。转入资金一般次日开始产生收益，节假日规则以页面说明为准。'),
(4, 2, '余额宝转入转出：使用银行卡快捷支付转入受发卡行单笔与单日限额约束；转出到余额通常实时到账，转出到银行卡分为快速到账与普通到账，快速到账有单日额度限制，普通到账一般次日到账。具体额度与到账时间以页面展示为准。'),
(5, 1, '转账到银行卡：向他人银行卡转账需要填写姓名、卡号与开户行，部分银行支持实时到账。单笔与单日限额受账户等级、银行卡与风控策略影响，超出限额可改用其他方式或分笔处理。转账前请核对收款人姓名，避免转错。'),
(5, 2, '收付款与商家码：付款码用于线下被扫，具有时效性，请勿截图发给他人；收款码用于他人向你付款，到账后可在账单中查看。若对方声称“付款码过期需要重新发送”，属于典型诈骗话术。'),
(6, 1, '生活缴费与市民中心：在首页「生活缴费」中可缴纳水电燃气、固话宽带、有线电视与物业费，绑定户号后可开启自动缴费与限额提醒。市民中心提供社保查询、公积金、交通违章、挂号等政务服务，各地开通范围不同。'),
(7, 1, '账单查询：所有通过支付宝完成的消费、转账、缴费都会生成账单，可在「我的-账单」按月份、分类、关键词筛选。账单详情页提供交易单号、商户名称、支付方式与优惠明细，可用于报销与对账。'),
(7, 2, '消费分类：账单会按餐饮、交通、购物、居住、娱乐、医疗、教育等自动归类，分类由商户类型推断，可能不准确。需要精确统计时，可导出账单后用本项目的「智能账单分析」把自然语言描述转为结构化 JSON。'),
(8, 1, '常见问题：忘记支付密码怎么办？在「我的-设置-支付设置-支付密码」中可通过人脸或短信验证重置。账户被限制收款怎么办？先查看站内通知，按提示提交材料申诉，必要时联系 95188。'),
(8, 2, '常见问题：如何关闭自动扣款？在「我的-设置-支付设置-免密支付/自动扣款」中逐项关闭并核对签约商户。如何开发票？在账单详情页点击「开发票」，按商户支持情况选择电子发票或纸质发票。');

-- ---------------------------------------------------------------------
-- 4. 票据识别日志表
-- ---------------------------------------------------------------------
CREATE TABLE yn_image_logs (
  yn_id INT AUTO_INCREMENT PRIMARY KEY COMMENT '记录ID',
  yn_filename VARCHAR(255) NOT NULL COMMENT '文件名',
  yn_mimetype VARCHAR(50) NOT NULL COMMENT '类型',
  yn_filesize INT NOT NULL DEFAULT 0 COMMENT '大小(字节)',
  yn_description TEXT NOT NULL COMMENT '描述',
  yn_extract TEXT COMMENT '结构化识别结果 JSON',
  yn_created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '识别时间'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='票据识别日志表';

INSERT INTO yn_image_logs (yn_filename, yn_mimetype, yn_filesize, yn_description, yn_extract) VALUES
('星巴克小票_1201.jpg', 'image/jpeg', 880000, '星巴克门店收银小票，合计 32.00 元，含一杯拿铁。', '{"type":"收银小票","merchant":"星巴克","amount":32,"date":"2026-12-01","category":"餐饮","items":[{"name":"拿铁","price":32}],"confidence":0.95,"need_review":false}'),
('打车账单截图.png', 'image/png', 640000, '网约车行程账单截图，实付 28.60 元。', '{"type":"账单截图","merchant":"网约车","amount":28.6,"date":"2026-12-01","category":"交通","items":[],"confidence":0.92,"need_review":false}'),
('盒马消费小票.jpg', 'image/jpeg', 1024000, '盒马鲜生购物小票，合计 156.80 元。', '{"type":"收银小票","merchant":"盒马鲜生","amount":156.8,"date":"2026-12-02","category":"购物","items":[{"name":"蔬菜","price":36.8},{"name":"牛奶","price":120}],"confidence":0.9,"need_review":false}'),
('电费缴费截图.png', 'image/png', 520000, '生活缴费电费账单，金额 89.50 元。', '{"type":"账单截图","merchant":"国家电网","amount":89.5,"date":"2026-12-02","category":"居住","items":[],"confidence":0.88,"need_review":false}'),
('电影票订单.png', 'image/png', 430000, '电影票订单截图，两张票合计 78 元。', '{"type":"账单截图","merchant":"电影院","amount":78,"date":"2026-12-03","category":"娱乐","items":[{"name":"电影票x2","price":78}],"confidence":0.9,"need_review":false}'),
('药房发票.jpg', 'image/jpeg', 1100000, '药房电子发票，金额 45.00 元。', '{"type":"发票","merchant":"XX大药房","amount":45,"date":"2026-12-03","category":"医疗","items":[],"confidence":0.85,"need_review":false}'),
('话费充值截图.png', 'image/png', 380000, '话费充值成功截图，金额 50 元。', '{"type":"转账截图","merchant":"运营商","amount":50,"date":"2026-12-04","category":"其他","items":[],"confidence":0.9,"need_review":false}'),
('模糊小票.jpg', 'image/jpeg', 760000, '小票图片较模糊，金额识别不确定，需人工复核。', '{"type":"收银小票","merchant":"未知","amount":0,"date":"","category":"其他","items":[],"confidence":0.35,"need_review":true}');

-- ---------------------------------------------------------------------
-- 5. 会话 / 消息表（多轮对话持久化与摘要压缩）
-- ---------------------------------------------------------------------
CREATE TABLE yn_chat_sessions (
  yn_id INT AUTO_INCREMENT PRIMARY KEY COMMENT '会话ID',
  yn_title VARCHAR(100) NOT NULL DEFAULT '新对话' COMMENT '会话标题',
  yn_provider VARCHAR(20) NOT NULL DEFAULT 'siliconflow' COMMENT '服务商',
  yn_summary TEXT COMMENT '早期对话摘要',
  yn_summary_upto_id INT NOT NULL DEFAULT 0 COMMENT '摘要已覆盖到的消息ID',
  yn_created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  yn_updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最后活跃时间'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='AI管家会话表';

CREATE TABLE yn_chat_messages (
  yn_id INT AUTO_INCREMENT PRIMARY KEY COMMENT '消息ID',
  yn_session_id INT NOT NULL COMMENT '会话ID',
  yn_role ENUM('user','assistant') NOT NULL COMMENT '角色',
  yn_content TEXT NOT NULL COMMENT '内容',
  yn_provider VARCHAR(20) DEFAULT NULL COMMENT '本条使用的服务商',
  yn_created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '时间',
  KEY idx_session (yn_session_id),
  CONSTRAINT yn_fk_msg_session FOREIGN KEY (yn_session_id) REFERENCES yn_chat_sessions(yn_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='AI管家消息表';

INSERT INTO yn_chat_sessions (yn_id, yn_title, yn_provider, yn_summary, yn_summary_upto_id) VALUES
(1, '余额宝收益怎么算', 'siliconflow', '', 0),
(2, '花呗逾期影响', 'siliconflow', '用户咨询花呗还款与逾期影响，已说明 1-3 天宽限期规则。', 10);

INSERT INTO yn_chat_messages (yn_id, yn_session_id, yn_role, yn_content, yn_provider) VALUES
(1, 1, 'user', '余额宝的收益是怎么计算的？', NULL),
(2, 1, 'assistant', '余额宝按持有的货币基金计算收益，常用口径是万份收益与七日年化：当日收益约等于（已确认金额/10000）× 当日万份收益。转入资金一般次日开始计息，具体以页面为准。', 'siliconflow'),
(3, 1, 'user', '那转出到银行卡要多久？', NULL),
(4, 1, 'assistant', '转出到余额通常实时到账；转出到银行卡分快速到账和普通到账，快速到账有单日额度限制，普通到账一般次日到账。额度与到账时间以支付宝页面显示为准。', 'siliconflow'),
(5, 2, 'user', '花呗逾期一天会上征信吗？', NULL),
(6, 2, 'assistant', '一般不会立刻上征信。花呗有 1-3 天宽限期，宽限期内还清视为按时还款；超过宽限期会产生逾期费用并可能影响芝麻信用。', 'siliconflow'),
(7, 2, 'user', '逾期费用怎么算？', NULL),
(8, 2, 'assistant', '逾期费用按当期未还金额与逾期天数计算，具体费率在花呗账单页面会明确展示。建议尽快在「花呗-我的账单」还款，避免影响信用。', 'siliconflow'),
(9, 2, 'user', '还款日是哪天？', NULL),
(10, 2, 'assistant', '还款日与账单日由系统在开通时确定，可在「花呗-我的账单」查看本期账单日、还款日和应还金额。', 'siliconflow');

-- ---------------------------------------------------------------------
-- 6. 智能账单记录表（结构化输出入库）
-- ---------------------------------------------------------------------
CREATE TABLE yn_bill_records (
  yn_id INT AUTO_INCREMENT PRIMARY KEY COMMENT '记录ID',
  yn_raw_text VARCHAR(500) COMMENT '原始自然语言',
  yn_date DATE NOT NULL COMMENT '交易日期',
  yn_merchant VARCHAR(80) NOT NULL COMMENT '商家',
  yn_amount DECIMAL(10,2) NOT NULL COMMENT '金额',
  yn_direction VARCHAR(10) NOT NULL COMMENT '支出/收入',
  yn_category VARCHAR(20) NOT NULL COMMENT '分类',
  yn_tags VARCHAR(120) DEFAULT '' COMMENT '标签',
  yn_confidence DECIMAL(3,2) NOT NULL DEFAULT 1.00 COMMENT '置信度',
  yn_need_review TINYINT NOT NULL DEFAULT 0 COMMENT '是否需复核',
  yn_provider VARCHAR(20) DEFAULT 'siliconflow' COMMENT '服务商',
  yn_created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='智能账单记录表';

INSERT INTO yn_bill_records (yn_raw_text, yn_date, yn_merchant, yn_amount, yn_direction, yn_category, yn_tags, yn_confidence, yn_need_review, yn_provider) VALUES
('昨天中午在星巴克买了杯拿铁 32 元', '2026-12-01', '星巴克', 32.00, '支出', '餐饮', '咖啡、线下', 0.95, 0, 'siliconflow'),
('晚上打车回家 28.6 元', '2026-12-01', '网约车', 28.60, '支出', '交通', '打车', 0.92, 0, 'siliconflow'),
('今天发工资 8500 元', '2026-12-02', '公司', 8500.00, '收入', '工资', '工资', 0.96, 0, 'siliconflow'),
('盒马买菜 156.8 元', '2026-12-02', '盒马鲜生', 156.80, '支出', '购物', '生鲜', 0.90, 0, 'siliconflow'),
('交电费 89.5 元', '2026-12-02', '国家电网', 89.50, '支出', '居住', '水电', 0.88, 0, 'siliconflow'),
('看电影两张票 78 元', '2026-12-03', '电影院', 78.00, '支出', '娱乐', '电影', 0.90, 0, 'siliconflow'),
('药房买感冒药 45 元', '2026-12-03', 'XX大药房', 45.00, '支出', '医疗', '药品', 0.85, 0, 'siliconflow'),
('给妈妈转账 200 元', '2026-12-04', '妈妈', 200.00, '支出', '人情', '转账', 0.93, 0, 'siliconflow');

-- ---------------------------------------------------------------------
-- 7. 语音助手日志表
-- ---------------------------------------------------------------------
CREATE TABLE yn_speech_logs (
  yn_id INT AUTO_INCREMENT PRIMARY KEY COMMENT '记录ID',
  yn_filename VARCHAR(255) NOT NULL COMMENT '音频文件名',
  yn_filesize INT NOT NULL DEFAULT 0 COMMENT '大小(字节)',
  yn_text TEXT NOT NULL COMMENT '识别文字',
  yn_intent_json TEXT COMMENT '意图 JSON',
  yn_asr_provider VARCHAR(60) DEFAULT NULL COMMENT 'ASR 模型',
  yn_created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '时间'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='语音助手日志表';

INSERT INTO yn_speech_logs (yn_filename, yn_filesize, yn_text, yn_intent_json, yn_asr_provider) VALUES
('转账指令.wav', 320000, '给张三转一百块钱', '{"intent":"transfer","amount":100,"target":"张三","bill_type":"","reply":"确认向张三转账 100 元吗？","need_confirm":true,"confidence":0.95}', 'FunAudioLLM/SenseVoiceSmall'),
('缴电费.m4a', 280000, '帮我交这个月的电费八十九块五', '{"intent":"pay_bill","amount":89.5,"target":"","bill_type":"水电燃气","reply":"确认缴纳电费 89.5 元吗？","need_confirm":true,"confidence":0.92}', 'FunAudioLLM/SenseVoiceSmall'),
('查账单.mp3', 210000, '看看我这个月花了多少钱', '{"intent":"check_bill","amount":0,"target":"","bill_type":"","reply":"为你打开本月账单，共支出 682.4 元。","need_confirm":false,"confidence":0.9}', 'FunAudioLLM/SenseVoiceSmall'),
('查余额.wav', 190000, '我余额宝里还有多少钱', '{"intent":"check_balance","amount":0,"target":"","bill_type":"","reply":"你的余额宝当前持有 8642.31 元。","need_confirm":false,"confidence":0.9}', 'FunAudioLLM/SenseVoiceSmall'),
('话费充值.m4a', 240000, '给我手机充五十块话费', '{"intent":"recharge","amount":50,"target":"本机号码","bill_type":"话费","reply":"确认为本机号码充值 50 元话费吗？","need_confirm":true,"confidence":0.94}', 'FunAudioLLM/SenseVoiceSmall'),
('转账缺金额.wav', 260000, '给李四转点钱', '{"intent":"transfer","amount":0,"target":"李四","bill_type":"","reply":"请补充转账金额。","need_confirm":true,"confidence":0.7}', 'FunAudioLLM/SenseVoiceSmall'),
('闲聊.mp3', 180000, '今天天气怎么样', '{"intent":"other","amount":0,"target":"","bill_type":"","reply":"我主要负责支付相关操作，天气可以问我别的助手哦。","need_confirm":false,"confidence":0.85}', 'FunAudioLLM/SenseVoiceSmall'),
('缴费户号.m4a', 300000, '交燃气费，户号是零零一二三四', '{"intent":"pay_bill","amount":0,"target":"001234","bill_type":"水电燃气","reply":"请补充本次缴费金额。","need_confirm":true,"confidence":0.82}', 'FunAudioLLM/SenseVoiceSmall');

```

## 表结构说明

| 表名 | 用途 | 关键字段说明 |
| --- | --- | --- |
| `yn_news` | 支付资讯 | `yn_category` 资讯分类，`yn_publish_date` 发布日期 |
| `yn_gallery` | 生活服务图文 | `yn_image` 图片地址，`yn_desc` 场景描述 |
| `yn_kb_files` | 知识库文件 | `yn_status` 解析状态，`yn_source` 上传/内置 |
| `yn_kb_chunks` | 知识库分块 | `yn_file_id` 外键级联删除，`yn_seq` 分块序号 |
| `yn_chat_sessions` | AI 管家会话 | `yn_summary` 历史摘要，`yn_summary_upto_id` 摘要已覆盖到的消息 ID |
| `yn_chat_messages` | 会话消息 | `yn_role` 仅 user/assistant，`yn_session_id` 外键级联删除 |
| `yn_bill_records` | 账单结构化记录 | `yn_direction` 支出/收入，`yn_need_review` 是否需人工复核 |
| `yn_image_logs` | 票据识别日志 | `yn_extract` 结构化 JSON 原文 |
| `yn_speech_logs` | 语音助手日志 | `yn_text` 识别文字，`yn_intent_json` 意图 JSON |

## 设计说明（报告可引用）

1. **会话压缩字段**：`yn_summary` 保存早期对话摘要，`yn_summary_upto_id` 记录摘要已覆盖到的最后一条消息 ID。
   后端每次构造上下文时只发送「摘要 + 该 ID 之后的最近 8 条消息」，避免重复压缩，也不会把已摘要内容再发一遍。
2. **级联删除**：删除会话自动删除消息，删除知识文件自动删除分块，避免脏数据。
3. **测试数据业务化**：所有测试数据均围绕支付宝场景（余额宝、花呗、转账、缴费、票据、语音指令），
   便于演示与报告截图，不使用「测试1/测试2」这类无意义数据。
4. **唯一性与幂等**：内置知识文件使用固定 `yn_id` 1-8，便于分块 INSERT 引用；重建时先 `DROP TABLE` 保证可重复执行。

## 2026-12-05 追加：规范重构补充种子数据（执行顺序：在 yn_db.sql 整体导入时执行）

背景：按新 AGENTS.md 规则「每张表至少 8 条测试数据」，yn_chat_sessions 种子仅 2 条，本次补充 6 条会话（yn_id 3-8，含 DeepSeek/七牛双服务商）并为每个新会话补充 2 条消息（消息 yn_id 11-22）。以下 SQL 已同步写入 yn_db.sql，仅凭本文件或 yn_db.sql 均可在新机器重建。

INSERT INTO yn_chat_sessions (yn_id, yn_title, yn_provider, yn_summary, yn_summary_upto_id) VALUES
(3, '转账到银行卡多久到账', 'siliconflow', '', 0),
(4, '免密支付怎么关闭', 'siliconflow', '', 0),
(5, '生活缴费记录查询', 'qiniu', '', 0),
(6, '防止电信诈骗提醒', 'siliconflow', '', 0),
(7, '借呗额度与利率', 'qiniu', '', 0),
(8, '余额宝自动转入设置', 'qiniu', '', 0);

INSERT INTO yn_chat_messages (yn_id, yn_session_id, yn_role, yn_content, yn_provider) VALUES
(11, 3, 'user', '转账到银行卡多久到账？', NULL),
(12, 3, 'assistant', '转出到银行卡分快速到账与普通到账：快速到账一般 2 小时内，普通到账次日到账，具体额度与时效以支付宝页面显示为准。', 'siliconflow'),
(13, 4, 'user', '免密支付在哪里关闭？', NULL),
(14, 4, 'assistant', '可在「我的 - 支付设置 - 免密支付/自动扣款」中选择对应服务关闭，关闭后该服务再次扣款需要重新验证，以页面显示为准。', 'siliconflow'),
(15, 5, 'user', '帮我查一下这个月的水电缴费记录', NULL),
(16, 5, 'assistant', '打开「生活缴费」-「缴费记录」即可查看本月水电燃气缴费明细，金额与状态以账单页显示为准。', 'qiniu'),
(17, 6, 'user', '有人冒充客服让我转账到安全账户怎么办？', NULL),
(18, 6, 'assistant', '这是典型的电信诈骗话术，请勿转账。官方客服不会要求转账到"安全账户"，可拨打 95188 核实并举报。', 'siliconflow'),
(19, 7, 'user', '借呗的额度和利率是多少？', NULL),
(20, 7, 'assistant', '借呗额度与日利率由系统按信用情况评估，每个人不同，具体以「借呗」页面展示为准，请理性借贷。', 'qiniu'),
(21, 8, 'user', '余额宝可以设置工资自动转入吗？', NULL),
(22, 8, 'assistant', '可以在余额宝的「笔笔攒/自动转入」功能中设置发薪日自动转入计划，金额与周期可自定义，以页面功能显示为准。', 'qiniu');
-- ---------------------------------------------------------------------
-- 8. 后台管理员表 + 登录令牌表（2026-12-08 新增，鉴权拦截使用）
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS yn_admin_users (
  yn_id INT AUTO_INCREMENT PRIMARY KEY COMMENT '管理员ID',
  yn_username VARCHAR(50) NOT NULL UNIQUE COMMENT '登录账号',
  yn_password_hash CHAR(64) NOT NULL COMMENT 'sha256(盐+密码) 密文',
  yn_salt VARCHAR(32) NOT NULL COMMENT '盐值',
  yn_created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='后台管理员表';

CREATE TABLE IF NOT EXISTS yn_admin_tokens (
  yn_id INT AUTO_INCREMENT PRIMARY KEY COMMENT '令牌ID',
  yn_token CHAR(48) NOT NULL UNIQUE COMMENT '令牌',
  yn_user_id INT NOT NULL COMMENT '管理员ID',
  yn_expire_at DATETIME NOT NULL COMMENT '过期时间',
  KEY idx_user (yn_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='后台登录令牌表';

-- 测试管理员账号：admin / admin123（sha256('yn531salt'+'admin123')）
INSERT INTO yn_admin_users (yn_username, yn_password_hash, yn_salt) VALUES
('admin', 'af7a6bf570c35e891ee17ad86b2e78c9cd3d3524b2e10489f951678179acd7d5', 'yn531salt');

-- ---------------------------------------------------------------------
-- 9. 前台用户表 + 用户登录令牌表（2026-12-08 新增，登录注册真实接口使用）
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS yn_users (
  yn_id INT AUTO_INCREMENT PRIMARY KEY COMMENT '用户ID',
  yn_phone CHAR(11) NOT NULL UNIQUE COMMENT '手机号',
  yn_password_hash CHAR(64) NOT NULL COMMENT 'sha256(盐+密码) 密文',
  yn_salt VARCHAR(32) NOT NULL COMMENT '盐值',
  yn_nickname VARCHAR(50) NOT NULL DEFAULT '' COMMENT '昵称',
  yn_created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '注册时间'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='前台用户表';

CREATE TABLE IF NOT EXISTS yn_user_tokens (
  yn_id INT AUTO_INCREMENT PRIMARY KEY COMMENT '令牌ID',
  yn_token CHAR(48) NOT NULL UNIQUE COMMENT '令牌',
  yn_user_id INT NOT NULL COMMENT '用户ID',
  yn_expire_at DATETIME NOT NULL COMMENT '过期时间',
  KEY idx_user (yn_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户登录令牌表';

-- 测试用户 8 个：密码统一 yn123456（sha256('yn531salt'+'yn123456')，每个用户注册时实际为随机盐，此处预置统一盐便于重建）
INSERT INTO yn_users (yn_phone, yn_password_hash, yn_salt, yn_nickname) VALUES
('13000000001', '617cea4da8ec96dc0e1747d533171c56bbb946c68d7be9f91261eafd16530761', 'yn531salt', '张伟'),
('13000000002', '617cea4da8ec96dc0e1747d533171c56bbb946c68d7be9f91261eafd16530761', 'yn531salt', '李娜'),
('13000000003', '617cea4da8ec96dc0e1747d533171c56bbb946c68d7be9f91261eafd16530761', 'yn531salt', '王强'),
('13000000004', '617cea4da8ec96dc0e1747d533171c56bbb946c68d7be9f91261eafd16530761', 'yn531salt', '刘敏'),
('13000000005', '617cea4da8ec96dc0e1747d533171c56bbb946c68d7be9f91261eafd16530761', 'yn531salt', '陈杰'),
('13000000006', '617cea4da8ec96dc0e1747d533171c56bbb946c68d7be9f91261eafd16530761', 'yn531salt', '杨洋'),
('13000000007', '617cea4da8ec96dc0e1747d533171c56bbb946c68d7be9f91261eafd16530761', 'yn531salt', '赵磊'),
('13000000008', '617cea4da8ec96dc0e1747d533171c56bbb946c68d7be9f91261eafd16530761', 'yn531salt', '孙丽');
