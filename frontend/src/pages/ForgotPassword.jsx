import React, { useContext, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../context/ShopContext'
import usePageMeta from '../utils/usePageMeta'

const ForgotPassword = () => {
  usePageMeta('Forgot password')
  const { backendUrl } = useContext(ShopContext)
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [sentMessage, setSentMessage] = useState('')

  const onSubmit = async (event) => {
    event.preventDefault()
    setSending(true)
    try {
      const response = await axios.post(backendUrl + '/api/user/forgot-password', { email })
      if (response.data.success) setSentMessage(response.data.message)
      else toast.error(response.data.message)
    } catch (error) {
      toast.error(error.response?.data?.message || 'Something went wrong. Please try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className='flex flex-col items-center w-[90%] sm:max-w-96 m-auto mt-14 gap-4 text-gray-800'>
      <div className='inline-flex items-center gap-2 mb-2 mt-10'>
        <p className='prata-regular text-3xl'>Forgot password</p>
        <hr className='border-none h-[1.5px] w-8 bg-gray-800' />
      </div>

      {sentMessage ? (
        <div className='w-full text-center'>
          <p className='text-gray-700'>{sentMessage}</p>
          <p className='text-sm text-gray-500 mt-3'>The link is valid for 30 minutes.</p>
          <Link to='/login' className='inline-block mt-6 underline'>Back to login</Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className='w-full flex flex-col gap-4'>
          <p className='text-sm text-gray-600'>
            Enter the email you signed up with and we'll send you a link to choose a new password.
          </p>
          <input onChange={(e) => setEmail(e.target.value)} value={email} type='email' autoComplete='email'
            className='w-full px-3 py-2 border border-gray-800' placeholder='Email' required />
          <button disabled={sending} className='bg-black text-white font-light px-8 py-2 mt-2 disabled:opacity-60'>
            {sending ? 'SENDING…' : 'Send reset link'}
          </button>
          <Link to='/login' className='text-sm text-center underline'>Back to login</Link>
        </form>
      )}
    </div>
  )
}

export default ForgotPassword
