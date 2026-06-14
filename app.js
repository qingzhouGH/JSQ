const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const state = {
  expression: "",
  history: JSON.parse(localStorage.getItem("mi-calc-history") || "[]"),
  category: "length",
};

const units = {
  length: { 米: 1, 千米: 1000, 厘米: 0.01, 毫米: 0.001, 英寸: 0.0254, 英尺: 0.3048, 码: 0.9144, 海里: 1852 },
  area: { 平方米: 1, 平方千米: 1e6, 平方厘米: 0.0001, 公顷: 10000, 亩: 666.6666667, 平方英尺: 0.092903 },
  volume: { 升: 1, 毫升: 0.001, 立方米: 1000, 加仑: 3.785411784, 品脱: 0.473176 },
  mass: { 千克: 1, 克: 0.001, 毫克: 1e-6, 吨: 1000, 磅: 0.45359237, 盎司: 0.0283495 },
  speed: { "米/秒": 1, "千米/时": 0.277777778, "英里/时": 0.44704, 节: 0.514444 },
  time: { 秒: 1, 分钟: 60, 小时: 3600, 天: 86400, 周: 604800 },
  temperature: { 摄氏度: "c", 华氏度: "f", 开尔文: "k" },
  currency: { 人民币: 1, 美元: 7.2, 欧元: 8.25, 英镑: 9.7, 日元: 0.05, 港币: 0.92, 韩元: 0.0052, 新加坡元: 5.62, 澳元: 4.72, 加拿大元: 5.28 },
};

const pageTitles = { calculator: "计算器", mortgage: "房贷计算", convert: "单位换算", tools: "实用工具" };
const expressionEl = $("#expression");
const resultEl = $("#result");

function formatNumber(value, maxDigits = 10) {
  if (!Number.isFinite(value)) return "错误";
  if (Math.abs(value) > 1e12 || (Math.abs(value) < 1e-8 && value !== 0)) return value.toExponential(8).replace(/\.?0+e/, "e");
  return Number(value.toPrecision(maxDigits)).toLocaleString("zh-CN", { maximumFractionDigits: 10, useGrouping: false });
}

function tokenize(input) {
  const normalized = input.replace(/×/g, "*").replace(/÷/g, "/").replace(/π/g, String(Math.PI)).replace(/\be\b/g, String(Math.E));
  const tokens = normalized.match(/(?:\d+\.?\d*|\.\d+)|(?:asin|acos|atan|sin|cos|tan|sqrt|log|ln)|[()+\-*/^%]/g) || [];
  if (tokens.join("") !== normalized.replace(/\s/g, "")) throw new Error("invalid");
  return tokens;
}

function evaluate(input) {
  if (!input) return 0;
  const tokens = tokenize(input);
  let pos = 0;
  const peek = () => tokens[pos];
  const take = () => tokens[pos++];
  const primary = () => {
    const token = take();
    if (token === "(") {
      const value = addSub();
      if (take() !== ")") throw new Error("parenthesis");
      return value;
    }
    if (token === "+") return primary();
    if (token === "-") return -primary();
    if (/^(sin|cos|tan|asin|acos|atan|sqrt|log|ln)$/.test(token || "")) {
      if (take() !== "(") throw new Error("function");
      const value = addSub();
      if (take() !== ")") throw new Error("function");
      const radians = value * Math.PI / 180;
      const fns = {
        sin: () => Math.sin(radians), cos: () => Math.cos(radians), tan: () => Math.tan(radians),
        asin: () => Math.asin(value) * 180 / Math.PI, acos: () => Math.acos(value) * 180 / Math.PI, atan: () => Math.atan(value) * 180 / Math.PI,
        sqrt: () => Math.sqrt(value), log: () => Math.log10(value), ln: () => Math.log(value),
      };
      return fns[token]();
    }
    const number = Number(token);
    if (!Number.isFinite(number)) throw new Error("number");
    return number;
  };
  const power = () => {
    let value = primary();
    while (peek() === "^") { take(); value = value ** power(); }
    while (peek() === "%") { take(); value /= 100; }
    return value;
  };
  const mulDiv = () => {
    let value = power();
    while (peek() === "*" || peek() === "/") {
      const op = take();
      const right = power();
      value = op === "*" ? value * right : value / right;
    }
    return value;
  };
  const addSub = () => {
    let value = mulDiv();
    while (peek() === "+" || peek() === "-") {
      const op = take();
      const right = mulDiv();
      value = op === "+" ? value + right : value - right;
    }
    return value;
  };
  const result = addSub();
  if (pos !== tokens.length || !Number.isFinite(result)) throw new Error("evaluate");
  return result;
}

