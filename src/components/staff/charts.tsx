'use client'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const C = { brand: '#0b6e69', brandSoft: '#a6dad1', sun: '#f2b632', ink: '#67838a', grid: '#e5eded', violet: '#7c6fd6' }
const statusColor: Record<string, string> = { booked: '#0b6e69', completed: '#36a293', cancelled: '#b6c7ca', no_show: '#f2b632' }

function TipBox({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl bg-ink-950 px-3 py-2 text-xs text-white shadow-lift">
      {label && <p className="mb-1 font-semibold">{label}</p>}
      {payload.map(p => (
        <p key={p.name} className="flex items-center gap-2">
          <span className="size-2 rounded-full" style={{ background: p.color }} /> {p.name}: <b>{p.value}</b>
        </p>
      ))}
    </div>
  )
}

export function TrendChart({ data }: { data: { label: string; ai: number; portal: number; staff: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <defs>
          {[
            ['portal', C.brand],
            ['ai', C.violet],
            ['staff', C.sun],
          ].map(([k, c]) => (
            <linearGradient key={k} id={`g-${k}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={c} stopOpacity={0.35} />
              <stop offset="1" stopColor={c} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.ink }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: C.ink }} tickLine={false} axisLine={false} />
        <Tooltip content={<TipBox />} cursor={{ stroke: C.grid }} />
        <Area type="monotone" name="Patient portal" dataKey="portal" stackId="1" stroke={C.brand} strokeWidth={2} fill="url(#g-portal)" />
        <Area type="monotone" name="AI receptionist" dataKey="ai" stackId="1" stroke={C.violet} strokeWidth={2} fill="url(#g-ai)" />
        <Area type="monotone" name="Staff" dataKey="staff" stackId="1" stroke={C.sun} strokeWidth={2} fill="url(#g-staff)" />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function StatusDonut({ data }: { data: { name: string; key: string; value: number }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0)
  return (
    <div className="flex items-center gap-6">
      <div className="relative size-40 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={52} outerRadius={76} paddingAngle={2} stroke="none">
              {data.map(d => (
                <Cell key={d.key} fill={statusColor[d.key]} />
              ))}
            </Pie>
            <Tooltip content={<TipBox />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-2xl font-bold text-ink-950">{total}</span>
          <span className="text-[11px] text-ink-500">total</span>
        </div>
      </div>
      <ul className="flex-1 space-y-2.5 text-sm">
        {data.map(d => (
          <li key={d.key} className="flex items-center gap-2">
            <span className="size-2.5 rounded-full" style={{ background: statusColor[d.key] }} />
            <span className="text-ink-600">{d.name}</span>
            <span className="ml-auto font-semibold text-ink-950 tabular-nums">{d.value}</span>
            <span className="w-10 text-right text-xs text-ink-400 tabular-nums">{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function HBarChart({ data, color = C.brand }: { data: { name: string; value: number }[]; color?: string }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(160, data.length * 34)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12, fill: '#33555c' }} tickLine={false} axisLine={false} />
        <Tooltip content={<TipBox />} cursor={{ fill: '#f2f7f6' }} />
        <Bar dataKey="value" name="Appointments" fill={color} radius={[0, 6, 6, 0]} barSize={16} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function ColumnChart({ data }: { data: { label: string; value: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 8, right: 0, left: -24, bottom: 0 }}>
        <CartesianGrid stroke={C.grid} vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: C.ink }} tickLine={false} axisLine={false} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: C.ink }} tickLine={false} axisLine={false} />
        <Tooltip content={<TipBox />} cursor={{ fill: '#f2f7f6' }} />
        <Bar dataKey="value" name="Booked" radius={[6, 6, 0, 0]} barSize={28}>
          {data.map((_, i) => (
            <Cell key={i} fill={i === 0 ? C.sun : C.brand} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
