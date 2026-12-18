// Screen 01: the dashboard (phase 9). The newest month at a glance: three key figures, this month vs
// last month day by day, an insight sentence, where the money goes, and the last 6 months.
// Design: the approved mockup, version 3 (PLAN.md "Phase 9: dashboard"). All numbers come from
// GET /dashboard/{month}; this file only turns them into text and layout.
import { useEffect, useState } from 'react'
import { api, OfflineError, type Dashboard } from '../api'
import { CategoryRing, MonthsChart, PaceChart } from '../components/DashboardCharts'
import { OfflineNotice, PageHeader } from '../components/ui'
import { monthsOf } from '../expenseView'
import { currentMonth, formatDay, formatEuro, formatEuroRounded, formatMonth } from '../format'
import { texts, type ScreenId } from '../texts'

const t = texts.dashboard

type Load = { state: 'loading' } | { state: 'offline' } | { state: 'error' } | { state: 'ready'; data: Dashboard }

export function DashboardScreen({ onNavigate }: { onNavigate: (screen: ScreenId) => void }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [reloadCount, setReloadCount] = useState(0)

  // Find the newest month with expenses (today's month if there are none), then ask for its dashboard
  useEffect(() => {
    let cancelled = false
    api
      .expenses()
      .then((list) => api.dashboard(monthsOf(list)[0] ?? currentMonth()))
      .then((data) => !cancelled && setLoad({ state: 'ready', data }))
      .catch((error) => !cancelled && setLoad({ state: error instanceof OfflineError ? 'offline' : 'error' }))
    return () => {
      cancelled = true
    }
  }, [reloadCount])

  const retry = () => {
    setLoad({ state: 'loading' })
    setReloadCount((n) => n + 1)
  }

  return (
    <>
      <PageHeader title={texts.screens.dashboard.title}>
        {load.state === 'ready' && (
          <div className="month-picker">
            <span className="sl-field-label">{t.month}</span>
            <div>
              <span className="dash-month">{formatMonth(load.data.month)}</span>
            </div>
          </div>
        )}
      </PageHeader>
      {load.state === 'loading' && (
        <p className="ruled" role="status">
          {t.loading}
        </p>
      )}
      {load.state === 'offline' && <OfflineNotice onRetry={retry} />}
      {load.state === 'error' && (
        <p role="alert" className="ruled">
          {texts.somethingWrong}
        </p>
      )}
      {load.state === 'ready' &&
        (load.data.last_day === 0 ? <EmptyDashboard data={load.data} onNavigate={onNavigate} /> : <ReadyDashboard data={load.data} />)}
    </>
  )
}

/** No expenses at all yet: the same message and links as the Summary's empty month */
function EmptyDashboard({ data, onNavigate }: { data: Dashboard; onNavigate: (screen: ScreenId) => void }) {
  const name = formatMonth(data.month).split(' ')[0]
  return (
    <section className="ruled empty-month" aria-labelledby="empty-h">
      <h2 id="empty-h">{texts.summary.emptyTitle(name)}</h2>
      <p>{texts.summary.emptyText(name)}</p>
      <div className="text-links">
        <button type="button" className="text-link" onClick={() => onNavigate('expenses')}>
          {texts.summary.addExpense}
        </button>
        <button type="button" className="text-link" onClick={() => onNavigate('import')}>
          {texts.summary.importStatement}
        </button>
      </div>
    </section>
  )
}

