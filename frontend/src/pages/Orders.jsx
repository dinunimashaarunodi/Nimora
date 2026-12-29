import React, { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShopContext } from '../context/ShopContext'
import Title from '../components/Title';
import axios from 'axios'
import { formatMoney, formatDate, orderNumber, statusStyle } from '../utils/format'
import VerifyEmailBanner from '../components/VerifyEmailBanner'
import usePageMeta from '../utils/usePageMeta'
import { productImage } from '../utils/image'

const Orders = () => {
  usePageMeta('My orders')
  const { currency, backendUrl, token, navigate, handleExpiredLogin } = useContext(ShopContext);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const loadOrders = async () => {
    if (!token) return;
    setLoading(true)
    setFailed(false)
    try {
      const response = await axios.post(backendUrl + '/api/order/userorders', {}, { headers: { token } })
      if (response.data.success) setOrders(response.data.orders)
    } catch (error) {
      console.log(error)
      if (error.response?.status === 401) return handleExpiredLogin()
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!token) {
      navigate('/login')
      return
    }
    loadOrders()
  }, [token])

  return (
    <div className='border-t pt-16'>
      <div className='text-2xl'>
        <Title text1={'MY'} text2={' ORDERS'} />
      </div>
      <VerifyEmailBanner />

      {loading && <p className='py-8 text-gray-500'>Loading your orders…</p>}
      {!loading && failed && (
        <p className='py-8 text-gray-500'>
          We couldn't load your orders. <button type='button' onClick={loadOrders} className='underline'>Try again</button>
        </p>
      )}
      {!loading && !failed && orders.length === 0 && (
        <div className='py-8 text-gray-500'>
          <p>You have no orders yet.</p>
          <Link to='/collection' className='inline-block mt-4 underline'>Start shopping</Link>
        </div>
      )}

      <div className='flex flex-col gap-4 mt-6'>
        {!loading && orders.map((order) => {
          const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0)
          return (
            <Link key={order._id} to={`/orders/${order._id}`}
              className='block border p-4 sm:p-5 text-gray-700 hover:border-gray-400 transition-colors'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div className='text-sm'>
                  <span className='font-medium text-gray-900'>Order {orderNumber(order._id)}</span>
                  <span className='text-gray-400'> · {formatDate(order.date)}</span>
                </div>
                <span className={`text-xs font-medium px-2 py-1 rounded ${statusStyle(order.status)}`}>{order.status}</span>
              </div>
              <div className='flex items-center gap-2 mt-4 overflow-hidden'>
                {order.items.slice(0, 4).map((item) => (
                  <img key={`${item.productId || item._id}-${item.size}`} src={productImage(item.image?.[0], 200)} loading='lazy' decoding='async' alt={item.name} className='w-12 h-12 sm:w-14 sm:h-14 object-cover bg-gray-50' />
                ))}
                {order.items.length > 4 && <span className='text-sm text-gray-500'>+{order.items.length - 4} more</span>}
              </div>
              <div className='flex flex-wrap items-center justify-between gap-2 mt-4 text-sm'>
                <span>{itemCount} {itemCount === 1 ? 'item' : 'items'} · <b>{currency}{formatMoney(order.amount)}</b></span>
                <span className='underline'>View details</span>
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}

export default Orders
