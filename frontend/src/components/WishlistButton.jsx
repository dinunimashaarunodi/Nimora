import React, { useContext } from 'react'
import { ShopContext } from '../context/ShopContext'

const Heart = ({ filled }) => (
  <svg viewBox='0 0 24 24' className='w-5 h-5' aria-hidden='true'
    fill={filled ? 'currentColor' : 'none'} stroke='currentColor' strokeWidth='1.8' strokeLinejoin='round'>
    <path d='M12 20.5s-7.5-4.6-9.3-9.4C1.6 8 3.4 4.5 7 4.5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.6 0 5.4 3.5 4.3 6.6-1.8 4.8-9.3 9.4-9.3 9.4z' />
  </svg>
)

// "icon": round button on product cards. "full": bordered button with text,
// next to ADD TO CART on the product page.
const WishlistButton = ({ productId, variant = 'icon' }) => {
  const { isInWishlist, toggleWishlist } = useContext(ShopContext)
  const saved = isInWishlist(productId)
  const label = saved ? 'Remove from wishlist' : 'Save to wishlist'

  const onClick = (event) => {
    // Cards are links: don't open the product when the heart is tapped
    event.preventDefault()
    event.stopPropagation()
    toggleWishlist(productId)
  }

  if (variant === 'full') {
    return (
      <button type='button' onClick={onClick} aria-pressed={saved}
        className={`w-full sm:w-auto flex items-center justify-center gap-2 border px-6 py-3 text-sm transition-colors ${saved ? 'border-rose-300 text-rose-600' : 'border-gray-300 text-gray-700 hover:border-gray-800'}`}>
        <Heart filled={saved} />
        {saved ? 'SAVED' : 'SAVE'}
      </button>
    )
  }

  return (
    <button type='button' onClick={onClick} aria-pressed={saved} aria-label={label} title={label}
      className={`absolute top-2 right-2 rounded-full bg-white/90 p-1.5 shadow-sm transition-colors ${saved ? 'text-rose-600' : 'text-gray-600 hover:text-black'}`}>
      <Heart filled={saved} />
    </button>
  )
}

export default WishlistButton
