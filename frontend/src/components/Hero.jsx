import React from 'react'
import { assets } from '../assets/assets'

const Hero = () => {
  return (
    <div className='overflow-hidden'>
      <img
        className='block h-auto w-full object-cover'
        src={assets.hero_img}
        width={1672}
        height={941}
        fetchPriority='high'
        alt='Nimora - Live Your Story'
      />
    </div>
  )
}

export default Hero