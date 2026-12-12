import React from 'react'
import { Link } from 'react-router-dom'
import { assets } from '../assets/assets'
import { business } from '../business'

const Footer = () => {
  return (
    <div>
        <div className='flex flex-col sm:grid grid-cols-[3fr_1fr_1fr] gap-14 my-10 mt-40 text-sm'>
        <div>
            <img src={assets.logo}  className='mb-5 w-32' alt={business.name} />
            <p className='w-full md:w-2/3 text-gray-600'>
                Nimora brings you comfortable, well-made clothing for men, women and kids,
                from everyday essentials to pieces for special days. Proudly based in Morawaka, Sri Lanka.
            </p>
        </div>
        <div>
            <p className='text-xl font-medium mb-5'>COMPANY</p>
            <ul className='flex flex-col gap-1 text-gray-600'>
                <li><Link to='/' className='hover:text-black'>Home</Link></li>
                <li><Link to='/collection' className='hover:text-black'>Collection</Link></li>
                <li><Link to='/about' className='hover:text-black'>About us</Link></li>
                <li><Link to='/contact' className='hover:text-black'>Contact</Link></li>
            </ul>
        </div>
        <div>
           <p className='text-xl font-medium mb-5'>GET IN TOUCH</p>
           <ul className='flex flex-col gap-1 text-gray-600'>
            <li><a href={business.phoneLink} className='hover:text-black'>{business.phone}</a></li>
            <li><a href={`mailto:${business.email}`} className='hover:text-black break-all'>{business.email}</a></li>
            <li>{business.address.join(', ')}</li>
           </ul>
        </div>

    </div>
    <div>
        <hr/>
        <p className='py-5 text-sm text-center'>Copyright © {new Date().getFullYear()} {business.name}. All rights reserved.</p>
    </div>
</div>

  )
}

export default Footer
