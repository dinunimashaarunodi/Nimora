import React, { useContext, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom';
import { ShopContext } from '../context/ShopContext';
import { stockFor, isSoldOut } from '../utils/stock';
import RelatedProducts from '../components/RelatedProducts';
import usePageMeta from '../utils/usePageMeta'
import WishlistButton from '../components/WishlistButton'
import ProductReviews from '../components/ProductReviews'
import { Stars } from '../components/Stars'
import { productImage } from '../utils/image'

// Show "Only N left" at or below this number
const LOW_STOCK = 5;

const Product = () => {

  const {productId} =useParams();
  const {products,productsLoaded,currency,addToCart}=useContext(ShopContext);
  const [productData,setProductData] =useState(false);
  const [tab, setTab] = useState('description');
  const [reviewSummary, setReviewSummary] = useState(null);

  const openReviews = () => {
    setTab('reviews');
    setTimeout(() => document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  // Another product: start on its description, or on its reviews when the
  // link ends in #reviews (e.g. "Write a review" on an order)
  useEffect(() => {
    setReviewSummary(null);
    if (window.location.hash === '#reviews') openReviews();
    else setTab('description');
  }, [productId]);
  usePageMeta(productData ? productData.name : '', productData ? productData.description : undefined);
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
    const item = products.find((product)=>product._id===productId);
    setProductData(item || false);
    // Keep the chosen picture when the same product's data refreshes
    if (item && !item.image.includes(image)) setImage(item.image[0]);
  }

  useEffect(()=>{
    fetchProductData();
  },[productId,products])

  const soldOut = isSoldOut(productData);
  const selectedStock = size ? stockFor(productData,size) : Infinity;

  if (!productData) {
    return (
      <div className='border-t-2 py-24 text-center text-gray-500'>
        {!productsLoaded
          ? <p>Loading product…</p>
          : <>
              <p className='text-lg text-gray-700'>This product is no longer available.</p>
              <Link to='/collection' className='inline-block mt-4 underline'>Browse the collection</Link>
            </>}
      </div>
    );
  }

  return (
    <div className='border-t-2 pt-10 transition-opacity ease-in duration-500 opacity-100'>
      {/*----------prduct data*/}
      <div className='flex gap-12 sm:gap-12 flex-col sm:flex-row'>
      {/*----------prduct images*/}
        <div className='flex-1 flex flex-col-reverse gap-3 sm:flex-row'>
          <div className='flex sm:flex-col overflow-x-auto sm:overflow-y-scroll justify-between sm:justify-normal sm:w-[18.7%] w-full'>
          {
            productData.image.map((item,index)=>(
                <img  onClick={()=>setImage(item)} src={productImage(item, 300)} key={index} className='w-[24%] sm:w-full sm:mb-3 flex-shrink-0 cursor-pointer' alt=''/>
            ))

          }
            
          </div>
          <div className='w-full sm:w-[80%]'>
            <img  className='w-full h-auto' src={productImage(image, 1200)} alt={productData.name}/>

          </div>
        </div>
        {/*--------product info */}
        <div className="flex-1">
          <h1 className='font-medium text-2xl mt-2'>{productData.name}</h1>
          {(() => {
            const count = reviewSummary ? reviewSummary.count : productData.ratingCount || 0
            const average = reviewSummary ? reviewSummary.average : productData.ratingAverage || 0
            return count > 0 && (
              <a href='#reviews' onClick={(e) => { e.preventDefault(); openReviews(); }} className='flex items-center gap-2 mt-2 text-sm text-gray-600'>
                <Stars rating={average} />
                <span>{average.toFixed(1)} ({count} {count === 1 ? 'review' : 'reviews'})</span>
              </a>
            )
          })()}
          <p className='mt-5 text-3xl font-medium'>{currency}{productData.price}</p>
          <p className='mt-5 text-gray-500 md:w-4/5'>{productData.description}</p>
          <div className="flex flex-col gap-4 my-8">
            <p>Select Size{size && <span className='text-gray-500'>: {size}</span>}</p>
            <div className='flex flex-wrap gap-2'>
              {productData.sizes.map((item)=>{
                const outOfStock = stockFor(productData,item)===0;
                return (
                  <button
                    type='button'
                    key={item}
                    disabled={outOfStock}
                    title={outOfStock ? 'Out of stock' : undefined}
                    onClick={()=>{ setSize(item); setSizeError(false); }}
                    aria-pressed={item===size}
                    className={`border py-2 px-4 min-w-12 transition-colors ${outOfStock
                      ? 'bg-gray-50 border-gray-200 text-gray-300 line-through cursor-not-allowed'
                      : item===size
                        ? 'bg-black text-white border-black'
                        : 'bg-gray-100 border-gray-200 hover:border-gray-500'}`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
            {sizeError && <p className='text-sm text-red-600'>Please select a size</p>}
            {size && selectedStock <= LOW_STOCK && <p className='text-sm text-orange-600'>Only {selectedStock} left in size {size}</p>}
          </div>
          <button
            type='button'
            onClick={handleAddToCart}
            disabled={soldOut}
            className={`w-full sm:w-auto px-8 py-3 text-sm text-white transition-colors ${soldOut
              ? 'bg-gray-400 cursor-not-allowed'
              : justAdded ? 'bg-green-700' : 'bg-black hover:bg-gray-800 active:bg-gray-700'}`}
          >
            {soldOut ? 'SOLD OUT' : justAdded ? '✓ ADDED TO CART' : 'ADD TO CART'}
          </button>
          <div className='mt-3 sm:inline-block sm:mt-0 sm:ml-3'>
            <WishlistButton productId={productData._id} variant='full' />
          </div>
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
          {[['description', 'Description'], ['reviews', `Reviews (${reviewSummary ? reviewSummary.count : productData.ratingCount || 0})`]].map(([key, label]) => (
            <button key={key} type='button' onClick={() => setTab(key)}
              className={`border px-5 py-3 text-sm ${tab === key ? 'font-semibold text-gray-900' : 'text-gray-500 hover:text-gray-800'}`}>
              {label}
            </button>
          ))}
        </div>
        {tab === 'description' ? (
          <div className='flex flex-col gap-4 border px-6 py-6 text-sm text-gray-500 whitespace-pre-line'>
            <p>{productData.description}</p>
          </div>
        ) : (
          <ProductReviews productId={productData._id} onSummary={setReviewSummary} />
        )}
      </div>
      {/*display related products*/}
      <RelatedProducts productId={productData._id} category={productData.category} subCategory={productData.subCategory}/>

    </div>
  )
}

export default Product