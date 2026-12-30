import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import { backendUrl } from '../config'
import ProductForm from '../components/ProductForm'

const Edit = ({ token }) => {
  const { id } = useParams()
  const navigate = useNavigate()
  const [product, setProduct] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      setError('')
      try {
        const response = await axios.get(`${backendUrl}/api/product/single/${encodeURIComponent(id)}`, { headers: { token } })
        setProduct(response.data.product)
      } catch (err) {
        setError(err?.response?.data?.message || 'Could not load the product')
      }
    }
    load()
  }, [id, token])

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <Link to="/list" className="text-sm text-gray-500 underline">← All products</Link>
        <h1 className="text-xl font-semibold text-gray-800">Edit Product</h1>
      </div>
      {error && <p className="text-red-600">{error}</p>}
      {!error && !product && <p className="text-gray-400">Loading...</p>}
      {product && <ProductForm key={product._id} token={token} product={product} onSaved={() => navigate('/list')} />}
    </div>
  )
}

export default Edit
