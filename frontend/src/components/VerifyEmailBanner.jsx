import React, { useContext, useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../context/ShopContext'

// Reminds logged-in customers who haven't confirmed their email yet,
// with a button to send the link again. Shows nothing otherwise.
const VerifyEmailBanner = () => {
  const { backendUrl, token } = useContext(ShopContext)
  const [user, setUser] = useState(null)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (!token) return
    axios.get(backendUrl + '/api/user/me', { headers: { token } })
      .then((response) => setUser(response.data.user))
      .catch(() => {})
  }, [token, backendUrl])

  if (!token || !user || user.emailVerified) return null

  const resend = async () => {
    setSending(true)
    try {
      const response = await axios.post(backendUrl + '/api/user/resend-verification', {}, { headers: { token } })
      toast.success(response.data.message)
    } catch (error) {
      toast.error(error.response?.data?.message || 'Something went wrong. Please try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className='mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900'>
      <p>
        Please confirm your email <b className='break-all'>{user.email}</b> using the link we sent you, so you can
        reset your password if you forget it.
      </p>
      <button type='button' onClick={resend} disabled={sending}
        className='self-start sm:self-auto whitespace-nowrap border border-amber-400 px-3 py-1.5 hover:bg-amber-100 disabled:opacity-60'>
        {sending ? 'Sending…' : 'Send link again'}
      </button>
    </div>
  )
}

export default VerifyEmailBanner
