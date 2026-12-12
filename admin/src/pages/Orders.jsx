import { useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { backendUrl, currency } from '../config'

const statusOptions = [
  'Order Placed',
  'Packing',
  'Shipped',
  'Out for delivery',
  'Delivered',
  'Cancelled',
]

// Same short number the customer sees on their order page.
const orderNumber = (id = '') => `#${id.slice(-8).toUpperCase()}`

const formatMoney = (amount) =>
  `${currency}${Number(amount || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const statusColour = (status) => {
  if (status === 'Delivered') return 'bg-green-50 text-green-700'
  if (status === 'Cancelled') return 'bg-red-50 text-red-700'
  if (status === 'Order Placed') return 'bg-blue-50 text-blue-700'
  return 'bg-amber-50 text-amber-700'
}

const Orders = ({ token }) => {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('All')
  const [query, setQuery] = useState('')
  const [updatingId, setUpdatingId] = useState(null)

  const fetchOrders = async () => {
    setLoading(true)
    try {
      const response = await axios.get(`${backendUrl}/api/order/list`, {
        headers: { token },
      })
      if (response.data.success) {
        setOrders(response.data.orders)
      } else {
        toast.error(response.data.message)
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    } finally {
      setLoading(false)
    }
  }

  const updateStatus = async (order, status) => {
    if (status === order.status) return
    if (
      status === 'Cancelled' &&
      !window.confirm(
        `Cancel order ${orderNumber(order._id)}?\n\nThe items go back into stock and this can't be undone.`,
      )
    ) {
      return
    }
    setUpdatingId(order._id)
    try {
      const response = await axios.post(
        `${backendUrl}/api/order/status`,
        { orderId: order._id, status },
        { headers: { token } },
      )
      if (response.data.success) {
        toast.success(response.data.message)
        fetchOrders()
      } else {
        toast.error(response.data.message)
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    } finally {
      setUpdatingId(null)
    }
  }

  useEffect(() => {
    fetchOrders()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const counts = orders.reduce((acc, o) => ({ ...acc, [o.status]: (acc[o.status] || 0) + 1 }), {})

  const q = query.trim().toLowerCase()
  const shown = orders.filter((order) => {
    if (filter !== 'All' && order.status !== filter) return false
    if (!q) return true
    const a = order.address || {}
    const haystack = [
      orderNumber(order._id),
      order._id,
      a.firstName,
      a.lastName,
      a.phone,
      a.email,
      a.city,
      ...(order.items || []).map((i) => i.name),
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-800">Orders ({orders.length})</h1>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, phone, order #"
          className="w-full rounded border border-gray-300 px-3 py-2 text-sm outline-none focus:border-gray-500 sm:w-72"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {['All', ...statusOptions].map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className={`rounded-full border px-3 py-1 text-xs transition ${
              filter === status
                ? 'border-gray-800 bg-gray-800 text-white'
                : 'border-gray-300 bg-white text-gray-600 hover:border-gray-500'
            }`}
          >
            {status} ({status === 'All' ? orders.length : counts[status] || 0})
          </button>
        ))}
      </div>

      {loading && <p className="text-gray-400">Loading...</p>}
      {!loading && shown.length === 0 && (
        <p className="text-gray-400">
          {orders.length === 0 ? 'No orders yet' : 'No orders match this filter'}
        </p>
      )}

      <div className="flex flex-col gap-4">
        {shown.map((order) => {
          const cancelled = order.status === 'Cancelled'
          return (
            <div
              key={order._id}
              className={`grid grid-cols-1 gap-4 rounded border bg-white p-4 md:grid-cols-[2fr_1.5fr_1fr_1fr] ${
                cancelled ? 'border-red-100 opacity-75' : 'border-gray-200'
              }`}
            >
              <div className="flex flex-col gap-1 text-sm text-gray-700">
                <p className="mb-1 flex items-center gap-2">
                  <span className="font-semibold text-gray-800">{orderNumber(order._id)}</span>
                  <span className={`rounded px-1.5 py-0.5 text-[11px] ${statusColour(order.status)}`}>
                    {order.status}
                  </span>
                </p>
                {order.items?.map((item, idx) => (
                  <p key={idx}>
                    {item.name} x {item.quantity}{' '}
                    <span className="text-gray-400">({item.size})</span>
                  </p>
                ))}
              </div>

              <div className="text-sm text-gray-600">
                <p className="font-medium text-gray-800">
                  {order.address?.firstName} {order.address?.lastName}
                </p>
                <p>{order.address?.street}</p>
                <p>
                  {order.address?.city}, {order.address?.state} {order.address?.zipcode}
                </p>
                <p>{order.address?.country}</p>
                {order.address?.phone && (
                  <a href={`tel:${order.address.phone}`} className="text-gray-800 underline">
                    {order.address.phone}
                  </a>
                )}
              </div>

              <div className="text-sm text-gray-600">
                <p>Items: {order.items?.reduce((n, i) => n + (i.quantity || 0), 0)}</p>
                <p>Method: {order.paymentMethod}</p>
                <p>Payment: {order.payment ? 'Done' : 'Pending'}</p>
                <p>Date: {order.date ? new Date(order.date).toLocaleDateString('en-GB') : '-'}</p>
                {order.discount?.amount > 0 && (
                  <p className="text-green-700">Discount {order.discount.code}: −{formatMoney(order.discount.amount)}</p>
                )}
                <p className="mt-1 font-semibold text-gray-800">{formatMoney(order.amount)}</p>
              </div>

              <div className="text-sm">
                {cancelled ? (
                  <p className="rounded bg-red-50 px-2 py-1.5 text-red-700">
                    Cancelled{order.cancelledBy ? ` by ${order.cancelledBy}` : ''}
                    {order.cancelledAt && (
                      <span className="block text-xs text-red-500">
                        {new Date(order.cancelledAt).toLocaleString('en-GB')}
                      </span>
                    )}
                  </p>
                ) : (
                  <select
                    value={order.status}
                    disabled={updatingId === order._id}
                    onChange={(e) => updateStatus(order, e.target.value)}
                    className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm outline-none focus:border-gray-500 disabled:opacity-50"
                  >
                    {statusOptions.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default Orders
