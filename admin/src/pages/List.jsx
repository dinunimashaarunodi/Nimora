import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'react-toastify'
import { backendUrl, currency } from '../config'
import { productImage } from '../utils/image'

// "S 4 · M 0 · L 12", or null when the product doesn't track stock
const stockSummary = (item) => {
  const stock = item.stock || {}
  if (Object.keys(stock).length === 0) return null
  return item.sizes.map((size) => ({ size, count: stock[size] ?? 0 }))
}

const List = ({ token }) => {
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')

  const fetchList = async () => {
    setLoading(true)
    try {
      const response = await axios.get(`${backendUrl}/api/product/list`, { headers: { token } }) // admin: hidden products too
      if (response.data.success) {
        setList(response.data.products)
      } else {
        toast.error(response.data.message)
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    } finally {
      setLoading(false)
    }
  }

  const setHidden = async (item, hidden) => {
    try {
      const response = await axios.post(`${backendUrl}/api/product/visibility`, { id: item._id, hidden }, { headers: { token } })
      toast.success(response.data.message)
      fetchList()
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    }
  }

  const removeProduct = async (item) => {
    if (!window.confirm(`Delete "${item.name}"? This can't be undone, and its reviews are deleted too.\n\nTo take it off the store for a while, use "Hide" instead.`)) return
    try {
      const response = await axios.post(`${backendUrl}/api/product/remove`, { id: item._id }, { headers: { token } })
      if (response.data.success) {
        toast.success(response.data.message)
        fetchList()
      } else {
        toast.error(response.data.message)
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    }
  }

  useEffect(() => {
    fetchList()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const q = query.trim().toLowerCase()
  const shown = q
    ? list.filter((item) => `${item.name} ${item.category} ${item.subCategory}`.toLowerCase().includes(q))
    : list

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-800">All Products ({list.length})</h1>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products"
          className="w-full rounded border border-gray-300 px-3 py-2 text-sm outline-none focus:border-gray-500 sm:w-64" />
      </div>

      <div className="overflow-x-auto rounded border border-gray-200 bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
            <tr>
              <th className="px-4 py-3 font-medium">Image</th>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Price</th>
              <th className="px-4 py-3 font-medium">Stock</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-400">Loading...</td></tr>
            )}
            {!loading && shown.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-400">
                {list.length === 0 ? 'No products yet. Add your first one under "Add Items".' : 'No products match your search'}
              </td></tr>
            )}
            {!loading && shown.map((item) => {
              const stock = stockSummary(item)
              const soldOut = stock && stock.every((s) => s.count === 0)
              return (
                <tr key={item._id} className={`border-b border-gray-100 last:border-0 ${item.hidden ? 'bg-gray-50' : ''}`}>
                  <td className="px-4 py-3">
                    <img src={productImage(item.image?.[0], 150)} loading="lazy" alt={item.name} className="h-12 w-12 rounded object-cover" />
                  </td>
                  <td className="px-4 py-3 text-gray-800">
                    {item.name}
                    {item.bestseller && <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700">Bestseller</span>}
                    {item.hidden && <span className="ml-2 rounded bg-gray-200 px-1.5 py-0.5 text-[10px] text-gray-700" title="Not shown in the store">Hidden</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{item.category} · {item.subCategory}</td>
                  <td className="px-4 py-3 text-gray-600">{currency}{item.price}</td>
                  <td className="px-4 py-3 text-xs">
                    {!stock && <span className="text-orange-600">Not set: edit to add stock</span>}
                    {soldOut && <span className="mr-2 rounded bg-red-50 px-1.5 py-0.5 font-medium text-red-700">Sold out</span>}
                    {stock && stock.map(({ size, count }) => (
                      <span key={size} className={`mr-2 whitespace-nowrap ${count === 0 ? 'text-red-600' : count <= 5 ? 'text-orange-600' : 'text-gray-600'}`}>
                        {size} {count}
                      </span>
                    ))}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <Link to={`/edit/${item._id}`} className="mr-2 rounded px-2 py-1 text-gray-600 transition hover:bg-gray-100">Edit</Link>
                    <button onClick={() => setHidden(item, !item.hidden)}
                      className="mr-2 rounded px-2 py-1 text-gray-600 transition hover:bg-gray-100"
                      title={item.hidden ? 'Show it in the store again' : 'Take it off the store without deleting it'}>
                      {item.hidden ? 'Show' : 'Hide'}
                    </button>
                    <button onClick={() => removeProduct(item)}
                      className="rounded px-2 py-1 text-gray-400 transition hover:bg-red-50 hover:text-red-600" title="Delete product">
                      Delete
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default List
