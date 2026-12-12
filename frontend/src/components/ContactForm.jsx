import React, { useContext, useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../context/ShopContext'

const empty = { name: '', email: '', phone: '', message: '', website: '' }

// Messages arrive in the admin dashboard (Messages) and, if set up, by email.
const ContactForm = () => {
  const { backendUrl } = useContext(ShopContext)
  const [form, setForm] = useState(empty)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  const update = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }))

  const onSubmit = async (event) => {
    event.preventDefault()
    setSending(true)
    try {
      const response = await axios.post(backendUrl + '/api/contact', form)
      if (response.data.success) {
        setSent(true)
        setForm(empty)
      } else {
        toast.error(response.data.message)
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Something went wrong. Please try again, or call us.')
    } finally {
      setSending(false)
    }
  }

  if (sent) {
    return (
      <div className='border border-green-200 bg-green-50 p-6 text-center text-green-800'>
        <p className='font-medium'>✓ Thank you! We've received your message.</p>
        <p className='text-sm mt-2'>We'll reply to your email (or call you) soon.</p>
        <button type='button' onClick={() => setSent(false)} className='text-sm underline mt-4'>Send another message</button>
      </div>
    )
  }

  const input = 'w-full border border-gray-300 px-3 py-2 outline-none focus:border-gray-800'
  return (
    <form onSubmit={onSubmit} className='flex flex-col gap-3'>
      <p className='font-semibold text-xl text-gray-600'>Send us a message</p>
      <div className='flex flex-col sm:flex-row gap-3'>
        <input value={form.name} onChange={update('name')} className={input} placeholder='Your name' maxLength={100} autoComplete='name' required />
        <input value={form.phone} onChange={update('phone')} className={input} placeholder='Phone (optional)' type='tel' maxLength={20} autoComplete='tel' />
      </div>
      <input value={form.email} onChange={update('email')} className={input} placeholder='Email' type='email' autoComplete='email' required />
      <textarea value={form.message} onChange={update('message')} className={`${input} min-h-32`} placeholder='How can we help?'
        minLength={5} maxLength={3000} required />
      <input value={form.website} onChange={update('website')} type='text' name='website' tabIndex={-1} autoComplete='off' aria-hidden='true' className='hidden' />
      <button type='submit' disabled={sending} className='self-start bg-black text-white text-sm px-8 py-3 disabled:opacity-60'>
        {sending ? 'SENDING…' : 'SEND MESSAGE'}
      </button>
    </form>
  )
}

export default ContactForm
