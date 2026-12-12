import React, { useContext } from 'react'
import { ShopContext } from '../context/ShopContext'
import Title from './Title';

import { formatMoney } from '../utils/format';

// discount: { code, amount } from a checked discount code (checkout only)
const CartTotal = ({ discount = null }) => {

    const {currency,delivery_fee,getCartAmount}=useContext(ShopContext);
    const subtotal = getCartAmount();
    const discountAmount = discount ? Math.min(discount.amount, subtotal) : 0;
    const total = subtotal === 0 ? 0 : subtotal - discountAmount + delivery_fee;

  return (
    <div className='w-full'>
        <div className='text-2xl'>
            <Title text1={'CART'} text2={' TOTALS'} />
        </div>
        <div className='flex flex-col gap-2 mt-2 text-sm'>
            <div className='flex justify-between'>
                <p>Subtotal</p>
                <p>{currency}{formatMoney(subtotal)}</p>

            </div>
            <hr/>
            {discountAmount > 0 && <>
            <div className='flex justify-between text-green-700'>
                <p>Discount ({discount.code})</p>
                <p>−{currency}{formatMoney(discountAmount)}</p>
            </div>
            <hr/>
            </>}
            <div className='flex justify-between'>
                <p>Shipping Fee</p>
                <p>{currency}{formatMoney(delivery_fee)}</p>
            </div>
            <hr/>
            <div className='flex justify-between'>
                <b>Total</b>
                <b>{currency}{formatMoney(total)}</b>

            </div>
        </div>
    </div>
  )
}

export default CartTotal
