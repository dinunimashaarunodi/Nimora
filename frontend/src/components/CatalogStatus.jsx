import React, { useContext } from 'react'
import { ShopContext } from '../context/ShopContext'

// Shown instead of a product grid while products load, if loading failed,
// or when the store has no products yet. Renders nothing when there are
// products to show.
const CatalogStatus = ({ count, emptyText = 'Our new collection is coming soon. Please check back shortly!' }) => {
  const { productsLoaded, productsError, reloadProducts } = useContext(ShopContext)

  if (!productsLoaded) {
    return (
      <p className='py-10 text-center text-gray-500'>
        Loading products… <span className='block text-xs mt-1'>The first visit can take up to a minute.</span>
      </p>
    )
  }
  if (productsError) {
    return (
      <div className='py-10 text-center text-gray-500'>
        <p>We couldn't load the products.</p>
        <button type='button' onClick={reloadProducts} className='mt-3 border border-gray-800 px-4 py-2 text-sm text-gray-800 hover:bg-gray-800 hover:text-white'>
          Try again
        </button>
      </div>
    )
  }
  if (count === 0) {
    return <p className='py-10 text-center text-gray-500'>{emptyText}</p>
  }
  return null
}

export default CatalogStatus
