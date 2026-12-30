import React, { useEffect } from 'react'
import { Link } from 'react-router-dom'
import usePageMeta from '../utils/usePageMeta'

// Shown for any address the store doesn't have (a mistyped or old link)
const NotFound = () => {
  usePageMeta('Page not found')

  // Keep this page out of Google
  useEffect(() => {
    const tag = document.createElement('meta')
    tag.setAttribute('name', 'robots')
    tag.setAttribute('content', 'noindex')
    document.head.appendChild(tag)
    return () => tag.remove()
  }, [])

  return (
    <div className='border-t py-20 text-center'>
      <p className='text-5xl font-medium text-gray-300'>404</p>
      <h1 className='mt-4 text-2xl text-gray-800'>Page not found</h1>
      <p className='mt-2 text-gray-500'>This page doesn&apos;t exist or has moved. The item may no longer be available.</p>
      <div className='mt-8 flex flex-col sm:flex-row gap-3 justify-center'>
        <Link to='/collection' className='bg-black text-white px-8 py-3 text-sm active:bg-gray-700'>
          SHOP THE COLLECTION
        </Link>
        <Link to='/' className='border border-black px-8 py-3 text-sm'>
          GO TO HOME
        </Link>
      </div>
    </div>
  )
}

export default NotFound
