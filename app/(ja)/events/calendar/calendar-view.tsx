"use client"

import SensitiveImg from "components/sensitive-img"
import { useState } from "react"
import Link from "next/link"
import { getArticleImage } from "lib/article-utils"
import type { CalendarEvent } from "lib/article-utils"
import { useStaticJson } from "components/use-static-json"

type Props = {
  events: CalendarEvent[]
  maxEvents?: number
  /**
   * Date range (YYYY-MM-DD) `events` fully covers. Months outside it load
   * every event from /calendar-events.json. Omit when `events` is complete.
   */
  window?: { start: string; end: string }
}

const NO_EVENTS: CalendarEvent[] = []

const WEEKDAYS = ["月", "火", "水", "木", "金", "土", "日"]

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate()
}

function getMonthStartOffset(year: number, month: number) {
  const day = new Date(year, month, 1).getDay()
  return (day + 6) % 7
}

function toDateStr(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function formatRange(startDate: string, endDate: string) {
  const s = startDate.slice(5).replace("-", "/")
  const e = endDate.slice(5).replace("-", "/")
  return startDate === endDate ? s : `${s}〜${e}`
}

export const CalendarView = ({ events: initialEvents, maxEvents, window }: Props) => {
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth())
  const [selectedDate, setSelectedDate] = useState<string | null>(null)

  const todayStr = now.toISOString().slice(0, 10)
  const totalDays = getDaysInMonth(year, month)
  const offset = getMonthStartOffset(year, month)

  const monthStart = toDateStr(year, month, 1)
  const monthEnd = toDateStr(year, month, totalDays)

  const outsideWindow =
    window != null && (monthStart < window.start || monthEnd > window.end)
  const allEvents = useStaticJson("/calendar-events.json", outsideWindow, NO_EVENTS)
  const events = allEvents ?? initialEvents
  const loading = outsideWindow && !allEvents

  const monthEvents = events
    .filter(
      (a) =>
        a.event &&
        a.event.startDate <= monthEnd &&
        a.event.endDate >= monthStart
    )
    .sort((a, b) => b.event!.startDate.localeCompare(a.event!.startDate))

  function getEventsForDay(dayStr: string) {
    return monthEvents.filter(
      (a) => a.event!.startDate <= dayStr && dayStr <= a.event!.endDate
    )
  }

  function prevMonth() {
    setSelectedDate(null)
    if (month === 0) {
      setYear((y) => y - 1)
      setMonth(11)
    } else {
      setMonth((m) => m - 1)
    }
  }

  function nextMonth() {
    setSelectedDate(null)
    if (month === 11) {
      setYear((y) => y + 1)
      setMonth(0)
    } else {
      setMonth((m) => m + 1)
    }
  }

  function toggleDate(ds: string, hasEvents: boolean) {
    if (!hasEvents) return
    setSelectedDate((prev) => (prev === ds ? null : ds))
  }

  const cells: (number | null)[] = [
    ...Array<null>(offset).fill(null),
    ...Array.from({ length: totalDays }, (_, i) => i + 1),
  ]
  while (cells.length % 7 !== 0) cells.push(null)

  const filteredEvents = selectedDate
    ? getEventsForDay(selectedDate)
    : monthEvents
  const listedEvents = maxEvents
    ? filteredEvents.slice(0, maxEvents)
    : filteredEvents
  const hasMore = maxEvents != null && filteredEvents.length > maxEvents
  const listHeading = selectedDate
    ? `${selectedDate.slice(5).replace("-", "/")} のイベント`
    : `${year}年${month + 1}月のイベント一覧`

  return (
    <section style={{ margin: "0 auto", maxWidth: "1080px" }}>
      <div
        style={{
          borderBottom: "1px solid rgba(96, 120, 111, 0.16)",
          margin: "0 0 1.5rem",
          padding: "2.5rem 0 0.875rem",
        }}
      >
        <p className="events-page__kicker">Event Calendar</p>
        <h1
          style={{
            color: "#24312f",
            fontSize: "1.5rem",
            fontWeight: "700",
            lineHeight: "1.4",
            margin: "0",
          }}
        >
          イベントカレンダー
        </h1>
        <div
          style={{
            alignItems: "center",
            display: "flex",
            flexWrap: "wrap",
            gap: "0.75rem",
            marginTop: "0.75rem",
          }}
        >
          <Link href="/events/today/" className="cal__today-btn">
            今日のイベントを見る →
          </Link>
          <Link
            href="/events/"
            style={{
              color: "#3f5851",
              fontSize: "0.8125rem",
              textDecoration: "underline",
            }}
          >
            開催中のイベント一覧
          </Link>
        </div>
      </div>

      <div style={{ maxWidth: "860px" }}>
        <div
          style={{
            alignItems: "center",
            display: "flex",
            gap: "1rem",
            marginBottom: "0.75rem",
          }}
        >
          <button
            onClick={prevMonth}
            className="cal__nav-btn"
            aria-label="前の月"
          >
            ‹
          </button>
          <span className="cal__month-label">
            {year}年{month + 1}月
          </span>
          <button
            onClick={nextMonth}
            className="cal__nav-btn"
            aria-label="次の月"
          >
            ›
          </button>
        </div>

        <div
          style={{
            borderLeft: "1px solid rgba(96, 120, 111, 0.16)",
            borderTop: "1px solid rgba(96, 120, 111, 0.16)",
            display: "grid",
            gridTemplateColumns: "repeat(7, 1fr)",
            marginBottom: "2rem",
          }}
        >
          {WEEKDAYS.map((d, i) => (
            <div
              key={d}
              className={`cal__weekday${i === 5 ? " cal__weekday--sat" : i === 6 ? " cal__weekday--sun" : ""}`}
            >
              {d}
            </div>
          ))}
          {cells.map((day, i) => {
            if (!day) {
              return (
                <div
                  key={`empty-${i}`}
                  className="cal__cell"
                  style={{ background: "rgba(96, 120, 111, 0.03)" }}
                />
              )
            }
            const ds = toDateStr(year, month, day)
            const dayEvents = getEventsForDay(ds)
            const isToday = ds === todayStr
            const isSelected = ds === selectedDate
            const colIndex = (offset + day - 1) % 7
            return (
              <div
                key={ds}
                className={[
                  "cal__cell",
                  isToday ? "cal__cell--today" : "",
                  dayEvents.length > 0 ? "cal__cell--has-events" : "",
                  isSelected ? "cal__cell--selected" : "",
                  colIndex === 5 ? "cal__cell--sat" : "",
                  colIndex === 6 ? "cal__cell--sun" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <button
                  className="cal__day-num"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleDate(ds, dayEvents.length > 0)
                  }}
                  aria-pressed={isSelected || undefined}
                >
                  {day}
                </button>
                {dayEvents.length > 0 && (
                  <>
                    <span className="cal__day-count">{dayEvents.length}</span>
                    <ul
                      className="cal__day-events"
                      aria-label={`${day}日のイベント`}
                    >
                      {dayEvents.slice(0, 5).map((e) => (
                        <li key={e.id} className="cal__day-event">
                          <span>{e.title}</span>
                        </li>
                      ))}
                      {dayEvents.length > 5 && (
                        <li className="cal__day-more">
                          +{dayEvents.length - 5}
                        </li>
                      )}
                    </ul>
                    <div
                      className="cal__overlay"
                      role="presentation"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <p
                        style={{
                          color: "#5f7a70",
                          fontSize: "0.6875rem",
                          fontWeight: "700",
                          marginBottom: "0.375rem",
                        }}
                      >
                        {month + 1}/{day}（
                        {["月", "火", "水", "木", "金", "土", "日"][colIndex]}）
                      </p>
                      <ul
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "0.125rem",
                          listStyle: "none",
                          margin: "0",
                          padding: "0",
                        }}
                      >
                        {dayEvents.map((e) => (
                          <li key={e.id}>
                            <Link
                              href={`/articles/${e.slug}/`}
                              className="cal__overlay-item"
                            >
                              {e.title}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                )}
              </div>
            )
          })}
        </div>

        <div
          style={{
            borderTop: "1px solid rgba(96, 120, 111, 0.16)",
            paddingTop: "1.5rem",
          }}
        >
          <div
            style={{
              alignItems: "center",
              display: "flex",
              gap: "1rem",
              marginBottom: "1rem",
            }}
          >
            <h2
              style={{
                color: "#24312f",
                fontSize: "1rem",
                fontWeight: "700",
                margin: "0",
              }}
            >
              {listHeading}
              {loading && "（読み込み中…）"}
            </h2>
            {selectedDate && (
              <button
                className="cal__clear-btn"
                onClick={() => setSelectedDate(null)}
              >
                全て表示
              </button>
            )}
          </div>
          {listedEvents.length === 0 ? (
            <p className="events-page__empty">この日のイベントはありません。</p>
          ) : (
            <ul
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.5rem",
                listStyle: "none",
                padding: "0",
              }}
            >
              {listedEvents.map((a) => {
                const image = getArticleImage(a)
                return (
                  <li key={a.id}>
                    <Link
                      href={`/articles/${a.slug}/`}
                      className="cal__list-item"
                    >
                      <SensitiveImg
              sensitive={image.sensitive}
                        className="cal__list-image"
                        src={image.src}
                        alt={image.alt}
                        width={image.width}
                        height={image.height}
                        loading="lazy"
                        decoding="async"
                      />
                      <time
                        className="cal__list-date"
                        dateTime={a.event!.startDate}
                      >
                        {formatRange(a.event!.startDate, a.event!.endDate)}
                      </time>
                      <span className="cal__list-title">{a.title}</span>
                      <span className="cal__list-venue">{a.event!.venue}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
          {hasMore && (
            <Link href="/events/calendar/" className="cal__more-link">
              すべてのイベントを見る ({filteredEvents.length}件) →
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}
