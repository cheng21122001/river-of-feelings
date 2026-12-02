/* calendar.js — 一年的样子：12 个月方阵。
   格子只画当天记了几条，越多越深。心情不上格子，点开那天再看。
*/

import { todayStr } from "./store.js";
import { MONTHS } from "./digest.js";
import { esc } from "./ui.js";

const WD = ["一", "二", "三", "四", "五", "六", "日"];

/**
 * @param {HTMLElement} container
 * @param {number} year
 * @param {Array} list 该年的全部心情记录
 * @param {Function} onDayClick (dateStr) => void
 */
export function renderYear(container, year, list, onDayClick) {
  const byDate = new Map();
  list.forEach(e => {
    if (!byDate.has(e.date)) byDate.set(e.date, []);
    byDate.get(e.date).push(e);
  });

  const today = todayStr();
  const html = [];

  for (let m = 0; m < 12; m++) {
    const monthEntries = list.filter(e => Number(e.date.slice(5, 7)) === m + 1);
    html.push(monthHTML(year, m, byDate, today, monthEntries));
  }

  container.innerHTML = html.join("");

  container.querySelectorAll(".cell[data-date]").forEach(btn => {
    btn.onclick = () => onDayClick(btn.dataset.date);
  });
}

function monthHTML(year, m, byDate, today, monthEntries) {
  const first = new Date(year, m, 1);
  const daysInMonth = new Date(year, m + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;   // 周一起始

  const days = new Set(monthEntries.map(e => e.date)).size;
  const total = monthEntries.length;

  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span class="cell pad"></span>');

  for (let d = 1; d <= daysInMonth; d++) {
    const date = year + "-" + String(m + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0");
    const isFuture = date > today;

    if (isFuture) {
      // 未来的日子不画格子，只留位置
      cells.push('<span class="cell future"></span>');
      continue;
    }

    const n = (byDate.get(date) || []).length;
    const cls = ["cell", "lvl" + Math.min(4, n)];
    if (date === today) cls.push("today");

    cells.push(
      '<button class="' + cls.join(" ") + '" data-date="' + date + '" aria-label="' +
      esc(date + (n ? "，" + n + " 条" : "，没有记录")) + '"></button>'
    );
  }

  return '<section class="month">' +
    '<div class="m-head"><h4>' + MONTHS[m] + "</h4>" +
      (days ? '<span class="m-count">' + days + " 天 · " + total + " 条</span>" : "") + "</div>" +
    '<div class="m-wd">' + WD.map(w => "<span>" + w + "</span>").join("") + "</div>" +
    '<div class="m-grid">' + cells.join("") + "</div>" +
    "</section>";
}
