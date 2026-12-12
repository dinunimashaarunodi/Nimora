import React from 'react'
import Title from '../components/Title'
import { assets } from '../assets/assets'
import NewsletterBox from '../components/NewsletterBox'
import { business } from '../business'

const Contact = () => {
  return (
    <div>
      <div className='text-center text-2xl pt-10 border-t'>
        <Title text1={'CONTACT'} text2={' US'}/>

      </div>
      <div className='my-10 flex flex-col justify-center md:flex-row gap-10 mb-28'>
        <img className='w-full md:max-w-[480px]' src={assets.contact_img} alt=''/>
        <div className='flex flex-col justify-center items-start gap-6'>
          <p className='font-semibold text-xl text-gray-600'>Our Store</p>
          <p className='text-gray-500'>
            {business.address.map((line) => (
              <React.Fragment key={line}>{line}<br/></React.Fragment>
            ))}
          </p>
          <p className='text-gray-500'>
            Tel: <a href={business.phoneLink} className='hover:text-black'>{business.phone}</a><br/>
            Email: <a href={`mailto:${business.email}`} className='hover:text-black break-all'>{business.email}</a>
          </p>
          <p className='text-gray-500 max-w-sm'>
            Questions about sizes, your order or an exchange? Call or email us and we'll be happy to help.
          </p>
        </div>

      </div>
      <NewsletterBox/>
    </div>
  )
}

export default Contact
