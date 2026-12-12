import React, { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../context/ShopContext'
import Title from '../components/Title'
import VerifyEmailBanner from '../components/VerifyEmailBanner'
import usePageMeta from '../utils/usePageMeta'

const input = 'w-full border border-gray-300 px-3 py-2 outline-none focus:border-gray-800'
const section = 'border border-gray-200 p-5 flex flex-col gap-3'

const Profile = () => {
  usePageMeta('My profile')
  const { token, setToken, navigate, backendUrl, handleExpiredLogin, wishlist } = useContext(ShopContext)
  const [user, setUser] = useState(null)
  const [name, setName] = useState('')
  const [addresses, setAddresses] = useState([])
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' })
  const [busy, setBusy] = useState('')

  const headers = { headers: { token } }
  const fail = (error) => {
    if (error.response?.status === 401) return handleExpiredLogin()
    toast.error(error.response?.data?.message || 'Something went wrong. Please try again.')
  }

  useEffect(() => {
    if (!token) {
      navigate('/login')
      return
    }
    axios.get(backendUrl + '/api/user/me', headers)
      .then((r) => { setUser(r.data.user); setName(r.data.user.name) })
      .catch(fail)
    axios.get(backendUrl + '/api/user/addresses', headers)
      .then((r) => setAddresses(r.data.addresses))
      .catch(fail)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  const saveName = async (e) => {
    e.preventDefault()
    setBusy('name')
    try {
      const r = await axios.post(backendUrl + '/api/user/profile', { name }, headers)
      setUser((u) => ({ ...u, name: r.data.name }))
      toast.success(r.data.message)
    } catch (error) { fail(error) } finally { setBusy('') }
  }

  const changePassword = async (e) => {
    e.preventDefault()
    if (passwords.next !== passwords.confirm) {
      toast.error("The two new passwords don't match")
      return
    }
    setBusy('password')
    try {
      const r = await axios.post(backendUrl + '/api/user/change-password',
        { currentPassword: passwords.current, newPassword: passwords.next }, headers)
      // Other devices are logged out; this one carries on with the new login
      localStorage.setItem('token', r.data.token)
      setToken(r.data.token)
      setPasswords({ current: '', next: '', confirm: '' })
      toast.success(`${r.data.message} You were logged out on other devices.`)
    } catch (error) {
      if (error.response?.status === 401) return handleExpiredLogin()
      toast.error(error.response?.data?.message || 'Something went wrong. Please try again.')
    } finally { setBusy('') }
  }

  const removeAddress = async (id) => {
    if (!window.confirm('Delete this saved address?')) return
    try {
      const r = await axios.post(backendUrl + '/api/user/addresses/remove', { id }, headers)
      setAddresses(r.data.addresses)
      toast.success(r.data.message)
    } catch (error) { fail(error) }
  }

  if (!user) return <div className='border-t pt-14 text-gray-500'>Loading…</div>

  return (
    <div className='border-t pt-14 max-w-3xl'>
      <div className='text-2xl'>
        <Title text1={'MY'} text2={' PROFILE'} />
      </div>
      <VerifyEmailBanner />

      <div className='mt-6 grid gap-6'>
        <div className='flex flex-wrap gap-3 text-sm'>
          <Link to='/orders' className='border border-gray-300 px-4 py-2 hover:border-gray-800'>My orders</Link>
          <Link to='/wishlist' className='border border-gray-300 px-4 py-2 hover:border-gray-800'>My wishlist ({wishlist.length})</Link>
        </div>

        <form onSubmit={saveName} className={section}>
          <p className='font-medium text-gray-800'>Your details</p>
          <label className='text-sm text-gray-600'>Name
            <input value={name} onChange={(e) => setName(e.target.value)} className={`${input} mt-1`} maxLength={100} required />
          </label>
          <p className='text-sm text-gray-600'>
            Email: <span className='text-gray-800 break-all'>{user.email}</span>{' '}
            {user.emailVerified
              ? <span className='text-green-700'>✓ confirmed</span>
              : <span className='text-amber-700'>(not confirmed yet)</span>}
          </p>
          <button disabled={busy === 'name' || name.trim() === user.name} className='self-start bg-black text-white text-sm px-6 py-2 disabled:opacity-50'>
            {busy === 'name' ? 'SAVING…' : 'SAVE'}
          </button>
        </form>

        <div className={section}>
          <p className='font-medium text-gray-800'>Saved addresses</p>
          {addresses.length === 0 ? (
            <p className='text-sm text-gray-500'>No saved addresses yet. Tick "Save this address" when you check out, and it will be ready next time.</p>
          ) : (
            <div className='grid sm:grid-cols-2 gap-3'>
              {addresses.map((a) => (
                <div key={a._id} className='border border-gray-200 p-3 text-sm text-gray-600'>
                  <p className='text-gray-800 font-medium'>{a.firstName} {a.lastName}</p>
                  <p>{a.street}</p>
                  <p>{[a.city, a.state, a.zipcode].filter(Boolean).join(', ')}</p>
                  <p>{a.country}</p>
                  <p>{a.phone}</p>
                  <button type='button' onClick={() => removeAddress(a._id)} className='mt-2 text-xs text-gray-400 hover:text-red-600 underline'>Delete</button>
                </div>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={changePassword} className={section}>
          <p className='font-medium text-gray-800'>Change password</p>
          <input type='password' autoComplete='current-password' value={passwords.current}
            onChange={(e) => setPasswords((p) => ({ ...p, current: e.target.value }))} className={input} placeholder='Current password' required />
          <div className='flex flex-col sm:flex-row gap-3'>
            <input type='password' autoComplete='new-password' minLength={8} value={passwords.next}
              onChange={(e) => setPasswords((p) => ({ ...p, next: e.target.value }))} className={input} placeholder='New password (8+ characters)' required />
            <input type='password' autoComplete='new-password' minLength={8} value={passwords.confirm}
              onChange={(e) => setPasswords((p) => ({ ...p, confirm: e.target.value }))} className={input} placeholder='New password again' required />
          </div>
          <p className='text-xs text-gray-500'>You'll stay logged in here and be logged out on other devices.</p>
          <button disabled={busy === 'password'} className='self-start bg-black text-white text-sm px-6 py-2 disabled:opacity-50'>
            {busy === 'password' ? 'SAVING…' : 'CHANGE PASSWORD'}
          </button>
        </form>
      </div>
    </div>
  )
}

export default Profile
