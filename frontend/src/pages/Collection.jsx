import React, { useContext, useEffect, useState } from 'react'
import { ShopContext } from '../context/ShopContext'
import { assets } from '../assets/assets';
import Title from '../components/Title';
import ProductItem from '../components/ProductItem';
import CatalogStatus from '../components/CatalogStatus';
import usePageMeta from '../utils/usePageMeta'

const Collection = () => {
  usePageMeta('Shop the collection', "Browse Nimora's women's clothing and accessories: tops, dresses, skirts and pants, sarees, bags, jewellery and scarves. Cash on delivery across Sri Lanka.")

  const {products,search,showSearch,catalog}=useContext(ShopContext);
  const [showFilter,setShowFilter]=useState(false)
  const [filterProducts,setFilterProducts]=useState([]);
  const [category,setCategory]= useState([]);
  const [subCategory,setSubCategory] =useState([]);
  // Sub-categories to offer: those of the chosen categories (or all of them)
  const typeOptions = (category.length ? category : Object.keys(catalog)).flatMap((c) => catalog[c] || [])
  const [sortType,setSortType]=useState('relevent')

  const toggleCategory =(e)=>{
    const value = e.target.value
    const next = category.includes(value) ? category.filter(item=>item !== value) : [...category, value]
    setCategory(next)
    // Keep only types that are still shown for the chosen categories
    const shown = (next.length ? next : Object.keys(catalog)).flatMap((c) => catalog[c] || [])
    setSubCategory(prev=>prev.filter(sc=>shown.includes(sc)))
  }

  const toggleSubCategory=(e)=>{
    if(subCategory.includes(e.target.value)){
      setSubCategory(prev=>prev.filter(item=>item !== e.target.value))
    }
    else{
      setSubCategory(prev=>[...prev,e.target.value])
    }
  }

  const applyFilter = () =>{

    let productsCopy =products.slice();
     
    if(showSearch && search){
      productsCopy=productsCopy.filter(item=> item.name?.toLowerCase().includes(search.toLowerCase()))
    }

    if(category.length >0){
      productsCopy =productsCopy.filter(item=>category.includes(item.category));
    }
    
    if (subCategory.length >0){
      productsCopy=productsCopy.filter(item=>subCategory.includes(item.subCategory));
    }
    setFilterProducts(productsCopy)
  }

  const sortProduct=()=>{
    let fpCopy=filterProducts.slice();
    switch(sortType){
      case'low-high':
        setFilterProducts(fpCopy.sort((a,b)=>(a.price-b.price)));
        break;

      case'high-low':
        setFilterProducts(fpCopy.sort((a,b)=>(b.price-a.price)));
        break;

      default:
        applyFilter();
        break;
    }
  }
  
  useEffect(()=>{
    applyFilter();
  },[category,subCategory,search,showSearch,products])


  useEffect(()=>{
    sortProduct();
  },[sortType])



  return (
    <div className='flex flex-col sm:flex-row gap-1 sm:gap-10 pt-10 border-t'>
      {/*filter options */}
      <div className='min-w-60'>
        <p  onClick={()=>setShowFilter(!showFilter)} className='my-2 text-xl flex items-center cursor-pointer gap-2'>FILTERS
          <img className={`h-3 sm:hidden  ${showFilter? 'rotate-90':''}`} src={assets.dropdown_icon} alt=''/>
        </p>
          
        {/*cetegory filter */}
        <div  className={`border border-gray-300 pl-5 py-3 mt-6 ${showFilter ? 'block' : 'hidden sm:block'}`}>
          <p className='mb-3 text-sm font-medium'>CATEGORIES</p>
          <div className='flex flex-col gap-2 text-sm font-light text-gray-700'>
            {Object.keys(catalog).map((c) => (
              <label key={c} className='flex gap-2 cursor-pointer'>
                <input className='w-3' type='checkbox' value={c} checked={category.includes(c)} onChange={toggleCategory}/>{c}
              </label>
            ))}
          </div>

        </div>
        {/*subcategory filter */}
        <div  className={`border border-gray-300 pl-5 py-3 my-5 ${showFilter ?'block':'hidden sm:block'}`}>
          <p className='mb-3 text-sm font-medium'>TYPE</p>
          <div className='flex flex-col gap-2 text-sm font-light text-gray-700'>
            {typeOptions.map((sc) => (
              <label key={sc} className='flex gap-2 cursor-pointer'>
                <input className='w-3' type='checkbox' value={sc} checked={subCategory.includes(sc)} onChange={toggleSubCategory}/>{sc}
              </label>
            ))}
          </div>

        </div>

      </div>
    {/*Right Side */}
    <div className='flex-1'>
      <div className='flex justify-between text-base sm:text-2xl mb-4'>
        <Title text1={'ALL '} text2={'COLLECTIONS'}/>
        {/*product Sort */}
        <select  onChange={(e)=>setSortType(e.target.value)} className='border-2 border-gray-300 text-sm px-2'>
          <option value="relavent">Sort by:Relavent</option>
          <option value="low-high">Sort by:Low to High</option>
          <option value="high-low">Sort by:High to Low</option>
        </select>
      </div>
      <CatalogStatus
        count={filterProducts.length}
        emptyText={products.length === 0
          ? 'Our new collection is coming soon. Please check back shortly!'
          : 'No products match your filters.'}
      />
      {/*map products */}
      <div className='grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 gap-y-6'>
        {
          filterProducts.map((item,index)=>(
            <ProductItem key={index} name={item.name} id={item._id} price={item.price} image={item.image}/>
          ))
        }

      </div>
    </div>
    </div>
  )
}

export default Collection