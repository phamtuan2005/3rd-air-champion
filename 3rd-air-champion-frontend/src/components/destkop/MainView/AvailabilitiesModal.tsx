import { useEffect, useMemo, useRef, useState } from "react";
import { startOfToday, startOfMonth, endOfMonth, eachDayOfInterval, subMonths, startOfWeek, addDays, isSameMonth } from "date-fns";
import { format } from "date-fns-tz";
import { dayType } from "../../../util/types/dayType";
import { roomType } from "../../../util/types/roomType";
import RoomBadge from "../../shared/RoomBadge";
import { fetchAssignments, fetchCleaners, rateOn, CleanerType, CleaningAssignmentType } from "../../../util/cleanerOperations";
import { fetchMiscExpenses, isExpenseInMonth, MiscExpenseType } from "../../../util/miscOperations";
import {
  buildPeriodBookings,
  buildPeriodOverview,
  periodLabel,
  periodMonthKeys,
  periodStart,
  periodTotals,
  periodYearBefore,
  quarterOf,
  quarterPeriod,
  sameDayLastYear,
  yearPeriod,
  CostItem,
  Period,
  PeriodBookings,
  PeriodOverview,
  PeriodTotals,
} from "../../../util/periodOverview";
import { fetchCharges, isChargeInMonth, ChargeType } from "../../../util/chargeOperations";
import { chargePattern, projectedMonthCharges } from "../../../util/chargeForecast";
import {
  bookingNightAmount,
  getRoomMonthEstimates,
  monthDateKeys,
  getDayGross,
  getRoomWeekdayOdds,
  ODDS_WINDOW_DAYS,
} from "../../../util/profit";
import { getCleaningEntriesFor } from "../../../util/cleaningTasks";

// App money palette (matches the Total / Net badges): emerald for profit, rose
// for a loss. A single measure per chart, so no categorical CVD pair — and the
// Net chart encodes sign by bar direction (above/below zero) + a signed label,
// not color alone.
const TREND_BLUE = "#2563eb"; // Gross profit (revenue / top line)
const TREND_EMERALD = "#059669"; // Net profit ≥ 0 (bottom line kept)
const TREND_ROSE = "#e11d48"; // Net profit < 0 (a loss month)
const TREND_ORANGE = "#eb6834"; // AirBnB-share bars — distinct from the money greens
const TREND_AMBER = "#d97706"; // Cleaning fee (a cost) — validated pair w/ violet, ≥3:1
const TREND_VIOLET = "#7c3aed"; // Misc fee (a cost)

interface TrendRow {
  month: string; // yyyy-MM
  label: string; // "Jul"
  longLabel: string; // "Jul 2026"
  gross: number;
  cleaning: number;
  misc: number;
  net: number;
}

const fmtFull = (n: number) => `${n < 0 ? "−" : ""}$${Math.round(Math.abs(n)).toLocaleString()}`;
const fmtShort = (n: number) => {
  const a = Math.abs(n);
  const s = n < 0 ? "−" : "";
  // Always one decimal in the k-range so e.g. $10,333 reads "$10.3k", not "$10k".
  if (a >= 1000) return `${s}$${(a / 1000).toFixed(1)}k`;
  return `${s}$${Math.round(a)}`;
};
const fmtPct = (n: number) => `${Math.round(n)}%`;
const fmtPctFull = (n: number) => `${n.toFixed(1)}%`;

interface BarRow {
  month: string;
  label: string;
  longLabel: string;
  value: number;
  predicted?: number; // projected total (booked + expected open nights); drawn as a dashed cap when > value
}

// How many months the trend tabs show, current month last. It was six, and
// Anh-Tuan wanted the year: "I want to show you the statistic for the whole
// year, but the window stops with just 6 months." Twelve bars in the same
// 320-unit width means each slot is ~26 wide, so the charts below size their
// labels from the slot rather than assuming the roomy six-bar layout.
const TREND_MONTHS = 12;

// The trend spans a year boundary now, so a bare "Jan" is ambiguous. The year
// is written once under the first month and again under each January, rather
// than on every label, which at twelve bars would not fit.
const yearLabelFor = (rows: { month: string }[], i: number): string | null =>
  i === 0 || rows[i].month.endsWith("-01") ? rows[i].month.slice(0, 4) : null;