function previewCalculation() {
  expressionEl.textContent = state.expression || "0";
  if (!state.expression) return resultEl.textContent = "0";
  try { resultEl.textContent = formatNumber(evaluate(state.expression)); } catch { resultEl.textContent = "…"; }
}

function appendValue(value) {
  const operators = ["+", "-", "×", "÷", "^"];
  const last = state.expression.slice(-1);
  if (operators.includes(value) && operators.includes(last)) state.expression = state.expression.slice(0, -1);
  if (value === "." && /(?:^|[+\-×÷^(])\d*\.\d*$/.test(state.expression)) return;
  state.expression += value;
  previewCalculation();
}

$$("[data-value]").forEach(button => button.addEventListener("click", () => appendValue(button.dataset.value)));
$("[data-action='clear']").addEventListener("click", () => { state.expression = ""; previewCalculation(); });
$("[data-action='sign']").addEventListener("click", () => {
  if (!state.expression) state.expression = "-";
  else state.expression = state.expression.startsWith("-") ? state.expression.slice(1) : `-(${state.expression})`;
  previewCalculation();
});
$("[data-action='equals']").addEventListener("click", () => {
  try {
    const result = formatNumber(evaluate(state.expression));
    state.history.unshift({ expression: state.expression, result });
    state.history = state.history.slice(0, 30);
    localStorage.setItem("mi-calc-history", JSON.stringify(state.history));
    state.expression = result;
    previewCalculation();
  } catch { showToast("表达式有误"); }
});

$("#scientific-toggle").addEventListener("click", () => {
  $("#scientific-panel").classList.toggle("open");
  $("#scientific-toggle").classList.toggle("open");
});

$$(".bottom-nav button").forEach(button => button.addEventListener("click", () => {
  $$(".bottom-nav button").forEach(item => item.classList.toggle("active", item === button));
  $$(".page").forEach(page => page.classList.toggle("active", page.dataset.page === button.dataset.target));
  $("#page-title").textContent = pageTitles[button.dataset.target];
  window.scrollTo({ top: 0, behavior: "smooth" });
}));

function renderHistory() {
  $("#history-list").innerHTML = state.history.length
    ? state.history.map(item => `<button class="history-item" data-history="${encodeURIComponent(item.result)}"><span>${item.expression}</span><b>= ${item.result}</b></button>`).join("")
    : '<div class="empty">暂无计算记录</div>';
  $$("[data-history]").forEach(item => item.addEventListener("click", () => {
    state.expression = decodeURIComponent(item.dataset.history);
    previewCalculation();
    $("#history-sheet").classList.remove("open");
  }));
}
$("#history-button").addEventListener("click", () => { renderHistory(); $("#history-sheet").classList.add("open"); });
$("#history-sheet").addEventListener("click", event => { if (event.target === event.currentTarget) event.currentTarget.classList.remove("open"); });
$("#clear-history").addEventListener("click", () => { state.history = []; localStorage.removeItem("mi-calc-history"); renderHistory(); });

function calculateMortgage() {
  const principal = Number($("#loan-amount").value) * 10000;
  const months = Number($("#loan-years").value) * 12;
  const monthlyRate = Number($("#loan-rate").value) / 100 / 12;
  const type = $("#payment-type .active").dataset.type;
  if (!(principal > 0 && months > 0 && monthlyRate >= 0)) return;
  let monthly, total;
  if (type === "equal-payment") {
    monthly = monthlyRate === 0 ? principal / months : principal * monthlyRate * (1 + monthlyRate) ** months / ((1 + monthlyRate) ** months - 1);
    total = monthly * months;
    $("#monthly-payment").textContent = currency(monthly);
  } else {
    const first = principal / months + principal * monthlyRate;
    const decrease = principal / months * monthlyRate;
    total = principal + principal * monthlyRate * (months + 1) / 2;
    $("#monthly-payment").textContent = `${currency(first)} 首月`;
    $("#monthly-payment").title = `每月递减 ${currency(decrease)}`;
  }
  $("#total-interest").textContent = currency(total - principal);
  $("#total-payment").textContent = currency(total);
  $("#month-count").textContent = `${months} 期`;
}
const currency = value => `¥ ${Math.round(value).toLocaleString("zh-CN")}`;
["loan-amount", "loan-years", "loan-rate"].forEach(id => $(`#${id}`).addEventListener("input", calculateMortgage));
$$(".segmented").forEach(group => group.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  $$("button", group).forEach(item => item.classList.toggle("active", item === button));
  if (group.id === "loan-type") {
    $("#loan-rate").value = button.dataset.type === "provident" ? "2.60" : "3.10";
  }
  calculateMortgage();
}));

