-- 历史常识小考：答卷表与得分分布表（可重复执行）
CREATE TABLE IF NOT EXISTS `quiz_session` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键',
  `paper_id` varchar(36) NOT NULL COMMENT '试卷 ID（UUID），即对外的 sessionId',
  `question_ids` json NOT NULL COMMENT '本局 10 个题号，按展示顺序',
  `answers` json NOT NULL COMMENT '本局 10 个作答选项下标',
  `score` tinyint unsigned NOT NULL DEFAULT 0 COMMENT '得分 0-10',
  `title` varchar(8) NOT NULL DEFAULT '' COMMENT '科举称号',
  `rank_type` varchar(16) NOT NULL DEFAULT '' COMMENT '排名类型：ordinal 或 percentile',
  `rank_value` int unsigned NOT NULL DEFAULT 0 COMMENT '名次序号或百分比',
  `user_key` varchar(128) NOT NULL DEFAULT '' COMMENT '匿名用户标识，取不到为空串',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间（交卷时间）',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最后更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_paper_id` (`paper_id`),
  KEY `idx_user_key_create_time` (`user_key`, `create_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='历史常识小考答卷';

CREATE TABLE IF NOT EXISTS `quiz_score_stats` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键',
  `score` tinyint unsigned NOT NULL COMMENT '得分 0-10',
  `cnt` int unsigned NOT NULL DEFAULT 0 COMMENT '该得分的已交卷答卷数',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最后更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_score` (`score`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='历史常识小考得分分布（11 行静态表）';

INSERT IGNORE INTO `quiz_score_stats` (`score`, `cnt`) VALUES
  (0, 0), (1, 0), (2, 0), (3, 0), (4, 0), (5, 0), (6, 0), (7, 0), (8, 0), (9, 0), (10, 0);
