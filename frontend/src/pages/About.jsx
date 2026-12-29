import React from 'react'
import Title from '../components/Title'
import { assets } from '../assets/assets'
import NewsletterBox from '../components/NewsletterBox'
import usePageMeta from '../utils/usePageMeta'

const About = () => {
  usePageMeta('About us')
  return (
    <div>
      <div className='text-2xl text-center pt-8 border-t'>
        <Title text1={'ABOUT'} text2={' US'}/>
      </div>
      <div className='my-10 flex flex-col md:flex-row gap-16'>
        <img className='w-full md:max-w-[450px]' src={assets.about_img} loading='lazy' alt=''/>
        <div className='flex flex-col justify-center gap-6 md:w-2/4 text-gray-600'>
          <p>Nimora is a clothing store from Morawaka, Sri Lanka, made for people who want to look good and feel comfortable every day. We bring together everyday essentials and standout pieces for women, from tops, dresses and sarees to bags, jewellery and scarves, in fabrics that suit our warm climate and styles that last beyond a single season.</p>
          <p>Every piece in our collection is chosen with care, from soft cotton tops and flowing dresses to sarees for special days and the accessories that finish a look. We look closely at the fabric, the stitching and the fit, so that what arrives at your door is something you will reach for again and again.</p>
          <b className='text-gray-800'>Our Mission</b>
          <p>Our mission at Nimora is to make good clothing easy to find: well made, fairly priced, and delivered to your door, so every customer can dress with comfort and confidence.</p>
        </div>

      </div>
      <div className='text-xl py-4'>
        <Title text1={'WHY'} text2={' CHOOSE US'}/>

      </div>
      <div className='flex flex-col md:flex-row text-sm mb-20'>
        <div className='border px-10 md:px-16 py-8 sm:py-20 flex flex-col gap-5'>
          <b>Quality Assurance:</b>
          <p className='text-gray-600'>We choose every garment for its fabric, stitching and fit, so it looks good, feels good and lasts.</p>
        </div>
        <div className='border px-10 md:px-16 py-8 sm:py-20 flex flex-col gap-5'>
          <b>Convenience:</b>
          <p className='text-gray-600'>Browse the collection, pick your size and order in a few clicks, then pay with cash when your order arrives.</p>
        </div>
        <div className='border px-10 md:px-16 py-8 sm:py-20 flex flex-col gap-5'>
          <b>Exceptional Customer Service:</b>
          <p className='text-gray-600'>Not sure about a size or need help with an order? Call or email us and we'll gladly help you find the right fit.</p>
        </div>

      </div>

      <NewsletterBox/>
    </div>
  )
}

export default About
