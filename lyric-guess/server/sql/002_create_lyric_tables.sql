-- 逐字猜歌名：对局表与猜出分布表（可重复执行）
CREATE TABLE IF NOT EXISTS `lyric_session` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键',
  `session_id` varchar(36) NOT NULL COMMENT '对局 ID（UUID）',
  `mode` varchar(8) NOT NULL COMMENT '模式：daily 或 random',
  `puzzle_date` varchar(10) NOT NULL DEFAULT '' COMMENT '开局当天的北京时间日期 YYYY-MM-DD（每日一首的题目日期；随机对局记开局日期，2026-12-10 前的随机对局为空串）',
  `song_id` varchar(32) NOT NULL COMMENT '歌曲 id',
  `initial_chars` json NOT NULL COMMENT '开局揭开的字',
  `actions` json NOT NULL COMMENT '按先后记录的猜字与提示：[{type, chars}]',
  `guess_count` int unsigned NOT NULL DEFAULT 0 COMMENT '猜测次数（含提示）',
  `status` varchar(16) NOT NULL DEFAULT 'playing' COMMENT '状态：playing / solved / given_up',
  `rank_type` varchar(16) NOT NULL DEFAULT '' COMMENT '猜出时的排名类型：ordinal 或 percentile',
  `rank_value` int unsigned NOT NULL DEFAULT 0 COMMENT '名次序号或百分比',
  `user_key` varchar(128) NOT NULL DEFAULT '' COMMENT '平台用户标识，取不到为空串',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最后更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_session_id` (`session_id`),
  KEY `idx_user_key_create_time` (`user_key`, `create_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='逐字猜歌名对局';

CREATE TABLE IF NOT EXISTS `lyric_solve_stats` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '主键',
  `puzzle_key` varchar(48) NOT NULL COMMENT '统计口径：daily:YYYY-MM-DD 或 song:<id>',
  `guess_count` int unsigned NOT NULL COMMENT '猜出所用次数',
  `cnt` int unsigned NOT NULL DEFAULT 0 COMMENT '用该次数猜出的对局数',
  `create_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `update_time` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最后更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_puzzle_guess` (`puzzle_key`, `guess_count`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='逐字猜歌名猜出分布';
