全程用中文回复我。

## 任务
给抖音兴趣卡「逐字猜歌名」填入真实歌词，并移除全部测试歌。歌词由我分批粘贴给你（歌名、歌手、歌词）。版权风险由我承担，这是 2026-12-08 定的。你只负责整理格式、校验和上线，**不要自己凭记忆写或补任何真实歌词**。歌词缺了、看不清或疑似有错，就问我，不要自己补。

## 项目信息
- 本地目录：`E:\codes\dy-interest-card\lyric-guess`。不是 git 仓库，改动用 interest-card-cli 同步到沙箱。
- projectId `card_7717167146234170163_ext`，conversation `conv_f9448c67-429e-41d2-920e-5423396cdc36_ext`。
- 开工前先看两样东西：
  - 记忆文件 `lyric-guess-card-project.md`；
  - 设计文档 `E:\codes\dy-interest-card\docs\superpowers\specs\2026-12-08-lyric-guess-card-design.md`。
- 常用命令（在项目目录执行）：
  - 同步：`interest-card-cli push --caller-agent=claude-code --caller-model=claude-opus-5-5 --json`
  - 校验：`interest-card-cli verify --json`。偶尔调用本身失败，重试一次即可。
  - 真机二维码：`interest-card-cli preview --json`。偶尔返回 ok:false，重试即可；有效期 24 小时。
  - 沙箱浏览器截图：必须带 `--conversation-id conv_f9448c67-429e-41d2-920e-5423396cdc36_ext`，否则打开的是错误的会话。
  - 日志：`interest-card-cli logs`，只显示最近 200 行。
- 本地测试：`node --test --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "server/test/*.test.ts" "opencard/test/*.test.ts"`，目前 83 个全部通过。
- 发二维码时，除了用 `cmd //c start "" <png路径>` 在电脑上打开图片，还要在回复里贴一份文字版二维码，我常在终端里直接扫。
  - 渲染脚本在 `$TEMP/qrgen/render.cjs`，从 preview 的 JSON 里取 qrContent。
  - 脚本不在了就重建：在 `$TEMP/qrgen` 里 `npm i qrcode@1`，用 `QR.create(text,{errorCorrectionLevel:'L'})`，按深色终端背景用 ▀▄█ 半块字符渲染。

## 题库规则
题库在 `server/src/lyrics/bank/songs.ts`，说明在 `server/src/lyrics/README.md`，校验函数是 `server/src/lyrics/lyric-engine.ts` 里的 `validateSongs`。
- 格式：每首歌是 `{ id, title, artist, lyrics }`。lyrics 用反引号包住，一行一句，空行会被忽略。
- `id`：
  - 只用小写字母、数字、连字符，最长 32 位，不能重复；
  - 不能用 `test-` 开头；
  - 上线后不能改，因为对局记录靠它找歌；
  - 建议按 `song-001`、`song-002` 递增编号。
- 歌名、歌手：各自单行，不超过 20 个字符。
- 歌词：
  - 至少 4 行、至少 20 个可遮字符，单行不超过 60 个字符；
  - 至少有 2 个不在歌名、歌手里的不同字，否则开局没法揭字；
  - 不能含反引号、`${`、反斜杠。
- 可遮字符：汉字、字母、数字（含〇）会被遮成方块；标点、空格原样显示。
- 整理时可以做的：
  - 去掉「作词/作曲/编曲」这类署名行和时间轴标记；
  - 超过 60 个字符的行，在标点处断开；
  - 每一处改动都要告诉我。
- 每日一首：按 id 排序后取「天数 mod 歌曲数」。增删歌曲会马上改变当天的歌，填完后列出未来 7 天的轮换给我看。

## 要做的事
1. 等我粘贴歌词。我可能分好几批给；每批整理进 songs.ts，跑测试，告诉我校验结果。
2. 删除全部 6 首 `test-demo-*` 原创测试歌。还要删掉 `server/test/generate-test-songs.ts`：这个脚本会用随机字覆盖整个题库，留着有风险。最后确认题库里没有任何 `test-` 开头的 id。
3. 更新 `songs.ts` 文件头注释和 README，去掉「下面是测试歌」之类的过时说明。
4. 跑本地测试，然后 push、verify，生成真机二维码让我试玩。
5. 我确认没问题后，你再问我：「版本号 + 名称 + 简介」是否就用现在 `publish config` 里的？现在的名称是「逐字猜歌名」，简介是「歌名歌词全被遮住，每次猜一个字，猜中的字整首亮起，看你几次能猜出这首歌。」**拿到我明确同意后，才能执行 `publish submit`。**

## 不要动的东西
- 卡面（opencard，Lynx）的输入栏 `opencard/src/components/guess-bar.tsx` 已在真机上验证可用：
  - 不要给原生 Input 加 `maxlength`/`disabled`；
  - 不要让它的兄弟元素靠变化的 `key` 重建或播放动画，之前就是这样导致真机上点不开。
- 猜字在本地判定：被遮住的格子带有加密后的字键（`cellKey`），卡面和全屏页各有一份 `local-judge.ts`，用测试和服务端交叉校验。换题库不用改这部分。
- 每次只能猜一个字：服务端只收一个字；输入框不限长度，提交时只取第一个汉字、字母或数字。

## 其他提醒
第一张卡「历史常识小考」已上线。活动问卷要在 2026-12-18 23:59 前填写：https://bytedance.larkoffice.com/share/base/form/shrcnBc3uGPfcI1JKjVfWMdeeSh 。合适的时候提醒我一下。
