# 单音与单击采样

播放器逐音触发 Emilyguitar 的 9 个电吉他单音，经 [guitar-samples.js](../guitar-samples.js) 处理延音与闷音。贝斯使用 8 个 Growlybass 实录单音。[鼓组](../drum-bank.js) 使用 Big Rusty 单次击打，[程序合成](../synthesis.js) 是无采样时的备选。

本目录仅含单件乐器采样，全部来源均以 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 发布。构建时电吉他、贝斯与鼓的单音作为独立文件输出，首次播放才解码。下列授权仅适用于这些采样。

| 文件 | 原始采样和处理 |
| --- | --- |
| `kick*`、`snare*`、`ghost`、`rim*` | [Karoryfer Samples 的 Big Rusty Drums](https://shop.karoryfer.com/pages/free-big-rusty-drums)，使用 [Audizer 发布的 Punchy 单击版](https://audizer.com/free-drum-kits/big-rusty/)。底鼓、军鼓取轻中重三层，军鼓边击另取两层。 |
| `hat*`、`open*`、`pedal*`、`ride*`、`bell*`、`crashL*`、`crashR*` | 同一鼓组的 Closed Hat、Open Hat、Pedal Hat、Ride、Ride Bell、Crash、Sizzle Crash。镲帽单独用两层，其他每种取三层。 |
| `tom1*`、`tom2*`、`floor*` | 同一鼓组的 Tom 14、Tom 15、Tom 18，按舞台高、中、落地通鼓分配并调音。实录鼓组与舞台显示的品牌、口径并不完全相同。 |
| `g数字.mp3` | [Emilyguitar v1.001](https://github.com/sfzinstruments/karoryfer.emilyguitar/tree/v1.001)，使用 `notes/*_f_rr1.wav` 的单音。 |
| `b数字.mp3` | [Growlybass v1.002](https://github.com/sfzinstruments/karoryfer.growlybass/tree/v1.002)，使用 `sustain/*_f_rr1.wav` 的单音。 |

[Karoryfer 免费采样库与许可](https://shop.karoryfer.com/pages/free-samples) · [Audizer 原始 WAV 包和 LICENSE.txt](https://audizer.com/sample-packs/big-rusty-wav.zip)

从各采样中保留攻击段和自然衰减，裁掉起始空白，单声道重采样至 44.1 kHz，校准响度，尾部淡出，编码为 128 kbps MP3。Web Audio 在每次接触时选取力度层、音高和声像。开镲余音会在合镲时收住。可选的贝斯与吉他按时间线逐音触发。未包含歌曲的母带、伴奏音轨或人声录音。
