import { useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { backendUrl } from '../config'
import { productImage } from '../utils/image'
import useShopConfig from '../utils/useShopConfig'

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
  // Categories and sizes come from the backend (backend/config/shop.js)
  const { config, error: configError } = useShopConfig()
  const catalog = config?.catalog || {}
  const oneSize = config?.oneSize || 'One size'
  // The edit page renders this form only once the product has loaded,
  // so the starting values can come straight from it.
  const [images, setImages] = useState(emptyImages)
  const [name, setName] = useState(product?.name || '')
  const [description, setDescription] = useState(product?.description || '')
  const [category, setCategory] = useState(product?.category || '')
  const [subCategory, setSubCategory] = useState(product?.subCategory || '')
  const [price, setPrice] = useState(product ? String(product.price) : '')
  const [sizes, setSizes] = useState(product?.sizes || [])
  const [stock, setStock] = useState(() => stockFields(product)) // { S: '4', M: '0' } as typed
  const [bestseller, setBestseller] = useState(!!product?.bestseller)
  const [shown, setShown] = useState(!product?.hidden) // "Show in store"
  const [loading, setLoading] = useState(false)

  const fillFrom = (p) => {
    setImages(emptyImages)
    setName(p?.name || '')
    setDescription(p?.description || '')
    setCategory(p?.category || '')
    setSubCategory(p?.subCategory || '')
    setPrice(p ? String(p.price) : '')
    setSizes(p?.sizes || [])
    setStock(stockFields(p))
    setBestseller(!!p?.bestseller)
    setShown(!p?.hidden)
  }

  // Sizes offered by the shop, plus any old size this product still has
  // (e.g. XXL from before), so it can be seen and removed.
  const shopSizes = config?.sizes || []
  const sizeOptions = [...shopSizes, ...sizes.filter((s) => !shopSizes.includes(s))]
  const oldSizes = sizes.filter((s) => config && !shopSizes.includes(s))

  // A category from before the catalog changed (e.g. "Men")
  const oldCategory = config && category && !catalog[category] ? category : ''
  const subOptions = catalog[category] || []

  const chooseCategory = (value) => {
    setCategory(value)
    setSubCategory(catalog[value]?.[0] || '')
    // Accessories usually come in one size: pick it if no size is chosen yet
    if (config?.oneSizeCategories?.includes(value) && sizes.length === 0) {
      setSizes([oneSize])
      setStock((prev) => ({ ...prev, [oneSize]: prev[oneSize] ?? '' }))
    }
  }

  const toggleSize = (size) => {
    if (sizes.includes(size)) {
      setSizes((prev) => prev.filter((s) => s !== size))
    } else {
      // "One size" is never combined with other sizes
      setSizes((prev) => size === oneSize
        ? [oneSize]
        : sizeOptions.filter((s) => s === size || (prev.includes(s) && s !== oneSize)))
      setStock((prev) => ({ ...prev, [size]: prev[size] ?? '' }))
    }
  }

  const totalStock = sizes.reduce((sum, s) => sum + (Number(stock[s]) || 0), 0)

  const onSubmitHandler = async (e) => {
    e.preventDefault()

    if (!catalog[category] || !catalog[category].includes(subCategory)) {
      toast.error('Please choose a category and sub category')
      return
    }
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
      // The stock when this form was opened. The server applies only the
      // difference, so items sold while the form was open stay sold.
      if (isEdit && product.stock) formData.append('stockBase', JSON.stringify(product.stock))
      formData.append('bestseller', bestseller ? 'true' : 'false')
      formData.append('hidden', shown ? 'false' : 'true')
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
                  <img src={productImage(preview, 300)} alt={key} className="h-full w-full object-cover" />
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

      {configError && <p className="text-sm text-red-600">{configError}</p>}
      {oldCategory && (
        <p className="max-w-md rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          This product is in the old category "{oldCategory}{product?.subCategory ? ` / ${product.subCategory}` : ''}". Choose a new category and sub category before saving.
        </p>
      )}
      <div className="flex flex-wrap gap-4">
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600" htmlFor="category">Category</label>
          <select id="category" value={catalog[category] ? category : ''} onChange={(e) => chooseCategory(e.target.value)}
            disabled={!config}
            className="rounded border border-gray-300 px-3 py-2 outline-none focus:border-gray-500">
            <option value="" disabled>{config ? 'Choose…' : 'Loading…'}</option>
            {Object.keys(catalog).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600" htmlFor="subCategory">Sub Category</label>
          <select id="subCategory" value={subOptions.includes(subCategory) ? subCategory : ''} onChange={(e) => setSubCategory(e.target.value)}
            disabled={subOptions.length === 0}
            className="rounded border border-gray-300 px-3 py-2 outline-none focus:border-gray-500">
            <option value="" disabled>{subOptions.length ? 'Choose…' : 'Choose a category first'}</option>
            {subOptions.map((sc) => <option key={sc} value={sc}>{sc}</option>)}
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
        {oldSizes.length > 0 && (
          <p className="mt-1 text-xs text-amber-700">{oldSizes.join(', ')} {oldSizes.length === 1 ? 'is' : 'are'} no longer offered: click to remove before saving.</p>
        )}
        <p className="mt-1 text-xs text-gray-400">Use "{oneSize}" for accessories and free-size items. It can't be combined with other sizes.</p>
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
          <p className="mt-1 text-xs text-gray-400">Total: {totalStock}. A size with 0 shows as out of stock in the store.{isEdit && ' Anything sold while this page is open is still taken off: only your changes are applied.'}</p>
        </div>
      )}

      <div className="flex items-center gap-2">
        <input id="bestseller" type="checkbox" checked={bestseller} onChange={() => setBestseller((prev) => !prev)} className="h-4 w-4" />
        <label htmlFor="bestseller" className="text-sm font-medium text-gray-600">Add to bestseller</label>
      </div>

      <div className="flex items-center gap-2">
        <input id="shown" type="checkbox" checked={shown} onChange={() => setShown((prev) => !prev)} className="h-4 w-4" />
        <label htmlFor="shown" className="text-sm font-medium text-gray-600">Show in store</label>
        {!shown && <span className="text-xs text-gray-500">Hidden: customers can't see or buy it. Stock and reviews are kept.</span>}
      </div>

      <button type="submit" disabled={loading || !config}
        className="w-40 rounded bg-black py-2.5 text-white transition hover:bg-gray-800 disabled:opacity-60">
        {loading ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Product'}
      </button>
    </form>
  )
}

export default ProductForm
