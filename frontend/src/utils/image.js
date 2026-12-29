// Product photos are stored on Cloudinary at full size. This asks Cloudinary
// for a copy sized for where it is shown, in the best format the phone
// supports (WebP/AVIF) and at "auto" quality: often 10–20 times smaller,
// so pages load fast on mobile data and use less of the free plan.
// Other addresses (e.g. local pictures) are returned unchanged.
export const productImage = (url, width = 600) => {
  if (typeof url !== 'string' || !url.includes('res.cloudinary.com/') || !url.includes('/image/upload/')) return url
  // Already has sizing (e.g. called twice): leave it
  if (/\/image\/upload\/[^/]*\b(w_|f_auto)/.test(url)) return url
  return url.replace('/image/upload/', `/image/upload/f_auto,q_auto,c_limit,w_${width}/`)
}
