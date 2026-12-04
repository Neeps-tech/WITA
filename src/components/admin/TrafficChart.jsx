"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatNumber } from "@/components/admin/ui";

const SERIES = [
  { key: "visitors", label: "Visitors", color: "var(--adm-series-1)" },
  { key: "pageviews", label: "Page views", color: "var(--adm-series-2)" }
];

const HEIGHT = 260;
const PAD = { top: 12, right: 12, bottom: 28, left: 40 };

function niceMax(value) {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s * 4 >= value) || power * 10;
  return step * 4;
}

function formatDay(iso, long = false) {
  const date = new Date(`${iso}T00:00:00Z`);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    ...(long ? { weekday: "short" } : {}),
    timeZone: "UTC"
  }).format(date);
}

export default function TrafficChart({ series }) {
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(720);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const { x, y, ticks, labelEvery } = useMemo(() => {
    const top = niceMax(Math.max(0, ...series.flatMap((d) => SERIES.map((s) => d[s.key]))));
    const innerW = width - PAD.left - PAD.right;
    const innerH = HEIGHT - PAD.top - PAD.bottom;
    const step = series.length > 1 ? innerW / (series.length - 1) : innerW;
    return {
      x: (i) => PAD.left + (series.length > 1 ? i * step : innerW / 2),
      y: (v) => PAD.top + innerH - (v / top) * innerH,
      ticks: [0, 1, 2, 3, 4].map((i) => (top / 4) * i),
      labelEvery: Math.max(1, Math.ceil(series.length / Math.max(2, Math.floor(innerW / 80))))
    };
  }, [series, width]);

  const paths = SERIES.map((s) => ({
    ...s,
    line: series.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[s.key]).toFixed(1)}`).join(" ")
  }));
  const areaPath = `${paths[1].line} L${x(series.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;

  function handleMove(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * width;
    const innerW = width - PAD.left - PAD.right;
    const index = Math.round(((px - PAD.left) / innerW) * (series.length - 1));
    setHover(Math.min(series.length - 1, Math.max(0, index)));
  }

  const hovered = hover !== null ? series[hover] : null;

  return (
    <div className="adm-chart" ref={wrapRef}>
      <div className="adm-chart-legend" style={{ marginBottom: 12 }}>
        {SERIES.map((s) => (
          <span key={s.key}>
            <i style={{ background: s.color }} aria-hidden />
            {s.label}
          </span>
        ))}
      </div>

      <svg
        width={width}
        height={HEIGHT}
        viewBox={`0 0 ${width} ${HEIGHT}`}
        role="img"
        aria-label="Daily visitors and page views"
        onMouseMove={handleMove}
        onMouseLeave={() => setHover(null)}
      >
        <g className="adm-chart-grid">
          {ticks.map((t) => (
            <line key={t} x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
          ))}
        </g>
        <g className="adm-chart-axis">
          {ticks.map((t) => (
            <text key={t} x={PAD.left - 8} y={y(t) + 4} textAnchor="end">
              {formatNumber(Math.round(t))}
            </text>
          ))}
          {series.map((d, i) =>
            i % labelEvery === 0 || i === series.length - 1 ? (
              <text key={d.date} x={x(i)} y={HEIGHT - 8} textAnchor={i === 0 ? "start" : i === series.length - 1 ? "end" : "middle"}>
                {formatDay(d.date)}
              </text>
            ) : null
          )}
        </g>

        <path d={areaPath} fill="var(--adm-series-2)" opacity="0.07" />
        {paths.map((p) => (
          <path
            key={p.key}
            d={p.line}
            fill="none"
            stroke={p.color}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}

        {hovered ? (
          <g>
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={PAD.top}
              y2={HEIGHT - PAD.bottom}
              stroke="#98a2b3"
              strokeDasharray="3 3"
            />
            {SERIES.map((s) => (
              <circle
                key={s.key}
                cx={x(hover)}
                cy={y(hovered[s.key])}
                r="4.5"
                fill={s.color}
                stroke="#fff"
                strokeWidth="2"
              />
            ))}
          </g>
        ) : null}

        <rect x={PAD.left} y={PAD.top} width={width - PAD.left - PAD.right} height={HEIGHT - PAD.top - PAD.bottom} fill="transparent" />
      </svg>

      {hovered ? (
        <div
          className="adm-chart-tooltip"
          style={{
            left: Math.min(width - 80, Math.max(80, x(hover))),
            top: 24
          }}
        >
          <b>{formatDay(hovered.date, true)}</b>
          {SERIES.map((s) => (
            <div key={s.key}>
              <i style={{ background: s.color }} aria-hidden />
              {s.label}: {formatNumber(hovered[s.key])}
            </div>
          ))}
        </div>
      ) : null}

      <table className="adm-sr-only">
        <caption>Daily visitors and page views</caption>
        <thead>
          <tr>
            <th>Date</th>
            <th>Visitors</th>
            <th>Page views</th>
          </tr>
        </thead>
        <tbody>
          {series.map((d) => (
            <tr key={d.date}>
              <td>{d.date}</td>
              <td>{d.visitors}</td>
              <td>{d.pageviews}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
