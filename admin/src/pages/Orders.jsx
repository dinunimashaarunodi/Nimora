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

const Orders = ({ token }) => {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)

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

  const updateStatus = async (orderId, status) => {
    try {
      const response = await axios.post(
        `${backendUrl}/api/order/status`,
        { orderId, status },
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
    }
  }

  useEffect(() => {
    fetchOrders()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-gray-800">Orders</h1>

      {loading && <p className="text-gray-400">Loading...</p>}
      {!loading && orders.length === 0 && (
        <p className="text-gray-400">No orders found</p>
      )}

      <div className="flex flex-col gap-4">
        {orders.map((order) => (
          <div
            key={order._id}
            className="grid grid-cols-1 gap-4 rounded border border-gray-200 bg-white p-4 md:grid-cols-[2fr_1.5fr_1fr_1fr]"
          >
            <div className="flex flex-col gap-1 text-sm text-gray-700">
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
                {order.address?.city}, {order.address?.state}{' '}
                {order.address?.zipcode}
              </p>
              <p>{order.address?.country}</p>
              <p>{order.address?.phone}</p>
            </div>

            <div className="text-sm text-gray-600">
              <p>Items: {order.items?.length}</p>
              <p>Method: {order.paymentMethod}</p>
              <p>Payment: {order.payment ? 'Done' : 'Pending'}</p>
              <p>Date: {order.date ? new Date(order.date).toLocaleDateString() : '-'}</p>
              <p className="mt-1 font-semibold text-gray-800">
                {currency}
                {order.amount}
              </p>
            </div>

            <div>
              <select
                value={order.status}
                onChange={(e) => updateStatus(order._id, e.target.value)}
                className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm outline-none focus:border-gray-500"
              >
                {statusOptions.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default Orders