function ReadyDashboard({ data }: { data: Dashboard }) {
  const name = formatMonth(data.month).split(' ')[0] // "December"
  const previous = formatMonth(data.previous_month).split(' ')[0] // "November"
  const previousDays = data.previous_running_cents.length
  const comparedDays = Math.min(data.last_day, previousDays) // the same days of last month
  const hasBefore = (data.previous_running_cents.at(-1) ?? 0) > 0
  const difference = Math.abs(data.total_cents - data.previous_same_days_cents)

  const insight = {
    same: t.trend.same(previous),
    more: t.trend.more(formatEuroRounded(difference), previous),
    less: t.trend.less(formatEuroRounded(difference), previous),
    no_previous: t.trend.no_previous(previous),
  }[data.trend]
  const change = data.biggest_change
  const signed = (cents: number) => (cents > 0 ? `+${formatEuro(cents)}` : formatEuro(cents).replace('-', '−'))

  return (
    <div className="dash">
      {/* 1. Three key figures, separated like on the Summary */}
      <div className="ruled span-3">
        <div className="sl-stats dash-stats">
          <Stat label={t.spentSoFar} value={formatEuro(data.total_cents)} note={t.until(formatDay(data.month, data.last_day), data.expense_count)} />
          <Stat
            label={t.dayToDay}
            value={formatEuro(data.total_cents - data.fixed_cents)}
            note={t.withoutFixed(formatEuro(data.fixed_cents))}
          />
          <Stat
            label={t.budgetLeft}
            value={data.budget_count ? formatEuro(data.budget_left_cents) : '—'}
            note={data.budget_count ? t.budgetOf(formatEuro(data.budget_cents), data.budget_count) : t.noBudgets}
            negative={data.budget_count > 0 && data.budget_left_cents < 0}
          />
        </div>
      </div>

      {/* 2. This month vs last month, added up day by day */}
      <section className="panel span-2" aria-labelledby="pace-h">
        <div className="panel-head">
          <h2 className="eyebrow" id="pace-h">
            {t.paceTitle}
          </h2>
          <div className="legend">
            <span>
              <i className="key-now" />
              {name}
            </span>
            {hasBefore && (
              <span>
                <i className="key-last" />
                {previous}
              </span>
            )}
            {data.budget_cents > 0 && (
              <span>
                <i className="key-budget" />
                {t.budgetsTotal}
              </span>
            )}
          </div>
        </div>
        <PaceChart data={data} />
      </section>

      {/* The insight: fixed rules in reports.py, no AI */}
      <aside className="insight" aria-labelledby="insight-h">
        <div className="eyebrow" id="insight-h">
          {t.insight}
        </div>
        <p className="insight-text">{insight}</p>
        <div className="figures">
          <span>{t.by(formatDay(data.month, data.last_day))}</span>
          <b>{formatEuro(data.total_cents)}</b>
          <span>{t.by(formatDay(data.previous_month, comparedDays))}</span>
          <b>{formatEuro(data.previous_same_days_cents)}</b>
        </div>
        <hr />
        <p className="soft">
          {change ? (
            <>
              {t.biggestChange}{' '}
              <b>
                {change.name}, {signed(change.difference_cents)}
              </b>
              {t.comparedWith(comparedDays, previous, data.last_day >= previousDays)}
            </>
          ) : (
            t.noChange(previous)
          )}
        </p>
      </aside>

      {/* Bottom row: its own split, so the bar chart gets more width */}
      <div className="bottom-row span-3">
        <section className="panel" aria-labelledby="ring-h">
          <div className="panel-head">
            <h2 className="eyebrow" id="ring-h">
              {t.whereTitle}
            </h2>
          </div>
          <CategoryRing data={data} />
        </section>
        <section className="panel" aria-labelledby="months-h">
          <div className="panel-head">
            <h2 className="eyebrow" id="months-h">
              {t.monthsTitle}
            </h2>
          </div>
          <MonthsChart data={data} />
        </section>
      </div>
    </div>
  )
}

function Stat(props: { label: string; value: string; note: string; negative?: boolean }) {
  return (
    <div className="sl-stat">
      <div className="sl-stat-label">{props.label}</div>
      <div className={props.negative ? 'sl-stat-value sl-tone-negative' : 'sl-stat-value'}>{props.value}</div>
      <div className="sl-stat-note">{props.note}</div>
    </div>
  )
}
