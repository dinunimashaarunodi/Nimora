import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import axios from 'axios'
import { ToastContainer, toast } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'

import Navbar from './components/Navbar'
import Sidebar from './components/Sidebar'
import Login from './pages/Login'
import Add from './pages/Add'
import List from './pages/List'
import Orders from './pages/Orders'
import Edit from './pages/Edit'
import Messages from './pages/Messages'
import Subscribers from './pages/Subscribers'
import Dashboard from './pages/Dashboard'
import Discounts from './pages/Discounts'
import Reviews from './pages/Reviews'

const App = () => {
  const [token, setToken] = useState(localStorage.getItem('token') || '')

  useEffect(() => {
    if (token) {
      localStorage.setItem('token', token)
    }
  }, [token])

  // Expired or invalid session: the API answers 401 to a request that sent
  // a token. Log out so the admin sees the login screen instead of a dashboard
  // where every action fails.
  useEffect(() => {
    const interceptor = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error?.response?.status === 401 && error.config?.headers?.token) {
          localStorage.removeItem('token')
          setToken('')
          toast.error('Your session has expired. Please log in again.', { toastId: 'session-expired' })
        }
        return Promise.reject(error)
      },
    )
    return () => axios.interceptors.response.eject(interceptor)
  }, [])

  return (
    <div className="min-h-screen bg-gray-50">
      <ToastContainer position="top-right" autoClose={3000} />
      {token === '' ? (
        <Login setToken={setToken} />
      ) : (
        <>
          <Navbar setToken={setToken} />
          <div className="flex">
            <Sidebar />
            <div className="min-w-0 flex-1 p-4 sm:p-8">
              <Routes>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<Dashboard token={token} />} />
                <Route path="/add" element={<Add token={token} />} />
                <Route path="/list" element={<List token={token} />} />
                <Route path="/edit/:id" element={<Edit token={token} />} />
                <Route path="/messages" element={<Messages token={token} />} />
                <Route path="/subscribers" element={<Subscribers token={token} />} />
                <Route path="/orders" element={<Orders token={token} />} />
                <Route path="/discounts" element={<Discounts token={token} />} />
                <Route path="/reviews" element={<Reviews token={token} />} />
              </Routes>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export default App
