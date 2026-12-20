import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    out: { type: "string", default: "data/auto_portfolio.sql" },
    apply: { type: "boolean", default: false },
    remote: { type: "boolean", default: false },
    strategy: { type: "string", default: "range_oscillator_buy" },
  },
});

const OUT_PATH = resolve(process.cwd(), values.out!);
const DB_NAME = "stock-ai";
const REMOTE_FLAG = values.remote ? "--remote" : "--local";
const STRATEGY = values.strategy!;

const MAX_HOLDINGS = 10;
const PER_POSITION_YEN = 100_000;
const START_CAPITAL = 1_000_000;
const TP_PCT = 0.15;
const SL_PCT = 0.10;
const TIME_EXIT_DAYS = 90;

const q = <T>(sql: string): T[] => {
  const res = spawnSync(
    "bunx",
    ["wrangler", "d1", "execute", DB_NAME, REMOTE_FLAG, "--json", "--command", sql],
    { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 },
  );
  if (res.status !== 0) {
    console.error(res.stderr);
    throw new Error("d1 query failed");
  }
  const parsed = JSON.parse(res.stdout) as Array<{ results: T[] }>;
  return parsed[0]?.results ?? [];
};

const esc = (s: string) => s.replace(/'/g, "''");

const ymdToDate = (ymd: number): Date => {
  const y = Math.floor(ymd / 10000);
  const m = Math.floor((ymd % 10000) / 100);
  const d = ymd % 100;
  return new Date(Date.UTC(y, m - 1, d));
};
const dateToYmd = (d: Date): number =>
  d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
const daysBetween = (a: number, b: number): number =>
  Math.floor((ymdToDate(b).getTime() - ymdToDate(a).getTime()) / 86400000);

type OpenRow = {
  id: number;
  code: string;
  buy_date: number;
  buy_price: number;
  shares: number;
  investment_yen: number;
};
type LatestCloseRow = { code: string; date: number; close: number };
type CashRow = { spent: number; recovered: number };
type TodayPickRow = { code: string; run_date: number; entry_close: number };

const main = async () => {
  const now = Math.floor(Date.now() / 1000);
  const stmts: string[] = [];

  const opens = q<OpenRow>(
    `SELECT id, code, buy_date, buy_price, shares, investment_yen
     FROM virtual_portfolio_trades WHERE sell_date IS NULL ORDER BY buy_date ASC, id ASC`,
  );
  console.log(`open positions: ${opens.length}`);

  if (opens.length === 0 && false) {
    // noop
  }

  const codesCsv = opens.map((o) => `'${esc(o.code)}'`).join(",");
  const latestCloseByCode = new Map<string, LatestCloseRow>();
  if (opens.length > 0) {
    const rows = q<LatestCloseRow>(
      `SELECT c.code, c.date, c.close FROM candles c
       JOIN (SELECT code, MAX(date) AS d FROM candles WHERE code IN (${codesCsv}) AND close > 0 GROUP BY code) m
         ON c.code = m.code AND c.date = m.d
       WHERE c.close > 0`,
    );
    for (const r of rows) latestCloseByCode.set(r.code, r);
  }

  const latestMarketDateRow = q<{ d: number }>(
    `SELECT MAX(date) AS d FROM candles WHERE close > 0`,
  );
  const latestMarketDate = latestMarketDateRow[0]?.d ?? dateToYmd(new Date());
  console.log(`latest market date: ${latestMarketDate}`);

  let exitCount = 0;
  const freedIds = new Set<number>();
  for (const o of opens) {
    const latest = latestCloseByCode.get(o.code);
    if (!latest) continue;
    const price = latest.close;
    const days = daysBetween(o.buy_date, latest.date);
    const pctChange = (price - o.buy_price) / o.buy_price;

    let reason: string | null = null;
    if (pctChange >= TP_PCT) reason = "tp_15pct";
    else if (pctChange <= -SL_PCT) reason = "sl_10pct";
    else if (days >= TIME_EXIT_DAYS) reason = "time_90d";

    if (!reason) continue;

    const sellValue = price * o.shares;
    const pnlYen = sellValue - o.investment_yen;
    const pnlPct = pctChange * 100;
    stmts.push(
      `UPDATE virtual_portfolio_trades SET sell_date=${latest.date}, sell_price=${price}, pnl_yen=${pnlYen}, pnl_pct=${pnlPct}, exit_reason='${reason}', updated_at=${now} WHERE id=${o.id};`,
    );
    freedIds.add(o.id);
    exitCount++;
    console.log(`  EXIT ${o.code}: ${reason} buy=${o.buy_price} sell=${price} pnl=${Math.round(pnlYen)}円 (${pnlPct.toFixed(1)}%)`);
  }
  console.log(`exits: ${exitCount}`);

  const remainingOpens = opens.filter((o) => !freedIds.has(o.id));
  const slotsFree = MAX_HOLDINGS - remainingOpens.length;

  const cashRow = q<CashRow>(
    `SELECT COALESCE(SUM(investment_yen), 0) AS spent,
            COALESCE(SUM(CASE WHEN sell_date IS NOT NULL THEN sell_price * shares ELSE 0 END), 0) AS recovered
     FROM virtual_portfolio_trades`,
  );
  let cashBefore = START_CAPITAL - (cashRow[0]?.spent ?? 0) + (cashRow[0]?.recovered ?? 0);
  for (const o of opens) {
    if (freedIds.has(o.id)) {
      const latest = latestCloseByCode.get(o.code);
      if (latest) cashBefore += latest.close * o.shares;
    }
  }
  console.log(`cash after exits (projected): ${Math.round(cashBefore)}円`);
  console.log(`slots free: ${slotsFree}`);

  if (slotsFree <= 0) {
    console.log("portfolio full, no new entries");
  } else {
    const heldCodes = new Set(remainingOpens.map((o) => o.code));
    const todayPicks = q<TodayPickRow>(
      `SELECT code, run_date, entry_close FROM pattern_picks
       WHERE patterns='${esc(STRATEGY)}' AND run_date=(SELECT MAX(run_date) FROM pattern_picks WHERE patterns='${esc(STRATEGY)}')
       ORDER BY code ASC`,
    );
    console.log(`today's picks: ${todayPicks.length}`);

    let entries = 0;
    let cash = cashBefore;
    for (const p of todayPicks) {
      if (entries >= slotsFree) break;
      if (heldCodes.has(p.code)) continue;
      const latest = latestCloseByCode.get(p.code);
      const price = latest?.close ?? p.entry_close;
      let shares = Math.floor(PER_POSITION_YEN / price / 100) * 100;
      if (shares < 100) shares = 100;
      const investment = shares * price;
      if (cash < investment) {
        console.log(`  skip ${p.code}: cash shortage (need ${Math.round(investment)}, have ${Math.round(cash)})`);
        continue;
      }
      stmts.push(
        `INSERT INTO virtual_portfolio_trades (code, signal_date, buy_date, buy_price, shares, investment_yen, created_at, updated_at) VALUES ('${esc(p.code)}', ${p.run_date}, ${latestMarketDate}, ${price}, ${shares}, ${investment}, ${now}, ${now});`,
      );
      cash -= investment;
      entries++;
      heldCodes.add(p.code);
      console.log(`  BUY ${p.code}: ${shares}株 × ${price}円 = ${Math.round(investment)}円`);
    }
    console.log(`entries: ${entries}`);
  }

  if (stmts.length === 0) {
    console.log("no changes");
    return;
  }

  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, stmts.join("\n") + "\n", "utf8");
  console.log(`wrote: ${OUT_PATH} (${stmts.length} statements)`);

  if (values.apply) {
    const res = spawnSync(
      "bunx",
      ["wrangler", "d1", "execute", DB_NAME, REMOTE_FLAG, "--file", OUT_PATH],
      { encoding: "utf8", stdio: "inherit", maxBuffer: 256 * 1024 * 1024 },
    );
    if (res.status !== 0) throw new Error("apply failed");
  }
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
