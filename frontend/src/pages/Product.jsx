import React, { useContext, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom';
import { ShopContext } from '../context/ShopContext';
import RelatedProducts from '../components/RelatedProducts';

const Product = () => {

  const {productId} =useParams();
  const {products,currency,addToCart}=useContext(ShopContext);
  const [productData,setProductData] =useState(false);
  const [image,setImage]=useState('');
  const [size,setSize]=useState('');
  const [sizeError,setSizeError]=useState(false);
  const [justAdded,setJustAdded]=useState(false);
  const addedTimer=useRef(null);

  const handleAddToCart = async ()=>{
    if (!size) {
      setSizeError(true);
      return;
    }
    const added = await addToCart(productData._id,size);
    if (added) {
      // Briefly turn the button green so the click is clearly confirmed
      setJustAdded(true);
      clearTimeout(addedTimer.current);
      addedTimer.current = setTimeout(()=>setJustAdded(false), 1500);
    }
  }

  useEffect(()=>()=>clearTimeout(addedTimer.current),[]);

  // Moving to another product: clear the size choice from the previous one
  useEffect(()=>{
    setSize('');
    setSizeError(false);
  },[productId]);

  const fetchProductData = async ()=>{
    products.map((item)=>{
      if (item._id===productId){
        setProductData(item)
        setImage(item.image[0])
        return null;

      }

    })
  }

  useEffect(()=>{
    fetchProductData();
  },[productId,products])


  return productData? (
    <div className='border-t-2 pt-10 transition-opacity ease-in duration-500 opacity-100'>
      {/*----------prduct data*/}
      <div className='flex gap-12 sm:gap-12 flex-col sm:flex-row'>
      {/*----------prduct images*/}
        <div className='flex-1 flex flex-col-reverse gap-3 sm:flex-row'>
          <div className='flex sm:flex-col overflow-x-auto sm:overflow-y-scroll justify-between sm:justify-normal sm:w-[18.7%] w-full'>
          {
            productData.image.map((item,index)=>(
                <img  onClick={()=>setImage(item)} src={item} key={index} className='w-[24%] sm:w-full sm:mb-3 flex-shrink-0 cursor-pointer' alt=''/>
            ))

          }
            
          </div>
          <div className='w-full sm:w-[80%]'>
            <img  className='w-full h-auto' src={image} alt=''/>

          </div>
        </div>
        {/*--------product info */}
        <div className="flex-1">
          <h1 className='font-medium text-2xl mt-2'>{productData.name}</h1>
          <p className='mt-5 text-3xl font-medium'>{currency}{productData.price}</p>
          <p className='mt-5 text-gray-500 md:w-4/5'>{productData.description}</p>
          <div className="flex flex-col gap-4 my-8">
            <p>Select Size{size && <span className='text-gray-500'>: {size}</span>}</p>
            <div className='flex flex-wrap gap-2'>
              {productData.sizes.map((item)=>(
                <button
                  type='button'
                  key={item}
                  onClick={()=>{ setSize(item); setSizeError(false); }}
                  aria-pressed={item===size}
                  className={`border py-2 px-4 min-w-12 transition-colors ${item===size
                    ? 'bg-black text-white border-black'
                    : 'bg-gray-100 border-gray-200 hover:border-gray-500'}`}
                >
                  {item}
                </button>
              ))}
            </div>
            {sizeError && <p className='text-sm text-red-600'>Please select a size</p>}
          </div>
          <button
            type='button'
            onClick={handleAddToCart}
            className={`w-full sm:w-auto px-8 py-3 text-sm text-white transition-colors ${justAdded ? 'bg-green-700' : 'bg-black hover:bg-gray-800 active:bg-gray-700'}`}
          >
            {justAdded ? '✓ ADDED TO CART' : 'ADD TO CART'}
          </button>
          <hr className='mt-8 sm:w-4/5'/>
          <div  className='text-sm text-gray-500 mt-5 flex flex-col gap-1'>
            <p>100% Original Product</p>
            <p>Cash on delivery is available on this product.</p>
            <p>Easy return and exchange policy within 7 days.</p>

          </div>
        </div>
      </div>
      {/*description section*/}
      <div className='mt-20'>
        <div className='flex'>
          <b className='border px-5 py-3 text-sm'>Description</b>
        </div>
        <div className='flex flex-col gap-4 border px-6 py-6 text-sm text-gray-500 whitespace-pre-line'>
          <p>{productData.description}</p>
        </div>
      </div>
      {/*display related products*/}
      <RelatedProducts productId={productData._id} category={productData.category} subCategory={productData.subCategory}/>

    </div>
  ):<div className='opacity-0'></div>
}

export default Product