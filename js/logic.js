/* 纯业务逻辑：不碰 DOM，方便测试 */
import {
  FOODS, EX_MAP, INTENSITIES, EXPENSE_KEYWORDS, INCOME_KEYWORDS,
  STUDY_BAD, STUDY_GOOD, STUDY_NEUTRAL,
} from './data.js';

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const sum = (arr, f = (x) => x) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0);

/* ---------- 饮食分（满分 70） ---------- */
export function dietScore(meals = [], target = 2000) {
  const total = Math.round(sum(meals, (m) => m.kcal));
  const count = meals.length;
  if (!count) {
    return { score: 0, total: 0, ratio: 0, cal: 0, veg: 0, protein: 0, coverage: 0, penalty: 0, count: 0 };
  }
  const tgt = Number(target) > 0 ? Number(target) : 2000;
  const ratio = total / tgt;
  let cal;
  if (ratio <= 0.35) cal = 4;
  else if (ratio < 0.6) cal = 10;
  else if (ratio < 0.8) cal = 18;
  else if (ratio <= 1.15) cal = 25;
  else if (ratio <= 1.35) cal = 18;
  else if (ratio <= 1.6) cal = 10;
  else cal = 4;

  const tags = new Set();
  meals.forEach((m) => (m.tags || []).forEach((t) => tags.add(t)));
  const veg = (tags.has('蔬菜') || tags.has('水果')) ? 15 : 4;
  const protein = (tags.has('蛋白') || tags.has('乳制品')) ? 15 : 6;
  const types = new Set(meals.map((m) => m.mealType));
  const covered = ['breakfast', 'lunch', 'dinner'].filter((t) => types.has(t)).length;
  const coverage = Math.round((15 * covered) / 3);

  let penalty = 0;
  if (tags.has('油炸')) penalty += 6;
  if (tags.has('甜食')) penalty += 5;
  if (tags.has('含糖饮料')) penalty += 5;
  if (tags.has('加工肉')) penalty += 4;
  penalty = Math.min(20, penalty);

  const score = clamp(Math.round(cal + veg + protein + coverage - penalty), 0, 70);
  return { score, total, ratio, cal, veg, protein, coverage, penalty, count };
}

/* ---------- 运动分（满分 30） ---------- */
export function exerciseScore(exercises = []) {
  const min = sum(exercises, (e) => e.minutes);
  if (!min) return 0;
  if (min < 10) return 8;
  if (min < 20) return 14;
  if (min < 30) return 20;
  if (min < 45) return 25;
  if (min < 60) return 28;
  return 30;
}

export function healthScore(meals = [], exercises = [], target = 2000) {
  const diet = dietScore(meals, target);
  const eScore = exerciseScore(exercises);
  const total = clamp(Math.round(diet.score + eScore), 0, 100);
  const danger = total < 50 || diet.score < 25;
  return {
    total,
    diet,
    exercise: {
      score: eScore,
      minutes: Math.round(sum(exercises, (e) => e.minutes)),
      kcal: Math.round(sum(exercises, (e) => e.kcal)),
    },
    danger,
  };
}

export function scoreText(total) {
  if (total >= 85) return '今天状态很好';
  if (total >= 70) return '还不错，再动一动更好';
  if (total >= 50) return '及格，明天可以更好';
  return '有点危险，先照顾好自己';
}

/* ---------- 运动热量 ---------- */
export function calcExerciseKcal({ type, minutes, intensity = '正常', weight = 65 }) {
  const ex = EX_MAP.get(type) || EX_MAP.get('其他');
  const item = INTENSITIES.find((i) => i.key === intensity) || INTENSITIES[1];
  const m = Math.max(0, Number(minutes) || 0);
  const w = Number(weight) > 0 ? Number(weight) : 65;
  return Math.round((ex.met * w * (m / 60)) * item.factor);
}

export function conversions(kcal, weight = 65) {
  const k = Math.max(0, Number(kcal) || 0);
  const w = Number(weight) > 0 ? Number(weight) : 65;
  return {
    rice: k / 200,          // 一碗米饭约 200 千卡
    milkTea: k / 350,       // 一杯奶茶约 350 千卡
    walkMin: Math.round(k / ((4.3 * w) / 60)), // 快走分钟数
  };
}

export function convertText(kcal, weight = 65) {
  const c = conversions(kcal, weight);
  if (c.rice < 0.3) return '还不到小半碗米饭';
  if (c.rice < 0.8) return `约 ${c.rice.toFixed(1)} 碗米饭`;
  if (c.rice < 1.05) return '约 1 碗米饭';
  return `约 ${c.rice.toFixed(1)} 碗米饭`;
}

/* ---------- 心愿测算 ---------- */
export function wishPlan({ price = 0, income = 0, fixed = 0 } = {}) {
  const p = Math.max(0, Number(price) || 0);
  const disposable = Math.max(0, (Number(income) || 0) - (Number(fixed) || 0));
  if (!p) return { disposable, months: 0, monthlySave: 0, daily: 0, possible: true };
  if (disposable <= 0) return { disposable, months: Infinity, monthlySave: 0, daily: 0, possible: false };
  const months = Math.max(1, Math.ceil(p / disposable));
  const monthlySave = p / months;
  const daily = Math.max(0, (disposable - monthlySave) / 30);
  return { disposable, months, monthlySave, daily, possible: true };
}

