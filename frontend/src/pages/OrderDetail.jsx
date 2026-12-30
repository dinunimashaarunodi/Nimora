import React, { useContext, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../context/ShopContext'
import Title from '../components/Title'
import { business } from '../business'
import { formatMoney, formatDate, orderNumber, statusStyle } from '../utils/format'
import usePageMeta from '../utils/usePageMeta'
import { productImage } from '../utils/image'

const STEPS = ['Order Placed', 'Packing', 'Shipped', 'Out for delivery', 'Delivered']

const OrderDetail = () => {
  usePageMeta('Order details')
  const { orderId } = useParams()
  const { currency, backendUrl, token, navigate, handleExpiredLogin } = useContext(ShopContext)
  const [order, setOrder] = useState(null)
  const [status, setStatus] = useState('loading') // loading | ready | notfound | failed
  const [cancelling, setCancelling] = useState(false)

  const loadOrder = async () => {
    setStatus('loading')
    try {
      const response = await axios.get(`${backendUrl}/api/order/detail/${encodeURIComponent(orderId)}`, { headers: { token } })
      setOrder(response.data.order)
      setStatus('ready')
    } catch (error) {
      console.log(error)
      if (error.response?.status === 401) return handleExpiredLogin()
      setStatus(error.response?.status === 404 || error.response?.status === 400 ? 'notfound' : 'failed')
    }
  }

  useEffect(() => {
    if (!token) {
      navigate('/login')
      return
    }
    loadOrder()
  }, [token, orderId])

  const cancelOrder = async () => {
    if (!window.confirm('Cancel this order? This can\'t be undone.')) return
    setCancelling(true)
    try {
      const response = await axios.post(backendUrl + '/api/order/cancel', { orderId }, { headers: { token } })
      toast.success(response.data.message)
    } catch (error) {
      console.log(error)
      if (error.response?.status === 401) return handleExpiredLogin()
      toast.error(error.response?.data?.message || 'Could not cancel the order')
    } finally {
      setCancelling(false)
      loadOrder()
    }
  }

  if (status !== 'ready') {
    return (
      <div className='border-t pt-16 pb-24 text-gray-500'>
        {status === 'loading' && <p>Loading order…</p>}
        {status === 'notfound' && <p>We couldn't find this order.</p>}
        {status === 'failed' && <p>We couldn't load this order. <button type='button' onClick={loadOrder} className='underline'>Try again</button></p>}
        <Link to='/orders' className='inline-block mt-4 underline'>← Back to my orders</Link>
      </div>
    )
  }

  const subtotal = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const discountAmount = order.discount?.amount || 0
  const deliveryFee = order.deliveryFee ?? Math.max(order.amount - subtotal + discountAmount, 0)
  const isCancelled = order.status === 'Cancelled'
  const currentStep = STEPS.indexOf(order.status)
  // When each step happened (orders from before this was recorded have none)
  const stepDate = (step) => {
    const event = [...(order.statusHistory || [])].reverse().find((e) => e.status === step)
    if (event) return formatDate(event.at)
    return step === 'Order Placed' ? formatDate(order.date) : ''
  }
  const { address } = order

  return (
    <div className='border-t pt-10 sm:pt-16'>
      <Link to='/orders' className='text-sm text-gray-500 underline'>← Back to my orders</Link>

      <div className='flex flex-wrap items-center justify-between gap-3 mt-4'>
        <div className='text-2xl'><Title text1={'ORDER'} text2={` ${orderNumber(order)}`} /></div>
        <span className={`text-sm font-medium px-3 py-1 rounded ${statusStyle(order.status)}`}>{order.status}</span>
      </div>
      <p className='text-sm text-gray-500'>Placed on {formatDate(order.date)}</p>

      {/* Progress */}
      {isCancelled ? (
        <p className='mt-6 p-4 bg-gray-50 text-gray-600 text-sm'>
          This order was cancelled{order.cancelledAt ? ` on ${formatDate(order.cancelledAt)}` : ''}.
        </p>
      ) : (
        <ol className='mt-8 grid grid-cols-5 gap-1 text-[10px] sm:text-xs text-center'>
          {STEPS.map((step, index) => (
            <li key={step} className='flex flex-col items-center gap-2'>
              <span className={`h-1.5 w-full rounded ${index <= currentStep ? 'bg-black' : 'bg-gray-200'}`} />
              <span className={index <= currentStep ? 'text-gray-900 font-medium' : 'text-gray-400'}>{step}</span>
              {index <= currentStep && stepDate(step) && <span className='text-gray-400'>{stepDate(step)}</span>}
            </li>
          ))}
        </ol>
      )}

      {/* Courier details, once the parcel has been handed over */}
      {!isCancelled && (order.trackingNumber || order.courier) && (
        <div className='mt-6 p-4 bg-gray-50 text-sm text-gray-700'>
          <p className='font-medium text-gray-900'>Delivery tracking</p>
          {order.courier && <p className='mt-1'>Courier: {order.courier}</p>}
          {order.trackingNumber && <p className='mt-1'>Tracking number: <span className='font-mono select-all'>{order.trackingNumber}</span></p>}
          <p className='mt-1 text-xs text-gray-500'>Use this number on the courier's website or hotline to see where your parcel is.</p>
        </div>
      )}

      <div className='grid md:grid-cols-[2fr_1fr] gap-8 mt-10'>
        {/* Items */}
        <div>
          {order.items.map((item) => (
            <div key={`${item.productId || item._id}-${item.size}`} className='flex gap-4 py-4 border-t text-gray-700'>
              <img src={productImage(item.image?.[0], 200)} loading='lazy' decoding='async' alt={item.name} className='w-16 sm:w-20 object-cover' />
              <div className='flex-1 text-sm sm:text-base'>
                <p className='font-medium'>{item.name}</p>
                <p className='text-gray-500 mt-1'>Size {item.size} · Qty {item.quantity}</p>
                <p className='mt-1'>{currency}{formatMoney(item.price * item.quantity)}</p>
                {order.status === 'Delivered' && item.productId && (
                  <Link to={`/product/${item.productId}#reviews`} className='inline-block mt-2 text-sm underline'>★ Write a review</Link>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Summary */}
        <div className='flex flex-col gap-6 text-sm'>
          <div className='border p-4 flex flex-col gap-2'>
            <div className='flex justify-between'><span>Subtotal</span><span>{currency}{formatMoney(subtotal)}</span></div>
            {discountAmount > 0 && (
              <div className='flex justify-between text-green-700'><span>Discount ({order.discount.code})</span><span>−{currency}{formatMoney(discountAmount)}</span></div>
            )}
            <div className='flex justify-between'><span>Delivery</span><span>{currency}{formatMoney(deliveryFee)}</span></div>
            <hr />
            <div className='flex justify-between font-semibold'><span>Total</span><span>{currency}{formatMoney(order.amount)}</span></div>
            <p className='text-gray-500 mt-1'>Payment: {order.paymentMethod === 'COD' ? 'Cash on delivery' : order.paymentMethod}{order.payment ? ' (paid)' : ''}</p>
          </div>

          <div className='border p-4 text-gray-600'>
            <p className='font-medium text-gray-900 mb-2'>Delivery address</p>
            <p>{address?.firstName} {address?.lastName}</p>
            <p>{address?.street}</p>
            <p>{address?.city}, {address?.state} {address?.zipcode}</p>
            <p>{address?.country}</p>
            <p className='mt-1'>{address?.phone}</p>
          </div>

          {order.status === 'Order Placed' && (
            <button type='button' onClick={cancelOrder} disabled={cancelling}
              className='border border-red-600 text-red-600 px-4 py-2 hover:bg-red-50 disabled:opacity-50'>
              {cancelling ? 'Cancelling…' : 'Cancel order'}
            </button>
          )}
          {!isCancelled && order.status !== 'Order Placed' && order.status !== 'Delivered' && (
            <p className='text-gray-500'>
              Need to change this order? Call <a href={business.phoneLink} className='underline'>{business.phone}</a>.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

export default OrderDetail
