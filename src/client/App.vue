<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

type View = "home" | "portfolio" | "fx";
const currentView = ref<View>("home");

const apiStatus = ref("checking...");

const isOwner = ref(false);
const loginOpen = ref(false);
const loginPassword = ref("");
const loginError = ref("");
const loginSubmitting = ref(false);

const refreshAuth = async () => {
  try {
    const r = await fetch("/api/auth/me");
    const j = (await r.json()) as { authenticated: boolean };
    isOwner.value = !!j.authenticated;
  } catch {
    isOwner.value = false;
  }
};

const submitLogin = async () => {
  loginSubmitting.value = true;
  loginError.value = "";
  try {
    const r = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: loginPassword.value }),
    });
    if (!r.ok) {
      loginError.value = "パスワードが違います";
      return;
    }
    loginPassword.value = "";
    loginOpen.value = false;
    await refreshAuth();
  } finally {
    loginSubmitting.value = false;
  }
};

const logout = async () => {
  await fetch("/api/auth/logout", { method: "POST" });
  await refreshAuth();
};

type PatternPick = {
  code: string;
  runDate: number;
  patterns: string;
  entryClose: number;
  name: string | null;
  patternN: number;
  patternWr30d: number | null;
  patternAvg30d: number | null;
};
type PatternAgg = {
  n: number;
  n5d: number;
  wr5d: number | null;
  avg5d: number | null;
  n15d: number;
  wr15d: number | null;
  avg15d: number | null;
  n30d: number;
  wr30d: number | null;
  avg30d: number | null;
  firstDate: number | null;
  lastDate: number | null;
};
type PatternHistoryRow = {
  runDate: number;
  n: number;
  avg5d: number | null;
  avg15d: number | null;
  avg30d: number | null;
};
type MonthlyStat = {
  buy_month: number;
  n: number;
  wr_90d: number;
  avg_90d: number;
};
const patternToday = ref<PatternPick[]>([]);
const patternAgg = ref<PatternAgg | null>(null);
const patternHistory = ref<PatternHistoryRow[]>([]);
const patternLatestDate = ref<number | null>(null);
const patternMonthly = ref<MonthlyStat[]>([]);
const patternCurrentMonth = ref<number>(0);
const patternCurrentMonthStat = ref<MonthlyStat | null>(null);
const patternLoading = ref(false);

const fetchPatternPicks = async () => {
  patternLoading.value = true;
  try {
    const r = await fetch("/api/pattern-picks");
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = (await r.json()) as {
      latestDate: number | null;
      today: PatternPick[];
      agg: PatternAgg;
      history: PatternHistoryRow[];
      monthly: MonthlyStat[];
      currentMonth: number;
      currentMonthStat: MonthlyStat | null;
    };
    patternToday.value = j.today;
    patternAgg.value = j.agg;
    patternHistory.value = j.history;
    patternLatestDate.value = j.latestDate;
    patternMonthly.value = j.monthly;
    patternCurrentMonth.value = j.currentMonth;
    patternCurrentMonthStat.value = j.currentMonthStat;
  } finally {
    patternLoading.value = false;
  }
};

const monthRank = computed(() => {
  const sorted = [...patternMonthly.value].sort((a, b) => b.avg_90d - a.avg_90d);
  return {
    best: sorted.slice(0, 3),
    worst: sorted.slice(-3).reverse(),
  };
});
const currentMonthVerdict = computed(() => {
  const s = patternCurrentMonthStat.value;
  if (!s) return { label: "データなし", tone: "neutral" };
  const avg = s.avg_90d;
  if (avg >= 5) return { label: "★★★ 絶好の種まき月", tone: "pos-strong" };
  if (avg >= 3) return { label: "★★ 良い種まき月", tone: "pos" };
  if (avg >= 1) return { label: "★ 普通の月", tone: "neutral-pos" };
  if (avg >= 0) return { label: "△ 弱め、様子見推奨", tone: "neutral-neg" };
  return { label: "✗ 休耕月、見送り推奨", tone: "neg" };
});

const recommendedWindow = computed(() => {
  const now = new Date();
  const y = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const candidates: Array<{ month: number; stat: MonthlyStat; yearOffset: number }> = [];
  for (let i = 0; i < 3; i++) {
    const absMonth = currentMonth + i;
    const month = ((absMonth - 1) % 12) + 1;
    const yearOffset = Math.floor((absMonth - 1) / 12);
    const stat = patternMonthly.value.find((r) => r.buy_month === month);
    if (stat) candidates.push({ month, stat, yearOffset });
  }
  if (candidates.length === 0) return null;

  const maxAvg = Math.max(...candidates.map((c) => c.stat.avg_90d));
  const best = candidates.find((c) => c.stat.avg_90d >= maxAvg - 0.5) ?? candidates[0];
  const isCurrent = best.month === currentMonth && best.yearOffset === 0;

  let buyStart: Date;
  let buyEnd: Date;
  if (isCurrent) {
    buyStart = new Date(y, now.getMonth(), now.getDate());
    while (buyStart.getDay() === 0 || buyStart.getDay() === 6) {
      buyStart.setDate(buyStart.getDate() + 1);
    }
    buyEnd = new Date(y, now.getMonth() + 1, 0);
  } else {
    buyStart = new Date(y + best.yearOffset, best.month - 1, 1);
    while (buyStart.getDay() === 0 || buyStart.getDay() === 6) {
      buyStart.setDate(buyStart.getDate() + 1);
    }
    buyEnd = new Date(y + best.yearOffset, best.month, 0);
  }
  while (buyEnd.getDay() === 0 || buyEnd.getDay() === 6) {
    buyEnd.setDate(buyEnd.getDate() - 1);
  }

  const sellCenter = new Date(buyStart);
  let count = 0;
  while (count < 90) {
    sellCenter.setDate(sellCenter.getDate() + 1);
    if (sellCenter.getDay() !== 0 && sellCenter.getDay() !== 6) count++;
  }
  const sellStart = new Date(sellCenter);
  sellStart.setDate(sellStart.getDate() - 10);
  const sellEnd = new Date(sellCenter);
  sellEnd.setDate(sellEnd.getDate() + 10);

  const sellStat = patternMonthly.value.find((r) => r.buy_month === sellCenter.getMonth() + 1);
  const sellStartMonth = sellStart.getMonth() + 1;
  const sellEndMonth = sellEnd.getMonth() + 1;
  const sellLabel =
    sellStartMonth === sellEndMonth
      ? `${sellStartMonth}月頃`
      : `${sellStartMonth}月〜${sellEndMonth}月頃`;

  return {
    buyLabel: isCurrent ? `${best.month}月中` : `${best.month}月中 (${isCurrent ? "今月" : "待つ"})`,
    buyMonth: best.month,
    buyAvg: best.stat.avg_90d,
    buyWr: best.stat.wr_90d,
    isCurrent,
    sellLabel,
    sellMonthStat: sellStat ?? null,
  };
});

