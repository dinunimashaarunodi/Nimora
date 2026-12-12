import React, { useContext } from 'react'
import { ShopContext } from '../context/ShopContext'
import { isSoldOut } from '../utils/stock'
import {Link} from 'react-router-dom'

const ProductItem = ({id,image,name,price}) => {

    const {currency,products} =useContext(ShopContext);
    const soldOut = isSoldOut(products.find((product)=>product._id===id));
  return (
    <Link className='text-gray-700 cursor-pointer' to={`/product/${id}`}>
        <div className='overflow-hidden relative'>
            <img  className={`hover:scale-110 transition ease-in-out ${soldOut ? 'opacity-60' : ''}`} src={image[0]} alt={name}/>
            {soldOut && <span className='absolute top-2 left-2 bg-white/90 text-gray-800 text-[10px] sm:text-xs font-semibold px-2 py-1'>SOLD OUT</span>}
        </div>
        <p className='pt-3 pb-1 text-sm'>{name}</p>
        <p className='text-sm font-medium'>{currency}{price}</p>

    </Link>
  )
}

export default ProductItem
