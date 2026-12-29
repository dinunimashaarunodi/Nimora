import React, { useContext, useMemo } from 'react'
import { Link } from 'react-router-dom';
import { ShopContext } from '../context/ShopContext'
import { stockFor } from '../utils/stock'
import Title from '../components/Title';
import { assets } from '../assets/assets';
import CartTotal from '../components/CartTotal';
import usePageMeta from '../utils/usePageMeta'
import { productImage } from '../utils/image'

const Cart = () => {
  usePageMeta('Your cart')

  const{products,productsLoaded,currency,cartItems,updateQuantity,navigate,maxQuantity} =useContext(ShopContext);

  // One line per product + size that still exists in the store
  const lines = useMemo(()=>{
    const result=[];
    for(const itemId in cartItems){
      const product=products.find((p)=>p._id===itemId);
      if (!product) continue; // deleted, or products not loaded yet
      for(const size in cartItems[itemId]){
        const quantity=cartItems[itemId][size];
        if (!(quantity > 0)) continue;
        result.push({ product, size, quantity, available: stockFor(product,size) });
      }
    }
    return result;
  },[cartItems,products]);

  const hasStockProblem = lines.some((line)=>line.quantity > line.available);

  if (productsLoaded && lines.length === 0) {
    return (
      <div className='border-t pt-14 pb-24 text-center'>
        <div className='text-2xl mb-3'><Title text1={'YOUR'} text2={' CART'}/></div>
        <p className='text-gray-500 mt-6'>Your cart is empty.</p>
        <Link to='/collection' className='inline-block mt-6 bg-black text-white text-sm px-8 py-3'>CONTINUE SHOPPING</Link>
      </div>
    );
  }

  return (
    <div className='border-t pt-14'>
      <div className='text-2xl mb-3'>
        <Title text1={'YOUR'} text2={' CART'}/>
      </div>
      {!productsLoaded && <p className='py-6 text-gray-500'>Loading your cart…</p>}
      <div>
        {lines.map(({product,size,quantity,available})=>{
          const limit = Math.min(maxQuantity, available);
          return (
            <div key={`${product._id}-${size}`} className='py-4 border-t border-b text-gray-700 grid grid-cols-[1fr_auto_auto] sm:grid-cols-[4fr_2fr_0.5fr] items-center gap-3 sm:gap-4'>
              <div className='flex items-start gap-4 sm:gap-6'>
                <Link to={`/product/${product._id}`}><img className='w-16 sm:w-20' src={productImage(product.image[0], 200)} loading='lazy' decoding='async' alt={product.name}/></Link>
                <div>
                  <p className='text-sm sm:text-lg font-medium'>{product.name}</p>
                  <div className='flex items-center gap-3 sm:gap-5 mt-2 text-sm sm:text-base'>
                    <p>{currency}{product.price}</p>
                    <p className='px-2 sm:px-3 sm:py-1 border bg-slate-50'>{size}</p>
                  </div>
                  {quantity > available && (
                    <p className='mt-2 text-xs sm:text-sm text-red-600'>
                      {available === 0 ? 'Out of stock. Please remove this item.' : `Only ${available} left. Please reduce the quantity.`}
                    </p>
                  )}
                </div>
              </div>
              <div className='flex items-center border w-fit'>
                <button type='button' aria-label='Decrease quantity' disabled={quantity <= 1}
                  onClick={()=>updateQuantity(product._id,size,quantity-1)}
                  className='px-2 sm:px-3 py-1 disabled:text-gray-300'>−</button>
                <span className='w-7 sm:w-9 text-center text-sm' aria-live='polite'>{quantity}</span>
                <button type='button' aria-label='Increase quantity' disabled={quantity >= limit}
                  onClick={()=>updateQuantity(product._id,size,quantity+1)}
                  className='px-2 sm:px-3 py-1 disabled:text-gray-300'>+</button>
              </div>
              <button type='button' aria-label={`Remove ${product.name} size ${size}`} onClick={()=>updateQuantity(product._id,size,0)} className='mr-2 sm:mr-4'>
                <img className='w-4 sm:w-5' src={assets.bin_icon} alt=''/>
              </button>
            </div>
          )
        })}
      </div>
      <div className='flex justify-end my-20'>
        <div className='w-full sm:w-[450px]'>
          <CartTotal/>
          <div className='w-full text-end'>
            {hasStockProblem && <p className='mt-6 text-sm text-red-600 text-left sm:text-right'>Please fix the items marked in red before checking out.</p>}
            <button type='button' disabled={hasStockProblem || lines.length === 0} onClick={()=>navigate('/place-order')}
              className='w-full sm:w-auto bg-black text-white text-sm my-8 px-8 py-3 disabled:bg-gray-400 disabled:cursor-not-allowed'>
              PROCEED TO CHECKOUT
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Cart
