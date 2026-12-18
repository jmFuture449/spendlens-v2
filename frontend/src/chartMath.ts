// Small maths helpers for the hand-drawn dashboard charts (phase 9, components/DashboardCharts.tsx).

/** A round top value for an axis, e.g. 1.560 € with 4 steps -> 2.000 € (steps of 500 €) */
export function niceMax(value: number, steps: number): number {
  const rough = Math.max(value, 1) / steps
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? 10 * power
  return step * steps
}

/** A smooth line through the points that never dips or overshoots (Fritsch–Carlson):
 *  a running total only goes up, so the curve must not either. */
export function smoothPath(points: [number, number][]): string {
  const n = points.length
  if (n === 0) return ''
  let d = `M${points[0][0]},${points[0][1]}`
  if (n === 1) return d
  const dx: number[] = []
  const slope: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1][0] - points[i][0])
    slope.push((points[i + 1][1] - points[i][1]) / dx[i])
  }
  // Tangent at each point: the average of the slopes left and right, 0 where the line turns
  const m = [slope[0]]
  for (let i = 1; i < n - 1; i++) m.push(slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2)
  m.push(slope[n - 2])
  // Shorten tangents that would make the curve overshoot
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      m[i] = m[i + 1] = 0
      continue
    }
    const a = m[i] / slope[i]
    const b = m[i + 1] / slope[i]
    const h = a * a + b * b
    if (h > 9) {
      const k = 3 / Math.sqrt(h)
      m[i] = k * a * slope[i]
      m[i + 1] = k * b * slope[i]
    }
  }
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i]
    const [x1, y1] = points[i + 1]
    d += ` C${x0 + dx[i] / 3},${y0 + (m[i] * dx[i]) / 3} ${x1 - dx[i] / 3},${y1 - (m[i + 1] * dx[i]) / 3} ${x1},${y1}`
  }
  return d
}
