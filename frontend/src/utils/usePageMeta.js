import { useEffect } from 'react'

const SHOP = 'Nimora'
const DEFAULT_DESCRIPTION =
  "Shop women's clothing and accessories from Nimora, Sri Lanka: tops, dresses, sarees, bags and jewellery. Cash on delivery."

const setMeta = (attr, key, content) => {
  let tag = document.head.querySelector(`meta[${attr}="${key}"]`)
  if (!tag) {
    tag = document.createElement('meta')
    tag.setAttribute(attr, key)
    document.head.appendChild(tag)
  }
  tag.setAttribute('content', content)
}

const setCanonical = (href) => {
  let link = document.head.querySelector('link[rel="canonical"]')
  if (!link) {
    link = document.createElement('link')
    link.setAttribute('rel', 'canonical')
    document.head.appendChild(link)
  }
  link.setAttribute('href', href)
}

// Sets the browser tab title and the description Google shows for this page.
// Google runs JavaScript, so it sees these; WhatsApp/Facebook previews of
// product pages come from the backend instead (see frontend/vercel.json).
const usePageMeta = (title, description = DEFAULT_DESCRIPTION) => {
  useEffect(() => {
    const fullTitle = title ? `${title} | ${SHOP}` : `${SHOP} – Women's clothing and accessories`
    const text = String(description || DEFAULT_DESCRIPTION).replace(/\s+/g, ' ').trim().slice(0, 200)
    document.title = fullTitle
    setMeta('name', 'description', text)
    setMeta('property', 'og:title', fullTitle)
    setMeta('property', 'og:description', text)
    setCanonical(window.location.origin + window.location.pathname)
  }, [title, description])
}

export default usePageMeta
