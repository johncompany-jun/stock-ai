import { sqliteTable, text, real, integer, index, primaryKey } from "drizzle-orm/sqlite-core";

export const stocks = sqliteTable(
  "stocks",
  {
    code: text("code").primaryKey(),
    name: text("name").notNull(),
    market: text("market").notNull(),
    price: real("price"),
    changeAbs: real("change_abs"),
    changePct: real("change_pct"),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => ({
    marketIdx: index("stocks_market_idx").on(t.market),
    nameIdx: index("stocks_name_idx").on(t.name),
  }),
);

export type Stock = typeof stocks.$inferSelect;

export const candles = sqliteTable(
  "candles",
  {
    code: text("code").notNull(),
    date: integer("date").notNull(),
    open: real("open").notNull(),
    high: real("high").notNull(),
    low: real("low").notNull(),
    close: real("close").notNull(),
    volume: real("volume").notNull(),
    adjClose: real("adj_close"),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.code, t.date] }),
    codeIdx: index("candles_code_idx").on(t.code),
  }),
);

export type Candle = typeof candles.$inferSelect;

export const patternPicks = sqliteTable(
  "pattern_picks",
  {
    code: text("code").notNull(),
    runDate: integer("run_date").notNull(),
    patterns: text("patterns").notNull(),
    entryClose: real("entry_close").notNull(),
    actual5dClose: real("actual_5d_close"),
    actual5dDate: integer("actual_5d_date"),
    return5dPct: real("return_5d_pct"),
    actual15dClose: real("actual_15d_close"),
    actual15dDate: integer("actual_15d_date"),
    return15dPct: real("return_15d_pct"),
    actual30dClose: real("actual_30d_close"),
    actual30dDate: integer("actual_30d_date"),
    return30dPct: real("return_30d_pct"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.code, t.runDate] }),
    runDateIdx: index("pattern_picks_run_date_idx").on(t.runDate),
  }),
);

export type PatternPick = typeof patternPicks.$inferSelect;

export const stockTrades = sqliteTable(
  "stock_trades",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    strategy: text("strategy").notNull(),
    code: text("code").notNull(),
    signalDate: integer("signal_date").notNull(),
    buyDate: integer("buy_date").notNull(),
    buyPrice: real("buy_price").notNull(),
    shares: integer("shares").notNull(),
    investmentYen: real("investment_yen").notNull(),
    sellDate: integer("sell_date"),
    sellPrice: real("sell_price"),
    pnlYen: real("pnl_yen"),
    pnlPct: real("pnl_pct"),
    exitReason: text("exit_reason"),
    equityAfter: real("equity_after"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => ({
    strategyIdx: index("stock_trades_strategy_idx").on(t.strategy),
    buyDateIdx: index("stock_trades_buy_date_idx").on(t.buyDate),
    sellDateIdx: index("stock_trades_sell_date_idx").on(t.sellDate),
  }),
);

export type StockTrade = typeof stockTrades.$inferSelect;

export const virtualPortfolioTrades = sqliteTable(
  "virtual_portfolio_trades",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    code: text("code").notNull(),
    signalDate: integer("signal_date").notNull(),
    buyDate: integer("buy_date").notNull(),
    buyPrice: real("buy_price").notNull(),
    shares: integer("shares").notNull(),
    investmentYen: real("investment_yen").notNull(),
    sellDate: integer("sell_date"),
    sellPrice: real("sell_price"),
    pnlYen: real("pnl_yen"),
    pnlPct: real("pnl_pct"),
    exitReason: text("exit_reason"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => ({
    buyDateIdx: index("virtual_portfolio_buy_date_idx").on(t.buyDate),
    sellDateIdx: index("virtual_portfolio_sell_date_idx").on(t.sellDate),
  }),
);

export type VirtualPortfolioTrade = typeof virtualPortfolioTrades.$inferSelect;

export const watchlist = sqliteTable(
  "watchlist",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    code: text("code").notNull(),
    signalDate: integer("signal_date").notNull(),
    entryPrice: real("entry_price").notNull(),
    addedAt: integer("added_at").notNull(),
    removedAt: integer("removed_at"),
    note: text("note"),
  },
  (t) => ({
    codeIdx: index("watchlist_code_idx").on(t.code),
    addedAtIdx: index("watchlist_added_at_idx").on(t.addedAt),
  }),
);

export type Watchlist = typeof watchlist.$inferSelect;

export const fxCandles = sqliteTable(
  "fx_candles",
  {
    pair: text("pair").notNull(),
    timestampUtc: integer("timestamp_utc").notNull(),
    open: real("open").notNull(),
    high: real("high").notNull(),
    low: real("low").notNull(),
    close: real("close").notNull(),
    volume: real("volume").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.pair, t.timestampUtc] }),
    pairIdx: index("fx_candles_pair_idx").on(t.pair),
  }),
);

