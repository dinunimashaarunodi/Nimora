import React, { useContext } from 'react'
import { ShopContext } from '../context/ShopContext'
import Title from './Title';

// 1250 -> "1,250.00"
const formatMoney = (value) =>
    value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const CartTotal = () => {

    const {currency,delivery_fee,getCartAmount}=useContext(ShopContext);
    const subtotal = getCartAmount();
    const total = subtotal === 0 ? 0 : subtotal + delivery_fee;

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
