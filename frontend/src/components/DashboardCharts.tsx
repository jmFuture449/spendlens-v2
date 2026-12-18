// The three dashboard charts (phase 9), drawn by hand with SVG: no chart library (Jacqueline decided).
// Each chart is drawn for the width it really has and redrawn when that width changes, so the text
// keeps its size (12–16 px) on every screen and nothing ever scrolls sideways. Narrow charts show
// fewer axis labels instead of smaller ones.
import { useEffect, useId, useRef, useState } from 'react'
import type { Dashboard } from '../api'
import { categoryColor } from '../categoryColors'
import { niceMax, smoothPath } from '../chartMath'
import { formatDay, formatEuro, formatEuroRounded, formatMonth } from '../format'
import { texts } from '../texts'

const t = texts.dashboard
const NARROW = 560 // below this width a chart shows fewer labels

/** A ref for a box plus its current width in px; the width updates whenever the box changes size
 *  (window resized, phone turned). ResizeObserver is built into the browser. */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const box = ref.current
    if (!box) return
    const observer = new ResizeObserver(() => setWidth(box.clientWidth))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

const monthName = (month: string) => formatMonth(month).split(' ')[0] // "2026-12" -> "December"

/** Big chart: this month and last month, each added up day by day */
export function PaceChart({ data }: { data: Dashboard }) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const narrow = W < NARROW
  const H = narrow ? 230 : 270
  const [L, R, T, B] = [52, 12, 30, 30] // room for the axis labels left and below, the line labels above

  const now = data.running_cents.map((c) => c / 100)
  const before = data.previous_running_cents.map((c) => c / 100)
  const beforeTotal = before.at(-1) ?? 0
  const budget = data.budget_cents / 100
  const days = Math.max(data.days_in_month, before.length)
  const top = niceMax(Math.max(now.at(-1) ?? 0, beforeTotal, budget), narrow ? 2 : 4)

  const x = (day: number) => L + ((day - 1) / (days - 1)) * (W - L - R)
  const y = (euros: number) => T + (H - T - B) * (1 - euros / top)
  const nowPoints = now.map((v, i): [number, number] => [x(i + 1), y(v)])
  const beforePoints = before.map((v, i): [number, number] => [x(i + 1), y(v)])
  const last = nowPoints.at(-1)

  const steps = narrow ? 2 : 4
  const ticks = Array.from({ length: steps + 1 }, (_, i) => (top / steps) * i)
  const dayTicks = narrow ? [1, 15, days] : [1, 8, 15, 22, days]

  // The label at today's dot: centred, or pushed inwards near the edges
  const nowAnchor = !last ? 'middle' : last[0] < L + 80 ? 'start' : last[0] > W - R - 80 ? 'end' : 'middle'
  // Last month's label sits above the end of its line; left out if it would cover this month's label
  const beforeLabelY = y(beforeTotal) - 12
  const showBeforeLabel = beforeTotal > 0 && !(last && last[0] > W - R - 220 && Math.abs(last[1] - 14 - beforeLabelY) < 22)

  const label = t.paceLabel(
    monthName(data.month),
    formatEuro(data.total_cents),
    formatDay(data.month, data.last_day),
    monthName(data.previous_month),
    formatEuro(data.previous_same_days_cents),
    formatDay(data.previous_month, Math.min(data.last_day, before.length)),
    formatEuro(Math.round(beforeTotal * 100)),
  )

  return (
    <div ref={ref} className="chart-box" role="img" aria-label={label} style={{ height: H }}>
      {W > 0 && (
        <svg className="chart" width={W} height={H} aria-hidden="true">
          {ticks.map((v) => (
            <g key={v}>
              <line className={v ? 'grid' : 'axis'} x1={L} x2={W - R} y1={y(v)} y2={y(v)} />
              <text className="tick" x={L - 8} y={y(v) + 4} textAnchor="end">
                {formatEuroRounded(v * 100)}
              </text>
            </g>
          ))}
          {dayTicks.map((d) => (
            <text key={d} className="tick" x={x(d)} y={H - 8} textAnchor="middle">
              {d === 1 ? formatDay(data.month, 1) : d}
            </text>
          ))}
          {budget > 0 && (
            <>
              <line className="budget" x1={L} x2={W - R} y1={y(budget)} y2={y(budget)} />
              <text className="budget-label" x={L + 4} y={y(budget) - 6}>
                {t.budgetsLine(formatEuroRounded(data.budget_cents))}
              </text>
            </>
          )}
          {beforeTotal > 0 && <path className="line-last" d={smoothPath(beforePoints)} />}
          {showBeforeLabel && (
            <text className="line-label-last" x={x(before.length)} y={beforeLabelY} textAnchor="end">
              {monthName(data.previous_month)} {formatEuroRounded(Math.round(beforeTotal * 100))}
            </text>
          )}
          {last && nowPoints.length > 1 && (
            <path className="area-now" d={`${smoothPath(nowPoints)} L${last[0]},${y(0)} L${nowPoints[0][0]},${y(0)} Z`} />
          )}
          {last && (
            <>
              <path className="line-now" d={smoothPath(nowPoints)} />
              <circle className="dot-now" cx={last[0]} cy={last[1]} r={5} />
              <text className="line-label-now" x={last[0]} y={last[1] - 14} textAnchor={nowAnchor}>
                {monthName(data.month)} {formatEuroRounded(data.total_cents)}
              </text>
            </>
          )}
        </svg>
      )}
    </div>
  )
}

