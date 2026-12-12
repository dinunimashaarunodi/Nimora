import { useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { backendUrl } from '../config'

const sizeOptions = ['S', 'M', 'L', 'XL', 'XXL']
const imageSlots = ['image1', 'image2', 'image3', 'image4']
const emptyImages = { image1: null, image2: null, image3: null, image4: null }
const MAX_STOCK = 100000

// The stock inputs as text, e.g. { S: '4', M: '' } ('' = not entered yet)
const stockFields = (p) =>
  Object.fromEntries((p?.sizes || []).map((s) => [s, p?.stock?.[s] !== undefined ? String(p.stock[s]) : '']))

// Shared by "Add product" (product = null) and "Edit product".
// onSaved runs after a successful save.
const ProductForm = ({ token, product = null, onSaved }) => {
  const isEdit = !!product
  // The edit page renders this form only once the product has loaded,
  // so the starting values can come straight from it.
  const [images, setImages] = useState(emptyImages)
  const [name, setName] = useState(product?.name || '')
  const [description, setDescription] = useState(product?.description || '')
  const [category, setCategory] = useState(product?.category || 'Men')
  const [subCategory, setSubCategory] = useState(product?.subCategory || 'Topwear')
  const [price, setPrice] = useState(product ? String(product.price) : '')
  const [sizes, setSizes] = useState(product?.sizes || [])
  const [stock, setStock] = useState(() => stockFields(product)) // { S: '4', M: '0' } as typed
  const [bestseller, setBestseller] = useState(!!product?.bestseller)
  const [loading, setLoading] = useState(false)

  const fillFrom = (p) => {
    setImages(emptyImages)
    setName(p?.name || '')
    setDescription(p?.description || '')
    setCategory(p?.category || 'Men')
    setSubCategory(p?.subCategory || 'Topwear')
    setPrice(p ? String(p.price) : '')
    setSizes(p?.sizes || [])
    setStock(stockFields(p))
    setBestseller(!!p?.bestseller)
  }

  const toggleSize = (size) => {
    if (sizes.includes(size)) {
      setSizes((prev) => prev.filter((s) => s !== size))
    } else {
      // Keep S → XXL order
      setSizes((prev) => sizeOptions.filter((s) => s === size || prev.includes(s)))
      setStock((prev) => ({ ...prev, [size]: prev[size] ?? '' }))
    }
  }

  const totalStock = sizes.reduce((sum, s) => sum + (Number(stock[s]) || 0), 0)

  const onSubmitHandler = async (e) => {
    e.preventDefault()

    if (sizes.length === 0) {
      toast.error('Please select at least one size')
      return
    }
    const stockNumbers = {}
    for (const size of sizes) {
      const value = Number(stock[size])
      if (stock[size] === '' || stock[size] === undefined || !Number.isInteger(value) || value < 0 || value > MAX_STOCK) {
        toast.error(`Enter the stock for size ${size} (a whole number, 0 or more)`)
        return
      }
      stockNumbers[size] = value
    }
    const hasNewImage = imageSlots.some((key) => images[key])
    if (!isEdit && !hasNewImage) {
      toast.error('Please upload at least one image')
      return
    }

    setLoading(true)
    try {
      const formData = new FormData()
      if (isEdit) formData.append('id', product._id)
      formData.append('name', name)
      formData.append('description', description)
      formData.append('price', price)
      formData.append('category', category)
      formData.append('subCategory', subCategory)
      formData.append('sizes', JSON.stringify(sizes))
      formData.append('stock', JSON.stringify(stockNumbers))
      formData.append('bestseller', bestseller ? 'true' : 'false')
      imageSlots.forEach((key) => {
        if (images[key]) formData.append(key, images[key])
      })

      const response = await axios.post(`${backendUrl}/api/product/${isEdit ? 'update' : 'add'}`, formData, {
        headers: { token },
      })

      if (response.data.success) {
        toast.success(response.data.message)
        if (!isEdit) fillFrom(null)
        onSaved?.()
      } else {
        toast.error(response.data.message)
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={onSubmitHandler} className="flex max-w-3xl flex-col gap-6">
      <div>
        <p className="mb-2 text-sm font-medium text-gray-600">
          {isEdit ? 'Images (click one to replace it)' : 'Upload Images'}
        </p>
        <div className="flex flex-wrap gap-3">
          {imageSlots.map((key, index) => {
            const existing = product?.image?.[index]
            const preview = images[key] ? URL.createObjectURL(images[key]) : existing
            return (
              <label
                key={key}
                htmlFor={key}
                className="relative flex h-24 w-24 cursor-pointer items-center justify-center overflow-hidden rounded border border-dashed border-gray-300 bg-white hover:border-gray-500"
              >
                {preview ? (
                  <img src={preview} alt={key} className="h-full w-full object-cover" />
                ) : (
                  <span className="text-2xl text-gray-300">+</span>
                )}
                {images[key] && isEdit && (
                  <span className="absolute bottom-0 left-0 right-0 bg-black/70 text-center text-[10px] text-white">new</span>
                )}
                <input
                  type="file"
                  id={key}
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  onChange={(e) => setImages((prev) => ({ ...prev, [key]: e.target.files[0] || null }))}
                />
              </label>
            )
          })}
        </div>
        <p className="mt-1 text-xs text-gray-400">JPEG, PNG or WebP, up to 5 MB each.</p>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium text-gray-600" htmlFor="name">Product Name</label>
        <input id="name" type="text" required maxLength={200} value={name} onChange={(e) => setName(e.target.value)}
          placeholder="Type here"
          className="max-w-md rounded border border-gray-300 px-3 py-2 outline-none focus:border-gray-500" />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium text-gray-600" htmlFor="description">Product Description</label>
        <textarea id="description" required maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)}
          placeholder="Write product description here" rows={4}
          className="max-w-md rounded border border-gray-300 px-3 py-2 outline-none focus:border-gray-500" />
      </div>

      <div className="flex flex-wrap gap-4">
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600" htmlFor="category">Category</label>
          <select id="category" value={category} onChange={(e) => setCategory(e.target.value)}
            className="rounded border border-gray-300 px-3 py-2 outline-none focus:border-gray-500">
            <option value="Men">Men</option>
            <option value="Women">Women</option>
            <option value="Kids">Kids</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600" htmlFor="subCategory">Sub Category</label>
          <select id="subCategory" value={subCategory} onChange={(e) => setSubCategory(e.target.value)}
            className="rounded border border-gray-300 px-3 py-2 outline-none focus:border-gray-500">
            <option value="Topwear">Topwear</option>
            <option value="Bottomwear">Bottomwear</option>
            <option value="Winterwear">Winterwear</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600" htmlFor="price">Price (Rs.)</label>
          <input id="price" type="number" min="0.01" step="0.01" required value={price} onChange={(e) => setPrice(e.target.value)}
            placeholder="2500"
            className="w-32 rounded border border-gray-300 px-3 py-2 outline-none focus:border-gray-500" />
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-gray-600">Sizes</p>
        <div className="flex flex-wrap gap-2">
          {sizeOptions.map((size) => (
            <button type="button" key={size} onClick={() => toggleSize(size)}
              className={`rounded border px-4 py-1.5 text-sm transition ${sizes.includes(size)
                ? 'border-gray-800 bg-gray-800 text-white'
                : 'border-gray-300 bg-white text-gray-600 hover:border-gray-500'}`}>
              {size}
            </button>
          ))}
        </div>
      </div>

      {sizes.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-medium text-gray-600">Stock (how many you have of each size)</p>
          <div className="flex flex-wrap gap-3">
            {sizes.map((size) => (
              <label key={size} className="flex flex-col items-center gap-1 text-xs text-gray-500">
                {size}
                <input type="number" min="0" step="1" required value={stock[size] ?? ''}
                  onChange={(e) => setStock((prev) => ({ ...prev, [size]: e.target.value }))}
                  className={`w-20 rounded border px-2 py-1.5 text-center text-sm text-gray-800 outline-none focus:border-gray-500 ${stock[size] === '0' ? 'border-red-300 bg-red-50' : 'border-gray-300'}`} />
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-gray-400">Total: {totalStock}. A size with 0 shows as out of stock in the store.</p>
        </div>
      )}

      <div className="flex items-center gap-2">
        <input id="bestseller" type="checkbox" checked={bestseller} onChange={() => setBestseller((prev) => !prev)} className="h-4 w-4" />
        <label htmlFor="bestseller" className="text-sm font-medium text-gray-600">Add to bestseller</label>
      </div>

      <button type="submit" disabled={loading}
        className="w-40 rounded bg-black py-2.5 text-white transition hover:bg-gray-800 disabled:opacity-60">
        {loading ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Product'}
      </button>
    </form>
  )
}

export default ProductForm