function populateUnits() {
  const names = Object.keys(units[state.category]);
  $("#from-unit").innerHTML = names.map(name => `<option>${name}</option>`).join("");
  $("#to-unit").innerHTML = names.map((name, index) => `<option ${index === 1 ? "selected" : ""}>${name}</option>`).join("");
  $("#rate-editor").classList.toggle("show", state.category === "currency");
  $("#conversion-note").textContent = state.category === "currency" ? "内置汇率仅供参考，可在下方按实际汇率修改" : "输入数值后结果会自动换算";
  convertUnits();
}
function temperature(value, from, to) {
  const c = from === "c" ? value : from === "f" ? (value - 32) * 5 / 9 : value - 273.15;
  return to === "c" ? c : to === "f" ? c * 9 / 5 + 32 : c + 273.15;
}
function convertUnits() {
  const value = Number($("#from-value").value);
  const from = $("#from-unit").value;
  const to = $("#to-unit").value;
  if (!Number.isFinite(value) || !from || !to) return;
  const table = units[state.category];
  let rate = state.category === "temperature" ? null : table[from] / table[to];
  if (state.category === "currency" && $("#currency-rate").dataset.edited === "true") rate = Number($("#currency-rate").value);
  const output = state.category === "temperature" ? temperature(value, table[from], table[to]) : value * rate;
  $("#to-value").textContent = formatNumber(output, 11);
  const defaultRate = state.category === "temperature" ? temperature(1, table[from], table[to]) : table[from] / table[to];
  if (state.category === "currency" && $("#currency-rate").dataset.edited !== "true") $("#currency-rate").value = formatNumber(defaultRate, 9);
  const displayedRate = state.category === "currency" && $("#currency-rate").dataset.edited === "true" ? rate : defaultRate;
  $("#conversion-formula").textContent = `1 ${from} = ${formatNumber(displayedRate, 9)} ${to}`;
}
$("#conversion-categories").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  $$("#conversion-categories button").forEach(item => item.classList.toggle("active", item === button));
  state.category = button.dataset.category;
  populateUnits();
});
$("#from-value").addEventListener("input", convertUnits);
["from-unit", "to-unit"].forEach(id => $(`#${id}`).addEventListener("input", () => {
  $("#currency-rate").dataset.edited = "false";
  convertUnits();
}));
$("#currency-rate").addEventListener("input", () => {
  $("#currency-rate").dataset.edited = "true";
  convertUnits();
});
$("#swap-units").addEventListener("click", () => {
  const from = $("#from-unit").value;
  $("#from-unit").value = $("#to-unit").value;
  $("#to-unit").value = from;
  $("#currency-rate").dataset.edited = "false";
  convertUnits();
});