/** Bars for the last 6 months; this month striped because it isn't over yet */
export function MonthsChart({ data }: { data: Dashboard }) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const patternId = `sofar${useId().replace(/[^a-zA-Z0-9]/g, '')}` // one pattern per chart, safe as a CSS id
  const H = 240
  const [L, R, T, B] = [52, 8, 28, 30]
  const top = niceMax(Math.max(...data.months.map((m) => m.total_cents / 100)), 2)
  const slot = (W - L - R) / data.months.length
  const bar = Math.min(40, slot * 0.5)
  const y = (euros: number) => T + (H - T - B) * (1 - euros / top)
  const label = t.monthsLabel(data.months.map((m) => `${formatMonth(m.month)} ${formatEuro(m.total_cents)}`).join(', '))

  return (
    <div ref={ref} className="chart-box" role="img" aria-label={label} style={{ height: H }}>
      {W > 0 && (
        <svg className="chart" width={W} height={H} aria-hidden="true">
          <defs>
            <pattern id={patternId} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="2" height="5" fill="var(--ink)" />
            </pattern>
          </defs>
          {[0, top / 2, top].map((v) => (
            <g key={v}>
              <line className={v ? 'grid' : 'axis'} x1={L} x2={W - R} y1={y(v)} y2={y(v)} />
              <text className="tick" x={L - 8} y={y(v) + 4} textAnchor="end">
                {formatEuroRounded(v * 100)}
              </text>
            </g>
          ))}
          {data.months.map((m, i) => {
            const cx = L + slot * (i + 0.5)
            const euros = m.total_cents / 100
            const isNow = m.month === data.month
            const short = new Date(`${m.month}-01T12:00`).toLocaleDateString('en-GB', { month: 'short' })
            return (
              <g key={m.month}>
                {euros > 0 ? (
                  <>
                    <rect
                      className={isNow ? 'bar-sofar' : 'bar'}
                      style={isNow ? { fill: `url(#${patternId})` } : undefined}
                      x={cx - bar / 2}
                      y={y(euros)}
                      width={bar}
                      height={y(0) - y(euros)}
                    />
                    <text className="value" x={cx} y={y(euros) - 8} textAnchor="middle">
                      {formatEuroRounded(m.total_cents).replace(' €', '')}
                    </text>
                  </>
                ) : (
                  <line className="empty" x1={cx - 10} x2={cx + 10} y1={y(0)} y2={y(0)} />
                )}
                <text className={euros > 0 ? 'label' : 'label-muted'} x={cx} y={H - 8} textAnchor="middle">
                  {short}
                </text>
              </g>
            )
          })}
        </svg>
      )}
    </div>
  )
}

