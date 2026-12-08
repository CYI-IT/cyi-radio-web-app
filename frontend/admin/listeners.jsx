import React, { useEffect, useEffectEvent, useState } from 'react'
import { ArrowClockwiseIcon } from '@phosphor-icons/react/ArrowClockwise'
import { HeadphonesIcon } from '@phosphor-icons/react/Headphones'
import { addDays, dateAtMidnight, timezoneLabel } from '../schedule-dates.js'
import { Loading, Notice, useResource } from './components.jsx'

const formatNumber = new Intl.NumberFormat('en-GH', { maximumFractionDigits: 1 })
const shortDate = new Intl.DateTimeFormat('en-GH', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('en-GH', { dateStyle: 'medium', timeZone: 'UTC' })
const showNumber = count => count == null ? '—' : formatNumber.format(count)

function PeakChart({ days }) {
  const max = Math.max(...days.map(day => day.peak ?? 0))
  const step = Math.max(1, Math.ceil(max / 4))
  const ticks = [4, 3, 2, 1, 0].map(level => level * step)
  const labelPositions = [0, Math.floor(days.length / 2), days.length - 1]

  return <div className="listener-chart" aria-hidden="true" data-days={days.length} style={{ '--chart-days': days.length }}>
    <div className="listener-chart-axis">
      {ticks.map(tick => <span key={tick}>{showNumber(tick)}</span>)}
    </div>
    <div className="listener-chart-plot">
      <div className="listener-chart-grid">{ticks.map(tick => <span key={tick} />)}</div>
      <div className="listener-chart-columns">
        {days.map(({ day, peak }) => <div className="listener-chart-column" key={day}
          title={`${shortDate.format(dateAtMidnight(day))} · ${peak == null ? 'No reading' : showNumber(peak)}`}>
          <span className="listener-chart-bar" data-missing={peak == null} data-today={day === days.at(-1).day}
            style={{ height: `${(peak ?? 0) * 100 / (step * 4)}%` }} />
        </div>)}
      </div>
    </div>
    <div className="listener-chart-dates">
      {labelPositions.map(index => <span key={index} style={{ gridColumn: index + 1 }}>
        {shortDate.format(dateAtMidnight(days[index].day))}
      </span>)}
    </div>
  </div>
}

function ListenerHistory({ days, today }) {
  return <section className="listener-history" aria-labelledby="listener-history-heading">
    <h2 id="listener-history-heading">Daily breakdown</h2>
    <div className="table-wrap">
      <table>
        <thead><tr>
          <th scope="col">Date</th><th scope="col">Peak</th><th scope="col">Average</th><th scope="col">Readings</th>
        </tr></thead>
        <tbody>
          {days.toReversed().map(({ day, peak, average, readings }) => <tr key={day}>
            <th scope="row"><time dateTime={day}>{fullDate.format(dateAtMidnight(day))}</time>
              {day === today ? <small>Today</small> : null}
            </th>
            <td>{showNumber(peak)}</td><td>{showNumber(average)}</td><td>{readings ?? '—'}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
  </section>
}

export function DailyListeners({ api }) {
  const resource = useResource(api, '/listeners')
  const [range, setRange] = useState(7)
  const refresh = useEffectEvent(() => {
    if (document.visibilityState === 'visible') resource.refresh()
  })

  useEffect(() => {
    const timer = setInterval(() => refresh(), 60_000)
    const onVisible = () => refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  if (!resource.data) return <Loading resource={resource} />

  const { current, today, timezone, sampleMinutes, days } = resource.data
  const byDay = new Map(days.map(row => [row.day, row]))
  const visibleDays = Array.from({ length: range }, (_, index) => {
    const day = addDays(today, index - range + 1)
    return byDay.get(day) ?? { day }
  })
  const todayStats = byDay.get(today)
  const hasReadings = visibleDays.some(day => day.readings > 0)
  const checkedAt = new Intl.DateTimeFormat('en-GH', { timeZone: timezone, timeStyle: 'short' })
    .format(new Date(current.checkedAt))

  return <div className="listener-report">
    <div className="listener-report-heading">
      <p className="muted">Reporting in {timezoneLabel(timezone)}</p>
      <button type="button" className="listener-refresh" onClick={resource.refresh}>
        <ArrowClockwiseIcon size={17} aria-hidden="true" /> Refresh
      </button>
    </div>
    <Notice error={resource.error} />

    <dl className="listener-metrics" aria-label="Listener summary">
      <div className="listener-metric listener-metric-now">
        <dt><HeadphonesIcon size={19} aria-hidden="true" /> Listening now</dt>
        <dd>{showNumber(current.listeners)}</dd>
        <dd className="listener-metric-note">
          {current.status === 'offline' ? 'Stream offline' : current.listeners == null ? 'Count unavailable' : `Checked at ${checkedAt}`}
        </dd>
      </div>
      <div className="listener-metric">
        <dt>Peak today</dt>
        <dd>{showNumber(todayStats?.peak)}</dd>
        <dd className="listener-metric-note">Highest recorded count</dd>
      </div>
      <div className="listener-metric">
        <dt>Average today</dt>
        <dd>{showNumber(todayStats?.average)}</dd>
        <dd className="listener-metric-note">{todayStats ? `${todayStats.readings} ${todayStats.readings === 1 ? 'reading' : 'readings'} today` : 'Awaiting first reading'}</dd>
      </div>
    </dl>

    <section className="listener-trend" aria-labelledby="listener-trend-heading">
      <div className="listener-trend-heading">
        <div>
          <h2 id="listener-trend-heading">Daily peak</h2>
          <p className="muted">{shortDate.format(dateAtMidnight(visibleDays[0].day))} – {fullDate.format(dateAtMidnight(today))}</p>
        </div>
        <div className="listener-range" role="group" aria-label="Date range">
          {[7, 30].map(days => <button type="button" key={days} aria-pressed={range === days}
            onClick={() => setRange(days)}>{days} days</button>)}
        </div>
      </div>
      {hasReadings ? <PeakChart days={visibleDays} /> : <p className="listener-chart-empty">No listener readings in this date range.</p>}
      <p className="listener-method">
        Icecast counts simultaneous connections every {sampleMinutes} minutes.
        A dash means no reading was recorded.
      </p>
    </section>

    {hasReadings ? <ListenerHistory days={visibleDays} today={today} /> : null}
  </div>
}
