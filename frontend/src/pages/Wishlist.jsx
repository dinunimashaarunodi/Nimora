import React, { useContext, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ShopContext } from '../context/ShopContext'
import Title from '../components/Title'
import ProductItem from '../components/ProductItem'
import usePageMeta from '../utils/usePageMeta'

const Wishlist = () => {
  usePageMeta('My wishlist')
  const { token, navigate, wishlist, products, productsLoaded } = useContext(ShopContext)

  useEffect(() => {
    if (!token) navigate('/login')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  // Keep the saved order (newest first); skip products that were removed
  const items = wishlist.map((id) => products.find((p) => p._id === id)).filter(Boolean)

  return (
    <div className='border-t pt-14'>
      <div className='text-2xl mb-6'>
        <Title text1={'MY'} text2={' WISHLIST'} />
      </div>
      {!productsLoaded && <p className='text-gray-500'>Loading…</p>}
      {productsLoaded && items.length === 0 && (
        <div className='py-6 text-gray-500'>
          <p>Nothing saved yet. Tap the ♡ on any product to keep it here for later.</p>
          <Link to='/collection' className='inline-block mt-4 underline'>Browse the collection</Link>
        </div>
      )}
      <div className='grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 gap-y-6'>
        {items.map((item) => (
          <ProductItem key={item._id} id={item._id} name={item.name} image={item.image} price={item.price} />
        ))}
      </div>
    </div>
  )
}

export default Wishlist
