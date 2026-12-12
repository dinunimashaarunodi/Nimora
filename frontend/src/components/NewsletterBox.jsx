import React, { useContext, useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../context/ShopContext'

const NewsletterBox = () => {
  const { backendUrl } = useContext(ShopContext)
  const [email, setEmail] = useState('')
  // Hidden field that only spam bots fill in (see backend inboxController)
  const [website, setWebsite] = useState('')
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)

  const onSubmitHandler = async (event) => {
    event.preventDefault()
    setSending(true)
    try {
      const response = await axios.post(backendUrl + '/api/newsletter/subscribe', { email, website })
      if (response.data.success) {
        toast.success(response.data.message)
        setDone(true)
        setEmail('')
      } else {
        toast.error(response.data.message)
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Something went wrong. Please try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className='text-center'>
      <p className='text-2xl font-medium text-gray-800'>Subscribe to our newsletter</p>
      <p className='text-gray-400 mt-3'>
        Be the first to hear about new arrivals and offers from Nimora.
      </p>
      {done ? (
        <p className='my-6 text-green-700'>✓ You're subscribed. Thank you!</p>
      ) : (
        <form onSubmit={onSubmitHandler} className='w-full sm:w-1/2 flex items-center gap-3 mx-auto my-6 border pl-3'>
          <input value={email} onChange={(e) => setEmail(e.target.value)} className='w-full sm:flex-1 outline-none'
            type='email' placeholder='Enter your email' autoComplete='email' required />
          <input value={website} onChange={(e) => setWebsite(e.target.value)} type='text' name='website'
            tabIndex={-1} autoComplete='off' aria-hidden='true' className='hidden' />
          <button type='submit' disabled={sending} className='bg-black text-white text-xs px-6 sm:px-10 py-4 disabled:opacity-60'>
            {sending ? '…' : 'SUBSCRIBE'}
          </button>
        </form>
      )}
    </div>
  )
}

export default NewsletterBox