const nextStrongMonth = computed(() => {
  const now = new Date();
  const current = now.getMonth() + 1;
  const future: MonthlyStat[] = [];
  for (let i = 1; i <= 11; i++) {
    const m = ((current - 1 + i) % 12) + 1;
    const stat = patternMonthly.value.find((r) => r.buy_month === m);
    if (stat && stat.avg_90d > (patternCurrentMonthStat.value?.avg_90d ?? 0) + 1.5) {
      future.push(stat);
    }
  }
  return future[0] ?? null;
});

const fmtYmd = (ymd: number | null): string => {
  if (!ymd) return "";
  const s = String(ymd);
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
};
const fmtPct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
const fmtYen = (n: number) => `${n >= 0 ? "+" : ""}${Math.round(n).toLocaleString()}円`;

const daysFromYmd = (ymd: number): number => {
  const s = String(ymd);
  const buy = Date.UTC(
    Number(s.slice(0, 4)),
    Number(s.slice(4, 6)) - 1,
    Number(s.slice(6, 8)),
  );
  const todayJst = new Date(Date.now() + 9 * 3600 * 1000);
  const today = Date.UTC(
    todayJst.getUTCFullYear(),
    todayJst.getUTCMonth(),
    todayJst.getUTCDate(),
  );
  return Math.floor((today - buy) / 86400000);
};
const ymdPlusDays = (ymd: number, days: number): number => {
  const s = String(ymd);
  const d = new Date(Date.UTC(
    Number(s.slice(0, 4)),
    Number(s.slice(4, 6)) - 1,
    Number(s.slice(6, 8)),
  ));
  d.setUTCDate(d.getUTCDate() + days);
  return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
};
const exitReasonLabel = (r: string | null): string => {
  if (r === "tp_15pct") return "利確 +15%";
  if (r === "sl_10pct") return "損切 -10%";
  if (r === "time_90d") return "90日";
  if (r === "manual") return "手動";
  return "-";
};

const ymdToDate = (ymd: number): Date => {
  const y = Math.floor(ymd / 10000);
  const m = Math.floor((ymd / 100) % 100);
  const d = ymd % 100;
  return new Date(y, m - 1, d);
};
const dateToYmdString = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
};
const nextBusinessDay = (ymd: number): string => {
  const d = ymdToDate(ymd);
  do {
    d.setDate(d.getDate() + 1);
  } while (d.getDay() === 0 || d.getDay() === 6);
  return dateToYmdString(d);
};
const addBusinessDays = (startYmd: number, days: number): string => {
  const d = ymdToDate(startYmd);
  do {
    d.setDate(d.getDate() + 1);
  } while (d.getDay() === 0 || d.getDay() === 6);
  let count = 1;
  while (count < days) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) count++;
  }
  return dateToYmdString(d);
};

const patternCumulative = computed(() => {
  const h = patternHistory.value;
  if (!h.length) return { avg5d: null, avg15d: null, avg30d: null };
  const compound = (key: "avg5d" | "avg15d" | "avg30d"): number | null => {
    let c = 1;
    let any = false;
    for (const r of h) {
      const v = r[key];
      if (v == null) continue;
      c *= 1 + v / 100;
      any = true;
    }
    return any ? (c - 1) * 100 : null;
  };
  return {
    avg5d: compound("avg5d"),
    avg15d: compound("avg15d"),
    avg30d: compound("avg30d"),
  };
});

type FxTrade = {
  date: string;
  direction: string;
  entryPrice: number;
  probability: number;
  confidence: number;
  pnlPips: number | null;
  pnlYen: number | null;
  hit: number | null;
  equityAfter: number | null;
};
type FxSummary = {
  n: number;
  resolved: number;
  pending: number;
  wins: number;
  losses: number;
  winRate: number | null;
  totalPips: number;
  totalYen: number;
  finalEquity: number;
  returnPct: number;
  maxDrawdown: number;
};
const fxTrades = ref<FxTrade[]>([]);
const fxSummary = ref<FxSummary | null>(null);
const fxStartCapital = ref(500000);
const fxLotSize = ref(10000);
const fxPipYen = ref(100);
const fxLoading = ref(false);
const fxTradesMonth = ref<string | null>(null);

const fxTradeMonths = computed(() => {
  const set = new Set<string>();
  for (const t of fxTrades.value) set.add(t.date.slice(0, 7));
  return Array.from(set).sort().reverse();
});

