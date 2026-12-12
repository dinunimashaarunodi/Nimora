import { useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { backendUrl } from '../config'

const sizeOptions = ['S', 'M', 'L', 'XL', 'XXL']

const emptyImages = { image1: null, image2: null, image3: null, image4: null }

const Add = ({ token }) => {
  const [images, setImages] = useState(emptyImages)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('Men')
  const [subCategory, setSubCategory] = useState('Topwear')
  const [price, setPrice] = useState('')
  const [sizes, setSizes] = useState([])
  const [bestseller, setBestseller] = useState(false)
  const [loading, setLoading] = useState(false)

  const toggleSize = (size) => {
    setSizes((prev) =>
      prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size],
    )
  }

  const handleImageChange = (key, file) => {
    setImages((prev) => ({ ...prev, [key]: file }))
  }

  const resetForm = () => {
    setImages(emptyImages)
    setName('')
    setDescription('')
    setCategory('Men')
    setSubCategory('Topwear')
    setPrice('')
    setSizes([])
    setBestseller(false)
  }

  const onSubmitHandler = async (e) => {
    e.preventDefault()

    if (sizes.length === 0) {
      toast.error('Please select at least one size')
      return
    }
    if (!images.image1 && !images.image2 && !images.image3 && !images.image4) {
      toast.error('Please upload at least one image')
      return
    }

    setLoading(true)
    try {
      const formData = new FormData()
      formData.append('name', name)
      formData.append('description', description)
      formData.append('price', price)
      formData.append('category', category)
      formData.append('subCategory', subCategory)
      formData.append('sizes', JSON.stringify(sizes))
      formData.append('bestseller', bestseller ? 'true' : 'false')

      if (images.image1) formData.append('image1', images.image1)
      if (images.image2) formData.append('image2', images.image2)
      if (images.image3) formData.append('image3', images.image3)
      if (images.image4) formData.append('image4', images.image4)

      const response = await axios.post(`${backendUrl}/api/product/add`, formData, {
        headers: { token },
      })

      if (response.data.success) {
        toast.success(response.data.message)
        resetForm()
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
      <h1 className="text-xl font-semibold text-gray-800">Add New Product</h1>

      <div>
        <p className="mb-2 text-sm font-medium text-gray-600">Upload Images</p>
        <div className="flex flex-wrap gap-3">
          {Object.keys(emptyImages).map((key) => (
            <label
              key={key}
              htmlFor={key}
              className="flex h-24 w-24 cursor-pointer items-center justify-center overflow-hidden rounded border border-dashed border-gray-300 bg-white hover:border-gray-500"
            >
              {images[key] ? (
                <img
                  src={URL.createObjectURL(images[key])}
                  alt={key}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-2xl text-gray-300">+</span>
              )}
              <input
                type="file"
                id={key}
                accept="image/*"
                hidden
                onChange={(e) => handleImageChange(key, e.target.files[0])}
              />
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium text-gray-600" htmlFor="name">
          Product Name
        </label>
        <input
          id="name"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Type here"
          className="max-w-md rounded border border-gray-300 px-3 py-2 outline-none focus:border-gray-500"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium text-gray-600" htmlFor="description">
          Product Description
        </label>
        <textarea
          id="description"
          required
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Write product description here"
          rows={4}
          className="max-w-md rounded border border-gray-300 px-3 py-2 outline-none focus:border-gray-500"
        />
      </div>

      <div className="flex flex-wrap gap-4">
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600" htmlFor="category">
            Category
          </label>
          <select
            id="category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded border border-gray-300 px-3 py-2 outline-none focus:border-gray-500"
          >
            <option value="Men">Men</option>
            <option value="Women">Women</option>
            <option value="Kids">Kids</option>
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600" htmlFor="subCategory">
            Sub Category
          </label>
          <select
            id="subCategory"
            value={subCategory}
            onChange={(e) => setSubCategory(e.target.value)}
            className="rounded border border-gray-300 px-3 py-2 outline-none focus:border-gray-500"
          >
            <option value="Topwear">Topwear</option>
            <option value="Bottomwear">Bottomwear</option>
            <option value="Winterwear">Winterwear</option>
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-600" htmlFor="price">
            Price (Rs.)
          </label>
          <input
            id="price"
            type="number"
            min="0"
            step="0.01"
            required
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="25"
            className="w-32 rounded border border-gray-300 px-3 py-2 outline-none focus:border-gray-500"
          />
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-gray-600">Sizes</p>
        <div className="flex flex-wrap gap-2">
          {sizeOptions.map((size) => (
            <button
              type="button"
              key={size}
              onClick={() => toggleSize(size)}
              className={`rounded border px-4 py-1.5 text-sm transition ${
                sizes.includes(size)
                  ? 'border-gray-800 bg-gray-800 text-white'
                  : 'border-gray-300 bg-white text-gray-600 hover:border-gray-500'
              }`}
            >
              {size}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <input
          id="bestseller"
          type="checkbox"
          checked={bestseller}
          onChange={() => setBestseller((prev) => !prev)}
          className="h-4 w-4"
        />
        <label htmlFor="bestseller" className="text-sm font-medium text-gray-600">
          Add to bestseller
        </label>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-40 rounded bg-black py-2.5 text-white transition hover:bg-gray-800 disabled:opacity-60"
      >
        {loading ? 'Adding...' : 'Add Product'}
      </button>
    </form>
  )
}

export default Add
