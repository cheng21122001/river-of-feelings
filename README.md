# 第无数次踏入同一条河流

一个记录心情的 PWA。每天选「快乐 / 平静 / 不妙」，写一句话（或者不写）。
记录汇成一条河，也汇成一张一年的日历。

- 本地优先：记录存在设备上（IndexedDB），装到主屏后完全离线可用
- 登录后跨设备同步（Supabase）；不登录也能用，只是不出这台设备

## 装到手机上

用手机浏览器打开网址 → 分享 → **添加到主屏幕**。之后它全屏运行，没有地址栏，断网也能记。

## 本地跑

```
python3 -m http.server 5173
```

然后打开 http://localhost:5173

## 结构

```
index.html              外壳：河 / 历 / 我 三页 + 底部导航
app.css
js/store.js             IndexedDB、从旧版 localStorage 迁移
js/calendar.js          年度网格（12 个月方阵）
js/digest.js            月份名、「历」页顶部那行数字
js/entries.js           记录卡片：编辑、删除、撤销
js/ui.js                toast、底部抽屉
js/app.js               启动、路由、各页装配
js/config.js            Supabase URL 与 anon key（公开值，靠 RLS 保护）
js/cloud.js             登录、拉取、上传
js/sync.js              何时同步、怎么合并
js/daily-store.js       日课记录：IndexedDB daily store
js/daily.js             日课界面：河页打卡、我页统计
js/calendar-marks.js    「历」页的课表标注：读下面那份静态快照
data/calendar-marks.json 上课日 / 公众假期 / 学期区间，从 Google 日历导出
js/vendor/supabase.js   Supabase 客户端（本地放置，CDN 版离线时用不了）
docs/daily_logs.sql     日课表的建表语句与行级权限
docs/brief_digest.sql   给 morning brief 读的只读摘要函数
sw.js                   离线缓存
tools/make-icons.mjs    生成图标（node tools/make-icons.mjs）
artifact.html           旧版单文件存档，不再维护
```

## 同步是怎么合的

- 顺序固定「先拉后推」。拉下来的**不覆盖**本地未推送的改动，随后本地改动被推上去覆盖云端——同一条记录在两台设备都改过时，**后同步的那台赢**。不比较两台设备的钟。
- 删除不真删，只把 `deleted` 标成 true（墓碑）。否则在 A 设备删掉一条，B 设备一同步又会把它捞回来。
- 每条记录带一个本地 `dirty` 标记，推送成功才清掉。断网期间照记，联网后自动补传。
- 首次登录会把这台设备已有的记录全部标为待传，并入该账号；换成另一个账号登录则先清空本地再全量拉，避免把上一个人的记录混进去。

数据库那张表的建表语句和行级权限策略见 `docs/`（或 Supabase 项目里的 SQL Editor 历史）。**行级权限是安全的关键**：anon key 是公开值，谁都能拿到，但策略限定「只能读写 `auth.uid()` 等于自己的行」，所以拿到 key 也读不到别人的记录。

心情和日课是两条独立的流水线，合并规则完全相同。换账号时两套数据必须一起清空重拉——漏掉任何一套都会让上一个账号的记录残留在新账号里。

## 跟日历和 morning brief 的连接

三条线，方向各不相同。

**日历 → 「历」页。** `data/calendar-marks.json` 是一份静态快照：上课日、新加坡公众假期、学期区间。
格子上上课日画左上角一竖，公众假期换一层斜纹底。**不在浏览器里连 Google**——那要一整套 OAuth，
为了两个记号不值得，而且离线时也得画得出来。学期换了就重新导一份，取不到文件时全部标注为空，日历照常画。

**river → morning brief。** brief 跑在 Anthropic 云端，读不到本机文件，只能走网络。
`docs/brief_digest.sql` 在 Supabase 里建一个 `security definer` 函数，凭一个 token 换回
**最近七天的心情标签、每天的日课项、连续天数**——没有 note 正文，没有写权限。
app 一行代码都不用改。云端一条 GET 就能取：

```
https://<project>.supabase.co/rest/v1/rpc/brief_digest?apikey=<anon>&p_token=<token>
```

anon key 本来就是公开值，真正的秘密只有 token。token 泄露的最坏后果是别人看到七天的心情统计，
换 token 就是删一行插一行。**digest 算的是云端数据**，只有 app 同步过才是新的——
两天没开 app，brief 就会说昨天没记录，那是事实不是故障。

**日课本身不排班。**「河」页每天列出全部六项，做了就点一下。哪天该做什么由日历决定——
日历上那份「学期学习地图」本来就把背词（英语专项）、读课件（深度整理块）、健身、写作（小红书）
都排好了，app 里再维护一份 7×5 的排班表是重复的第二个真相源，所以删掉了。

## 改完之后

**改了任何静态文件，必须把 `sw.js` 顶部的 `VERSION` 加一**，否则用户的浏览器会一直用缓存里的旧版本，你的改动不会生效。

## 数据格式

```js
{ id, date: "YYYY-MM-DD", ts, mood: "happy"|"calm"|"low", note, editedTs?, backfilled? }
```

和旧版单文件版本完全一致。

日课记录：

```js
{ id, date: "YYYY-MM-DD", ts, item: "vocab"|"reading"|"writing"|"spanish"|"fitness",
  editedTs?, deleted?, dirty? }
```

一条记录只说明「这一天这个项目做了」。没有时长、没有备注——刻意的，不把一天折算成数字。

`movie`（电影）2026-09-01 从「河」页的列表里拿掉了——看电影是休闲，不是日课。
但它在 `daily-store.js` 的 `ITEMS` 里**必须保留定义**：`valid()` 靠那张表过滤，
删掉会让已有的电影记录在下次加载时被静默丢弃。要下线一个项目，只从 `ITEM_KEYS` 里移除。

曾经有一份存在 `localStorage.river_daily_schedule` 的 7×5 排班表，2026-09-01 删掉了：
哪天做什么日历上已经排了，app 里再存一份就是第二个真相源。旧设备上那个 key 不再被读取，留着无害。