const fxTradesPageItems = computed(() => {
  if (!fxTradesMonth.value) return fxTrades.value;
  return fxTrades.value.filter((t) => t.date.startsWith(fxTradesMonth.value as string));
});

const fxMonthStat = computed(() => {
  const items = fxTradesPageItems.value;
  const resolved = items.filter((t) => t.hit != null);
  const wins = resolved.filter((t) => t.hit === 1).length;
  const pips = items.reduce((s, t) => s + (t.pnlPips ?? 0), 0);
  return {
    n: items.length,
    resolved: resolved.length,
    wins,
    winPct: resolved.length ? Math.round((wins / resolved.length) * 100) : null,
    pips: Math.round(pips),
  };
});

const fmtFxMonthLabel = (ym: string): string =>
  `${ym.slice(0, 4)}年${Number(ym.slice(5, 7))}月`;

const fetchFxSignals = async () => {
  fxLoading.value = true;
  try {
    const r = await fetch("/api/fx-signals");
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = (await r.json()) as {
      startCapital: number;
      lotSize: number;
      pipYen: number;
      summary: FxSummary;
      trades: FxTrade[];
    };
    fxStartCapital.value = j.startCapital;
    fxLotSize.value = j.lotSize;
    fxPipYen.value = j.pipYen;
    fxSummary.value = j.summary;
    fxTrades.value = [...j.trades].reverse();
    const months = fxTradeMonths.value;
    if (months.length && (!fxTradesMonth.value || !months.includes(fxTradesMonth.value))) {
      fxTradesMonth.value = months[0];
    }
  } finally {
    fxLoading.value = false;
  }
};

type OpenHolding = {
  id: number;
  code: string;
  name: string | null;
  signalDate: number;
  buyDate: number;
  buyPrice: number;
  shares: number;
  investmentYen: number;
  currentPrice: number;
  currentDate: number | null;
  currentValue: number;
  unrealizedYen: number;
  unrealizedPct: number;
};
type ClosedTrade = {
  id: number;
  code: string;
  name: string | null;
  buyDate: number;
  buyPrice: number;
  shares: number;
  investmentYen: number;
  sellDate: number | null;
  sellPrice: number | null;
  pnlYen: number | null;
  pnlPct: number | null;
  exitReason: string | null;
};
type Portfolio = {
  startCapital: number;
  cash: number;
  holdingsValue: number;
  equity: number;
  realizedPnl: number;
  unrealizedPnl: number;
  totalPnl: number;
  returnPct: number;
  open: OpenHolding[];
  closed: ClosedTrade[];
};
const portfolio = ref<Portfolio | null>(null);
const portfolioLoading = ref(false);
const selling = ref<Record<number, boolean>>({});

const fetchPortfolio = async () => {
  portfolioLoading.value = true;
  try {
    const r = await fetch("/api/portfolio");
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    portfolio.value = (await r.json()) as Portfolio;
  } finally {
    portfolioLoading.value = false;
  }
};

const sellHolding = async (h: OpenHolding) => {
  if (!confirm(`${h.code} ${h.name ?? ""} ${h.shares}株 を売却\n現在値 ${Math.round(h.currentPrice)}円 (${h.unrealizedPct > 0 ? "+" : ""}${h.unrealizedPct.toFixed(2)}%)`)) return;
  selling.value[h.id] = true;
  try {
    const r = await fetch("/api/portfolio/sell", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: h.id }),
    });
    const j = (await r.json()) as { error?: string; pnlYen?: number; pnlPct?: number };
    if (!r.ok) {
      alert(`売却失敗: ${j.error}`);
      return;
    }
    await fetchPortfolio();
    alert(`売却しました: ${fmtYen(j.pnlYen ?? 0)} (${(j.pnlPct ?? 0) > 0 ? "+" : ""}${j.pnlPct}%)`);
  } finally {
    selling.value[h.id] = false;
  }
};

const openFx = () => {
  currentView.value = "fx";
  if (fxTrades.value.length === 0) fetchFxSignals();
};
const heldCodeSet = computed(() => new Set((portfolio.value?.open ?? []).map((o) => o.code)));

const openPortfolio = () => {
  currentView.value = "portfolio";
  fetchPortfolio();
};
const openHome = () => {
  currentView.value = "home";
  if (!portfolio.value) fetchPortfolio();
};

onMounted(async () => {
  try {
    const r = await fetch("/api/health");
    const j = (await r.json()) as { status: string };
    apiStatus.value = j.status;
  } catch {
    apiStatus.value = "error";
  }
  refreshAuth();
  fetchPatternPicks();
  fetchPortfolio();
});
</script>

