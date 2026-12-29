import { useEffect, useState } from 'react'
import axios from 'axios'
import { backendUrl } from '../config'

// The shop's categories, sizes and fees come from the backend
// (backend/config/shop.js), so they are written in one place only.
// Loaded once per visit and shared by every page that asks.
let cached = null
let pending = null

const load = () => {
  if (!pending) {
    pending = axios.get(`${backendUrl}/api/config`)
      .then((response) => {
        if (!response.data?.success || !response.data.catalog) throw new Error('Could not load shop settings')
        cached = response.data
        return cached
      })
      .catch((error) => {
        pending = null // allow a retry
        throw error
      })
  }
  return pending
}

const useShopConfig = () => {
  const [config, setConfig] = useState(cached)
  const [error, setError] = useState('')

  useEffect(() => {
    if (cached) return
    let alive = true
    load()
      .then((c) => alive && setConfig(c))
      .catch(() => alive && setError('Could not load categories and sizes from the server. Refresh the page to try again.'))
    return () => { alive = false }
  }, [])

  return { config, error }
}

export default useShopConfig
