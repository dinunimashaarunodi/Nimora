import React, { useContext, useEffect, useState } from 'react'
import Title from '../components/Title'
import CartTotal from '../components/CartTotal'
import { ShopContext } from '../context/ShopContext'
import axios from 'axios'
import { toast } from 'react-toastify'
import usePageMeta from '../utils/usePageMeta'

// One id per checkout, kept for the browser tab until the order succeeds.
// If the connection drops after the server saved the order, pressing
// PLACE ORDER again sends the same id, and the server answers with the
// order it already has instead of making a second one.
const CHECKOUT_ID_KEY = 'checkoutRequestId'
const checkoutRequestId = () => {
  let id = sessionStorage.getItem(CHECKOUT_ID_KEY)
  if (!id) {
    // randomUUID is missing in some older phone browsers
    id = crypto.randomUUID?.() ||
      Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
    sessionStorage.setItem(CHECKOUT_ID_KEY, id)
  }
  return id
}

const PlaceOrder = () => {
  usePageMeta('Checkout')

  const [method, setMethod] = useState('cod');
  const { navigate, backendUrl, token, cartItems, setCartItems, products, handleExpiredLogin, districts } = useContext(ShopContext);
  const [placing, setPlacing] = useState(false);

  const [formData, setFormData] = useState({
    firstName: '', lastName: '', email: '', street: '',
    // state = district; zipcode = postal code (optional). We deliver in Sri Lanka only.
    city: '', state: '', zipcode: '', country: 'Sri Lanka', phone: ''
  })
  const [savedAddresses, setSavedAddresses] = useState([])
  const [codeInput, setCodeInput] = useState('')
  const [coupon, setCoupon] = useState(null) // { code, description, discount }
  const [checkingCode, setCheckingCode] = useState(false)

  // What is being bought: product, size, quantity. The server works out the
  // prices, discount and total itself.
  const buildOrderItems = () => {
    const lines = []
    for (const itemId in cartItems) {
      for (const size in cartItems[itemId]) {
        if (cartItems[itemId][size] > 0 && products.some((product) => product._id === itemId)) {
          lines.push({ productId: itemId, size, quantity: cartItems[itemId][size] })
        }
      }
    }
    return lines
  }

  const applyCode = async () => {
    const code = codeInput.trim()
    if (!code) return
    setCheckingCode(true)
    try {
      const response = await axios.post(backendUrl + '/api/order/check-coupon', { items: buildOrderItems(), couponCode: code }, { headers: { token } })
      setCoupon({ code: response.data.code, description: response.data.description, amount: response.data.discount })
      setCodeInput('')
      toast.success(`Code ${response.data.code} applied: ${response.data.description}`)
    } catch (error) {
      if (error.response?.status === 401) return handleExpiredLogin()
      toast.error(error.response?.data?.message || 'Could not check this code')
    } finally {
      setCheckingCode(false)
    }
  }
  const [saveAddress, setSaveAddress] = useState(true)

  const ADDRESS_FIELDS = Object.keys(formData)
  const fillAddress = (address) => {
    const filled = Object.fromEntries(ADDRESS_FIELDS.map((field) => [field, address[field] || '']))
    // Older saved addresses may have a province or other text: keep it only if it is a district
    filled.state = districts.find((d) => d.toLowerCase() === String(filled.state).trim().toLowerCase()) || ''
    filled.country = 'Sri Lanka'
    setFormData(filled)
  }
  const matchesSaved = savedAddresses.some((a) =>
    ADDRESS_FIELDS.every((f) => String(a[f] || '').trim().toLowerCase() === String(formData[f] || '').trim().toLowerCase()))

  // Fill in the most recently saved address
  useEffect(() => {
    if (!token) return
    axios.get(backendUrl + '/api/user/addresses', { headers: { token } })
      .then((response) => {
        const list = response.data.addresses || []
        setSavedAddresses(list)
        if (list.length > 0) fillAddress(list[list.length - 1])
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  useEffect(() => {
    if (!token) {
      toast.error('Please login to place an order')
      navigate('/login')
    }
  }, [token])

  const onChangeHandler = (event) => {
    const { name, value } = event.target
    setFormData(data => ({ ...data, [name]: value }))
  }

  const onSubmitHandler = async (event) => {
    event.preventDefault();
    if (placing) return; // a second click while the first is still sending

    setPlacing(true)
    try {
      // Send only what was chosen. The server looks up prices and
      // calculates the total itself.
      const orderItems = buildOrderItems()

      if (orderItems.length === 0) {
        toast.error('Your cart is empty')
        return
      }

      const orderData = {
        address: formData,
        items: orderItems,
        saveAddress: saveAddress && !matchesSaved,
        couponCode: coupon?.code || '',
        requestId: checkoutRequestId()
      }

      const response = await axios.post(backendUrl + '/api/order/place', orderData, { headers: { token } })

      if (response.data.success) {
        sessionStorage.removeItem(CHECKOUT_ID_KEY)
        setCartItems({})
        toast.success(response.data.alreadyPlaced ? 'Your order was already placed. Here it is.' : 'Order placed successfully')
        navigate(`/orders/${response.data.orderId}`)
      } else {
        toast.error(response.data.message)
      }

    } catch (error) {
      console.log(error)
      if (error.response?.status === 401) {
        handleExpiredLogin()
        navigate('/login')
        return
      }
      if (!error.response) {
        // No answer at all: the order may or may not have been saved.
        // Retrying is safe (same checkout id), so say so.
        toast.error("We couldn't reach the shop. Check your connection and press PLACE ORDER again: you won't get a second order.")
        return
      }
      toast.error(error.response?.data?.message || 'Something went wrong')
    } finally {
      setPlacing(false)
    }
  }

  return (
    <form onSubmit={onSubmitHandler} className='flex flex-col sm:flex-row justify-between gap-4 pt-5 sm:pt-14 min-h-[80vh] border-top'>
      {/*-------------------left side---------------*/}
      <div className='flex flex-col gap-4 w-full sm:max-w-[480px]'>
        <div className='text-xl sm:text-2xl my-3'>
          <Title text1={'DELIVERY'} text2={' INFORMATION'} />
        </div>
        {savedAddresses.length > 0 && (
          <div className='flex flex-col gap-2'>
            <p className='text-sm text-gray-600'>Deliver to a saved address:</p>
            <div className='flex flex-wrap gap-2'>
              {[...savedAddresses].reverse().map((a) => {
                const selected = ADDRESS_FIELDS.every((f) => String(a[f] || '') === String(formData[f] || ''))
                return (
                  <button type='button' key={a._id} onClick={() => fillAddress(a)}
                    className={`text-left text-xs border px-3 py-2 max-w-[220px] ${selected ? 'border-black bg-gray-50' : 'border-gray-300 hover:border-gray-600'}`}>
                    <span className='block font-medium text-gray-800'>{a.firstName} {a.lastName}</span>
                    <span className='block text-gray-500 truncate'>{a.street}, {a.city}</span>
                  </button>
                )
              })}
              <button type='button' onClick={() => fillAddress({})} className='text-xs border border-dashed border-gray-300 px-3 py-2 text-gray-500 hover:border-gray-600'>
                + New address
              </button>
            </div>
          </div>
        )}
        <div className='flex gap-3'>
          <input required onChange={onChangeHandler} name='firstName' value={formData.firstName} className='border border-gray-300 rounded py-1.5 px-3.5 w-full' type='text' placeholder='First name' />
          <input required onChange={onChangeHandler} name='lastName' value={formData.lastName} className='border border-gray-300 rounded py-1.5 px-3.5 w-full' type='text' placeholder='Last name' />
        </div>
        <input required onChange={onChangeHandler} name='email' value={formData.email} className='border border-gray-300 rounded py-1.5 px-3.5 w-full' type='email' placeholder='Email Address' />
        <input required onChange={onChangeHandler} name='street' value={formData.street} className='border border-gray-300 rounded py-1.5 px-3.5 w-full' type='text' placeholder='Street' />
        <div className='flex gap-3'>
          <input required onChange={onChangeHandler} name='city' value={formData.city} className='border border-gray-300 rounded py-1.5 px-3.5 w-full' type='text' placeholder='City / town' />
          <select required onChange={onChangeHandler} name='state' value={formData.state} aria-label='District'
            className={`border border-gray-300 rounded py-1.5 px-3 w-full bg-white ${formData.state ? '' : 'text-gray-400'}`}>
            <option value='' disabled>{districts.length ? 'District' : 'Loading districts…'}</option>
            {districts.map((d) => <option key={d} value={d} className='text-gray-900'>{d}</option>)}
          </select>
        </div>
        <div className='flex gap-3 items-center'>
          <input onChange={onChangeHandler} name='zipcode' value={formData.zipcode} className='border border-gray-300 rounded py-1.5 px-3.5 w-full' type='text' inputMode='numeric' pattern='\d{5}' maxLength={5} title='5 digits, e.g. 81000' placeholder='Postal code (optional)' />
          <p className='w-full text-sm text-gray-500'>Sri Lanka (island-wide delivery)</p>
        </div>
        <input required onChange={onChangeHandler} name='phone' value={formData.phone} className='border border-gray-300 rounded py-1.5 px-3.5 w-full' type='text' placeholder='Phone' />
        {!matchesSaved && (
          <label className='flex items-center gap-2 text-sm text-gray-600 cursor-pointer'>
            <input type='checkbox' checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} />
            Save this address for next time
          </label>
        )}

      </div>
      {/*Right Side */}
      <div className='mt-8'>
        <div className='mt-8 min-w-80'>
          <CartTotal discount={coupon} />

          {/* Discount code */}
          <div className='mt-6'>
            {coupon ? (
              <div className='flex items-center justify-between gap-3 border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800'>
                <span><b>{coupon.code}</b>: {coupon.description}</span>
                <button type='button' onClick={() => setCoupon(null)} className='underline text-green-900'>Remove</button>
              </div>
            ) : (
              <div className='flex gap-2'>
                <input value={codeInput} onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyCode() } }}
                  className='flex-1 border border-gray-300 px-3 py-2 text-sm uppercase outline-none focus:border-gray-800'
                  placeholder='Discount code' maxLength={20} autoComplete='off' />
                <button type='button' onClick={applyCode} disabled={checkingCode || !codeInput.trim()}
                  className='border border-gray-800 px-4 text-sm disabled:opacity-50'>
                  {checkingCode ? '…' : 'APPLY'}
                </button>
              </div>
            )}
          </div>


          <div className='mt-12'>
            <Title text1={'PAYMENT'} text2={' METHOD'} />
            {/*------------payment method selection--------------- */}
            <div className='flex gap-3 flex-col lg:flex-row'>
              <div onClick={() => setMethod('cod')} className='flex items-center gap-3 border p-2 px-3 cursor-pointer'>
                <p className={`min-w-3 h-3.5 border rounded-full ${method === 'cod' ? 'bg-green-400' : ''}`}></p>
                <p className='text-gray-500 text-sm font-medium mx-4'>CASH ON DELIVERY</p>
              </div>

            </div>
            <div className='w-full text-end mt-8'>
              <button type='submit' disabled={placing} className='w-full sm:w-auto bg-black text-white px-16 py-3 text-sm disabled:bg-gray-500 disabled:cursor-wait'>
                {placing ? 'PLACING ORDER…' : 'PLACE ORDER'}
              </button>
            </div>

          </div>

        </div>

      </div>
    </form>
  )
}

export default PlaceOrder
