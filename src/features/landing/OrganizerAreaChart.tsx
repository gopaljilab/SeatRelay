import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

type ArrivalPoint = { readonly at: string; readonly count: number }

export default function OrganizerAreaChart({
  data,
  capacity,
}: {
  data: readonly ArrivalPoint[]
  capacity: number
}) {
  return (
    <div className="preview-area-chart">
      <ResponsiveContainer width="100%" height={190}>
        <AreaChart data={[...data]} margin={{ top: 14, right: 16, left: 16, bottom: 2 }}>
          <defs>
            <linearGradient id="seatrelayArrivalsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--brand)" stopOpacity={0.34} />
              <stop offset="100%" stopColor="var(--brand)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 3" />
          <XAxis
            dataKey="at"
            stroke="var(--muted)"
            tick={{ fontSize: 12, fill: 'var(--muted)' }}
            axisLine={false}
            tickLine={false}
            dy={6}
          />
          <YAxis
            domain={[0, capacity]}
            ticks={[0, 10, 20, 30]}
            hide
          />
          <Tooltip
            cursor={{ stroke: 'var(--brand)', strokeOpacity: 0.3, strokeDasharray: '3 3' }}
            contentStyle={{
              background: 'var(--panel)',
              border: '1px solid var(--line)',
              borderRadius: '8px',
              color: 'var(--ink)',
              fontSize: '12px',
            }}
            formatter={(value) => [`${value} / ${capacity} seats`, 'Checked in']}
            labelFormatter={(label) => `${label} pm`}
          />
          <Area
            type="monotone"
            dataKey="count"
            stroke="var(--brand)"
            strokeWidth={2.5}
            fill="url(#seatrelayArrivalsFill)"
            isAnimationActive={false}
            dot={(props) => {
              if (props.index !== data.length - 1 || props.cx == null || props.cy == null) return <g key={props.index} />
              return (
                <circle
                  key={props.index}
                  cx={props.cx}
                  cy={props.cy}
                  r={4.5}
                  fill="var(--brand)"
                  stroke="var(--panel)"
                  strokeWidth={2}
                />
              )
            }}
            activeDot={{ r: 5, fill: 'var(--brand)', stroke: 'var(--panel)', strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
