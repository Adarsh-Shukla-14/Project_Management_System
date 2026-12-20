interface ChartSlice {
  label: string
  value: number
  color: string
}

export function DonutChart({
  data,
  centerLabel,
  centerValue,
}: {
  data: ChartSlice[]
  centerLabel: string
  centerValue: string | number
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0)
  const radius = 56
  const circumference = 2 * Math.PI * radius
  let cumulative = 0

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="#f1f5f9"
            strokeWidth="16"
          />
          {total > 0 &&
            data
              .filter((d) => d.value > 0)
              .map((item) => {
                const dashLength = (item.value / total) * circumference
                const offset = -cumulative
                cumulative += dashLength
                return (
                  <circle
                    key={item.label}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={item.color}
                    strokeWidth="16"
                    strokeDasharray={`${dashLength} ${circumference}`}
                    strokeDashoffset={offset}
                  />
                )
              })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xl font-bold text-slate-900">{centerValue}</span>
          <span className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
            {centerLabel}
          </span>
        </div>
      </div>

      <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
        {data.map((item) => (
          <div key={item.label} className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 truncate">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span className="truncate text-slate-600">{item.label}</span>
            </div>
            <span className="font-semibold text-slate-900">{item.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function HorizontalBarChart({
  data,
  unit = '',
  maxOverride,
}: {
  data: Array<{ label: string; value: number; color?: string; subtitle?: string }>
  unit?: string
  maxOverride?: number
}) {
  const maxVal = maxOverride ?? Math.max(1, ...data.map((d) => d.value))
  return (
    <div className="space-y-3">
      {data.map((item) => {
        const pct = Math.min(100, Math.round((item.value / maxVal) * 100))
        return (
          <div key={item.label}>
            <div className="mb-1 flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-medium text-slate-700">
                {item.label}
                {item.subtitle && (
                  <span className="ml-1.5 font-normal text-slate-400">
                    {item.subtitle}
                  </span>
                )}
              </span>
              <span className="font-semibold text-slate-900">
                {item.value}
                {unit}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  item.color ?? 'bg-indigo-600'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
