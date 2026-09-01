/* schedule.js — 排班表。
   一份很小的本地配置：周几排哪几个项目。不同步——为 7×5 个开关
   加一张云端表和一条同步流水线不划算，换设备重填不到一分钟。
   周一 = 1，周日 = 7。
*/

import { ITEM_KEYS } from "./daily-store.js";

const LS_KEY = "river_daily_schedule";
const LS_VER = "river_daily_schedule_v";
/* 改了 DEFAULT 就把这个加一。存量值的版本对不上就会被丢掉，
   否则新默认值对已经用过这个 app 的设备永远不生效。 */
const VERSION = "2";

/* 跟 Google 日历上那份「学期学习地图」对齐（2026-09）：
   背词 = 每天的「英语专项」；读课件 = 每天的深度整理块／预习／查漏，周日只有弹性缓冲所以空着；
   健身 = 周四那个独立块，其余靠「弹性机动·健身补位」；写作 = 周四晚和周六的小红书；
   看片 = 周六的拉片固定时段；西语日历上原本没有，现另建了周六周日早上的重复事件。 */
export const DEFAULT = {
  1: ["vocab", "reading", "fitness"],
  2: ["vocab", "reading"],
  3: ["vocab", "reading", "fitness"],
  4: ["vocab", "reading", "writing", "fitness"],
  5: ["vocab", "reading", "fitness"],
  6: ["vocab", "reading", "writing", "spanish", "movie"],
  7: ["vocab", "spanish"]
};

let cache = null;

function clean(raw) {
  const out = {};
  for (let d = 1; d <= 7; d++) {
    const list = Array.isArray(raw && raw[d]) ? raw[d] : [];
    // 只保留认得的项目，并按固定顺序排列，界面才不会跳来跳去
    out[d] = ITEM_KEYS.filter(k => list.includes(k));
  }
  return out;
}

export function get() {
  if (cache) return cache;
  let raw = null;
  try {
    // 版本不符就当没存过：七行开关重填不到一分钟，
    // 留着旧值的代价是新的 DEFAULT 永远看不见。
    if (localStorage.getItem(LS_VER) === VERSION) raw = JSON.parse(localStorage.getItem(LS_KEY));
  } catch (e) {}
  cache = raw ? clean(raw) : clean(DEFAULT);
  return cache;
}

function save() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(cache));
    localStorage.setItem(LS_VER, VERSION);
  } catch (e) {}
}

export function forDay(dow) { return get()[dow] || []; }

export function forDate(dateStr) { return forDay(dowOf(dateStr)); }

export function setDay(dow, items) {
  get();
  cache[dow] = ITEM_KEYS.filter(k => items.includes(k));
  save();
  return cache[dow];
}

/** 开或关某天的某个项目，返回该天最新的项目列表 */
export function toggle(dow, item) {
  const cur = forDay(dow);
  return setDay(dow, cur.includes(item) ? cur.filter(k => k !== item) : cur.concat([item]));
}

/** "YYYY-MM-DD" -> 1..7。JS 的 getDay() 里周日是 0，这里换成 7。 */
export function dowOf(dateStr) {
  const d = new Date(dateStr + "T12:00:00");
  const n = d.getDay();
  return n === 0 ? 7 : n;
}
