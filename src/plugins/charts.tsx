import { useState, type ReactNode } from 'react'

/* Small SVG charts. Colors come from --series-1/2 (validated for both themes); text uses text tokens. */

function Legend({ items }: { items: { label: string; series: 1 | 2 }[] }) {
  return <div className="chart-legend">{items.map((item) => <span key={item.label}><i className={`swatch series-${item.series}`} />{item.label}</span>)}</div>
}

function TableView({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="chart-table">
      <summary>View as table</summary>
      <table><thead><tr>{head.map((cell) => <th key={cell}>{cell}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}</tbody></table>
    </details>
  )
}

function Tooltip({ tip }: { tip: { x: number; y: number; content: ReactNode } | null }) {
  return tip ? <div className="chart-tooltip" style={{ left: tip.x, top: tip.y }}>{tip.content}</div> : null
}

/** Paired bars per category, for example planned and done to-dos per day. */
export function PairedBars({ data, names, unit = '' }: { data: { label: string; a: number; b: number }[]; names: [string, string]; unit?: string }) {
  const [tip, setTip] = useState<{ x: number; y: number; content: ReactNode } | null>(null)
  const width = 560
  const height = 180
  const top = 16
  const bottom = 24
  const max = Math.max(1, ...data.flatMap((item) => [item.a, item.b]))
  const band = width / data.length
  const bar = Math.min(18, band / 3.2)
  const y = (value: number) => top + (height - top - bottom) * (1 - value / max)
  const path = (x: number, value: number) => {
    const y0 = height - bottom
    const y1 = y(value)
    if (value <= 0) return ''
    const r = Math.min(4, (y0 - y1) / 2, bar / 2)
    return `M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + bar - r} Q${x + bar},${y1} ${x + bar},${y1 + r} V${y0} Z`
  }
  return (
    <figure className="chart">
      <Legend items={[{ label: names[0], series: 1 }, { label: names[1], series: 2 }]} />
      <div className="chart-plot" onMouseLeave={() => setTip(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${names[0]} and ${names[1]} by day`}>
          {[0.5, 1].map((fraction) => <line key={fraction} className="chart-grid" x1={0} x2={width} y1={y(max * fraction)} y2={y(max * fraction)} />)}
          <line className="chart-axis" x1={0} x2={width} y1={height - bottom} y2={height - bottom} />
          {data.map((item, index) => {
            const x = index * band + band / 2 - bar - 1
            return (
              <g key={item.label} className="chart-hit" onMouseMove={(event) => {
                const box = (event.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect()
                setTip({ x: (index + 0.5) / data.length * box.width, y: y(Math.max(item.a, item.b)) / height * box.height, content: <><strong>{item.label}</strong><span><i className="swatch series-1" />{names[0]} {item.a}{unit}</span><span><i className="swatch series-2" />{names[1]} {item.b}{unit}</span></> })
              }}>
                <rect x={index * band} y={0} width={band} height={height} fill="transparent" />
                <path className="series-1-fill" d={path(x, item.a)} />
                <path className="series-2-fill" d={path(x + bar + 2, item.b)} />
                {item.b > 0 && <text className="chart-value" x={x + bar * 1.5 + 2} y={y(item.b) - 4} textAnchor="middle">{item.b}</text>}
                <text className="chart-label" x={index * band + band / 2} y={height - 6} textAnchor="middle">{item.label}</text>
              </g>
            )
          })}
        </svg>
        <Tooltip tip={tip} />
      </div>
      <TableView head={['', names[0], names[1]]} rows={data.map((item) => [item.label, `${item.a}${unit}`, `${item.b}${unit}`])} />
    </figure>
  )
}

/** One horizontal bar per row, labeled directly. */
export function HorizontalBars({ data, format, max: fixedMax }: { data: { label: string; value: number; color?: string }[]; format: (value: number) => string; max?: number }) {
  const max = fixedMax ?? Math.max(1, ...data.map((item) => item.value))
  return (
    <figure className="chart hbars">
      {data.map((item) => (
        <div className="hbar" key={item.label} title={`${item.label}: ${format(item.value)}`}>
          <span className="hbar-label">{item.color && <i className="swatch" style={{ background: item.color }} />}{item.label}</span>
          <span className="hbar-track"><span className="hbar-fill series-1-bg" style={{ width: `${item.value / max * 100}%` }} /></span>
          <span className="hbar-value">{format(item.value)}</span>
        </div>
      ))}
    </figure>
  )
}

/** Up to two 1–5 ratings over days, for mood and energy. */
export function RatingLines({ days, series }: { days: string[]; series: { name: string; values: (number | undefined)[] }[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const width = 560
  const height = 150
  const left = 18
  const right = 64
  const top = 10
  const bottom = 22
  const x = (index: number) => left + (width - left - right) * (days.length === 1 ? 0.5 : index / (days.length - 1))
  const y = (value: number) => top + (height - top - bottom) * (1 - (value - 1) / 4)
  const step = Math.max(1, Math.ceil(days.length / 8))
  return (
    <figure className="chart">
      <Legend items={series.map((item, index) => ({ label: item.name, series: (index + 1) as 1 | 2 }))} />
      <div className="chart-plot" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${series.map((item) => item.name).join(' and ')} from 1 to 5 by day`}
          onMouseMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            const px = (event.clientX - box.left) / box.width * width
            setHover(Math.max(0, Math.min(days.length - 1, Math.round((px - left) / ((width - left - right) / Math.max(1, days.length - 1))))))
          }}>
          {[1, 3, 5].map((value) => <g key={value}><line className="chart-grid" x1={left} x2={width - right} y1={y(value)} y2={y(value)} /><text className="chart-label" x={2} y={y(value) + 4}>{value}</text></g>)}
          {days.map((day, index) => index % step === 0 && <text key={day} className="chart-label" x={x(index)} y={height - 6} textAnchor="middle">{day}</text>)}
          {hover !== null && <line className="chart-crosshair" x1={x(hover)} x2={x(hover)} y1={top} y2={height - bottom} />}
          {series.map((item, index) => {
            const points = item.values.map((value, position) => value === undefined ? null : [x(position), y(value)] as const)
            const segments: string[] = []
            let current = ''
            for (const point of points) {
              if (!point) { if (current) segments.push(current); current = ''; continue }
              current += `${current ? 'L' : 'M'}${point[0]},${point[1]} `
            }
            if (current) segments.push(current)
            const lastIndex = item.values.reduce<number>((last, value, position) => value === undefined ? last : position, -1)
            return (
              <g key={item.name}>
                {segments.map((segment) => <path key={segment} className={`chart-line series-${index + 1}-stroke`} d={segment} />)}
                {points.map((point, position) => point && <circle key={position} className={`chart-dot series-${index + 1}-fill`} cx={point[0]} cy={point[1]} r={hover === position ? 5 : 4} />)}
                {lastIndex >= 0 && <text className="chart-value" x={x(lastIndex) + 9} y={y(item.values[lastIndex]!) + 4}>{item.name}</text>}
              </g>
            )
          })}
        </svg>
        {hover !== null && (
          <div className="chart-tooltip" style={{ left: `${x(hover) / width * 100}%`, top: 0 }}>
            <strong>{days[hover]}</strong>
            {series.map((item, index) => <span key={item.name}><i className={`swatch series-${index + 1}`} />{item.name} {item.values[hover] ?? '–'}</span>)}
          </div>
        )}
      </div>
      <TableView head={['Day', ...series.map((item) => item.name)]} rows={days.map((day, index) => [day, ...series.map((item) => item.values[index] ?? '–')])} />
    </figure>
  )
}
