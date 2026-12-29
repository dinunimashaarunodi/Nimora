import { useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { backendUrl } from '../config'
import { productImage } from '../utils/image'

// Product reviews. Only customers with a delivered order can write one;
// they appear in the store straight away, and can be hidden or deleted here.

const stars = (rating) => '★★★★★'.slice(0, rating) + '☆☆☆☆☆'.slice(0, 5 - rating)

const Reviews = ({ token }) => {
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')

  const fetchReviews = async () => {
    try {
      const response = await axios.get(`${backendUrl}/api/review/all`, { headers: { token } })
      if (response.data.success) setReviews(response.data.reviews)
      else toast.error(response.data.message)
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchReviews()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const setHidden = async (review, hidden) => {
    try {
      const response = await axios.post(`${backendUrl}/api/review/hide`, { id: review._id, hidden }, { headers: { token } })
      toast.success(response.data.message)
      fetchReviews()
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    }
  }

  const remove = async (review) => {
    if (!window.confirm(`Delete ${review.name}'s review? This can't be undone. The customer will be able to write a new one.`)) return
    try {
      const response = await axios.post(`${backendUrl}/api/review/remove`, { id: review._id }, { headers: { token } })
      toast.success(response.data.message)
      fetchReviews()
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    }
  }

  const shown = reviews.filter((r) => {
    if (filter === 'low') return r.rating <= 2
    if (filter === 'hidden') return r.hidden
    return true
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-800">Reviews</h1>
          <p className="text-sm text-gray-500">Only customers whose order was delivered can review. Hidden reviews don't show in the store or count in the rating.</p>
        </div>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded border border-gray-300 px-3 py-2 text-sm">
          <option value="all">All reviews ({reviews.length})</option>
          <option value="low">1–2 stars</option>
          <option value="hidden">Hidden</option>
        </select>
      </div>

      {loading && <p className="text-gray-400">Loading...</p>}
      {!loading && shown.length === 0 && (
        <p className="text-gray-400">{reviews.length === 0 ? 'No reviews yet. They appear here when customers review products they received.' : 'No reviews match this filter'}</p>
      )}

      {shown.map((r) => (
        <div key={r._id} className={`flex flex-col gap-3 rounded border bg-white p-4 sm:flex-row sm:items-start ${r.hidden ? 'border-gray-200 opacity-60' : 'border-gray-200'}`}>
          {r.productImage ? (
            <img src={productImage(r.productImage, 150)} loading="lazy" alt="" className="h-16 w-16 flex-shrink-0 rounded object-cover" />
          ) : (
            <div className="h-16 w-16 flex-shrink-0 rounded bg-gray-100" />
          )}
          <div className="flex-1 text-sm">
            <p className="font-medium text-gray-800">{r.productName}</p>
            <p className="mt-1">
              <span className="text-amber-500" aria-label={`${r.rating} out of 5 stars`}>{stars(r.rating)}</span>
              <span className="ml-2 text-gray-500">{r.name} · {new Date(r.createdAt).toLocaleDateString('en-GB')}</span>
              {r.hidden && <span className="ml-2 rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">Hidden</span>}
            </p>
            {r.comment && <p className="mt-2 whitespace-pre-line text-gray-700">{r.comment}</p>}
          </div>
          <div className="flex gap-2 text-sm">
            <button onClick={() => setHidden(r, !r.hidden)} className="rounded border border-gray-300 px-3 py-1.5">{r.hidden ? 'Show' : 'Hide'}</button>
            <button onClick={() => remove(r)} className="rounded border border-red-200 px-3 py-1.5 text-red-600">Delete</button>
          </div>
        </div>
      ))}
    </div>
  )
}

export default Reviews
