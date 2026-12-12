import React, { useContext, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../context/ShopContext'
import usePageMeta from '../utils/usePageMeta'

const ResetPassword = () => {
  usePageMeta('New password')
  const { backendUrl, setToken, navigate } = useContext(ShopContext)
  const [params] = useSearchParams()
  // Read the secret once, then take it out of the address bar so it isn't
  // left in the browser history or shared by accident.
  const [linkToken] = useState(() => params.get('token') || '')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (params.get('token')) window.history.replaceState(null, '', window.location.pathname)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onSubmit = async (event) => {
    event.preventDefault()
    if (password !== confirm) {
      toast.error("The two passwords don't match")
      return
    }
    setSaving(true)
    try {
      const response = await axios.post(backendUrl + '/api/user/reset-password', { token: linkToken, password })
      if (response.data.success) {
        localStorage.setItem('token', response.data.token)
        setToken(response.data.token)
        toast.success('Your password has been changed. You are now logged in.')
        navigate('/')
      } else {
        toast.error(response.data.message)
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Something went wrong. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className='flex flex-col items-center w-[90%] sm:max-w-96 m-auto mt-14 gap-4 text-gray-800'>
      <div className='inline-flex items-center gap-2 mb-2 mt-10'>
        <p className='prata-regular text-3xl'>New password</p>
        <hr className='border-none h-[1.5px] w-8 bg-gray-800' />
      </div>

      {!linkToken ? (
        <div className='text-center'>
          <p className='text-gray-700'>This link is incomplete. Please open the link from the email again, or ask for a new one.</p>
          <Link to='/forgot-password' className='inline-block mt-6 underline'>Ask for a new link</Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className='w-full flex flex-col gap-4'>
          <input onChange={(e) => setPassword(e.target.value)} value={password} type='password' autoComplete='new-password'
            minLength={8} className='w-full px-3 py-2 border border-gray-800' placeholder='New password (at least 8 characters)' required />
          <input onChange={(e) => setConfirm(e.target.value)} value={confirm} type='password' autoComplete='new-password'
            minLength={8} className='w-full px-3 py-2 border border-gray-800' placeholder='Type it again' required />
          <button disabled={saving} className='bg-black text-white font-light px-8 py-2 mt-2 disabled:opacity-60'>
            {saving ? 'SAVING…' : 'Save new password'}
          </button>
          <p className='text-xs text-gray-500 text-center'>You'll be logged out on your other devices.</p>
          <Link to='/forgot-password' className='text-sm text-center underline'>Link expired? Ask for a new one</Link>
        </form>
      )}
    </div>
  )
}

export default ResetPassword
