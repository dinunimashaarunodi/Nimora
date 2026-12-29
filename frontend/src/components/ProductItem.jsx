import React, { useContext } from 'react'
import { ShopContext } from '../context/ShopContext'
import { isSoldOut } from '../utils/stock'
import {Link} from 'react-router-dom'
import WishlistButton from './WishlistButton'
import { productImage } from '../utils/image'

const ProductItem = ({id,image,name,price}) => {

    const {currency,products} =useContext(ShopContext);
    const product = products.find((p)=>p._id===id);
    const soldOut = isSoldOut(product);
  return (
    <Link className='text-gray-700 cursor-pointer' to={`/product/${id}`}>
        <div className='overflow-hidden relative'>
            <img  className={`hover:scale-110 transition ease-in-out ${soldOut ? 'opacity-60' : ''}`} src={productImage(image[0], 600)} loading='lazy' decoding='async' alt={name}/>
            <WishlistButton productId={id} />
            {soldOut && <span className='absolute top-2 left-2 bg-white/90 text-gray-800 text-[10px] sm:text-xs font-semibold px-2 py-1'>SOLD OUT</span>}
        </div>
        <p className='pt-3 pb-1 text-sm'>{name}</p>
        <p className='text-sm font-medium'>{currency}{price}</p>
        {product?.ratingCount > 0 && (
            <p className='text-xs text-gray-500 mt-0.5'><span className='text-amber-500'>★</span> {product.ratingAverage.toFixed(1)} ({product.ratingCount})</p>
        )}

    </Link>
  )
}

export default ProductItem
