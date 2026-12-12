import { useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { backendUrl } from '../config'

// Messages sent through the store's Contact page.
const Messages = ({ token }) => {
  const [messages, setMessages] = useState([])
  const [unread, setUnread] = useState(0)
  const [loading, setLoading] = useState(true)
  const [showUnreadOnly, setShowUnreadOnly] = useState(false)

  const fetchMessages = async () => {
    try {
      const response = await axios.get(`${backendUrl}/api/contact/list`, { headers: { token } })
      if (response.data.success) {
        setMessages(response.data.messages)
        setUnread(response.data.unread)
      } else {
        toast.error(response.data.message)
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    } finally {
      setLoading(false)
    }
  }

  const setRead = async (msg, read) => {
    try {
      await axios.post(`${backendUrl}/api/contact/read`, { id: msg._id, read }, { headers: { token } })
      fetchMessages()
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    }
  }

  const remove = async (msg) => {
    if (!window.confirm(`Delete the message from ${msg.name}? This can't be undone.`)) return
    try {
      const response = await axios.post(`${backendUrl}/api/contact/remove`, { id: msg._id }, { headers: { token } })
      toast.success(response.data.message)
      fetchMessages()
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    }
  }

  useEffect(() => {
    fetchMessages()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const shown = showUnreadOnly ? messages.filter((m) => !m.read) : messages

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-800">
          Messages {unread > 0 && <span className="ml-1 rounded-full bg-blue-600 px-2 py-0.5 text-xs text-white">{unread} new</span>}
        </h1>
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input type="checkbox" checked={showUnreadOnly} onChange={(e) => setShowUnreadOnly(e.target.checked)} />
          Only new
        </label>
      </div>

      {loading && <p className="text-gray-400">Loading...</p>}
      {!loading && shown.length === 0 && (
        <p className="text-gray-400">{messages.length === 0 ? 'No messages yet. They appear here when customers use the Contact page.' : 'No new messages'}</p>
      )}

      {shown.map((msg) => (
        <div key={msg._id} className={`rounded border bg-white p-4 ${msg.read ? 'border-gray-200' : 'border-blue-300'}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="text-sm">
              <p className="font-medium text-gray-800">
                {!msg.read && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-blue-600" />}
                {msg.name}
              </p>
              <p className="text-gray-600">
                <a href={`mailto:${msg.email}`} className="underline break-all">{msg.email}</a>
                {msg.phone && <> · <a href={`tel:${msg.phone}`} className="underline">{msg.phone}</a></>}
              </p>
            </div>
            <p className="text-xs text-gray-400">{new Date(msg.createdAt).toLocaleString('en-GB')}</p>
          </div>
          <p className="mt-3 whitespace-pre-wrap text-sm text-gray-700">{msg.message}</p>
          <div className="mt-3 flex gap-2 text-sm">
            <a href={`mailto:${msg.email}?subject=${encodeURIComponent('Re: your message to Nimora')}`}
              className="rounded bg-gray-800 px-3 py-1 text-white">Reply by email</a>
            <button onClick={() => setRead(msg, !msg.read)} className="rounded border border-gray-300 px-3 py-1 text-gray-600 hover:bg-gray-100">
              Mark as {msg.read ? 'new' : 'read'}
            </button>
            <button onClick={() => remove(msg)} className="rounded px-3 py-1 text-gray-400 hover:bg-red-50 hover:text-red-600">Delete</button>
          </div>
        </div>
      ))}
    </div>
  )
}

export default Messages