/* ---------- 豆包回答解析 ---------- */
export function parseDoubao(text) {
  const raw = String(text || '').replace(/\r/g, '\n');
  const parts = raw.split(/[\n,，;；。]+/).map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (const part of parts) {
    let s = part.replace(/^\s*(?:\d+\s*[.、)．]\s*)/, '');
    const kcalMatch = s.match(/(\d+(?:\.\d+)?)\s*(千卡|大卡|卡路里|kcal|千焦|kj|KJ)/i);
    let kcalVal = 0;
    if (kcalMatch) {
      kcalVal = Number(kcalMatch[1]);
      if (/千焦|kj/i.test(kcalMatch[2])) kcalVal = kcalVal / 4.184;
      kcalVal = Math.max(0, Math.round(kcalVal));
    }
    const gramMatch = s.match(/(\d+(?:\.\d+)?)\s*(克|g|G|毫升|ml|ML)/);
    const grams = gramMatch ? Number(gramMatch[1]) : null;
    let name = s
      .replace(/(\d+(?:\.\d+)?)\s*(千卡|大卡|卡路里|kcal|千焦|kj|KJ)/ig, '')
      .replace(/(\d+(?:\.\d+)?)\s*(克|g|G|毫升|ml|ML)/g, '')
      .replace(/[（(][^）)]*[)）]/g, '')
      .replace(/(大约|约|大概|左右|共计|合计|总计|热量|相当于|含)/g, '')
      .replace(/[:：=+\-~～]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!name && !kcalVal) continue;
    if (!name) name = '未识别食物';
    out.push({ name, grams, kcal: kcalVal, raw: part });
  }
  return out;
}

export function matchFood(name, foods = FOODS) {
  if (!name) return null;
  const n = String(name).replace(/\s/g, '');
  const exact = foods.find((f) => f.n === n);
  if (exact) return exact;
  const sorted = [...foods].sort((a, b) => b.n.length - a.n.length);
  return sorted.find((f) => n.includes(f.n) || f.n.includes(n)) || null;
}

/* 把豆包条目落成可编辑的食物条目 */
export function enrichParsed(items, weightFoods = FOODS) {
  return items.map((it) => {
    const food = matchFood(it.name, weightFoods);
    let grams = it.grams;
    let kcal = it.kcal;
    if (!grams && food) grams = food.s.g;
    if (!kcal && food && grams) kcal = Math.round((food.k * grams) / 100);
    return {
      name: food ? food.n : it.name,
      grams: grams || (food ? food.s.g : null),
      kcal: kcal || 0,
      tags: food ? food.t : [],
      foodName: food ? food.n : null,
    };
  });
}

/* ---------- 记账分类 ---------- */
export function categorize(text, kind = 'expense') {
  const s = String(text || '');
  if (!s) return '其他';
  const list = kind === 'income' ? INCOME_KEYWORDS : EXPENSE_KEYWORDS;
  for (const [cat, kws] of list) {
    for (const kw of kws) {
      if (s.includes(kw)) return cat;
    }
  }
  return '其他';
}

/* ---------- 今日计划 ---------- */
export function buildAutoPlan({ meals = [], transactions = [], exercises = [], studies = [] } = {}) {
  const mealTypes = new Set(meals.map((m) => m.mealType));
  return [
    { key: 'breakfast', label: '记录早餐', done: mealTypes.has('breakfast'), meta: '饮食' },
    { key: 'lunch', label: '记录午餐', done: mealTypes.has('lunch'), meta: '饮食' },
    { key: 'dinner', label: '记录晚餐', done: mealTypes.has('dinner'), meta: '饮食' },
    { key: 'money', label: '记一笔今天的账', done: transactions.length > 0, meta: '收支' },
    { key: 'sport', label: '动一动', done: exercises.length > 0, meta: '运动' },
    { key: 'study', label: '学一点东西', done: studies.length > 0, meta: '学习' },
  ];
}

export function studyInfo(count, hour = new Date().getHours()) {
  if (count > 0) return { tone: 'good', text: STUDY_GOOD };
  if (hour >= 18) return { tone: 'bad', text: STUDY_BAD };
  return { tone: 'neutral', text: STUDY_NEUTRAL };
}

export function studyStreak(studies = [], today) {
  const dates = new Set(studies.filter((s) => (s.content || '').trim()).map((s) => s.date));
  let cursor = dates.has(today) ? today : shiftDate(today, -1);
  let n = 0;
  while (dates.has(cursor)) {
    n++;
    cursor = shiftDate(cursor, -1);
  }
  return n;
}

function shiftDate(s, n) {
  const [y, m, d] = String(s).split('-').map(Number);
  const dt = new Date(y, m - 1, d + n);
  const p = (x) => String(x).padStart(2, '0');
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}

export function budgetInfo(spent, budget) {
  const b = Number(budget) || 0;
  const s = Number(spent) || 0;
  return {
    spent: s,
    budget: b,
    ratio: b > 0 ? s / b : 0,
    over: b > 0 && s > b,
    remaining: b - s,
  };
}

export function monthTotals(transactions = []) {
  let expense = 0;
  let income = 0;
  const byCat = new Map();
  transactions.forEach((t) => {
    const a = Number(t.amount) || 0;
    if (t.kind === 'income') income += a;
    else {
      expense += a;
      byCat.set(t.category || '其他', (byCat.get(t.category || '其他') || 0) + a);
    }
  });
  const categories = [...byCat.entries()]
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount);
  return { expense, income, balance: income - expense, categories };
}

export function totals(items, field) {
  return Math.round(sum(items, (x) => x[field]));
}
