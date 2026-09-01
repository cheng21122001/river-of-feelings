/* calendar-marks.js — 「历」页格子上的课表标注。

   数据是一份静态快照（data/calendar-marks.json），从 Google 日历导出后提交进仓库。
   不在浏览器里连 Google：那需要一整套 OAuth，为了在格子上点两个记号不值得，
   而且离线时照样要能画。学期换了就重新导一次。

   取不到文件时全部返回空——标注是锦上添花，没有它日历照常画。
*/

let marks = { terms: [], classDays: new Set(), holidays: {} };
let loaded = false;

export async function load() {
  if (loaded) return marks;
  loaded = true;
  try {
    const res = await fetch("data/calendar-marks.json");
    if (!res.ok) throw new Error(res.status);
    const raw = await res.json();
    marks = {
      terms: Array.isArray(raw.terms) ? raw.terms : [],
      classDays: new Set(Array.isArray(raw.classDays) ? raw.classDays : []),
      holidays: raw.holidays && typeof raw.holidays === "object" ? raw.holidays : {}
    };
  } catch (e) {
    // 保持空标注，不打断启动
  }
  return marks;
}

export function isClassDay(date) { return marks.classDays.has(date); }

/** 返回假期名，不是假期则返回 null */
export function holidayOf(date) { return marks.holidays[date] || null; }

/** 返回该日期所属学期的名字，不在任何学期内则返回 null */
export function termOf(date) {
  const t = marks.terms.find(t => t.start <= date && date <= t.end);
  return t ? t.label : null;
}

/** 「历」页有没有值得画的标注——一条都没有时图例就不必出现 */
export function hasAny() {
  return marks.classDays.size > 0 || Object.keys(marks.holidays).length > 0;
}
