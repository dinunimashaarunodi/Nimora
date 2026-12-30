import React, { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { ShopContext } from '../context/ShopContext'
import { Stars, StarPicker } from './Stars'
import { formatDate } from '../utils/format'

// Reviews on the product page. Only customers who received this product
// can write one (one each, editable).
const ProductReviews = ({ productId, onSummary }) => {
  const { backendUrl, token, handleExpiredLogin } = useContext(ShopContext)
  const [data, setData] = useState({ reviews: [], summary: { count: 0, average: 0, breakdown: {} } })
  const [mine, setMine] = useState({ canReview: false, review: null })
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)

  const load = async () => {
    try {
      const r = await axios.get(`${backendUrl}/api/review/list`, { params: { productId } })
      setData(r.data)
      onSummary?.(r.data.summary)
    } catch (error) {
      console.log(error)
    }
  }

  const loadMine = async () => {
    if (!token) return setMine({ canReview: false, review: null })
    try {
      const r = await axios.get(`${backendUrl}/api/review/mine`, { params: { productId }, headers: { token } })
      setMine(r.data)
      setRating(r.data.review?.rating || 0)
      setComment(r.data.review?.comment || '')
    } catch (error) {
      if (error.response?.status === 401) handleExpiredLogin()
    }
  }

  useEffect(() => {
    setEditing(false)
    load()
    loadMine()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, token])

  const save = async (e) => {
    e.preventDefault()
    if (!rating) {
      toast.error('Please choose 1 to 5 stars')
      return
    }
    setSaving(true)
    try {
      const r = await axios.post(`${backendUrl}/api/review/save`, { productId, rating, comment }, { headers: { token } })
      toast.success(r.data.message)
      setEditing(false)
      await Promise.all([load(), loadMine()])
    } catch (error) {
      if (error.response?.status === 401) return handleExpiredLogin()
      toast.error(error.response?.data?.message || 'Could not save your review')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!window.confirm('Delete your review?')) return
    try {
      const r = await axios.post(`${backendUrl}/api/review/delete`, { productId }, { headers: { token } })
      toast.success(r.data.message)
      setRating(0)
      setComment('')
      await Promise.all([load(), loadMine()])
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not delete your review')
    }
  }

  const { summary, reviews } = data
  const showForm = mine.canReview && (!mine.review || editing)

  return (
    <div id='reviews' className='flex flex-col gap-6 border px-6 py-6 text-sm'>
      {/* Summary */}
      {summary.count > 0 ? (
        <div className='flex flex-col sm:flex-row gap-6'>
          <div className='flex flex-col items-start gap-1 min-w-36'>
            <p className='text-4xl font-semibold text-gray-900'>{summary.average.toFixed(1)}</p>
            <Stars rating={summary.average} size={18} />
            <p className='text-gray-500'>{summary.count} {summary.count === 1 ? 'review' : 'reviews'}</p>
          </div>
          <div className='flex-1 flex flex-col gap-1 max-w-sm'>
            {[5, 4, 3, 2, 1].map((n) => {
              const count = summary.breakdown[n] || 0
              return (
                <div key={n} className='flex items-center gap-2 text-gray-600'>
                  <span className='w-6 text-right'>{n}★</span>
                  <div className='h-2 flex-1 rounded-full bg-gray-100'>
                    <div className='h-2 rounded-full bg-amber-400' style={{ width: `${(count / summary.count) * 100}%` }} />
                  </div>
                  <span className='w-6 text-gray-400'>{count}</span>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <p className='text-gray-500'>No reviews yet.</p>
      )}

      {/* Write / edit */}
      {showForm && (
        <form onSubmit={save} className='flex flex-col gap-3 border-t pt-5'>
          <p className='font-medium text-gray-800'>{mine.review ? 'Edit your review' : 'Write a review'}</p>
          <StarPicker value={rating} onChange={setRating} />
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000}
            placeholder='How is the fit, fabric and quality? (optional)'
            className='w-full border border-gray-300 px-3 py-2 min-h-24 outline-none focus:border-gray-800' />
          <div className='flex gap-3'>
            <button disabled={saving} className='bg-black text-white px-6 py-2 disabled:opacity-60'>{saving ? 'SAVING…' : 'POST REVIEW'}</button>
            {editing && <button type='button' onClick={() => setEditing(false)} className='underline text-gray-500'>Cancel</button>}
          </div>
        </form>
      )}
      {mine.review && !editing && (
        <div className='border-t pt-5 flex flex-wrap items-center gap-3 text-gray-600'>
          <span>You rated this {mine.review.rating}★{mine.review.hidden ? ' (hidden by the shop)' : ''}.</span>
          <button type='button' onClick={() => setEditing(true)} className='underline'>Edit</button>
          <button type='button' onClick={remove} className='underline text-gray-400 hover:text-red-600'>Delete</button>
        </div>
      )}
      {!mine.canReview && !mine.review && (
        <p className='border-t pt-5 text-gray-500'>
          {token
            ? 'Reviews can be written by customers who have received this item.'
            : <>Bought this? <Link to='/login' className='underline'>Log in</Link> to review it after it's delivered.</>}
        </p>
      )}

      {/* List */}
      {reviews.length > 0 && (
        <div className='flex flex-col divide-y border-t'>
          {reviews.map((r) => (
            <div key={r._id} className='py-4 flex flex-col gap-1'>
              <div className='flex items-center gap-2'>
                <Stars rating={r.rating} size={14} />
                <span className='font-medium text-gray-800'>{r.name}</span>
                <span className='text-xs text-green-700'>✓ Verified buyer</span>
              </div>
              <p className='text-xs text-gray-400'>{formatDate(r.createdAt)}</p>
              {r.comment && <p className='text-gray-600 whitespace-pre-line'>{r.comment}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default ProductReviews