// Dependency-free SVG bar chart with a zero baseline (handles negatives), direct
// value labels, and a native hover tooltip per bar. Unit-agnostic: pass fmt/fmtTip
// for $ or %; pass axisMax to pin the scale (e.g. 100 for a percentage).
const TrendBars = ({
  rows,
  colorFor,
  fmt = fmtShort,
  fmtTip = fmtFull,
  axisMax,
}: {
  rows: BarRow[];
  colorFor: (v: number) => string;
  fmt?: (v: number) => string;
  fmtTip?: (v: number) => string;
  axisMax?: number;
}) => {
  const vals = rows.map((r) => r.value);
  // Predicted caps can sit above the bars, so include them when scaling.
  const scaleVals = [...vals, ...rows.map((r) => r.predicted ?? r.value)];
  const maxV = axisMax ?? Math.max(0, ...scaleVals);
  const minV = axisMax != null ? 0 : Math.min(0, ...vals);
  const range = maxV - minV || 1;
  const W = 320;
  const H = 150;
  const padX = 6;
  const padTop = 16;
  const padBottom = 30; // month label, then the year row beneath it
  const plotH = H - padTop - padBottom;
  const n = Math.max(rows.length, 1);
  const slot = (W - padX * 2) / n;
  const bw = Math.min(30, slot * 0.62);
  // Twelve bars leave ~26 units a slot; "$10.5k" at 9 units a glyph is wider
  // than that and ran into its neighbours. Sized from the slot, not the count,
  // so a wider chart or fewer months get the roomy labels back on their own.
  const roomy = slot >= 40;
  // The value over each bar is what the chart is for, so it is set as large as
  // the slot allows. A narrow slot is sized from the longest label: "73%" fits
  // at 9 where "$10.3k" needs 8 to keep off its neighbour. (Both were 7, which
  // on a phone came out at about six pixels.)
  const longest = Math.max(0, ...rows.flatMap((r) => [fmt(r.value).length, r.predicted != null ? fmt(r.predicted).length : 0]));
  const valueFont = roomy ? 11 : longest <= 4 ? 9.5 : 8;
  const predFont = roomy ? 10 : valueFont - 0.5;
  const axisFont = roomy ? 10 : 8.5;
  const zeroY = padTop + (maxV / range) * plotH;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" style={{ display: "block" }}>
      <line x1={padX} x2={W - padX} y1={zeroY} y2={zeroY} stroke="#c3c2b7" strokeWidth="1" />
      {rows.map((r, i) => {
        const v = r.value;
        const x = padX + slot * i + (slot - bw) / 2;
        const h = (Math.abs(v) / range) * plotH;
        const y = v >= 0 ? zeroY - h : zeroY;
        // Projected total (this + future months): a dashed cap above the solid
        // "booked" bar, with a faint fill for the expected-still-to-come portion.
        //
        // The old threshold hid the cap unless the projection beat booked by 1%
        // of the whole axis — so a nearly-full month, where projected sits just
        // above booked, lost its projection entirely. That is precisely the month
        // the projection is most reassuring on, and it read as a missing feature.
        // Now anything above booked draws; the floor only screens float noise and
        // past months, where projected equals booked exactly.
        const showPred = r.predicted != null && r.predicted - v > Math.max(0.5, range * 0.002);
        const yPred = showPred ? zeroY - (r.predicted! / range) * plotH : 0;
        // With the cap that close to the bar top, the two value labels would sit
        // on each other. The projected number keeps the space above the dashed
        // line and the booked number moves inside its own bar, which is solid
        // enough to read white — rather than one of them being dropped.
        const gap = y - yPred;
        // Room for both labels is one line of the value font plus a little air.
        const clear = valueFont + 3;
        const labelInside = showPred && gap <= clear && h > clear + 5;
        const showPredLabel = showPred && (gap > clear || labelInside);
        return (
          <g key={r.month}>
            {showPred && (
              <>
                <rect x={x} y={yPred} width={bw} height={Math.max(0, y - yPred)} fill={colorFor(r.predicted!)} opacity={0.13} />
                <line x1={x - 2} x2={x + bw + 2} y1={yPred} y2={yPred} stroke={colorFor(r.predicted!)} strokeWidth="1.5" strokeDasharray="3 2" />
                {showPredLabel && (
                  <text x={x + bw / 2} y={yPred - 2.5} textAnchor="middle" fontSize={predFont} fontWeight="600" fill="#6b7280">
                    {fmt(r.predicted!)}
                  </text>
                )}
              </>
            )}
            <rect x={x} y={y} width={bw} height={Math.max(h, 1)} rx="2.5" fill={colorFor(v)}>
              <title>{`${r.longLabel}: ${fmtTip(v)}${showPred ? ` · projected ${fmtTip(r.predicted!)}` : ""}`}</title>
            </rect>
            <text
              x={x + bw / 2}
              y={labelInside ? y + valueFont + 2 : v >= 0 ? y - 3 : zeroY - 4}
              textAnchor="middle"
              fontSize={valueFont}
              fontWeight="700"
              fill={labelInside ? "#ffffff" : "#1f2937"}
            >
              {fmt(v)}
            </text>
            <text x={x + bw / 2} y={H - 16} textAnchor="middle" fontSize={axisFont} fill="#898781">
              {r.label}
            </text>
            {yearLabelFor(rows, i) && (
              <text x={x + bw / 2} y={H - 5} textAnchor="middle" fontSize="8" fill="#b1afa6">
                {yearLabelFor(rows, i)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

// Grouped bar chart — two bars per month (e.g. Cleaning vs Misc), all positive.
// A legend names the series (required for >= 2), native hover tooltip per bar.
const GroupedBars = ({
  rows,
  series,
}: {
  rows: { month: string; label: string; longLabel: string; values: number[] }[];
  series: { name: string; color: string }[];
}) => {
  const maxV = Math.max(0, ...rows.flatMap((r) => r.values)) || 1;
  const W = 320;
  const H = 150;
  const padX = 6;
  const padTop = 18;
  const padBottom = 30; // month label, then the year row beneath it
  const plotH = H - padTop - padBottom;
  const baseY = padTop + plotH;
  const n = Math.max(rows.length, 1);
  const slot = (W - padX * 2) / n;
  const groupW = Math.min(38, slot * 0.66);
  const gap = 3;
  const bw = (groupW - gap * (series.length - 1)) / series.length;
  // At twelve months each bar is ~7 units wide and two "$300" labels a group
  // sat on top of each other. Below this width the bars keep their hover
  // tooltips and the legend carries each series' total for the whole window,
  // so the numbers are still on screen — just once each instead of twelve
  // times unreadably.
  const perBarLabels = bw >= 11;
  const totals = series.map((_, j) => rows.reduce((sum, r) => sum + (r.values[j] ?? 0), 0));
  const axisFont = slot >= 40 ? 9 : 8;
  return (
    <>
      <div className="mb-1 flex items-center gap-3">
        {series.map((s, j) => (
          <span key={s.name} className="flex items-center gap-1 text-[10px] text-gray-500">
            <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />
            {s.name}
            {!perBarLabels && (
              <span className="font-semibold text-gray-700">{fmtShort(totals[j])} total</span>
            )}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" style={{ display: "block" }}>
        <line x1={padX} x2={W - padX} y1={baseY} y2={baseY} stroke="#c3c2b7" strokeWidth="1" />
        {rows.map((r, i) => {
          const gx = padX + slot * i + (slot - groupW) / 2;
          return (
            <g key={r.month}>
              {series.map((s, j) => {
                const v = r.values[j];
                const h = (v / maxV) * plotH;
                const x = gx + j * (bw + gap);
                return (
                  <g key={s.name}>
                    <rect x={x} y={baseY - h} width={bw} height={Math.max(h, 1)} rx="2" fill={s.color}>
                      <title>{`${s.name} · ${r.longLabel}: ${fmtFull(v)}`}</title>
                    </rect>
                    {perBarLabels && (
                      <text
                        x={x + bw / 2}
                        y={baseY - h - 3}
                        textAnchor="middle"
                        fontSize="7.5"
                        fontWeight="600"
                        fill={s.color}
                      >
                        {fmtShort(v)}
                      </text>
                    )}
                  </g>
                );
              })}
              <text x={gx + groupW / 2} y={H - 16} textAnchor="middle" fontSize={axisFont} fill="#898781">
                {r.label}
              </text>
              {yearLabelFor(rows, i) && (
                <text x={gx + groupW / 2} y={H - 5} textAnchor="middle" fontSize="8" fill="#b1afa6">
                  {yearLabelFor(rows, i)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </>
  );
};

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// "Dec 1" from a yyyy-MM-dd key, by string, so no timezone can change the day.
const dayLabel = (dateKey: string) =>
  `${MONTH_SHORT[Number(dateKey.slice(5, 7)) - 1]} ${Number(dateKey.slice(8, 10))}`;
// "Jan" and "Jan 2026" from a yyyy-MM key.
const monthShort = (monthKey: string) => MONTH_SHORT[Number(monthKey.slice(5, 7)) - 1];
const monthLong = (monthKey: string) => `${monthShort(monthKey)} ${monthKey.slice(0, 4)}`;

// The words a period panel needs: "Q4 2026", "Q4 2025", "quarter", "Oct 1".
const periodWords = (p: Period) => ({
  label: periodLabel(p),
  prevLabel: periodLabel(periodYearBefore(p)),
  unit: p.months === 12 ? "year" : "quarter",
  start: dayLabel(periodStart(p)),
});

// The Quarterly and Yearly Profit tabs' body. Kept out of the modal so the
// modal only fetches and the arithmetic stays in util/periodOverview, where it
// is tested.
// The number a panel is for, set larger than anything else on it.
//
// The figures were all within a size of each other — net profit in a badge
// beside rows of gross and costs nearly as large — so the eye had nothing to
// land on, and the one number the host opens the panel to read sat at the
// bottom of the card. Now it comes first, at hero size, with the comparison to
// last year right against it, and the figures that explain it follow smaller.
const Hero = ({
  label,
  value,
  tone,
  sub,
  badge,
}: {
  label: string;
  value: string;
  tone: "good" | "bad" | "neutral";
  sub?: React.ReactNode;
  badge?: React.ReactNode;
}) => (
  <div className="flex flex-col gap-0.5">
    <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</span>
    <span
      className={`text-4xl font-extrabold leading-tight tabular-nums ${
        tone === "good" ? "text-emerald-600" : tone === "bad" ? "text-rose-600" : "text-gray-900"
      }`}
    >
      {value}
    </span>
    {badge}
    {sub && <span className="text-xs text-gray-600">{sub}</span>}
  </div>
);

// Last year's comparison as a coloured chip, so "up" or "down" is seen before
// it is read. Arrow and word both — colour alone fails for a colour-blind host.
const ChangeBadge = ({ up, flat, text }: { up: boolean; flat?: boolean; text: React.ReactNode }) => (
  <span
    className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${
      flat ? "bg-gray-200 text-gray-700" : up ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
    }`}
  >
    {flat ? "=" : up ? "▲" : "▼"} {text}
  </span>
);

const PeriodProfitPanel = ({
  overview: y,
  lastYear,
}: {
  overview: PeriodOverview;
  lastYear: PeriodTotals | null;
}) => {
  const w = periodWords(y.period);
  const dollars = (n: number) => fmtFull(n);
  const t = y.toDate;
  // The figures under the hero: what made the net. A step below it in size.
  const row = (label: string, value: string, cls: string, sub?: React.ReactNode) => (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 flex-col">
        <span className="text-sm font-bold text-gray-800">{label}</span>
        {sub && <span className="text-xs text-gray-600">{sub}</span>}
      </div>
      <span className={`shrink-0 text-lg font-bold tabular-nums ${cls}`}>{value}</span>
    </div>
  );
  const b = (n: number) => <span className="font-bold text-gray-900">{dollars(n)}</span>;
  // A YEAR leads with gross, at hero size, and net follows smaller under the
  // costs (host, 2026-12-01): over a whole year the question is first how much
  // the house took in. Quarters keep net on top — asked for the year only.
  const grossFirst = y.period.months === 12;
  const netLine = (label: string, n: number) => (
    <div className="flex items-center justify-between gap-3 border-t border-gray-200 pt-2">
      <span className="text-sm font-bold text-gray-800">{label}</span>
      <span
        className={`shrink-0 text-2xl font-extrabold tabular-nums ${
          n >= 0 ? "text-emerald-600" : "text-rose-600"
        }`}
      >
        {dollars(n)}
      </span>
    </div>
  );
  const occupancy = t.availableNights > 0 ? Math.round((t.roomNights / t.availableNights) * 100) : 0;
  const change =
    lastYear && lastYear.gross > 0 ? Math.round(((t.gross - lastYear.gross) / lastYear.gross) * 100) : null;
  const share = y.cleaningShare != null ? Math.round(y.cleaningShare * 100) : null;

  return (
    <div className="flex flex-col gap-3">
      {y.phase !== "future" && (
        <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-xs">
          <h3 className="text-xs font-bold text-gray-700">
            {y.phase === "current" ? `So far · ${w.start} – ${dayLabel(y.toDateEnd)}` : `${w.label} · the whole ${w.unit}`}
          </h3>
          {/* Like for like: last year cut at the same day, so a period in
              progress is never measured against a finished one. On gross,
              not net: last year's cleaning is not fetched. */}
          <Hero
            label={grossFirst ? "Gross profit" : "Net profit"}
            value={dollars(grossFirst ? t.gross : t.net)}
            tone={grossFirst || t.net >= 0 ? "good" : "bad"}
            sub={
              grossFirst ? (
                <>
                  Direct {b(t.direct)} · AirBnB {b(t.airbnb)}
                  {t.charges > 0 && <> · Guest charges {b(t.charges)}</>}
                </>
              ) : undefined
            }
            badge={
              lastYear && change != null ? (
                <ChangeBadge
                  up={change >= 0}
                  flat={change === 0}
                  text={
                    <>
                      gross {Math.abs(change)}% vs {w.prevLabel}
                      {y.phase === "current" ? ` to ${dayLabel(sameDayLastYear(y.toDateEnd))}` : ""}
                    </>
                  }
                />
              ) : undefined
            }
          />
          <div className="flex flex-col gap-1 border-t border-gray-200 pt-2">
            {/* Where the money came from, because the three arrive differently:
                AirBnB pays out on its own schedule, direct guests pay the house,
                and charges are often still owed. */}
            {!grossFirst &&
              row(
                "Gross",
                dollars(t.gross),
                "text-emerald-600",
                <>
                  Direct {b(t.direct)} · AirBnB {b(t.airbnb)}
                  {t.charges > 0 && <> · Guest charges {b(t.charges)}</>}
                </>,
              )}
            {row("Cleaning fee", `−${dollars(t.cleaning)}`, "text-rose-600")}
            {row("Misc fee", `−${dollars(t.misc)}`, "text-rose-600")}
          </div>
          {grossFirst && netLine("Net profit", t.net)}
          <p className="text-xs text-gray-600">
            <span className="font-bold text-gray-900">{t.roomNights.toLocaleString()}</span> room-nights sold of{" "}
            {t.availableNights.toLocaleString()} (<span className="font-bold text-gray-900">{occupancy}%</span>) ·{" "}
            <span className="font-bold text-gray-900">{t.stays}</span> stay{t.stays === 1 ? "" : "s"}
          </p>
        </div>
      )}

      {y.phase !== "past" && (
        <div className="flex flex-col gap-2 rounded-xl border border-gray-200 px-3 py-3 text-xs">
          <h3 className="text-xs font-bold text-gray-700">
            {y.phase === "future" ? `${w.label}, expected` : `The whole of ${w.label}, expected`}
          </h3>
          <Hero
            label={grossFirst ? "Gross profit (est.)" : "Net profit (est.)"}
            value={dollars(grossFirst ? y.expected.gross : y.expected.net)}
            tone={grossFirst || y.expected.net >= 0 ? "good" : "bad"}
          />
          <div className="flex flex-col gap-1 border-t border-gray-200 pt-2">
            {!grossFirst && row("Gross", dollars(y.expected.gross), "text-emerald-600")}
            {row("Cleaning fee (est.)", `−${dollars(y.expected.cleaning)}`, "text-rose-600")}
            {row("Misc fee", `−${dollars(y.expected.misc)}`, "text-rose-600")}
          </div>
          {grossFirst && netLine("Net profit (est.)", y.expected.net)}
          {/* How the estimate is made, so a number that looks wrong can be
              checked rather than taken on trust. */}
          {/* The This Month card's Total counts every open night as sold, so
              the same month reads higher there. Said here, so two numbers for
              one month are explained rather than looking like a mistake. */}
          <p className="mt-1 text-[10px] leading-tight text-gray-400">
            Months still to come count what is booked, plus each open night at the room's usual
            rate, as often as that room has sold on that weekday over the last {ODDS_WINDOW_DAYS}{" "}
            days — so lower than This Month's Total, which counts every open night as sold. They
            also expect the usual guest charges.{" "}
            {share != null
              ? `Their cleaning is ${share}% of gross — its share over the last 12 months.`
              : "There is no cleaning history yet to estimate their cleaning from, so only what is recorded is counted."}{" "}
            Bills count every month they repeat.
          </p>
        </div>
      )}

      <div>
        <div className="mb-1 flex items-baseline justify-between">
          <span className="text-xs font-semibold text-gray-700">Gross by month</span>
          <span className="text-[10px] text-gray-400">booked ▪ · expected ┄</span>
        </div>
        <TrendBars
          rows={y.months.map((m) => ({
            month: m.month,
            label: monthShort(m.month),
            longLabel: monthLong(m.month),
            value: m.gross,
            predicted: m.ahead ? m.expectedGross : undefined,
          }))}
          colorFor={() => TREND_BLUE}
        />
      </div>

      {/* nowrap + a left gap on the money columns: the Stats panel is narrow,
          and a five-figure cost broke between its "−" and its "$" and ran into
          the net beside it. */}
      <table className="w-full border-collapse text-[11px] [&_td:not(:first-child)]:whitespace-nowrap [&_td:not(:first-child)]:pl-1.5">
        <thead>
          <tr className="border-b text-left text-gray-500">
            <th className="pb-1 font-semibold">Month</th>
            <th className="pb-1 text-right font-semibold">Gross</th>
            <th className="pb-1 text-right font-semibold">Costs</th>
            <th className="pb-1 text-right font-semibold">Net</th>
          </tr>
        </thead>
        <tbody>
          {y.months.map((m) => {
            const costs = m.expectedCleaning + m.misc;
            return (
              <tr key={m.month} className={`border-b border-gray-100 ${m.ahead ? "text-gray-500" : "text-gray-800"}`}>
                <td className="py-1.5 font-medium">
                  {monthShort(m.month)}
                  {m.ahead && <span className="ml-1 text-[10px] text-gray-400">est.</span>}
                </td>
                <td className="py-1.5 text-right tabular-nums">{dollars(m.expectedGross)}</td>
                <td className="py-1.5 text-right tabular-nums text-rose-600">
                  {costs > 0 ? `−${dollars(costs)}` : "—"}
                </td>
                <td
                  className={`py-1.5 text-right font-bold tabular-nums ${
                    m.expectedNet >= 0 ? "text-emerald-600" : "text-rose-600"
                  }`}
                >
                  {dollars(m.expectedNet)}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="font-bold text-gray-800">
            <td className="whitespace-nowrap pt-2">
              {w.label}
              {y.phase !== "past" && <span className="ml-1 text-[10px] font-normal text-gray-400">est.</span>}
            </td>
            <td className="pt-2 text-right tabular-nums">{dollars(y.expected.gross)}</td>
            <td className="pt-2 text-right tabular-nums text-rose-600">
              −{dollars(y.expected.cleaning + y.expected.misc)}
            </td>
            <td
              className={`pt-2 text-right tabular-nums ${y.expected.net >= 0 ? "text-emerald-600" : "text-rose-600"}`}
            >
              {dollars(y.expected.net)}
            </td>
          </tr>
        </tfoot>
      </table>
      <p className="text-[10px] text-gray-400">
        A finished month here is the same figure the Monthly Profit tab shows for it. Gross is room rates,
        a stay's fees once on its first night, and guest charges. Tap/hover a bar for the exact amount.
      </p>
    </div>
  );
};

// The Quarterly and Yearly Bookings tabs' body: how full the house was over the
// period, and how guests came and stayed. Nights only — the money is the
// Profit tabs'.
const PeriodBookingsPanel = ({ bookings: y, rooms }: { bookings: PeriodBookings; rooms: roomType[] }) => {
  const w = periodWords(y.period);
  const t = y.toDate;
  const occ = (n: number, of: number) => (of > 0 ? (n / of) * 100 : 0);
  const occupancy = occ(t.roomNights, t.availableNights);
  const lastOcc = y.lastYear ? occ(y.lastYear.roomNights, y.lastYear.availableNights) : null;
  // Percentage POINTS, not percent: 60% → 66% is "up 6 points". "Up 10%" would
  // be true too, and is exactly the kind of number that gets misread.
  const points = lastOcc != null ? Math.round(occupancy - lastOcc) : null;
  // Family stays at $0 are in here on purpose: they are nights the house gave,
  // and leaving them out would overstate what a sold night brings in.
  const perNight = t.roomNights > 0 ? (t.direct + t.airbnb) / t.roomNights : 0;
  const avgStay = t.stays > 0 ? t.stayNights / t.stays : 0;
  const airShare = occ(t.airbnbNights, t.roomNights);
  const firstAhead = y.months.find((m) => m.ahead);
  // A tile per supporting figure, value large and label small — four of them
  // read at a glance, where a list of rows had to be read line by line.
  const tile = (label: string, value: string, sub?: React.ReactNode) => (
    <div className="flex min-w-0 flex-col rounded-lg border border-gray-200 bg-white px-2.5 py-2">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{label}</span>
      <span className="text-2xl font-extrabold leading-tight tabular-nums text-gray-900">{value}</span>
      {sub && <span className="text-[11px] leading-tight text-gray-600">{sub}</span>}
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      {y.phase !== "future" && (
        <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-xs">
          <h3 className="text-xs font-bold text-gray-700">
            {y.phase === "current" ? `So far · ${w.start} – ${dayLabel(y.toDateEnd)}` : `${w.label} · the whole ${w.unit}`}
          </h3>
          {/* Like for like: last year cut at the same day. */}
          <Hero
            label="Booking rate"
            value={`${Math.round(occupancy)}%`}
            tone="good"
            badge={
              y.lastYear && points != null && lastOcc != null ? (
                <ChangeBadge
                  up={points > 0}
                  flat={points === 0}
                  text={
                    <>
                      {points === 0 ? "same as" : `${Math.abs(points)} point${Math.abs(points) === 1 ? "" : "s"} vs`}{" "}
                      {w.prevLabel}
                      {y.phase === "current" ? ` to ${dayLabel(sameDayLastYear(y.toDateEnd))}` : ""} (
                      {Math.round(lastOcc)}%)
                    </>
                  }
                />
              ) : undefined
            }
            sub={
              <>
                <span className="font-bold text-gray-900">{t.roomNights.toLocaleString()}</span> of{" "}
                {t.availableNights.toLocaleString()} room-nights sold
              </>
            }
          />
          <div className="grid grid-cols-2 gap-1.5 border-t border-gray-200 pt-2">
            {tile(
              "Stays",
              t.stays.toLocaleString(),
              y.lastYear ? <>{y.lastYear.stays.toLocaleString()} in {w.prevLabel} by now</> : undefined,
            )}
            {tile("Average stay", `${avgStay.toFixed(1)}`, "nights")}
            {tile("Per night sold", fmtFull(perNight), "family stays included")}
            {tile(
              "AirBnB",
              `${Math.round(airShare)}%`,
              <>
                {t.airbnbNights.toLocaleString()} nights · direct {(t.roomNights - t.airbnbNights).toLocaleString()}
              </>,
            )}
          </div>
        </div>
      )}

      {/* The pipeline: what is already sold for the rest of the period. */}
      {y.phase !== "past" && (
        <div className="flex items-baseline gap-2 rounded-xl border border-gray-200 px-3 py-2 text-xs text-gray-600">
          <span className="text-2xl font-extrabold tabular-nums text-gray-900">
            {y.aheadNights.toLocaleString()}
          </span>
          <span>
            room-night{y.aheadNights === 1 ? "" : "s"} already booked{" "}
            {y.phase === "future" ? `for ${w.label}` : `for the rest of ${w.label}`}
          </span>
        </div>
      )}

      <div>
        <div className="mb-1 flex items-baseline justify-between">
          <span className="text-xs font-semibold text-gray-700">Booking rate by month</span>
          <span className="text-[10px] text-gray-400">occupancy</span>
        </div>
        <TrendBars
          rows={y.months.map((m) => ({
            month: m.month,
            label: monthShort(m.month),
            longLabel: `${monthLong(m.month)}${m.ahead ? " (booked so far)" : ""}`,
            value: m.occupancy,
          }))}
          colorFor={() => TREND_EMERALD}
          fmt={fmtPct}
          fmtTip={fmtPctFull}
          axisMax={100}
        />
      </div>
      <div>
        <div className="mb-1 flex items-baseline justify-between">
          <span className="text-xs font-semibold text-gray-700">AirBnB share by month</span>
          <span className="text-[10px] text-gray-400">% of booked nights via AirBnB</span>
        </div>
        <TrendBars
          rows={y.months.map((m) => ({
            month: m.month,
            label: monthShort(m.month),
            longLabel: monthLong(m.month),
            value: m.airbnbShare,
          }))}
          colorFor={() => TREND_ORANGE}
          fmt={fmtPct}
          fmtTip={fmtPctFull}
          axisMax={100}
        />
      </div>

      <div>
        <h3 className="mb-1 text-xs font-semibold text-gray-700">
          By room{y.phase === "current" ? ", so far" : y.phase === "future" ? ", booked so far" : ""}
        </h3>
        <table className="w-full border-collapse text-[11px] [&_td:not(:first-child)]:whitespace-nowrap [&_td:not(:first-child)]:pl-1.5">
          <thead>
            <tr className="border-b text-left text-gray-500">
              <th className="pb-1 font-semibold">Room</th>
              <th className="pb-1 text-right font-semibold">Booked</th>
              <th className="pb-1 text-right font-semibold">Stays</th>
              <th className="pb-1 text-right font-semibold">Per night</th>
            </tr>
          </thead>
          <tbody>
            {y.rooms.map((r) => (
              <tr key={r.room.id} className="border-b border-gray-100 text-gray-800">
                <td className="py-1.5">
                  <RoomBadge room={r.room} rooms={rooms} />
                </td>
                {/* Nights spelled out and stacked under the rate rather than
                    shortened to "245n" — a shorthand saves width and costs a
                    question, as "5rm" once did on the Weekly tab. */}
                <td className="py-1.5 text-right tabular-nums leading-tight">
                  <span className="block font-bold">{Math.round(r.occupancy)}%</span>
                  <span className="block text-[10px] text-gray-400">{r.roomNights} nights</span>
                </td>
                <td className="py-1.5 text-right tabular-nums">{r.stays}</td>
                <td className="py-1.5 text-right tabular-nums">
                  {r.roomNights > 0 ? fmtFull(r.income / r.roomNights) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-[10px] text-gray-400">
        Booking rate = booked ÷ available room-nights; a blocked room is off the market, and a held
        stay counts as booked. A stay counts once, on its first night.
        {firstAhead && ` From ${monthShort(firstAhead.month)} on, months show what is booked so far.`}{" "}
        Tap/hover a bar for the exact figure.
      </p>
    </div>
  );
};

interface AvailabilitiesModalProps {
  monthMap: Map<string, dayType>;
  rooms: roomType[];
  currentMonth: Date;
  airbnbName?: string;
  hostId?: string;
  token?: string;
  // On mobile this lives inside MobilePanel, which keeps its children MOUNTED
  // and only slides them off screen — so without this the cleaning and misc
  // figures were fetched once at page load and never again, and a change in
  // Clean or Misc only appeared after reloading TiMag. Flipping to true on open
  // re-runs the fetches.
  isOpen?: boolean;
}

const AvailabilitiesModal = ({ monthMap, rooms, currentMonth, airbnbName, hostId, token, isOpen = true }: AvailabilitiesModalProps) => {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = startOfToday();

  // This month's cleaning cost (recorded hours × rate) and misc-expense total.
  // Both are subtracted from the estimated gross to show a net figure.
  const [cleaningFee, setCleaningFee] = useState(0);
  const [miscFee, setMiscFee] = useState(0);
  // Guest charges landing in the viewed month (cancellation fees, damage).
  // Kept UNFILTERED. The month card wants this month's, but the week strip wants
  // them by day — and a week straddling a month boundary needs the neighbouring
  // month's too, which a month-filtered list could never give it.
  const [allCharges, setAllCharges] = useState<ChargeType[]>([]);
  // This month's assignments, and a longer history used only to price cleanings
  // that have not happened yet.
  const [monthAssignments, setMonthAssignments] = useState<CleaningAssignmentType[]>([]);
  const [historyAssignments, setHistoryAssignments] = useState<CleaningAssignmentType[]>([]);

  // The cleaner roster — needed for baseline hours (pre-tracking hours entered
  // for a month), which the Pay tab counts toward that month's cost. Without it
  // the Stats cleaning fee would be short by the baseline and disagree with Pay.
  const [cleaners, setCleaners] = useState<CleanerType[]>([]);
  useEffect(() => {
    if (!hostId || !token) return;
    fetchCleaners(hostId, token)
      .then(setCleaners)
      .catch(() => setCleaners([]));
  }, [hostId, token, isOpen]);

  // Baseline pay for a given month (yyyy-MM) — Σ over cleaners whose baseline is
  // anchored to that month, hours × the rate in effect that month. Mirrors the
  // Pay tab exactly (CleanersModal.monthlyPay).
  const baselineFeeFor = (monthKey: string) =>
    cleaners.reduce(
      (s, c) =>
        c.baselineMonth === monthKey && c.baselineHours > 0
          ? s + c.baselineHours * rateOn(c, `${monthKey}-01`)
          : s,
      0,
    );

  useEffect(() => {
    if (!hostId || !token) return;
    const start = format(startOfMonth(currentMonth), "yyyy-MM-dd", { timeZone });
    const end = format(endOfMonth(currentMonth), "yyyy-MM-dd", { timeZone });
    const monthKey = format(startOfMonth(currentMonth), "yyyy-MM", { timeZone });

    fetchAssignments(hostId, start, end, token)
      .then((assignments) => {
        // Kept, not just summed: the month's still-unworked assignments are what
        // the cleaning outlook prices, and they carry the cleaner (hence the
        // rate) even before any hours are recorded.
        setMonthAssignments(assignments);
        setCleaningFee(
          assignments.reduce(
            (sum, a) =>
              sum + (a.hours != null && a.cleaner ? a.hours * rateOn(a.cleaner, a.date) : 0),
            0,
          ) + baselineFeeFor(monthKey),
        );
      })
      .catch(() => {
        setMonthAssignments([]);
        setCleaningFee(0);
      });

    fetchMiscExpenses(hostId, token)
      .then((items) =>
        setMiscFee(
          items.filter((e) => isExpenseInMonth(e, monthKey)).reduce((s, e) => s + e.amount, 0),
        ),
      )
      .catch(() => setMiscFee(0));

    // Guest charges with no stay behind them — a cancellation fee above all.
    // They are real money in, so they belong in the month's total; without this
    // a fee could be recorded and still never be reported anywhere.
    fetchCharges(hostId, token)
      .then(setAllCharges)
      .catch(() => setAllCharges([]));
  }, [hostId, token, currentMonth, timeZone, cleaners, isOpen]);

  // ── Trend tabs: profit & booking metrics over the last TREND_MONTHS ───────
  //
  // Two choices, not one list: WHICH PERIOD (this month, a week, or by month,
  // quarter or year) and, for the last three, WHAT TO MEASURE (profit or
  // bookings). They were eight tabs in pairs — "Monthly Profit", "Monthly
  // Bookings", … — which made the host read every label to find the one pair
  // that mattered. Now the measure is picked once and kept: choose Bookings,
  // then flip between Monthly, Quarterly and Yearly without choosing it again.
  const [view, setView] = useState<"month" | "weekday" | "monthly" | "quarterly" | "yearly">("month");
  const [measure, setMeasure] = useState<"profit" | "bookings">("profit");
  // The panel to show, from the two choices. Kept as one name so every panel
  // below still asks a single question.
  const tab =
    view === "monthly"
      ? measure
      : view === "quarterly"
        ? measure === "profit"
          ? "quarterProfit"
          : "quarterBookings"
        : view === "yearly"
          ? measure === "profit"
            ? "yearProfit"
            : "yearBookings"
          : view;

  // The trend window (oldest → current), shared by both trend tabs.
  const trendMonths = useMemo(
    () =>
      Array.from({ length: TREND_MONTHS }, (_, i) =>
        startOfMonth(subMonths(currentMonth, TREND_MONTHS - 1 - i)),
      ),
    [currentMonth],
  );

  // Realized booking income bucketed by month, from the full calendar history in
  // monthMap (same per-night formula as the calendar's profit stat).
  const grossByMonth = useMemo(() => {
    const m = new Map<string, number>();
    const add = (k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
    for (const [dateKey, day] of monthMap) {
      const mk = dateKey.slice(0, 7);
      for (const b of day.bookings) {
        if (!b.room) continue;
        add(mk, bookingNightAmount(b, dateKey));
      }
    }
    return m;
  }, [monthMap]);

  // PREDICTED gross per month = booked income + projected income from the still-open
  // FUTURE nights (per-room blended rate → room.price prior), same estimator as the
  // This-Month "Estimated Total". Past months have no open future nights, so their
  // prediction equals realized (no dashed cap). Present + future months project up.
  // Charges by MONTH, from the same unfiltered list the week strip indexes by
  // day. Money earned in a month with no stay behind it, so grossByMonth — which
  // reads monthMap — can never see it.
  const chargeByMonth = useMemo(() => {
    const out = new Map<string, number>();
    allCharges.forEach((c) => {
      const mk = c.date.slice(0, 7);
      out.set(mk, (out.get(mk) ?? 0) + c.amount);
    });
    return out;
  }, [allCharges]);

  // The typical month's guest charges, from the whole months behind today.
  // Projected months expect it the way they expect open nights to sell.
  const todayKey = format(startOfToday(), "yyyy-MM-dd", { timeZone });
  const pattern = useMemo(
    () => chargePattern(allCharges, todayKey.slice(0, 7)),
    [allCharges, todayKey],
  );

  const predictedByMonth = useMemo(() => {
    const activeRooms = rooms.filter((r) => r.active);
    const now = startOfToday();
    const K = 5; // shrinkage prior strength toward room.price
    const out = new Map<string, number>();
    for (const mDate of trendMonths) {
      const mk = format(mDate, "yyyy-MM", { timeZone });
      const dateKeys = eachDayOfInterval({ start: startOfMonth(mDate), end: endOfMonth(mDate) }).map(
        (d) => format(d, "yyyy-MM-dd", { timeZone }),
      );
      let potential = 0;
      for (const room of activeRooms) {
        let bookedNights = 0;
        let bookedProfit = 0;
        let openFutureNights = 0;
        for (const dk of dateKeys) {
          const day = monthMap.get(dk);
          const roomBookings = day?.bookings.filter((b) => b.room?.id === room.id) ?? [];
          if (roomBookings.length > 0) {
            bookedNights++;
            bookedProfit += roomBookings.reduce((sum, b) => sum + bookingNightAmount(b, dk), 0);
          } else {
            const blocked = day ? day.isBlocked || day.blockedRooms.some((r) => r?.id === room.id) : false;
            if (!blocked && new Date(`${dk}T12:00:00`) >= now) openFutureNights++;
          }
        }
        const weight = bookedNights / (bookedNights + K);
        const avgRate = weight * (bookedNights > 0 ? bookedProfit / bookedNights : 0) + (1 - weight) * room.price;
        potential += openFutureNights * avgRate;
      }
      // Charges as PROJECTED, not only as recorded: a month ahead with no
      // cancellation yet still expects the usual one (host, 2026-11-29).
      const charges = projectedMonthCharges(chargeByMonth.get(mk) ?? 0, pattern, mk, todayKey);
      out.set(mk, (grossByMonth.get(mk) ?? 0) + charges + potential);
    }
    return out;
  }, [rooms, trendMonths, monthMap, timeZone, grossByMonth, chargeByMonth, pattern, todayKey]);

  const [trendData, setTrendData] = useState<TrendRow[]>([]);
  useEffect(() => {
    if (!hostId || !token) {
      setTrendData([]);
      return;
    }
    const rangeStart = format(trendMonths[0], "yyyy-MM-dd", { timeZone });
    const rangeEnd = format(endOfMonth(trendMonths[trendMonths.length - 1]), "yyyy-MM-dd", { timeZone });
    Promise.all([
      fetchAssignments(hostId, rangeStart, rangeEnd, token).catch(() => []),
      fetchMiscExpenses(hostId, token).catch(() => []),
    ]).then(([assigns, misc]) => {
      // A year of history is a far steadier basis for "what does a cleaning
      // cost" than the handful recorded so far this month.
      setHistoryAssignments(assigns);
      setTrendData(
        trendMonths.map((mDate) => {
          const mk = format(mDate, "yyyy-MM", { timeZone });
          // Charges belong in GROSS, not only in net. They were added to net
          // alone, so the Trend tab's gross bars disagreed with the same month's
          // Total on the card and with the figure in the calendar header —
          // money that was in the bottom line and missing from the top one.
          const gross = (grossByMonth.get(mk) ?? 0) + (chargeByMonth.get(mk) ?? 0);
          const cleaning =
            assigns
              .filter((a) => a.date.slice(0, 7) === mk && a.hours != null && a.cleaner)
              .reduce((s, a) => s + a.hours! * rateOn(a.cleaner!, a.date), 0) +
            baselineFeeFor(mk);
          const miscTotal = misc
            .filter((e) => isExpenseInMonth(e, mk))
            .reduce((s, e) => s + e.amount, 0);
          return {
            month: mk,
            label: format(mDate, "MMM", { timeZone }),
            longLabel: format(mDate, "MMM yyyy", { timeZone }),
            gross,
            cleaning,
            misc: miscTotal,
            net: gross - cleaning - miscTotal,
          };
        }),
      );
    });
  }, [hostId, token, trendMonths, timeZone, grossByMonth, chargeByMonth, cleaners, isOpen]);

  // Booking-rate (occupancy) and AirBnB-share per month, computed straight from
  // monthMap — no fetch. Occupancy = booked ÷ available room-nights (blocked
  // nights excluded as off-market); AirBnB share = AirBnB ÷ all booked nights.
  const bookingTrend = useMemo(() => {
    const active = rooms.filter((r) => r.active);
    return trendMonths.map((mDate) => {
      const days = eachDayOfInterval({ start: startOfMonth(mDate), end: endOfMonth(mDate) });
      let available = 0;
      let booked = 0;
      let airbnb = 0;
      for (const room of active) {
        for (const dt of days) {
          const dk = format(dt, "yyyy-MM-dd", { timeZone });
          const d = monthMap.get(dk);
          const blocked = d ? d.isBlocked || d.blockedRooms.some((r) => r?.id === room.id) : false;
          if (blocked) continue;
          available++;
          const b = d?.bookings.find((x) => x.room?.id === room.id);
          if (b) {
            booked++;
            if (b.guest.name === "AirBnB") airbnb++;
          }
        }
      }
      return {
        month: format(mDate, "yyyy-MM", { timeZone }),
        label: format(mDate, "MMM", { timeZone }),
        longLabel: format(mDate, "MMM yyyy", { timeZone }),
        occupancy: available ? (booked / available) * 100 : 0,
        airbnbShare: booked ? (airbnb / booked) * 100 : 0,
      };
    });
  }, [trendMonths, rooms, monthMap, timeZone]);

  // Per-room booked + projected income. Shared with the day view's open-room
  // projection so a room is worth the same per open night on both screens.
  // From today onward is what's left to sell; a month entirely in the past has
  // no eligible nights and so no potential, which falls out of the same filter.
  const stats = getRoomMonthEstimates(
    monthMap,
    rooms,
    format(startOfMonth(currentMonth), "yyyy-MM"),
    format(today, "yyyy-MM-dd"),
  );

  stats.sort((a, b) => a.unbookedNights - b.unbookedNights);

  // Width enough to cover the longest room name (6.5px per char at text-[10px] + 16px padding)

  const totalNights = stats.reduce((sum, s) => sum + s.unbookedNights, 0);
  const totalMonthProfit = stats.reduce((sum, s) => sum + s.estimatedProfit, 0);

  // ── Cleaning outlook: what the REST of this month will cost ────────────────
  //
  // Cindy is both cohost and cleaner, and decides from this tab whether to take
  // more cleanings herself to hold the cost down. A recorded-only figure cannot
  // answer that: on the 5th it reads near zero regardless of how heavy the month
  // ahead is. She needs the month's landing cost, early enough to act on.
  //
  // It also fixes an inconsistency that flattered the month. Net already used
  // PROJECTED gross but recorded-only cleaning, so income counted nights nobody
  // had booked while cost ignored cleanings nobody had worked.
  //
  // A cleaning's price is hours x rate, and hours are only known once worked, so
  // future ones are priced at the trailing average of what cleanings actually
  // took. Where a cleaner is already assigned, their own rate is used; otherwise
  // the average rate paid.
  //
  // Averaged as COST, never as average-hours x average-rate. Those two means
  // are not independent here: Cindy cleans as owner at $0 and takes the long
  // visits, the paid cleaners take the short ones, so hours and rate correlate
  // negatively. E[h] x E[r] priced a room at $36.71 when 116 real cleanings say
  // $15.03 — a 2.44x overcharge that tracked rooms-per-visit (2.47) closely
  // enough to look like a per-visit/per-room mixup, and was not one.
  //
  // A cleaning EVENT is a cleaner-day, not a row: the visit's hours sit on one
  // room's row and 0 on its siblings. So group into visits first, then divide
  // by ROOMS for anything per-room.
  const cleaningNorms = useMemo(() => {
    const visits = new Map<
      string,
      { date: string; cleaner: CleanerType; rooms: number; hours: number }
    >();
    for (const a of historyAssignments) {
      if (!a.cleaner || !a.room) continue;
      const key = `${a.cleaner.id}|${a.date}`;
      const v = visits.get(key) ?? { date: a.date, cleaner: a.cleaner, rooms: 0, hours: 0 };
      v.rooms += 1;
      if (a.hours != null) v.hours += a.hours;
      visits.set(key, v);
    }
    const worked = [...visits.values()].filter((v) => v.hours > 0);
    if (worked.length === 0) return null;

    const totalRooms = worked.reduce((s, v) => s + v.rooms, 0);
    const totalHours = worked.reduce((s, v) => s + v.hours, 0);
    const totalCost = worked.reduce((s, v) => s + v.hours * rateOn(v.cleaner, v.date), 0);

    // Each cleaner's own speed, so a room somebody is already down for is priced
    // at what THEY take rather than at the house average — the house average
    // includes unpaid owner hours and would misprice a paid cleaner's morning.
    const per = new Map<string, { rooms: number; hours: number }>();
    for (const v of worked) {
      const p = per.get(v.cleaner.id) ?? { rooms: 0, hours: 0 };
      p.rooms += v.rooms;
      p.hours += v.hours;
      per.set(v.cleaner.id, p);
    }

    const hoursPerRoom = totalHours / totalRooms;
    return {
      hoursPerRoom,
      // What a room has actually cost, whoever cleaned it — the right price for
      // a morning with nobody assigned yet.
      costPerRoom: totalCost / totalRooms,
      hoursPerRoomFor: (id: string) => {
        const p = per.get(id);
        return p && p.rooms > 0 ? p.hours / p.rooms : hoursPerRoom;
      },
      sample: worked.length,
      rooms: totalRooms,
    };
  }, [historyAssignments]);

  // Cleanings still to come this month, and what they should cost. Uses the same
  // determination the Plan tab and the Clean badge use, so the count here is the
  // count you see there rather than a second opinion.
  const cleaningOutlook = useMemo(() => {
    if (!cleaningNorms) return null;
    const todayKey = format(today, "yyyy-MM-dd", { timeZone });
    const monthKey = format(startOfMonth(currentMonth), "yyyy-MM", { timeZone });
    let cost = 0;
    let count = 0;
    let probable = 0;
    for (const dateKey of monthDateKeys(monthKey)) {
      if (dateKey < todayKey) continue; // already happened; recorded hours cover it
      for (const entry of getCleaningEntriesFor(monthMap, dateKey)) {
        const roomId = entry.checkoutBooking.room?.id;
        if (!roomId) continue;
        const assigned = monthAssignments.find(
          (a) => a.date === dateKey && a.room?.id === roomId,
        );
        // Hours already recorded — it is in the actual figure, not the outlook.
        if (assigned?.hours != null) continue;
        count++;
        if (entry.probable) probable++;
        // Weighted by the odds the cleaning actually happens. A gap turnover is
        // a room with no booking yet — it only needs cleaning if that night
        // sells, which rebookOdds measures. Charging every one of them at full
        // price billed the month for cleanings nobody may ever do, and at high
        // occupancy that is most of the rooms in an empty stretch. The field has
        // carried these odds all along (Plan prints them as the % on a dashed
        // chip); this was the one surface spending them as certainties.
        //
        // A confirmed checkout carries odds of exactly 1, so it is unaffected.
        cost +=
          entry.rebookOdds *
          (assigned?.cleaner
            ? cleaningNorms.hoursPerRoomFor(assigned.cleaner.id) *
              rateOn(assigned.cleaner, dateKey)
            : cleaningNorms.costPerRoom);
      }
    }
    return { cost, count, probable };
  }, [cleaningNorms, monthAssignments, monthMap, currentMonth, timeZone, today]);

  const estimatedCleaningFee = cleaningFee + (cleaningOutlook?.cost ?? 0);
  // Guest charges with no stay behind them. Money IN, so it ADDS — the one line
  // on this card that is a cost-shaped row and yet increases the total.
  const charges = allCharges.filter((c) =>
    isChargeInMonth(c, format(startOfMonth(currentMonth), "yyyy-MM", { timeZone })),
  );
  const chargesTotal = charges.reduce((s, c) => s + c.amount, 0);
  const chargesUnpaid = charges.filter((c) => !c.paid).length;
  // The month this modal is showing — the one the outlook was computed for.
  const viewedMonthKey = format(startOfMonth(currentMonth), "yyyy-MM", { timeZone });
  // Charges the month is still expected to bring, on top of those recorded —
  // the same estimate as the open nights in the room rows. Zero for a month
  // that is over. Kept as its own number so the card can say which part of the
  // charges is money in hand and which is the pattern's guess.
  const expectedCharges =
    projectedMonthCharges(chargesTotal, pattern, viewedMonthKey, todayKey) - chargesTotal;
  // Charges ride INSIDE the headline Total rather than sitting beside it. A fee
  // is money the month earned; splitting it out made the host add two numbers to
  // learn what the month took. Net is unchanged by the move — it always counted
  // them, just further down.
  const totalWithCharges = totalMonthProfit + chargesTotal + expectedCharges;
  const netProfit = totalWithCharges - estimatedCleaningFee - miscFee;
  const dollars = (n: number) => `$${Math.round(n).toLocaleString()}`;
  // Shared style so the Total and Net profit amounts always render identical size.
  const bigAmountCls = "inline-block rounded-lg px-3 py-1 text-2xl font-bold text-white";

  // One week at a time: what each day of THAT week actually earned.
  //
  // An average across many weeks answers a different question — it smooths
  // away the week being looked at, which is the one with a slow Tuesday in it.
  const [weekStart, setWeekStart] = useState<Date>(() =>
    startOfWeek(isSameMonth(startOfToday(), currentMonth) ? startOfToday() : startOfMonth(currentMonth), {
      weekStartsOn: 0,
    }),
  );

  // Follow the calendar when the host changes month, landing on the current
  // week if that month contains today and on its first week otherwise.
  useEffect(() => {
    setWeekStart(
      startOfWeek(isSameMonth(startOfToday(), currentMonth) ? startOfToday() : startOfMonth(currentMonth), {
        weekStartsOn: 0,
      }),
    );
  }, [currentMonth]);

  const chargeByDay = useMemo(() => {
    const map = new Map<string, number>();
    allCharges.forEach((c) => map.set(c.date, (map.get(c.date) ?? 0) + c.amount));
    return map;
  }, [allCharges]);

  const weekDays = useMemo(() => {
    const rows = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(weekStart, i);
      const key = format(date, "yyyy-MM-dd", { timeZone });
      const day = monthMap.get(key);
      // The same per-night formula the Daily Profit tab uses, so a day here and
      // a day there can never disagree.
      // Charges are money earned on their date with no stay behind them, so
      // getDayGross cannot see them — without this the same day reads one way
      // here and another in the booking list's Profit tab.
      const gross = getDayGross(day, key).total + (chargeByDay.get(key) ?? 0);
      const roomsSold = day ? new Set(day.bookings.filter((x) => x.room).map((x) => x.room!.id)).size : 0;
      return { date, key, label: format(date, "EEE", { timeZone }), dayNum: format(date, "d", { timeZone }), gross, roomsSold };
    });
    const total = rows.reduce((sum, r) => sum + r.gross, 0);
    const earning = rows.filter((r) => r.gross > 0);
    const best = earning.length ? earning.reduce((x, y) => (y.gross > x.gross ? y : x)) : null;
    const worst = earning.length ? earning.reduce((x, y) => (y.gross < x.gross ? y : x)) : null;
    return { rows, total, best, worst, any: earning.length > 0 };
  }, [weekStart, monthMap, timeZone, chargeByDay]);

  // ── Quarterly and Yearly: calendar quarters and calendar years ────────────
  //
  // The Monthly tabs show a rolling twelve months, which answers "how are we
  // trending" but not "what did 2025 make", "how did Q3 go" or "where will this
  // year land" — the questions taxes (filed by quarter), the mortgage and next
  // year's rates are decided on. These tabs are calendar periods, starting on
  // the year and quarter the calendar is showing.
  const [viewYear, setViewYear] = useState(() => currentMonth.getFullYear());
  const [viewQuarter, setViewQuarter] = useState(() => quarterOf(format(currentMonth, "yyyy-MM")));
  useEffect(() => {
    setViewYear(currentMonth.getFullYear());
    setViewQuarter(quarterOf(format(currentMonth, "yyyy-MM")));
  }, [currentMonth]);

  const isQuarterTab = tab === "quarterProfit" || tab === "quarterBookings";
  const isPeriodTab = isQuarterTab || tab === "yearProfit" || tab === "yearBookings";
  const viewPeriod: Period = useMemo(
    () => (isQuarterTab ? quarterPeriod(viewYear, viewQuarter) : yearPeriod(viewYear)),
    [isQuarterTab, viewYear, viewQuarter],
  );
  const viewPeriodKey = `${viewPeriod.firstMonth}/${viewPeriod.months}`;

  // Step the picker one quarter or one year. A quarter step rolls the year at
  // either end, so ‹ from Q1 2026 lands on Q4 2025.
  const stepPeriod = (dir: 1 | -1) => {
    if (!isQuarterTab) return setViewYear((y) => y + dir);
    const idx = viewYear * 4 + (viewQuarter - 1) + dir;
    setViewYear(Math.floor(idx / 4));
    setViewQuarter((idx % 4) + 1);
  };

  // How far the arrows go: back to the first night on record, forward to the
  // end of next year (bookings and rates for it are often already in).
  const periodBounds = useMemo(() => {
    let firstKey = todayKey;
    for (const k of monthMap.keys()) if (k < firstKey) firstKey = k;
    return {
      firstYear: Number(firstKey.slice(0, 4)),
      firstQuarter: quarterOf(firstKey),
      lastYear: Number(todayKey.slice(0, 4)) + 1,
    };
  }, [monthMap, todayKey]);
  const atFirst = isQuarterTab
    ? viewYear * 4 + viewQuarter <= periodBounds.firstYear * 4 + periodBounds.firstQuarter
    : viewYear <= periodBounds.firstYear;
  const atLast = isQuarterTab
    ? viewYear * 4 + viewQuarter >= periodBounds.lastYear * 4 + 4
    : viewYear >= periodBounds.lastYear;

  // Recorded cleaning pay and the bill list, fetched only while a Profit tab
  // is open. The range covers the period shown AND the twelve months before
  // today, which is what prices the cleanings of months ahead.
  const [periodCosts, setPeriodCosts] = useState<{
    key: string;
    cleaning: CostItem[];
    misc: MiscExpenseType[];
  } | null>(null);
  useEffect(() => {
    if ((tab !== "yearProfit" && tab !== "quarterProfit") || !hostId || !token) return;
    const historyStart = format(startOfMonth(subMonths(startOfToday(), 12)), "yyyy-MM-dd", { timeZone });
    const months = periodMonthKeys(viewPeriod);
    const periodEnd = monthDateKeys(months[months.length - 1]).slice(-1)[0];
    const from = [periodStart(viewPeriod), historyStart].sort()[0];
    const to = [periodEnd, todayKey].sort()[1];
    let cancelled = false;
    Promise.all([
      fetchAssignments(hostId, from, to, token).catch(() => []),
      fetchMiscExpenses(hostId, token).catch(() => []),
    ]).then(([assigns, misc]) => {
      if (cancelled) return;
      const cleaning: CostItem[] = assigns
        .filter((a) => a.hours != null && a.cleaner)
        .map((a) => ({ date: a.date, amount: a.hours! * rateOn(a.cleaner!, a.date) }));
      // Baseline hours (pay from before hours were tracked) belong to their
      // month as a whole; the 1st puts them in it, exactly as the Pay tab does.
      cleaners.forEach((c) => {
        if (c.baselineMonth && c.baselineHours > 0)
          cleaning.push({
            date: `${c.baselineMonth}-01`,
            amount: c.baselineHours * rateOn(c, `${c.baselineMonth}-01`),
          });
      });
      setPeriodCosts({ key: viewPeriodKey, cleaning, misc });
    });
    return () => {
      cancelled = true;
    };
  }, [tab, viewPeriod, viewPeriodKey, hostId, token, timeZone, todayKey, cleaners, isOpen]);

  const weekdayOdds = useMemo(() => getRoomWeekdayOdds(monthMap), [monthMap]);

  // Nights only, straight from the calendar — no fetch, like Monthly Bookings.
  const periodBookings = useMemo(
    () => buildPeriodBookings({ period: viewPeriod, todayKey, monthMap, rooms }),
    [viewPeriod, todayKey, monthMap, rooms],
  );

  const periodView = useMemo(() => {
    if (!periodCosts || periodCosts.key !== viewPeriodKey) return null;
    const input = {
      weekdayOdds,
      period: viewPeriod,
      todayKey,
      monthMap,
      rooms,
      charges: allCharges.map((c) => ({ date: c.date, amount: c.amount })),
      chargePattern: pattern,
      cleaningCosts: periodCosts.cleaning,
      miscExpenses: periodCosts.misc,
      // The month the This Month card shows, priced turnover by turnover there.
      cleaningOverride: { month: viewedMonthKey, amount: estimatedCleaningFee },
    };
    const overview = buildPeriodOverview(input);
    // The same period last year to the same day: like for like, so December's
    // bookings are not set against a year that has only reached June. Gross
    // only — last year's cleaning is outside the range fetched, and gross is the
    // comparison asked.
    const lastYear =
      overview.phase === "future"
        ? null
        : periodTotals(input, periodStart(periodYearBefore(viewPeriod)), sameDayLastYear(overview.toDateEnd));
    return { overview, lastYear };
  }, [periodCosts, viewPeriodKey, viewPeriod, todayKey, monthMap, rooms, allCharges, pattern, viewedMonthKey, estimatedCleaningFee, weekdayOdds]);


  // Swipe the bars to change week.
  //
  // Same direction as the calendar — content moving left means "next" — so the
  // two surfaces never disagree about which way time runs. The arrows stay: this
  // panel is used on a desktop too, and a swipe leaves no trace of existing.
  const weekSwipeRef = useRef<{ x: number; y: number; t: number } | null>(null);

  const onWeekTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    weekSwipeRef.current = { x: t.clientX, y: t.clientY, t: performance.now() };
  };

  const onWeekTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = weekSwipeRef.current;
    weekSwipeRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    // The panel scrolls vertically, so a gesture only counts when it is clearly
    // horizontal — otherwise scrolling past this card would jump the week.
    if (performance.now() - start.t > 600) return;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 2) return;
    setWeekStart((w) => addDays(w, dx < 0 ? 7 : -7));
  };

  const monthLabel = currentMonth.toLocaleString("default", {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="p-3 flex flex-col gap-3 h-full overflow-y-auto">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-sm font-bold text-gray-700">
          {airbnbName ? `${airbnbName}: Statistics` : "Statistics"} — {monthLabel}
        </h2>
        <span className="text-xs text-gray-500">
          Today: <span className="font-semibold text-gray-700">{format(today, "MMM d, yyyy", { timeZone })}</span>
        </span>
      </div>

      {/* Period: This Month and Weekly on top, then the three periods that
          split into profit and bookings, in a row of their own, shortest
          first. */}
      <div className="flex flex-col gap-1 rounded-xl bg-gray-100 p-1">
        {(
          [
            [
              ["month", "This Month"],
              ["weekday", "Weekly"],
            ],
            [
              ["monthly", "Monthly"],
              ["quarterly", "Quarterly"],
              ["yearly", "Yearly"],
            ],
          ] as const
        ).map((row, r) => (
          <div key={r} className={`grid gap-1 ${row.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
            {row.map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setView(k)}
                aria-pressed={view === k}
                className={`whitespace-nowrap rounded-lg py-1.5 text-[11px] font-semibold transition-colors ${
                  view === k ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        ))}
      </div>

      {/* Profit or Bookings — the choice that changes everything below it, so
          it is the most visible control on the panel: a solid colour on the
          one chosen, rather than the quiet white of the period tabs above. */}
      {(view === "monthly" || view === "quarterly" || view === "yearly") && (
        <div className="grid grid-cols-2 gap-1 rounded-xl border-2 border-emerald-600 p-1" role="group" aria-label="Show profit or bookings">
          {(
            [
              ["profit", "Profit"],
              ["bookings", "Bookings"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setMeasure(k)}
              aria-pressed={measure === k}
              className={`rounded-lg py-2 text-sm font-bold transition-colors ${
                measure === k ? "bg-emerald-600 text-white shadow-sm" : "text-emerald-700 hover:bg-emerald-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {tab === "weekday" && (
        <>
          {/* Week picker. Arrows rather than a date field: the question is
              almost always "this week" or "the one before". */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 px-2 py-1.5">
            <button
              type="button"
              onClick={() => setWeekStart((w) => addDays(w, -7))}
              className="rounded-lg px-2 py-1 text-sm font-bold text-gray-500 hover:bg-gray-100"
              aria-label="Previous week"
            >
              ‹
            </button>
            <span className="text-xs font-bold text-gray-700">
              {format(weekStart, "MMM d", { timeZone })} – {format(addDays(weekStart, 6), "MMM d", { timeZone })}
            </span>
            <button
              type="button"
              onClick={() => setWeekStart((w) => addDays(w, 7))}
              className="rounded-lg px-2 py-1 text-sm font-bold text-gray-500 hover:bg-gray-100"
              aria-label="Next week"
            >
              ›
            </button>
          </div>

          {/* touch-pan-y: vertical scrolling stays the browser's; only the
              horizontal gesture is claimed here. */}
          <div
            className="touch-pan-y rounded-xl border border-gray-200 p-3"
            onTouchStart={onWeekTouchStart}
            onTouchEnd={onWeekTouchEnd}
          >
            <div className="flex items-baseline justify-between gap-2">
              {/* Two numbers, two labels. The heading describes the LIST below
                  it; the big figure is the SUM of that list. Titled "Profit by
                  day" with a week total beside it, the total read as a daily
                  figure. And "Gross", not "Profit" — nothing is subtracted here,
                  and the Daily Profit tab already calls this exact figure Gross.
                  Two names for one number is how surfaces drift apart. */}
              <h3 className="text-xs font-bold text-gray-700">Gross per night</h3>
              <span className="flex items-baseline gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                  Week total
                </span>
                <span className="text-lg font-bold text-emerald-600">{dollars(weekDays.total)}</span>
              </span>
            </div>

            <div className="mt-2 flex flex-col gap-1.5">
              {weekDays.rows.map((r) => {
                const max = Math.max(...weekDays.rows.map((x) => x.gross), 1);
                const isToday = r.key === todayKey;
                const isBest = weekDays.best?.key === r.key && weekDays.total > 0;
                return (
                  <div key={r.key} className="flex items-center gap-2">
                    <span
                      className={`w-14 shrink-0 text-[11px] font-semibold ${
                        isToday ? "text-blue-600" : "text-gray-500"
                      }`}
                    >
                      {r.label} {r.dayNum}
                    </span>
                    <div className="h-4 flex-1 overflow-hidden rounded bg-gray-100">
                      <div
                        className={`h-full rounded ${isBest ? "bg-emerald-600" : "bg-emerald-400"}`}
                        style={{ width: `${(r.gross / max) * 100}%` }}
                      />
                    </div>
                    <span className="w-12 shrink-0 text-right text-[11px] font-bold text-gray-800">
                      {r.gross > 0 ? dollars(r.gross) : "—"}
                    </span>
                    {/* Spelled out. "5rm" saved eight pixels and cost a question. */}
                    <span className="w-14 shrink-0 text-right text-[10px] text-gray-400">
                      {r.roomsSold > 0 ? `${r.roomsSold} room${r.roomsSold === 1 ? "" : "s"}` : ""}
                    </span>
                  </div>
                );
              })}
            </div>

            {weekDays.any && weekDays.best && weekDays.worst && weekDays.best.key !== weekDays.worst.key && (
              <p className="mt-2 text-[11px] leading-tight text-gray-600">
                Best {weekDays.best.label} {dollars(weekDays.best.gross)} · weakest {weekDays.worst.label}{" "}
                {dollars(weekDays.worst.gross)} — a spread of {dollars(weekDays.best.gross - weekDays.worst.gross)}.
              </p>
            )}

            {/* Legend below the data, per the panel convention. */}
            <p className="mt-1 text-[10px] leading-tight text-gray-400">
              What the whole house took on each night — room rates plus a stay's one-off fees
              on its check-in night — before cleaning and misc costs. Future nights show only
              what is already booked. Swipe across the bars to change week.
            </p>
          </div>
        </>
      )}

      {tab === "month" && (
        <>
      {stats.length === 0 ? (
        <p className="text-xs text-gray-500">No active rooms found.</p>
      ) : (
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="text-left text-gray-500 border-b">
              <th className="pb-1 font-semibold">Room</th>
              <th className="pb-1 font-semibold">Nights left</th>
              <th className="pb-1 font-semibold text-right">Estimated profit</th>
            </tr>
          </thead>
          <tbody>
            {stats.map(({ room, unbookedNights, unbookedDates, estimatedProfit }) => {
              const days = unbookedDates.map((dateKey) =>
                format(new Date(`${dateKey}T12:00:00`), "d", { timeZone }),
              );
              const monthName =
                unbookedDates.length > 0
                  ? format(new Date(`${unbookedDates[0]}T12:00:00`), "MMMM", { timeZone })
                  : "";
              const dateList =
                unbookedDates.length > 0
                  ? `${monthName} ${days.join(", ")}`
                  : "";
              return (
                <tr key={room.id} className="border-b border-gray-100">
                  <td className="py-1.5">
                    <RoomBadge room={room} rooms={rooms} />
                  </td>
                  <td className="py-1.5 text-gray-600">
                    {unbookedNights > 0 ? (
                      `${unbookedNights} (${dateList})`
                    ) : (
                      <span className="text-emerald-600 font-medium">Sold out</span>
                    )}
                  </td>
                  <td className="py-1.5 text-right font-medium text-emerald-600">
                    ${estimatedProfit.toFixed(2)}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="font-bold text-gray-800">
              <td className="pt-2">Total</td>
              <td className="pt-2">{totalNights}</td>
              <td className="pt-2 text-right">
                <span className={`${bigAmountCls} bg-emerald-600`}>
                  ${Math.round(totalWithCharges).toLocaleString()}
                </span>
              </td>
            </tr>
            {/* Named, because a charge belongs to no room and so appears nowhere
                in the rows above — without this the Total would not add up from
                what is on screen. */}
            {(chargesTotal > 0 || expectedCharges >= 0.5) && (
              <tr>
                <td colSpan={3} className="pt-1 text-right text-[11px] font-medium text-gray-400">
                  includes{" "}
                  {chargesTotal > 0 && <>{dollars(chargesTotal)} guest charges</>}
                  {chargesTotal > 0 && expectedCharges >= 0.5 && " + "}
                  {expectedCharges >= 0.5 && <>{dollars(expectedCharges)} expected charges</>}
                </td>
              </tr>
            )}
          </tfoot>
        </table>
      )}

      {/* Financial summary — gross Total (above) minus this month's costs → net */}
      {stats.length > 0 && (
        <div className="flex flex-col gap-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs">
          {/* Cleaning is the one cost Cindy can change: she is the cleaner, and
              decides from this tab whether to take more turnovers herself. So it
              is sized to be read at a glance rather than hunted for — second
              only to Net, which stays the largest figure on the card. The
              recorded amount and the remaining count sit underneath: the
              progress behind the number she is steering. */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col">
              <span className="text-sm font-bold text-gray-800">
                Cleaning fee{cleaningOutlook && cleaningOutlook.count > 0 ? " (est.)" : ""}
              </span>
              {/* The probable half is named rather than folded into one number.
                  "29 still to clean" read as 29 booked jobs when a third of them
                  were rooms with no booking yet — the estimate looked wrong
                  because the count did. */}
              {cleaningOutlook && cleaningOutlook.count > 0 && (
                <span className="text-xs text-gray-500">
                  <span className="font-bold text-gray-800">
                    {cleaningOutlook.count - cleaningOutlook.probable}
                  </span>{" "}
                  booked
                  {cleaningOutlook.probable > 0 && (
                    <>
                      {" + "}
                      <span className="font-bold text-gray-800">{cleaningOutlook.probable}</span>{" "}
                      likely
                    </>
                  )}{" "}
                  · <span className="font-bold text-gray-800">{dollars(cleaningFee)}</span> recorded
                  {cleaningNorms && (
                    // The rate the forecast is using, shown rather than left to
                    // be reverse-engineered from the total. A number that looks
                    // wrong can now be checked against what a cleaning costs.
                    <>
                      {" · at "}
                      <span className="font-bold text-gray-800">
                        {dollars(cleaningNorms.costPerRoom)}
                      </span>
                      /room
                    </>
                  )}
                </span>
              )}
            </div>
            <span className="shrink-0 text-xl font-bold tabular-nums text-rose-600">
              −{dollars(cleaningOutlook ? estimatedCleaningFee : cleaningFee)}
            </span>
          </div>
          {/* Guest charges — the only PLUS among the cost rows, so it is emerald
              and signed "+", never rose. A cancellation fee arrives here because
              unbooking deleted the stay it was charged against. */}
          {(charges.length > 0 || expectedCharges >= 0.5) && (
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-col">
                <span className="text-sm font-bold text-gray-800">
                  Guest charges <span className="font-medium text-gray-400">· in Total</span>
                </span>
                <span className="text-xs text-gray-500">
                  {charges
                    .slice(0, 2)
                    // An AirBnB guest's charge names them, not "AirBnB".
                    .map((c) => `${(c.alias || c.guest.name).split(" ")[0]} ${c.label.toLowerCase()}`)
                    .join(" · ")}
                  {charges.length > 2 && ` · +${charges.length - 2} more`}
                  {chargesUnpaid > 0 && (
                    <span className="font-bold text-amber-600"> · {chargesUnpaid} unpaid</span>
                  )}
                  {/* The expected part, and what it rests on, so the host can
                      watch the pattern rather than take a number on trust. */}
                  {expectedCharges >= 0.5 && (
                    <span className="block">
                      {charges.length > 0 && "+ "}
                      <span className="font-bold text-gray-800">{dollars(expectedCharges)}</span>{" "}
                      expected · usual {dollars(pattern.perMonth)}/mo over the last{" "}
                      {pattern.months === 1 ? "month" : `${pattern.months} months`}
                    </span>
                  )}
                </span>
              </div>
              {/* No "+" any more: it is already inside the Total above, and a
                  plus sign here read as a second addition. */}
              <span className="shrink-0 text-xl font-bold tabular-nums text-emerald-600">
                {dollars(chargesTotal + expectedCharges)}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-gray-800">Misc fee</span>
            <span className="shrink-0 text-xl font-bold tabular-nums text-rose-600">−{dollars(miscFee)}</span>
          </div>
          <div className="mt-0.5 flex items-center justify-between border-t border-gray-200 pt-2">
            <span className="text-base font-bold text-gray-800">Net profit</span>
            <span className={`${bigAmountCls} ${netProfit >= 0 ? "bg-emerald-600" : "bg-rose-600"}`}>
              {dollars(netProfit)}
            </span>
          </div>
        </div>
      )}

<p className="text-[10px] text-gray-400">
        Booked nights use actual pricing · unbooked nights use shrinkage-adjusted avg (blended toward default rate when sample is small)
      </p>
        </>
      )}

      {tab === "profit" &&
        (trendData.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-400">Loading trend…</p>
        ) : (
          <div className="flex flex-col gap-4">
            <div>
              <div className="mb-1 flex items-baseline justify-between">
                <span className="text-xs font-semibold text-gray-700">Gross profit</span>
                <span className="text-[10px] text-gray-400">booked ▪ · projected ┄</span>
              </div>
              <TrendBars
                rows={trendData.map((r) => ({ ...r, value: r.gross, predicted: predictedByMonth.get(r.month) }))}
                colorFor={() => TREND_BLUE}
              />
            </div>
            <div>
              <div className="mb-1 flex items-baseline justify-between">
                <span className="text-xs font-semibold text-gray-700">Net profit</span>
                <span className="text-[10px] text-gray-400">booked ▪ · projected ┄</span>
              </div>
              <TrendBars
                rows={trendData.map((r) => ({
                  ...r,
                  value: r.net,
                  // The viewed month nets projected income against PROJECTED
                  // cleaning, matching This Month. Using recorded-only cleaning here
                  // would show a rosier bottom line on the same month in two tabs.
                  predicted:
                    (predictedByMonth.get(r.month) ?? r.gross) -
                    (r.month === viewedMonthKey ? estimatedCleaningFee : r.cleaning) -
                    r.misc,
                }))}
                colorFor={(v) => (v >= 0 ? TREND_EMERALD : TREND_ROSE)}
              />
            </div>
            <div>
              <div className="mb-1 flex items-baseline justify-between">
                <span className="text-xs font-semibold text-gray-700">Costs</span>
                <span className="text-[10px] text-gray-400">cleaning &amp; misc per month</span>
              </div>
              <GroupedBars
                rows={trendData.map((r) => ({
                  month: r.month,
                  label: r.label,
                  longLabel: r.longLabel,
                  values: [r.cleaning, r.misc],
                }))}
                series={[
                  { name: "Cleaning", color: TREND_AMBER },
                  { name: "Misc", color: TREND_VIOLET },
                ]}
              />
            </div>
            <p className="text-[10px] text-gray-400">
              Gross = realized booking income. The current month is still in progress. Tap/hover a
              bar for the exact amount.
            </p>
          </div>
        ))}

      {isPeriodTab && (
        <>
          {/* Period picker, the same shape as the week picker above it. One
              year and one quarter are remembered across all four tabs, so
              going from Quarterly Profit to Quarterly Bookings — or up to the
              year it belongs to — keeps your place. */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 px-2 py-1.5">
            <button
              type="button"
              onClick={() => stepPeriod(-1)}
              disabled={atFirst}
              className="rounded-lg px-2 py-1 text-sm font-bold text-gray-500 hover:bg-gray-100 disabled:opacity-30"
              aria-label={isQuarterTab ? "Previous quarter" : "Previous year"}
            >
              ‹
            </button>
            <span className="text-xs font-bold text-gray-700">{periodLabel(viewPeriod)}</span>
            <button
              type="button"
              onClick={() => stepPeriod(1)}
              disabled={atLast}
              className="rounded-lg px-2 py-1 text-sm font-bold text-gray-500 hover:bg-gray-100 disabled:opacity-30"
              aria-label={isQuarterTab ? "Next quarter" : "Next year"}
            >
              ›
            </button>
          </div>
          {tab === "yearBookings" || tab === "quarterBookings" ? (
            <PeriodBookingsPanel bookings={periodBookings} rooms={rooms} />
          ) : periodView ? (
            <PeriodProfitPanel overview={periodView.overview} lastYear={periodView.lastYear} />
          ) : (
            <p className="py-8 text-center text-sm text-gray-400">Adding up {periodLabel(viewPeriod)}…</p>
          )}
        </>
      )}

      {tab === "bookings" && (
        <div className="flex flex-col gap-4">
          <div>
            <div className="mb-1 flex items-baseline justify-between">
              <span className="text-xs font-semibold text-gray-700">Booking rate</span>
              <span className="text-[10px] text-gray-400">occupancy, last {TREND_MONTHS} months</span>
            </div>
            <TrendBars
              rows={bookingTrend.map((r) => ({ ...r, value: r.occupancy }))}
              colorFor={() => TREND_EMERALD}
              fmt={fmtPct}
              fmtTip={fmtPctFull}
              axisMax={100}
            />
          </div>
          <div>
            <div className="mb-1 flex items-baseline justify-between">
              <span className="text-xs font-semibold text-gray-700">AirBnB share</span>
              <span className="text-[10px] text-gray-400">% of booked nights via AirBnB</span>
            </div>
            <TrendBars
              rows={bookingTrend.map((r) => ({ ...r, value: r.airbnbShare }))}
              colorFor={() => TREND_ORANGE}
              fmt={fmtPct}
              fmtTip={fmtPctFull}
              axisMax={100}
            />
          </div>
          <p className="text-[10px] text-gray-400">
            Booking rate = booked ÷ available room-nights (blocked nights excluded). AirBnB share =
            AirBnB ÷ all booked nights. Current month still in progress.
          </p>
        </div>
      )}
    </div>
  );
};

export default AvailabilitiesModal;