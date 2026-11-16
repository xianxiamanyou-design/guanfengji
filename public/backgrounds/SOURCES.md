# 内置背景素材出处

三张内置背景都是**公有领域（Public domain）宋画**的高清扫描，取自 Wikimedia Commons。
本站只做两步处理：**裁切**（取局部）与**调淡**（提亮 + 去饱和），让它压在宣纸底色上不抢文字。
处理参数与裁切坐标写在 `scripts/build-backgrounds.mjs`，可原样复现。

| 文件 | 画作 | 作者与年代 | 藏地 | Commons 文件页 |
| --- | --- | --- | --- | --- |
| `xishan.jpg` | 《溪山行旅图》局部 | 北宋 范宽 | 台北故宫博物院 | [谿山行旅图轴…台北故宫博物院藏.jpg](https://commons.wikimedia.org/wiki/File%3A%E8%B0%BF%E5%B1%B1%E8%A1%8C%E6%97%85%E5%9B%BE%E8%BD%B4.%E6%BA%AA%E5%B1%B1%E8%A1%8C%E6%97%85%E5%9B%BE.%E5%AE%8B.%E8%8C%83%E5%AE%BD.%E7%BB%A2%E6%9C%AC%E6%B5%85%E8%AE%BE%E8%89%B2.%E5%8F%B0%E5%8C%97%E6%95%85%E5%AE%AB%E5%8D%9A%E7%89%A9%E9%99%A2%E8%97%8F.jpg) |
| `zaochun.jpg` | 《早春图》局部 | 北宋 郭熙 | 台北故宫博物院 | [Guo Xi - Early Spring (large).jpg](https://commons.wikimedia.org/wiki/File%3AGuo_Xi_-_Early_Spring_%28large%29.jpg) |
| `qingyuan.jpg` | 《溪山清远图》局部 | 南宋 夏圭 | 台北故宫博物院 | [Xia Gui - Pure and Remote View of Streams and Mountains - right half.jpg](https://commons.wikimedia.org/wiki/File%3AXia_Gui_-_Pure_and_Remote_View_of_Streams_and_Mountains_-_right_half.jpg) |

《早春图》与《溪山清远图》两个 Commons 文件页的来源字段直接指向台北故宫官网藏品页（npm.gov.tw）；
《溪山行旅图》所用扫描件的来源字段指向 shuge.org，文件名与画作本身的唯一藏地均为台北故宫博物院。

## 为什么不用台北故宫 Open Data 原站

`theme.npm.edu.tw/opendata/` 在本机实测连不上（HTTP 000，连接耗时 0，25 秒超时），
所以改走 Commons 上同画的公有领域扫描件。**北京故宫「名画记」（minghuaji.dpm.org.cn）明确禁止商用，不能用。**

## 怎么重新生成

```bash
node .cache/fetch-paintings.mjs --download   # 取溪山行旅图（Google Art Project 版）与早春图
node .cache/pick-third.mjs --download        # 取台北故宫藏本溪山行旅图与夏圭手卷缩图
curl -o .cache/paintings/qingyuan-full.jpg \
  https://upload.wikimedia.org/wikipedia/commons/4/4e/Xia_Gui_-_Pure_and_Remote_View_of_Streams_and_Mountains_-_right_half.jpg
node scripts/build-backgrounds.mjs           # 裁切 + 调淡 → public/backgrounds/
node scripts/build-backgrounds.mjs --preview # 只输出叠在宣纸上的观感对照图，不覆盖正式产物
```

前两个脚本在 gitignored 的 `.cache/` 里（项目文件不出仓库），源图不入库；入库的只有处理后的三张 JPEG。

## 换图之后必须做的事

1. `public/sw.js` 的 `VERSION` 升一位——文件名不变而内容变了，老读者会一直看到旧缓存。
2. `src/site.config.ts` 的 `backgrounds[].credit` / `creditUrl` 同步改，页脚与设置页的署名都取自这里。
3. 本文件同步改。

## 曾经用过的占位图

2026-10 至 2026-11-16 期间，三张背景是 AI 生成的示例图（`xishan` / `zaochun` / `fuchun`），页脚当时如实标注为「AI 生成示例图」。
现已全部替换为上表的真画；`fuchun` 这一档位改名为 `qingyuan`，旧的本机选择会自动回落到默认背景。