function toChineseMoney(value) {
  if (!Number.isFinite(value) || value < 0 || value > 999999999999.99) return "请输入 0 至 999999999999.99";
  if (value === 0) return "零元整";
  const digits = "零壹贰叁肆伍陆柒捌玖";
  const units1 = ["", "拾", "佰", "仟"];
  const groups = ["", "万", "亿", "万亿"];
  const integer = Math.floor(value);
  const decimal = Math.round((value - integer) * 100);
  let result = "", zeroPending = false;
  const parts = [];
  let remaining = integer;
  do { parts.push(remaining % 10000); remaining = Math.floor(remaining / 10000); } while (remaining);
  for (let g = parts.length - 1; g >= 0; g--) {
    const group = parts[g];
    if (group === 0) { zeroPending = result !== ""; continue; }
    if (zeroPending || (result && group < 1000)) result += "零";
    let groupText = "", groupZero = false;
    for (let i = 3; i >= 0; i--) {
      const divisor = 10 ** i;
      const digit = Math.floor(group / divisor) % 10;
      if (digit) {
        if (groupZero) groupText += "零";
        groupText += digits[digit] + units1[i];
        groupZero = false;
      } else if (groupText) groupZero = true;
    }
    result += groupText + groups[g];
    zeroPending = false;
  }
  result += "元";
  const jiao = Math.floor(decimal / 10), fen = decimal % 10;
  if (jiao) result += digits[jiao] + "角";
  if (!jiao && fen) result += "零";
  if (fen) result += digits[fen] + "分";
  if (!jiao && !fen) result += "整";
  return result;
}
function calculateTax() {
  const salary = Math.max(0, Number($("#tax-salary").value) || 0);
  const insurance = Math.max(0, Number($("#tax-insurance").value) || 0);
  const deduction = Math.max(0, Number($("#tax-deduction").value) || 0);
  const month = Number($("#tax-month").value);
  const paid = Math.max(0, Number($("#tax-paid").value) || 0);
  const taxable = Math.max(0, (salary - 5000 - insurance - deduction) * month);
  const brackets = [
    [36000, 0.03, 0], [144000, 0.1, 2520], [300000, 0.2, 16920],
    [420000, 0.25, 31920], [660000, 0.3, 52920], [960000, 0.35, 85920],
    [Infinity, 0.45, 181920],
  ];
  const bracket = brackets.find(([limit]) => taxable <= limit);
  const cumulativeTax = Math.max(0, taxable * bracket[1] - bracket[2]);
  const currentTax = Math.max(0, cumulativeTax - paid);
  const net = Math.max(0, salary - insurance - currentTax);
  $("#tax-output").textContent = `¥${currentTax.toFixed(2)} / ¥${net.toFixed(2)}`;
  $("#tax-detail").textContent = `累计应纳税所得额 ¥${taxable.toFixed(2)} · 累计应纳税额 ¥${cumulativeTax.toFixed(2)}`;
}
function updateTools() {
  $("#uppercase-output").textContent = toChineseMoney(Number($("#uppercase-input").value));
  const height = Number($("#bmi-height").value) / 100, weight = Number($("#bmi-weight").value);
  const bmi = weight / height ** 2;
  const label = bmi < 18.5 ? "偏瘦" : bmi < 24 ? "正常" : bmi < 28 ? "偏重" : "肥胖";
  $("#bmi-output").textContent = Number.isFinite(bmi) ? `${bmi.toFixed(1)} · ${label}` : "请输入有效数值";
  const price = Number($("#discount-price").value), rate = Number($("#discount-rate").value);
  const finalPrice = price * rate / 10;
  $("#discount-output").textContent = Number.isFinite(finalPrice) ? `¥${finalPrice.toFixed(2)} / ¥${(price - finalPrice).toFixed(2)}` : "请输入有效数值";
  const start = new Date(`${$("#date-start").value}T00:00:00`), end = new Date(`${$("#date-end").value}T00:00:00`);
  const days = Math.round(Math.abs(end - start) / 86400000);
  $("#date-output").textContent = Number.isFinite(days) ? `${days} 天` : "请选择日期";
  calculateTax();
}
$$(".tool-entry").forEach(button => button.addEventListener("click", () => {
  $$(".tool-entry").forEach(item => item.classList.toggle("active", item === button));
  $$(".tool-pane").forEach(pane => pane.classList.toggle("active", pane.dataset.toolPane === button.dataset.tool));
}));
["uppercase-input", "bmi-height", "bmi-weight", "discount-price", "discount-rate", "date-start", "date-end", "tax-salary", "tax-insurance", "tax-deduction", "tax-month", "tax-paid"].forEach(id => $(`#${id}`).addEventListener("input", updateTools));
$("#copy-uppercase").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("#uppercase-output").textContent); showToast("已复制"); }
  catch { showToast("长按结果即可复制"); }
});

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 1600);
}
$("#theme-toggle").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  localStorage.setItem("mi-calc-theme", document.body.classList.contains("dark") ? "dark" : "light");
});
if (localStorage.getItem("mi-calc-theme") === "dark") document.body.classList.add("dark");

const today = new Date();
const nextWeek = new Date(today.getTime() + 7 * 86400000);
const dateString = date => date.toISOString().slice(0, 10);
$("#date-start").value = dateString(today);
$("#date-end").value = dateString(nextWeek);
populateUnits();
calculateMortgage();
updateTools();
previewCalculation();
