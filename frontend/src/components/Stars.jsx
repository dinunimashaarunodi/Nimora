import React from 'react'

const Star = ({ fill, size }) => (
  <svg viewBox='0 0 20 20' width={size} height={size} aria-hidden='true'>
    <defs>
      <linearGradient id={`star-${fill}`}>
        <stop offset={`${fill}%`} stopColor='#f59e0b' />
        <stop offset={`${fill}%`} stopColor='#e5e7eb' />
      </linearGradient>
    </defs>
    <path fill={`url(#star-${fill})`} d='M10 1.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L10 14.8l-5.2 2.8 1-5.8L1.5 7.7l5.9-.8z' />
  </svg>
)

// Shows a rating like 4.3 as stars (partly filled). Read-only.
export const Stars = ({ rating = 0, size = 16 }) => (
  <span className='inline-flex' role='img' aria-label={`${rating} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => {
      const fill = Math.round(Math.max(0, Math.min(1, rating - (n - 1))) * 100)
      return <Star key={n} fill={fill} size={size} />
    })}
  </span>
)

// Clickable 1–5 stars for writing a review.
export const StarPicker = ({ value, onChange }) => (
  <div className='flex gap-1' role='radiogroup' aria-label='Your rating'>
    {[1, 2, 3, 4, 5].map((n) => (
      <button key={n} type='button' role='radio' aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
        onClick={() => onChange(n)} className='p-0.5'>
        <Star fill={n <= value ? 100 : 0} size={28} />
      </button>
    ))}
  </div>
)
