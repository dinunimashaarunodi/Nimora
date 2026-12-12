import React, { useContext, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { ShopContext } from '../context/ShopContext'
import usePageMeta from '../utils/usePageMeta'

// Opened from the link in the "Confirm your email" message.
const VerifyEmail = () => {
  usePageMeta('Confirm email')
  const { backendUrl, token } = useContext(ShopContext)
  const [params] = useSearchParams()
  const [state, setState] = useState({ status: 'checking', message: '' })
  const started = useRef(false)

  useEffect(() => {
    // Runs once (React's development mode would otherwise call it twice,
    // and the second call would find the link already used).
    if (started.current) return
    started.current = true
    const linkToken = params.get('token') || ''
    window.history.replaceState(null, '', window.location.pathname)
    if (!linkToken) {
      setState({ status: 'error', message: 'This link is incomplete. Please open the link from the email again.' })
      return
    }
    axios.post(backendUrl + '/api/user/verify-email', { token: linkToken })
      .then((response) => setState({ status: 'done', message: response.data.message }))
      .catch((error) => setState({
        status: 'error',
        message: error.response?.data?.message || 'Something went wrong. Please try again later.'
      }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className='flex flex-col items-center w-[90%] sm:max-w-md m-auto mt-14 gap-4 text-gray-800 text-center'>
      <div className='inline-flex items-center gap-2 mb-2 mt-10'>
        <p className='prata-regular text-3xl'>Confirm email</p>
        <hr className='border-none h-[1.5px] w-8 bg-gray-800' />
      </div>
      {state.status === 'checking' && <p className='text-gray-500'>Checking your link…</p>}
      {state.status === 'done' && (
        <>
          <p className='text-green-700'>✓ {state.message}</p>
          <Link to='/collection' className='bg-black text-white font-light px-8 py-2 mt-4'>Start shopping</Link>
        </>
      )}
      {state.status === 'error' && (
        <>
          <p className='text-gray-700'>{state.message}</p>
          <Link to={token ? '/orders' : '/login'} className='underline mt-4'>{token ? 'Go to My Orders' : 'Log in'}</Link>
        </>
      )}
    </div>
  )
}

export default VerifyEmail