<template>
  <main>
    <header class="app-header">
      <h1>Stock AI</h1>
      <nav class="app-nav">
        <button :class="{ nav: true, active: currentView === 'home' }" @click="openHome">
          株
        </button>
        <button :class="{ nav: true, active: currentView === 'portfolio' }" @click="openPortfolio">
          ポートフォリオ
        </button>
        <button :class="{ nav: true, active: currentView === 'fx' }" @click="openFx">
          FX
        </button>
        <button v-if="isOwner" class="auth-btn" @click="logout">ログアウト</button>
        <button v-else class="auth-btn" @click="loginOpen = true">ログイン</button>
      </nav>
    </header>
    <p v-if="isOwner" class="meta">
      API: <strong>{{ apiStatus }}</strong>
    </p>

    <div v-if="loginOpen" class="modal-backdrop" @click.self="loginOpen = false">
      <div class="modal">
        <h3>オーナーログイン</h3>
        <form @submit.prevent="submitLogin">
          <input
            v-model="loginPassword"
            type="password"
            placeholder="パスワード"
            autocomplete="current-password"
            autofocus
          />
          <p v-if="loginError" class="login-error">{{ loginError }}</p>
          <div class="modal-actions">
            <button type="button" @click="loginOpen = false">キャンセル</button>
            <button type="submit" :disabled="loginSubmitting || !loginPassword">
              {{ loginSubmitting ? "..." : "ログイン" }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <section v-if="currentView === 'home'" class="pattern-panel">
      <header class="pattern-header">
        <h2>本日のパターン候補 Top 5</h2>
        <span v-if="patternLatestDate" class="pattern-meta">{{ fmtYmd(patternLatestDate) }}</span>
      </header>
      <p class="pattern-note">
        過去パターンとの一致度が高い銘柄で、売買を勧めるものではありません。
      </p>

      <div v-if="patternCurrentMonthStat" class="season-banner" :class="currentMonthVerdict.tone">
        <div class="season-title">
          <strong>{{ patternCurrentMonth }}月の種まき判定: {{ currentMonthVerdict.label }}</strong>
        </div>
        <div class="season-stats">
          過去 {{ patternCurrentMonthStat.n }}件、90日保有の勝率
          <strong>{{ patternCurrentMonthStat.wr_90d }}%</strong> / 平均
          <strong>{{ patternCurrentMonthStat.avg_90d > 0 ? "+" : "" }}{{ patternCurrentMonthStat.avg_90d }}%</strong>
        </div>
        <div v-if="recommendedWindow && !recommendedWindow.isCurrent" class="skip-notice">
          ⏳ <strong>過去の傾向では {{ recommendedWindow.buyMonth }}月の方が成績が高い</strong>
          (平均 +{{ recommendedWindow.buyAvg }}%, 勝率 {{ recommendedWindow.buyWr }}%)。
          売買の判断はご自身で。
        </div>
        <div v-if="recommendedWindow" class="season-window">
          <div class="season-window-row">
            <span class="season-window-label buy">🌱 過去データで成績がよかった買付時期</span>
            <strong>{{ recommendedWindow.buyMonth }}月中</strong>
          </div>
          <div class="season-window-row">
            <span class="season-window-label sell">🌾 過去データで成績がよかった売却時期</span>
            <strong>{{ recommendedWindow.sellLabel }}</strong>
            <span v-if="recommendedWindow.sellMonthStat" class="season-rank-item">
              (売月実績: 平均{{ recommendedWindow.sellMonthStat.avg_90d > 0 ? "+" : "" }}{{ recommendedWindow.sellMonthStat.avg_90d }}%)
            </span>
          </div>
        </div>
        <div class="season-rank">
          <span class="season-rank-group">
            <span class="season-rank-label pos">強い月</span>
            <span v-for="m in monthRank.best" :key="'b' + m.buy_month" class="season-rank-item">
              {{ m.buy_month }}月({{ m.avg_90d > 0 ? "+" : "" }}{{ m.avg_90d }}%)
            </span>
          </span>
          <span class="season-rank-group">
            <span class="season-rank-label neg">弱い月</span>
            <span v-for="m in monthRank.worst" :key="'w' + m.buy_month" class="season-rank-item">
              {{ m.buy_month }}月({{ m.avg_90d > 0 ? "+" : "" }}{{ m.avg_90d }}%)
            </span>
          </span>
        </div>
      </div>
      <div v-if="patternLoading" class="pattern-msg">読み込み中...</div>
      <div v-else-if="!patternToday.length" class="pattern-msg">本日は候補なし（マッチゼロ）</div>
      <template v-else>
      <p v-if="isOwner" class="auto-note">
        🤖 候補は毎日の cron で自動的にポートフォリオへ組み入れられます (上限 10件・1件10万円)。
      </p>
      <table class="pattern-table">
        <thead>
          <tr>
            <th>状態</th>
            <th>コード</th>
            <th>銘柄名</th>
            <th class="num">エントリー</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in patternToday" :key="p.code" :class="{ 'held-row': heldCodeSet.has(p.code) }">
            <td>
              <span v-if="heldCodeSet.has(p.code)" class="held-tag">保有中</span>
              <span v-else class="candidate-tag">候補</span>
            </td>
            <td>{{ p.code }}</td>
            <td>{{ p.name ?? "-" }}</td>
            <td class="num">{{ Math.round(p.entryClose).toLocaleString() }}円</td>
          </tr>
        </tbody>
      </table>
      </template>

    </section>

    <section v-else-if="currentView === 'portfolio'" class="pattern-panel">
      <header class="pattern-header">
        <h2>ポートフォリオ</h2>
        <span class="pattern-meta">仮想100万円 · 自動運用</span>
      </header>
      <div class="virtual-badge">
        🧪 仮想100万円での自動運用検証です。実取引は行っていません。
        <br>
        <small>エントリー: pattern 発生で自動買い (上限10件・1件10万円) / エグジット: +15% 利確 / -10% 損切 / 90日経過</small>
      </div>

      <div v-if="portfolioLoading" class="pattern-msg">読み込み中...</div>
      <div v-else-if="!portfolio" class="pattern-msg">データなし</div>

      <div v-else>
        <div class="fx-summary">
          <div class="fx-card">
            <span class="fx-card-label">残高</span>
            <span class="fx-card-value">{{ portfolio.cash.toLocaleString() }}円</span>
            <span class="fx-card-sub">保有評価額 {{ portfolio.holdingsValue.toLocaleString() }}円</span>
          </div>
          <div class="fx-card">
            <span class="fx-card-label">資産合計</span>
            <span
              class="fx-card-value big"
              :class="{ pos: portfolio.returnPct > 0, neg: portfolio.returnPct < 0 }"
            >{{ portfolio.equity.toLocaleString() }}円</span>
            <span
              class="fx-card-sub"
              :class="{ pos: portfolio.returnPct > 0, neg: portfolio.returnPct < 0 }"
            >
              {{ fmtYen(portfolio.totalPnl) }} ({{ portfolio.returnPct > 0 ? "+" : "" }}{{ Math.round(portfolio.returnPct) }}%)
            </span>
          </div>
          <div class="fx-card">
            <span class="fx-card-label">実現損益</span>
            <span class="fx-card-value" :class="{ pos: portfolio.realizedPnl > 0, neg: portfolio.realizedPnl < 0 }">
              {{ fmtYen(portfolio.realizedPnl) }}
            </span>
            <span class="fx-card-sub">決済済み</span>
          </div>
          <div class="fx-card">
            <span class="fx-card-label">含み損益</span>
            <span class="fx-card-value" :class="{ pos: portfolio.unrealizedPnl > 0, neg: portfolio.unrealizedPnl < 0 }">
              {{ fmtYen(portfolio.unrealizedPnl) }}
            </span>
            <span class="fx-card-sub">保有中</span>
          </div>
        </div>

        <h3 class="fx-section-title">保有銘柄 ({{ portfolio.open.length }} / 10件)</h3>
        <table v-if="portfolio.open.length" class="pattern-stats-table fx-trades">
          <thead>
            <tr>
              <th>買付日</th>
              <th class="num">経過</th>
              <th>コード</th>
              <th>銘柄名</th>
              <th class="num">買値</th>
              <th class="num">現在値</th>
              <th class="num">含み損益</th>
              <th>自動エグジット目安</th>
              <th v-if="isOwner">手動</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="h in portfolio.open" :key="h.id">
              <td>{{ fmtYmd(h.buyDate) }}</td>
              <td class="num">{{ daysFromYmd(h.buyDate) }}日</td>
              <td>{{ h.code }}</td>
              <td>{{ h.name ?? "-" }}</td>
              <td class="num">
                {{ Math.round(h.buyPrice) }}円
                <span class="pattern-n">{{ h.shares }}株</span>
              </td>
              <td class="num">{{ Math.round(h.currentPrice) }}円</td>
              <td class="num" :class="{ pos: h.unrealizedYen > 0, neg: h.unrealizedYen < 0 }">
                {{ fmtYen(h.unrealizedYen) }}
                <span class="pattern-n">({{ h.unrealizedPct > 0 ? "+" : "" }}{{ h.unrealizedPct.toFixed(1) }}%)</span>
              </td>
              <td>
                <div class="exit-rules">
                  <span class="exit-rule tp">TP {{ Math.round(h.buyPrice * 1.15) }}円 (+15%)</span>
                  <span class="exit-rule sl">SL {{ Math.round(h.buyPrice * 0.9) }}円 (-10%)</span>
                  <span class="exit-rule time">時間 {{ fmtYmd(ymdPlusDays(h.buyDate, 90)) }} ({{ Math.max(0, 90 - daysFromYmd(h.buyDate)) }}日残)</span>
                </div>
              </td>
              <td v-if="isOwner">
                <button class="sell-btn" :disabled="selling[h.id]" @click="sellHolding(h)">
                  {{ selling[h.id] ? "..." : "決済" }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-else class="pattern-msg">保有銘柄なし。パターン発生待ちです。</div>

        <h3 class="fx-section-title">決済済みトレード ({{ portfolio.closed.length }}件)</h3>
        <table v-if="portfolio.closed.length" class="pattern-stats-table fx-trades">
          <thead>
            <tr>
              <th>買付</th>
              <th>売却</th>
              <th>理由</th>
              <th>コード</th>
              <th>銘柄名</th>
              <th class="num">買値</th>
              <th class="num">売値</th>
              <th class="num">損益</th>
              <th class="num">率</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in portfolio.closed" :key="t.id">
              <td>{{ fmtYmd(t.buyDate) }}</td>
              <td>{{ t.sellDate != null ? fmtYmd(t.sellDate) : "-" }}</td>
              <td>
                <span class="exit-reason-tag" :class="t.exitReason ?? ''">{{ exitReasonLabel(t.exitReason) }}</span>
              </td>
              <td>{{ t.code }}</td>
              <td>{{ t.name ?? "-" }}</td>
              <td class="num">{{ Math.round(t.buyPrice) }}</td>
              <td class="num">{{ t.sellPrice != null ? Math.round(t.sellPrice) : "-" }}</td>
              <td class="num" :class="{ pos: (t.pnlYen ?? 0) > 0, neg: (t.pnlYen ?? 0) < 0 }">
                {{ t.pnlYen != null ? fmtYen(t.pnlYen) : "-" }}
              </td>
              <td class="num" :class="{ pos: (t.pnlPct ?? 0) > 0, neg: (t.pnlPct ?? 0) < 0 }">
                {{ t.pnlPct != null ? (t.pnlPct > 0 ? "+" : "") + t.pnlPct.toFixed(1) + "%" : "-" }}
              </td>
            </tr>
          </tbody>
        </table>
        <div v-else class="pattern-msg">決済履歴なし</div>
      </div>
    </section>

    <section v-else-if="currentView === 'fx'" class="pattern-panel">
      <header class="pattern-header">
        <h2>FX シグナル検証 (USDJPY)</h2>
        <span class="pattern-meta">
          1トレード {{ fxLotSize.toLocaleString() }}通貨 / 1pip={{ fxPipYen }}円
        </span>
      </header>
      <div class="virtual-badge">
        🧪 仮想50万円での検証です。実取引は行っていません。
      </div>

      <div v-if="fxLoading" class="pattern-msg">読み込み中...</div>
      <div v-else-if="!fxSummary" class="pattern-msg">データなし</div>

      <div v-else>
        <div class="fx-summary">
          <div class="fx-card">
            <span class="fx-card-label">開始残高</span>
            <span class="fx-card-value">{{ fxStartCapital.toLocaleString() }}円</span>
          </div>
          <div class="fx-card">
            <span class="fx-card-label">現在残高</span>
            <span
              class="fx-card-value big"
              :class="{ pos: fxSummary.returnPct > 0, neg: fxSummary.returnPct < 0 }"
            >{{ fxSummary.finalEquity.toLocaleString() }}円</span>
            <span
              class="fx-card-sub"
              :class="{ pos: fxSummary.returnPct > 0, neg: fxSummary.returnPct < 0 }"
            >
              {{ fmtYen(fxSummary.totalYen) }} ({{ fxSummary.returnPct > 0 ? "+" : "" }}{{ Math.round(fxSummary.returnPct) }}%)
            </span>
          </div>
          <div class="fx-card">
            <span class="fx-card-label">勝率</span>
            <span class="fx-card-value">
              {{ fxSummary.winRate != null ? Math.round(fxSummary.winRate) + "%" : "-" }}
            </span>
            <span class="fx-card-sub">
              {{ fxSummary.wins }}勝 {{ fxSummary.losses }}負 / 保留 {{ fxSummary.pending }}
            </span>
          </div>
          <div class="fx-card">
            <span class="fx-card-label">トータル pips</span>
            <span
              class="fx-card-value"
              :class="{ pos: fxSummary.totalPips > 0, neg: fxSummary.totalPips < 0 }"
            >
              {{ fxSummary.totalPips > 0 ? "+" : "" }}{{ Math.round(fxSummary.totalPips) }}
            </span>
            <span class="fx-card-sub">最大DD {{ Math.round(fxSummary.maxDrawdown) }}%</span>
          </div>
        </div>

        <h3 class="fx-section-title">トレード履歴 (全 {{ fxTrades.length }}件)</h3>
        <div v-if="fxTradeMonths.length" class="fx-month-tabs">
          <button
            v-for="ym in fxTradeMonths"
            :key="ym"
            type="button"
            class="fx-month-tab"
            :class="{ active: fxTradesMonth === ym }"
            @click="fxTradesMonth = ym"
          >{{ fmtFxMonthLabel(ym) }}</button>
        </div>
        <div v-if="fxTradesMonth" class="fx-month-summary">
          <strong>{{ fmtFxMonthLabel(fxTradesMonth) }}</strong>
          · {{ fxMonthStat.n }}件 (解決 {{ fxMonthStat.resolved }})
          · 勝率 {{ fxMonthStat.winPct != null ? `${fxMonthStat.winPct}%` : "-" }} ({{ fxMonthStat.wins }}勝{{ fxMonthStat.resolved - fxMonthStat.wins }}敗)
          · 累計 <span :class="{ pos: fxMonthStat.pips > 0, neg: fxMonthStat.pips < 0 }">{{ fxMonthStat.pips > 0 ? "+" : "" }}{{ fxMonthStat.pips }}pips</span>
        </div>
        <table class="pattern-stats-table fx-trades">
          <thead>
            <tr>
              <th>日付</th>
              <th>方向</th>
              <th class="num">エントリー</th>
              <th class="num">UP確率</th>
              <th>結果</th>
              <th class="num">pips</th>
              <th class="num">損益</th>
              <th class="num">残高</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in fxTradesPageItems" :key="t.date">
              <td>{{ t.date }}</td>
              <td>
                <span class="dir-badge" :class="t.direction.toLowerCase()">{{ t.direction }}</span>
              </td>
              <td class="num">{{ Math.round(t.entryPrice) }}</td>
              <td class="num">{{ Math.round(t.probability * 100) }}%</td>
              <td>
                <span v-if="t.hit == null" class="result-tag pending">保留</span>
                <span v-else-if="t.hit === 1" class="result-tag win">勝</span>
                <span v-else class="result-tag lose">負</span>
              </td>
              <td class="num" :class="{ pos: (t.pnlPips ?? 0) > 0, neg: (t.pnlPips ?? 0) < 0 }">
                {{ t.pnlPips != null ? (t.pnlPips > 0 ? "+" : "") + Math.round(t.pnlPips) : "-" }}
              </td>
              <td class="num" :class="{ pos: (t.pnlYen ?? 0) > 0, neg: (t.pnlYen ?? 0) < 0 }">
                {{ t.pnlYen != null ? fmtYen(t.pnlYen) : "-" }}
              </td>
              <td class="num">
                {{ t.equityAfter != null ? Math.round(t.equityAfter).toLocaleString() + "円" : "-" }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <footer class="app-footer">
      <p>
        過去データにもとづく分析結果の共有であり、売買を勧めるものではありません。投資判断はご自身の責任でお願いします。
      </p>
      <nav class="footer-nav">
        <a href="/about">このサイトについて</a>
        <a href="/disclaimer">免責事項</a>
        <a href="/privacy">プライバシーポリシー</a>
        <a href="/blog/">ブログ</a>
      </nav>
      <p class="footer-sub">© stock-ai.uk</p>
    </footer>
  </main>
</template>

<style scoped>
main {
  font-family: system-ui, sans-serif;
  max-width: 960px;
  margin: 2rem auto;
  padding: 1rem;
}
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.25rem;
}
.app-header h1 {
  margin: 0;
}
.app-nav {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.25rem;
  background: #f1f5f9;
  border-radius: 8px;
}
.app-nav button.nav {
  padding: 0.45rem 1.1rem;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: 0.9rem;
  color: #475569;
  border-radius: 6px;
  transition: background 0.15s, color 0.15s, box-shadow 0.15s;
}
.app-nav button.nav:hover {
  color: #0f172a;
}
.app-nav button.nav.active {
  background: #fff;
  color: #0f172a;
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}
.app-nav .auth-btn {
  margin-left: 0.6rem;
  padding: 0.35rem 0.7rem;
  border: none;
  background: transparent;
  color: #64748b;
  font-size: 0.8rem;
  border-radius: 6px;
}
.app-nav .auth-btn:hover {
  background: #e2e8f0;
  color: #0f172a;
}
.meta {
  color: #666;
  font-size: 0.9rem;
}
.num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.pattern-panel {
  border: 1px solid #d4dae2;
  border-radius: 6px;
  padding: 0.75rem 1rem;
  margin-bottom: 1rem;
  background: #fff;
}
.pattern-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 0.5rem;
}
.pattern-header h2 {
  font-size: 1rem;
  margin: 0;
  font-weight: 600;
}
.pattern-meta {
  color: #666;
  font-size: 0.75rem;
  font-weight: normal;
}
.pattern-msg {
  padding: 1rem;
  color: #666;
  text-align: center;
  font-size: 0.9rem;
}
.pattern-table,
.pattern-stats-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
}
.pattern-table th,
.pattern-table td,
.pattern-stats-table th,
.pattern-stats-table td {
  padding: 0.4rem 0.5rem;
  border-bottom: 1px solid #eef0f3;
  text-align: left;
}
.pattern-table th.num,
.pattern-table td.num,
.pattern-stats-table th.num,
.pattern-stats-table td.num {
  text-align: right;
}
.pattern-tags {
  display: flex;
  gap: 0.3rem;
  flex-wrap: wrap;
}
.pattern-tag {
  background: #eef3fb;
  color: #345;
  border-radius: 4px;
  padding: 0.1rem 0.4rem;
  font-size: 0.72rem;
}
.pattern-agg {
  margin-top: 0.75rem;
  padding-top: 0.75rem;
  border-top: 1px dashed #d4dae2;
}
.pattern-agg h3 {
  font-size: 0.9rem;
  margin: 0 0 0.4rem;
  font-weight: 600;
}
.pattern-stats-table td.pos,
.pattern-table td.pos {
  color: #198754;
}
.pattern-stats-table td.neg,
.pattern-table td.neg {
  color: #c0392b;
}
.pattern-n {
  display: block;
  color: #999;
  font-size: 0.7rem;
  font-weight: normal;
}
.fx-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 0.5rem;
  margin-bottom: 1rem;
}
.fx-card {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  padding: 0.75rem;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  border-radius: 6px;
}
.fx-card-label {
  color: #666;
  font-size: 0.72rem;
}
.fx-card-value {
  font-size: 1.1rem;
  font-weight: 600;
}
.fx-card-value.big {
  font-size: 1.4rem;
}
.fx-card-value.pos,
.fx-card-sub.pos {
  color: #198754;
}
.fx-card-value.neg,
.fx-card-sub.neg {
  color: #c0392b;
}
.fx-card-sub {
  color: #666;
  font-size: 0.75rem;
}
.fx-section-title {
  font-size: 0.9rem;
  margin: 0.5rem 0 0.4rem;
  font-weight: 600;
}
.fx-trades td,
.fx-trades th {
  font-size: 0.8rem;
}
.fx-month-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  margin-bottom: 0.4rem;
}
.fx-month-tab {
  padding: 0.3rem 0.7rem;
  border: 1px solid #e2e8f0;
  background: #fff;
  color: #475569;
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.8rem;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.fx-month-tab:hover {
  background: #f1f5f9;
  color: #0f172a;
}
.fx-month-tab.active {
  background: #2563eb;
  color: #fff;
  border-color: #2563eb;
  font-weight: 600;
}
.fx-month-summary {
  margin: 0.3rem 0 0.6rem;
  padding: 0.5rem 0.75rem;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  font-size: 0.85rem;
  color: #334155;
}
.fx-month-summary .pos {
  color: #198754;
  font-weight: 600;
}
.fx-month-summary .neg {
  color: #c0392b;
  font-weight: 600;
}
.dir-badge {
  display: inline-block;
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
  color: #fff;
}
.dir-badge.long {
  background: #16a34a;
}
.dir-badge.short {
  background: #dc2626;
}
.result-tag {
  display: inline-block;
  padding: 0.1rem 0.5rem;
  border-radius: 4px;
  font-size: 0.72rem;
  font-weight: 600;
}
.result-tag.win {
  background: #d1fae5;
  color: #065f46;
}
.result-tag.lose {
  background: #fee2e2;
  color: #991b1b;
}
.result-tag.pending {
  background: #f3f4f6;
  color: #6b7280;
}
.stock-highlights {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  margin: 0.4rem 0 0.75rem;
  padding: 0.5rem 0.75rem;
  background: #fafbfc;
  border: 1px solid #eef0f3;
  border-radius: 6px;
  font-size: 0.8rem;
}
.highlight-row {
  color: #333;
}
.highlight-label {
  display: inline-block;
  padding: 0.1rem 0.4rem;
  border-radius: 4px;
  font-size: 0.7rem;
  font-weight: 600;
  margin-right: 0.3rem;
}
.highlight-label.pos {
  background: #d1fae5;
  color: #065f46;
}
.highlight-label.neg {
  background: #fee2e2;
  color: #991b1b;
}
.season-banner {
  margin: 0.4rem 0 0.75rem;
  padding: 0.65rem 0.85rem;
  border-radius: 6px;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  font-size: 0.82rem;
}
.season-banner.pos-strong {
  background: #d1fae5;
  border-color: #a7f3d0;
}
.season-banner.pos {
  background: #ecfdf5;
  border-color: #bbf7d0;
}
.season-banner.neutral-pos,
.season-banner.neutral-neg {
  background: #fefce8;
  border-color: #fde68a;
}
.season-banner.neg {
  background: #fee2e2;
  border-color: #fecaca;
}
.season-title strong {
  font-size: 0.95rem;
}
.season-stats {
  color: #333;
}
.season-rank {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
  font-size: 0.75rem;
  color: #555;
}
.season-rank-group {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  flex-wrap: wrap;
}
.season-rank-label {
  padding: 0.05rem 0.4rem;
  border-radius: 3px;
  font-weight: 600;
  font-size: 0.7rem;
}
.season-rank-label.pos {
  background: #d1fae5;
  color: #065f46;
}
.season-rank-label.neg {
  background: #fee2e2;
  color: #991b1b;
}
.season-rank-item {
  color: #444;
}
.season-window {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.4rem 0;
  border-top: 1px dashed rgba(0, 0, 0, 0.1);
  border-bottom: 1px dashed rgba(0, 0, 0, 0.1);
  font-size: 0.85rem;
}
.season-window-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.season-window-row.hint {
  color: #555;
  font-size: 0.75rem;
}
.season-window-label {
  padding: 0.1rem 0.45rem;
  border-radius: 4px;
  font-size: 0.72rem;
  font-weight: 600;
}
.season-window-label.buy {
  background: #d1fae5;
  color: #065f46;
}
.season-window-label.sell {
  background: #fef3c7;
  color: #92400e;
}
.skip-notice {
  background: #fef3c7;
  border: 1px solid #fde68a;
  padding: 0.4rem 0.6rem;
  border-radius: 4px;
  font-size: 0.85rem;
  color: #78350f;
}
.sell-btn {
  padding: 0.3rem 0.7rem;
  background: #dc2626;
  color: #fff;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.8rem;
  font-weight: 600;
}
.sell-btn:hover {
  background: #b91c1c;
}
.sell-btn:disabled {
  background: #94a3b8;
  cursor: not-allowed;
}
.auto-note {
  margin: 0.4rem 0 0.6rem;
  padding: 0.5rem 0.75rem;
  background: #f0f9ff;
  border: 1px solid #bae6fd;
  color: #075985;
  border-radius: 6px;
  font-size: 0.85rem;
}
.held-row td {
  background: #ecfdf5;
}
.held-tag {
  display: inline-block;
  padding: 0.15rem 0.5rem;
  background: #10b981;
  color: #fff;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
}
.candidate-tag {
  display: inline-block;
  padding: 0.15rem 0.5rem;
  background: #eef2f7;
  color: #475569;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
}
.exit-rules {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: 0.72rem;
  line-height: 1.3;
}
.exit-rule.tp {
  color: #047857;
}
.exit-rule.sl {
  color: #b91c1c;
}
.exit-rule.time {
  color: #475569;
}
.exit-reason-tag {
  display: inline-block;
  padding: 0.1rem 0.5rem;
  border-radius: 4px;
  font-size: 0.72rem;
  font-weight: 600;
  background: #e2e8f0;
  color: #334155;
}
.exit-reason-tag.tp_15pct {
  background: #d1fae5;
  color: #065f46;
}
.exit-reason-tag.sl_10pct {
  background: #fee2e2;
  color: #991b1b;
}
.exit-reason-tag.time_90d {
  background: #e0e7ff;
  color: #3730a3;
}
.auth-btn {
  margin-left: 0.5rem;
  padding: 0.4rem 0.8rem;
  border: 1px solid #cbd2da;
  background: #fff;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.8rem;
  color: #333;
}
.auth-btn:hover {
  background: #f1f5f9;
}
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 50;
}
.modal {
  background: #fff;
  border-radius: 8px;
  padding: 1.25rem 1.5rem;
  min-width: 280px;
  box-shadow: 0 20px 40px rgba(15, 23, 42, 0.3);
}
.modal h3 {
  margin: 0 0 0.75rem;
  font-size: 1rem;
}
.modal input {
  width: 100%;
  padding: 0.5rem 0.6rem;
  border: 1px solid #cbd2da;
  border-radius: 4px;
  font-size: 0.95rem;
  box-sizing: border-box;
}
.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.75rem;
}
.modal-actions button {
  padding: 0.4rem 0.9rem;
  border-radius: 4px;
  border: 1px solid #cbd2da;
  background: #fff;
  cursor: pointer;
  font-size: 0.85rem;
}
.modal-actions button[type="submit"] {
  background: #2563eb;
  color: #fff;
  border-color: #2563eb;
}
.modal-actions button[type="submit"]:disabled {
  background: #94a3b8;
  border-color: #94a3b8;
  cursor: not-allowed;
}
.login-error {
  color: #c0392b;
  font-size: 0.8rem;
  margin: 0.4rem 0 0;
}
.pattern-note {
  margin: 0 0 0.5rem;
  color: #475569;
  font-size: 0.78rem;
}
.virtual-badge {
  margin: 0.25rem 0 0.75rem;
  padding: 0.5rem 0.75rem;
  background: #fef3c7;
  border: 1px solid #fde68a;
  color: #78350f;
  border-radius: 6px;
  font-size: 0.85rem;
  font-weight: 600;
}
.app-footer {
  margin-top: 2rem;
  padding-top: 1rem;
  border-top: 1px solid #e2e8f0;
  color: #475569;
  font-size: 0.78rem;
  text-align: center;
}
.app-footer p {
  margin: 0.3rem 0;
}
.footer-nav {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  justify-content: center;
  margin: 0.4rem 0;
}
.footer-nav a {
  color: #334155;
  text-decoration: none;
}
.footer-nav a:hover {
  text-decoration: underline;
}
.footer-sub {
  color: #94a3b8;
  font-size: 0.7rem;
}
</style>
