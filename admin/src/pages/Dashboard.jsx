import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { backendUrl, currency } from '../config'
import { productImage } from '../utils/image'

// ---- number formats ----
const money = (n) =>
  `${currency}${Number(n || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const moneyWhole = (n) => `${currency}${Math.round(Number(n || 0)).toLocaleString('en-LK')}`
// 950 / 12.9K / 4.2M
const compact = (n) => {
  const v = Number(n || 0)
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (v >= 10_000) return `${(v / 1_000).toFixed(1).replace(/\.0$/, '')}K`
  return Math.round(v).toLocaleString('en-LK')
}
const dayLabel = (iso, opts = { day: 'numeric', month: 'short' }) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', opts)

// A clean axis maximum: 1, 2, 2.5 or 5 × a power of ten, at or above `max`
const niceMax = (max) => {
  if (max <= 0) return 1000
  const power = 10 ** Math.floor(Math.log10(max))
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * power >= max) return step * power
  }
  return 10 * power
}

// ---- pieces ----
const Tile = ({ label, value, note }) => (
  <div className="rounded border border-gray-200 bg-white p-4">
    <p className="text-xs text-gray-500">{label}</p>
    <p className="mt-1 text-xl font-semibold text-gray-900">{value}</p>
    {note && <p className="mt-1 text-xs text-gray-500">{note}</p>}
  </div>
)

// Daily sales, last 30 days: one series, so no legend; the title says what it is.
const SalesChart = ({ daily }) => {
  const [active, setActive] = useState(null)
  const [asTable, setAsTable] = useState(false)
  const top = niceMax(Math.max(...daily.map((d) => d.sales)))
  const ticks = [top, top / 2, 0]
  const hasSales = daily.some((d) => d.sales > 0)

  return (
    <div className="rounded border border-gray-200 bg-white p-4">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="font-medium text-gray-800">Daily sales</p>
          <p className="text-xs text-gray-500">Last 30 days, excluding cancelled orders</p>
        </div>
        <button onClick={() => setAsTable((v) => !v)} className="rounded border border-gray-300 px-2.5 py-1 text-xs text-gray-600 hover:bg-gray-50">
          {asTable ? 'Show chart' : 'Show table'}
        </button>
      </div>

      {asTable ? (
        <div className="max-h-80 overflow-y-auto">
          <table className="w-full text-sm" style={{ fontVariantNumeric: 'tabular-nums' }}>
            <thead className="sticky top-0 bg-white text-left text-gray-500">
              <tr><th className="py-1.5 font-medium">Day</th><th className="py-1.5 text-right font-medium">Orders</th><th className="py-1.5 text-right font-medium">Sales</th></tr>
            </thead>
            <tbody>
              {[...daily].reverse().map((d) => (
                <tr key={d.date} className="border-t border-gray-100">
                  <td className="py-1.5 text-gray-700">{dayLabel(d.date, { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                  <td className="py-1.5 text-right text-gray-700">{d.orders}</td>
                  <td className="py-1.5 text-right text-gray-700">{money(d.sales)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative flex gap-2">
          {/* y-axis ticks */}
          <div className="flex h-48 w-12 shrink-0 flex-col justify-between text-right text-[11px] text-gray-400" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {ticks.map((t) => <span key={t} className="-translate-y-1/2 first:translate-y-0 last:translate-y-0">{compact(t)}</span>)}
          </div>
          <div className="relative min-w-0 flex-1">
            {/* gridlines: hairline, solid, recessive */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-48">
              {ticks.map((t, i) => (
                <div key={t} className="absolute inset-x-0 border-t border-gray-100" style={{ top: `${(i / (ticks.length - 1)) * 100}%` }} />
              ))}
            </div>
            <div className="relative flex h-48 items-end" onMouseLeave={() => setActive(null)}>
              {daily.map((d, i) => (
                <div
                  key={d.date}
                  tabIndex={0}
                  role="img"
                  aria-label={`${dayLabel(d.date)}: ${money(d.sales)}, ${d.orders} orders`}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="flex h-full flex-1 cursor-default items-end justify-center outline-none focus-visible:bg-gray-50"
                >
                  <div
                    className="rounded-t-[4px] transition-opacity"
                    style={{
                      width: 'min(24px, 70%)',
                      height: d.sales > 0 ? `max(2px, ${(d.sales / top) * 100}%)` : 0,
                      background: '#257de0',
                      opacity: active === null || active === i ? 1 : 0.45,
                    }}
                  />
                </div>
              ))}
            </div>
            {active !== null && (
              <div
                className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded border border-gray-200 bg-white px-2.5 py-1.5 text-xs shadow-md"
                style={{ left: `${((active + 0.5) / daily.length) * 100}%` }}
              >
                <p className="font-medium text-gray-800">{dayLabel(daily[active].date, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
                <p className="text-gray-600">{money(daily[active].sales)} · {daily[active].orders} {daily[active].orders === 1 ? 'order' : 'orders'}</p>
              </div>
            )}
            {/* x-axis: first, middle, last day only */}
            <div className="mt-1.5 flex justify-between text-[11px] text-gray-400">
              <span>{dayLabel(daily[0].date)}</span>
              <span>{dayLabel(daily[Math.floor(daily.length / 2)].date)}</span>
              <span>Today</span>
            </div>
            {!hasSales && (
              <p className="absolute inset-x-0 top-16 text-center text-sm text-gray-400">No sales in the last 30 days yet</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

const STATUS_ORDER = ['Order Placed', 'Packing', 'Shipped', 'Out for delivery', 'Delivered', 'Cancelled']

const Dashboard = ({ token }) => {
  const [stats, setStats] = useState(null)
  const [failed, setFailed] = useState(false)

  const load = async () => {
    setFailed(false)
    try {
      const response = await axios.get(`${backendUrl}/api/order/stats`, { headers: { token } })
      if (response.data.success) setStats(response.data)
      else toast.error(response.data.message)
    } catch (error) {
      setFailed(true)
      toast.error(error?.response?.data?.message || error.message)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (failed) {
    return <p className="text-gray-500">Couldn't load the dashboard. <button onClick={load} className="underline">Try again</button></p>
  }
  if (!stats) return <p className="text-gray-400">Loading...</p>

  const { periods, allTime, statusCounts } = stats
  const waiting = statusCounts['Order Placed'] || 0

  return (
    <div className="flex max-w-5xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="text-xl font-semibold text-gray-800">Dashboard</h1>
        <button onClick={load} className="text-xs text-gray-500 underline">Refresh</button>
      </div>

      {/* Needs attention */}
      {(waiting > 0 || stats.unreadMessages > 0 || stats.lowStock.length > 0 || stats.untrackedProducts > 0 || stats.failedEmails > 0 || stats.waitingEmails > 0) && (
        <div className="flex flex-col gap-2 rounded border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-medium">Needs attention</p>
          {waiting > 0 && <Link to="/orders" className="underline">{waiting} new {waiting === 1 ? 'order' : 'orders'} waiting to be packed</Link>}
          {stats.unreadMessages > 0 && <Link to="/messages" className="underline">{stats.unreadMessages} unread {stats.unreadMessages === 1 ? 'message' : 'messages'}</Link>}
          {stats.lowStock.length > 0 && <span>{stats.lowStock.length} {stats.lowStock.length === 1 ? 'product is' : 'products are'} low on stock (see below)</span>}
          {stats.failedEmails > 0 && <span>{stats.failedEmails} {stats.failedEmails === 1 ? 'email' : 'emails'} could not be sent in the last 7 days. Check the Brevo settings in Render (BREVO_API_KEY, MAIL_FROM) and your Brevo account.</span>}
          {stats.waitingEmails > 0 && <span>{stats.waitingEmails} {stats.waitingEmails === 1 ? 'email is' : 'emails are'} waiting to be sent again (Brevo didn't accept {stats.waitingEmails === 1 ? 'it' : 'them'} the first time)</span>}
          {stats.untrackedProducts > 0 && <Link to="/list" className="underline">{stats.untrackedProducts} {stats.untrackedProducts === 1 ? 'product has' : 'products have'} no stock entered</Link>}
        </div>
      )}

      {/* Hero figure + tiles */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_2fr]">
        <div className="rounded border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Sales, last 30 days</p>
          <p className="mt-1 text-5xl font-semibold text-gray-900">{moneyWhole(periods.month.sales)}</p>
          <p className="mt-2 text-sm text-gray-500">
            {periods.month.orders} {periods.month.orders === 1 ? 'order' : 'orders'} · {stats.cancelledThisMonth} cancelled
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Tile label="Today" value={moneyWhole(periods.today.sales)} note={`${periods.today.orders} ${periods.today.orders === 1 ? 'order' : 'orders'}`} />
          <Tile label="Last 7 days" value={moneyWhole(periods.week.sales)} note={`${periods.week.orders} ${periods.week.orders === 1 ? 'order' : 'orders'}`} />
          <Tile label="Average order (30 days)" value={moneyWhole(periods.month.averageOrder)} note="including delivery" />
          <Tile label="Items sold (30 days)" value={periods.month.itemsSold.toLocaleString('en-LK')} />
          <Tile label="Cash collected (all time)" value={moneyWhole(allTime.cashCollected)} note="delivered orders" />
          <Tile label="Customers" value={stats.customers.toLocaleString('en-LK')} note={`${stats.newCustomers} new in 30 days`} />
        </div>
      </div>

      <SalesChart daily={stats.daily} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Top products */}
        <div className="rounded border border-gray-200 bg-white p-4">
          <p className="font-medium text-gray-800">Best sellers</p>
          <p className="mb-3 text-xs text-gray-500">Last 30 days, by pieces sold</p>
          {stats.topProducts.length === 0 ? (
            <p className="text-sm text-gray-400">No sales yet</p>
          ) : (
            <table className="w-full text-sm" style={{ fontVariantNumeric: 'tabular-nums' }}>
              <thead className="text-left text-gray-500">
                <tr><th className="pb-1.5 font-medium">Product</th><th className="pb-1.5 text-right font-medium">Pieces</th><th className="pb-1.5 text-right font-medium">Sales</th></tr>
              </thead>
              <tbody>
                {stats.topProducts.map((p) => (
                  <tr key={p.productId} className="border-t border-gray-100">
                    <td className="py-1.5 pr-2 text-gray-700">{p.name}</td>
                    <td className="py-1.5 text-right text-gray-700">{p.quantity}</td>
                    <td className="py-1.5 text-right text-gray-700">{moneyWhole(p.sales)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Low stock */}
        <div className="rounded border border-gray-200 bg-white p-4">
          <p className="font-medium text-gray-800">Low stock</p>
          <p className="mb-3 text-xs text-gray-500">Sizes with {stats.lowStockLimit} or fewer left</p>
          {stats.lowStock.length === 0 ? (
            <p className="text-sm text-gray-400">Nothing is running low</p>
          ) : (
            <div className="flex max-h-72 flex-col gap-2 overflow-y-auto">
              {stats.lowStock.map((p) => (
                <Link key={p.productId} to={`/edit/${p.productId}`} className="flex items-center gap-3 rounded p-1 hover:bg-gray-50">
                  {p.image && <img src={productImage(p.image, 100)} loading="lazy" alt="" className="h-9 w-9 rounded object-cover" />}
                  <span className="flex-1 text-sm text-gray-700">{p.name}</span>
                  <span className="text-xs">
                    {p.sizes.map((s) => (
                      <span key={s.size} className={`ml-2 whitespace-nowrap ${s.count === 0 ? 'text-red-600' : 'text-orange-600'}`}>
                        {s.size} {s.count === 0 ? 'sold out' : s.count}
                      </span>
                    ))}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Orders by status, all time */}
      <div className="rounded border border-gray-200 bg-white p-4">
        <p className="mb-3 font-medium text-gray-800">Orders by status <span className="text-xs font-normal text-gray-500">(all time: {allTime.orders} not cancelled, {money(allTime.sales)})</span></p>
        <div className="flex flex-wrap gap-2 text-sm">
          {STATUS_ORDER.map((status) => (
            <span key={status} className="rounded border border-gray-200 px-3 py-1.5 text-gray-700">
              {status} <b className="ml-1">{statusCounts[status] || 0}</b>
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

export default Dashboard