type Slice = { name: string; cents: number; previous_cents: number | null; color: string }

/** The 5 biggest categories, the rest together as "All others" (all of them if there are 6 or fewer) */
function slicesOf(data: Dashboard): Slice[] {
  const all = data.categories
  const shown = all.length <= 6 ? all : all.slice(0, 5)
  const slices: Slice[] = shown.map((c) => ({ ...c, color: categoryColor(c.name) ?? 'var(--rule-strong)' }))
  if (all.length > shown.length) {
    const rest = all.slice(shown.length).reduce((sum, c) => sum + c.cents, 0)
    slices.push({ name: t.allOthers, cents: rest, previous_cents: null, color: 'var(--rule-strong)' })
  }
  return slices
}

/** Arrow text compared with the same days of last month: ↑ more (red), ↓ less (green), → the same */
function change(now: number, before: number) {
  if (before === 0) return { text: t.newCategory, tone: 'up' }
  const percent = Math.round(((now - before) / before) * 100)
  if (percent === 0) return { text: '→', tone: 'same' }
  return percent > 0 ? { text: `↑ ${percent} %`, tone: 'up' } : { text: `↓ ${-percent} %`, tone: 'down' }
}

/** Ring with this month's categories, plus a list with amounts and arrows */
export function CategoryRing({ data }: { data: Dashboard }) {
  const slices = slicesOf(data)
  const r = 78
  const circle = 2 * Math.PI * r
  const gap = slices.length > 1 ? 2 : 0 // a hairline between slices
  const share = (cents: number) => (data.total_cents ? cents / data.total_cents : 0)
  const percent = (cents: number) => `${Math.round(share(cents) * 100)} %`
  const name = monthName(data.month)
  const previous = monthName(data.previous_month)
  const sameDays = `1–${Math.min(data.last_day, data.previous_running_cents.length)} ${formatDay(data.previous_month, 1).split(' ')[1]}`

  // Where each slice starts on the ring: the shares of all slices before it
  const starts = slices.map((_, i) => slices.slice(0, i).reduce((sum, s) => sum + share(s.cents) * circle, 0))
  return (
    <div className="ring-wrap">
      <svg
        className="ring"
        viewBox="0 0 200 200"
        role="img"
        aria-label={t.ringLabel(name, slices.map((s) => `${s.name} ${percent(s.cents)}`).join(', '))}
      >
        {slices.map((s, i) => {
          const length = Math.max(share(s.cents) * circle - gap, 0.5)
          return (
            <circle
              key={s.name}
              r={r}
              cx={100}
              cy={100}
              fill="none"
              stroke={s.color}
              strokeWidth={22}
              strokeDasharray={`${length} ${circle}`}
              strokeDashoffset={-starts[i]}
              transform="rotate(-90 100 100)"
            />
          )
        })}
        <text x={100} y={101} textAnchor="middle" className="ring-total">
          {formatEuroRounded(data.total_cents)}
        </text>
        <text x={100} y={122} textAnchor="middle" className="ring-label">
          {t.soFar(name)}
        </text>
      </svg>
      <div>
        <ul className="ring-legend">
          {slices.map((s) => {
            const arrow = s.previous_cents === null ? null : change(s.cents, s.previous_cents)
            return (
              <li key={s.name}>
                <i style={{ background: s.color }} />
                <span>{s.name}</span>
                <span className="num">{formatEuro(s.cents)}</span>
                <span
                  className={arrow ? `change ${arrow.tone}` : 'change'}
                  title={s.previous_cents === null ? undefined : t.sameDays(sameDays, formatEuro(s.previous_cents))}
                >
                  {arrow?.text}
                </span>
              </li>
            )
          })}
        </ul>
        <p className="footnote">{t.arrowsNote(previous)}</p>
      </div>
    </div>
  )
}
