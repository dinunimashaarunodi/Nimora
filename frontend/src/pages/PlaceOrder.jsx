import React, { useContext, useEffect, useState } from 'react'
import Title from '../components/Title'
import CartTotal from '../components/CartTotal'
import { ShopContext } from '../context/ShopContext'
import axios from 'axios'
import { toast } from 'react-toastify'

const PlaceOrder = () => {

  const [method, setMethod] = useState('cod');
  const { navigate, backendUrl, token, cartItems, setCartItems, products, handleExpiredLogin } = useContext(ShopContext);
  const [placing, setPlacing] = useState(false);

  const [formData, setFormData] = useState({
    firstName: '', lastName: '', email: '', street: '',
    city: '', state: '', zipcode: '', country: '', phone: ''
  })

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
      let orderItems = []

      for (const itemId in cartItems) {
        for (const size in cartItems[itemId]) {
          if (cartItems[itemId][size] > 0 && products.some((product) => product._id === itemId)) {
            orderItems.push({ productId: itemId, size, quantity: cartItems[itemId][size] })
          }
        }
      }

      if (orderItems.length === 0) {
        toast.error('Your cart is empty')
        return
      }

      const orderData = {
        address: formData,
        items: orderItems
      }

      const response = await axios.post(backendUrl + '/api/order/place', orderData, { headers: { token } })

      if (response.data.success) {
        setCartItems({})
        toast.success('Order placed successfully')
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
        <div className='flex gap-3'>
          <input required onChange={onChangeHandler} name='firstName' value={formData.firstName} className='border border-gray-300 rounded py-1.5 px-3.5 w-full' type='text' placeholder='First name' />
          <input required onChange={onChangeHandler} name='lastName' value={formData.lastName} className='border border-gray-300 rounded py-1.5 px-3.5 w-full' type='text' placeholder='Last name' />
        </div>
        <input required onChange={onChangeHandler} name='email' value={formData.email} className='border border-gray-300 rounded py-1.5 px-3.5 w-full' type='email' placeholder='Email Address' />
        <input required onChange={onChangeHandler} name='street' value={formData.street} className='border border-gray-300 rounded py-1.5 px-3.5 w-full' type='text' placeholder='Street' />
        <div className='flex gap-3'>
          <input required onChange={onChangeHandler} name='city' value={formData.city} className='border border-gray-300 rounded py-1.5 px-3.5 w-full' type='text' placeholder='City' />
          <input required onChange={onChangeHandler} name='state' value={formData.state} className='border border-gray-300 rounded py-1.5 px-3.5 w-full' type='text' placeholder='State' />
        </div>
        <div className='flex gap-3'>
          <input required onChange={onChangeHandler} name='zipcode' value={formData.zipcode} className='border border-gray-300 rounded py-1.5 px-3.5 w-full' type='text' placeholder='Zipcode' />
          <input required onChange={onChangeHandler} name='country' value={formData.country} className='border border-gray-300 rounded py-1.5 px-3.5 w-full' type='text' placeholder='Country' />
        </div>
        <input required onChange={onChangeHandler} name='phone' value={formData.phone} className='border border-gray-300 rounded py-1.5 px-3.5 w-full' type='text' placeholder='Phone' />

      </div>
      {/*Right Side */}
      <div className='mt-8'>
        <div className='mt-8 min-w-80'>
          <CartTotal />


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
