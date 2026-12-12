import { useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { backendUrl } from '../config'

// Newsletter sign-ups. To send a newsletter, download the list and import it
// into an email service (e.g. Brevo → Contacts → Import).
const Subscribers = ({ token }) => {
  const [subscribers, setSubscribers] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)

  const fetchSubscribers = async () => {
    try {
      const response = await axios.get(`${backendUrl}/api/newsletter/list`, { headers: { token } })
      if (response.data.success) {
        setSubscribers(response.data.subscribers)
        setTotal(response.data.total)
      } else {
        toast.error(response.data.message)
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    } finally {
      setLoading(false)
    }
  }

  const remove = async (sub) => {
    if (!window.confirm(`Remove ${sub.email} from the newsletter list?`)) return
    try {
      const response = await axios.post(`${backendUrl}/api/newsletter/remove`, { id: sub._id }, { headers: { token } })
      toast.success(response.data.message)
      fetchSubscribers()
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    }
  }

  const downloadCsv = () => {
    const rows = [['email', 'subscribed'], ...subscribers.map((s) => [s.email, new Date(s.createdAt).toISOString().slice(0, 10)])]
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `nimora-subscribers-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(subscribers.map((s) => s.email).join(', '))
      toast.success('Emails copied')
    } catch {
      toast.error('Could not copy. Use "Download CSV" instead.')
    }
  }

  useEffect(() => {
    fetchSubscribers()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-800">Newsletter subscribers ({total})</h1>
        {subscribers.length > 0 && (
          <div className="flex gap-2 text-sm">
            <button onClick={copyAll} className="rounded border border-gray-300 bg-white px-3 py-1.5 text-gray-700 hover:bg-gray-100">Copy all emails</button>
            <button onClick={downloadCsv} className="rounded bg-gray-800 px-3 py-1.5 text-white">Download CSV</button>
          </div>
        )}
      </div>

      {loading && <p className="text-gray-400">Loading...</p>}
      {!loading && subscribers.length === 0 && (
        <p className="text-gray-400">No subscribers yet. People who use the newsletter box on the store appear here.</p>
      )}

      {subscribers.length > 0 && (
        <div className="overflow-x-auto rounded border border-gray-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
              <tr>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Subscribed</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {subscribers.map((sub) => (
                <tr key={sub._id} className="border-b border-gray-100 last:border-0">
                  <td className="px-4 py-2.5 break-all text-gray-800">{sub.email}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap text-gray-500">{new Date(sub.createdAt).toLocaleDateString('en-GB')}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button onClick={() => remove(sub)} className="rounded px-2 py-1 text-gray-400 hover:bg-red-50 hover:text-red-600">Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default Subscribers