export type FxCandle = typeof fxCandles.$inferSelect;

export const fxFeatures = sqliteTable(
  "fx_features",
  {
    pair: text("pair").notNull(),
    date: text("date").notNull(),
    entryTsUtc: integer("entry_ts_utc").notNull(),
    entryPrice: real("entry_price").notNull(),
    nyDeltaPips: real("ny_delta_pips"),
    morningTrendBps: real("morning_trend_bps"),
    gotoubiFlag: integer("gotoubi_flag").notNull(),
    dow: integer("dow").notNull(),
    label995Pips: real("label_995_pips"),
    tpHitMin: integer("tp_hit_min"),
    slHitMin: integer("sl_hit_min"),
    nikkeiPrevReturnBps: real("nikkei_prev_return_bps"),
    dxyPrevReturnBps: real("dxy_prev_return_bps"),
    tnxPrevReturnBps: real("tnx_prev_return_bps"),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.pair, t.date] }),
    dateIdx: index("fx_features_date_idx").on(t.date),
  }),
);

export type FxFeature = typeof fxFeatures.$inferSelect;

export const externalDaily = sqliteTable(
  "external_daily",
  {
    symbol: text("symbol").notNull(),
    date: text("date").notNull(),
    close: real("close").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.symbol, t.date] }),
    symbolIdx: index("external_daily_symbol_idx").on(t.symbol),
  }),
);

export type ExternalDaily = typeof externalDaily.$inferSelect;

export const fxPredictions = sqliteTable(
  "fx_predictions",
  {
    pair: text("pair").notNull(),
    date: text("date").notNull(),
    entryPrice: real("entry_price").notNull(),
    direction: text("direction").notNull(),
    probability: real("probability").notNull(),
    confidence: real("confidence").notNull(),
    longWins: integer("long_wins").notNull(),
    shortWins: integer("short_wins").notNull(),
    avgLong: real("avg_long").notNull(),
    avgShort: real("avg_short").notNull(),
    k: integer("k").notNull(),
    seeds: integer("seeds").notNull(),
    actualLabelPips: real("actual_label_pips"),
    actualTpHitMin: integer("actual_tp_hit_min"),
    actualSlHitMin: integer("actual_sl_hit_min"),
    pnlPips: real("pnl_pips"),
    hit: integer("hit"),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.pair, t.date] }),
    dateIdx: index("fx_predictions_date_idx").on(t.date),
  }),
);

export type FxPrediction = typeof fxPredictions.$inferSelect;

export const waitlist = sqliteTable(
  "waitlist",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    email: text("email").notNull().unique(),
    category: text("category").notNull(),
    addedAt: integer("added_at").notNull(),
    confirmedAt: integer("confirmed_at"),
    unsubscribedAt: integer("unsubscribed_at"),
    ip: text("ip"),
    userAgent: text("user_agent"),
  },
  (t) => ({
    addedAtIdx: index("waitlist_added_at_idx").on(t.addedAt),
    categoryIdx: index("waitlist_category_idx").on(t.category),
  }),
);

export type Waitlist = typeof waitlist.$inferSelect;

export const contacts = sqliteTable(
  "contacts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    email: text("email").notNull(),
    category: text("category").notNull(),
    message: text("message").notNull(),
    addedAt: integer("added_at").notNull(),
    repliedAt: integer("replied_at"),
    ip: text("ip"),
    userAgent: text("user_agent"),
  },
  (t) => ({
    addedAtIdx: index("contacts_added_at_idx").on(t.addedAt),
    categoryIdx: index("contacts_category_idx").on(t.category),
  }),
);

export type Contact = typeof contacts.$inferSelect;
