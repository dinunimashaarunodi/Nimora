import { useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'
import { backendUrl, currency } from '../config'

// Discount codes: % off or a fixed amount off the items (never the delivery fee).

const formatMoney = (amount) =>
  `${currency}${Number(amount || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const emptyForm = {
  id: '',
  code: '',
  type: 'percent',
  value: '',
  minOrder: '',
  maxDiscount: '',
  expiresAt: '',
  usageLimit: '',
  perCustomerLimit: '1',
  active: true,
  note: '',
}

// Expiry is stored as the end of that day in Sri Lanka; show it back as YYYY-MM-DD
const toDateInput = (value) => {
  if (!value) return ''
  const d = new Date(new Date(value).getTime() + 5.5 * 60 * 60 * 1000)
  return d.toISOString().slice(0, 10)
}

const Discounts = ({ token }) => {
  const [coupons, setCoupons] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState(emptyForm)
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)

  const fetchCoupons = async () => {
    try {
      const response = await axios.get(`${backendUrl}/api/coupon/list`, { headers: { token } })
      if (response.data.success) setCoupons(response.data.coupons)
      else toast.error(response.data.message)
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchCoupons()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const set = (field) => (e) =>
    setForm((f) => ({ ...f, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const startNew = () => {
    setForm(emptyForm)
    setShowForm(true)
  }

  const startEdit = (c) => {
    setForm({
      id: c._id,
      code: c.code,
      type: c.type,
      value: String(c.value),
      minOrder: c.minOrder ? String(c.minOrder) : '',
      maxDiscount: c.maxDiscount ? String(c.maxDiscount) : '',
      expiresAt: toDateInput(c.expiresAt),
      usageLimit: c.usageLimit ? String(c.usageLimit) : '',
      perCustomerLimit: String(c.perCustomerLimit ?? 1),
      active: c.active,
      note: c.note || '',
    })
    setShowForm(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const save = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const response = await axios.post(`${backendUrl}/api/coupon/save`, { ...form, id: form.id || undefined }, { headers: { token } })
      if (response.data.success) {
        toast.success(response.data.message)
        setShowForm(false)
        setForm(emptyForm)
        fetchCoupons()
      } else {
        toast.error(response.data.message)
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    } finally {
      setSaving(false)
    }
  }

  const toggle = async (c) => {
    try {
      const response = await axios.post(`${backendUrl}/api/coupon/toggle`, { id: c._id, active: !c.active }, { headers: { token } })
      toast.success(response.data.message)
      fetchCoupons()
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    }
  }

  const remove = async (c) => {
    if (!window.confirm(`Delete the code ${c.code}? Customers won't be able to use it any more. Past orders keep their discount.`)) return
    try {
      const response = await axios.post(`${backendUrl}/api/coupon/remove`, { id: c._id }, { headers: { token } })
      toast.success(response.data.message)
      fetchCoupons()
    } catch (error) {
      toast.error(error?.response?.data?.message || error.message)
    }
  }

  const statusOf = (c) => {
    if (!c.active) return { label: 'Off', cls: 'bg-gray-100 text-gray-600' }
    if (c.expired) return { label: 'Expired', cls: 'bg-red-50 text-red-700' }
    if (c.usageLimit && c.usedCount >= c.usageLimit) return { label: 'Used up', cls: 'bg-amber-50 text-amber-800' }
    return { label: 'Active', cls: 'bg-green-50 text-green-700' }
  }

  const input = 'w-full rounded border border-gray-300 px-3 py-2 text-sm'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-800">Discount codes</h1>
          <p className="text-sm text-gray-500">Customers type a code at checkout. Codes take money off the items, never the delivery fee.</p>
        </div>
        {!showForm && (
          <button onClick={startNew} className="rounded bg-gray-800 px-4 py-2 text-sm text-white">+ New code</button>
        )}
      </div>

      {showForm && (
        <form onSubmit={save} className="grid gap-4 rounded border border-gray-200 bg-white p-4 sm:grid-cols-2">
          <h2 className="font-medium text-gray-800 sm:col-span-2">{form.id ? `Edit ${form.code}` : 'New discount code'}</h2>

          <label className="text-sm text-gray-600">
            Code
            <input className={`${input} mt-1 uppercase`} value={form.code} onChange={set('code')} placeholder="e.g. NEWYEAR10" maxLength={20} required />
            <span className="text-xs text-gray-400">3–20 letters, numbers or dashes</span>
          </label>

          <div className="text-sm text-gray-600">
            Type
            <div className="mt-1 flex gap-2">
              {[['percent', '% off'], ['fixed', `${currency}off`]].map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  onClick={() => setForm((f) => ({ ...f, type: value }))}
                  className={`flex-1 rounded border px-3 py-2 ${form.type === value ? 'border-gray-800 bg-gray-800 text-white' : 'border-gray-300 bg-white'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <label className="text-sm text-gray-600">
            {form.type === 'percent' ? 'Percentage off (1–90)' : `Amount off (${currency.trim()})`}
            <input className={`${input} mt-1`} type="number" min="1" max={form.type === 'percent' ? 90 : undefined} step={form.type === 'percent' ? 1 : 0.01} value={form.value} onChange={set('value')} required />
          </label>

          {form.type === 'percent' ? (
            <label className="text-sm text-gray-600">
              Maximum discount ({currency.trim()}, optional)
              <input className={`${input} mt-1`} type="number" min="0" step="0.01" value={form.maxDiscount} onChange={set('maxDiscount')} placeholder="No limit" />
            </label>
          ) : <div className="hidden sm:block" />}

          <label className="text-sm text-gray-600">
            Minimum order ({currency.trim()}, optional)
            <input className={`${input} mt-1`} type="number" min="0" step="0.01" value={form.minOrder} onChange={set('minOrder')} placeholder="No minimum" />
            <span className="text-xs text-gray-400">Items total, before delivery</span>
          </label>

          <label className="text-sm text-gray-600">
            Last day it works (optional)
            <input className={`${input} mt-1`} type="date" value={form.expiresAt} onChange={set('expiresAt')} />
          </label>

          <label className="text-sm text-gray-600">
            Total uses (optional)
            <input className={`${input} mt-1`} type="number" min="0" step="1" value={form.usageLimit} onChange={set('usageLimit')} placeholder="Unlimited" />
          </label>

          <label className="text-sm text-gray-600">
            Uses per customer
            <input className={`${input} mt-1`} type="number" min="0" step="1" value={form.perCustomerLimit} onChange={set('perCustomerLimit')} />
            <span className="text-xs text-gray-400">0 = unlimited</span>
          </label>

          <label className="text-sm text-gray-600 sm:col-span-2">
            Note for yourself (optional)
            <input className={`${input} mt-1`} value={form.note} onChange={set('note')} maxLength={200} placeholder="e.g. Instagram giveaway" />
          </label>

          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input type="checkbox" checked={form.active} onChange={set('active')} /> Turned on
          </label>

          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" disabled={saving} className="rounded bg-gray-800 px-5 py-2 text-sm text-white disabled:opacity-50">
              {saving ? 'Saving...' : 'Save code'}
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="rounded border border-gray-300 px-5 py-2 text-sm">Cancel</button>
          </div>
        </form>
      )}

      {loading && <p className="text-gray-400">Loading...</p>}
      {!loading && coupons.length === 0 && !showForm && (
        <p className="text-gray-400">No discount codes yet. Click "+ New code" to make one.</p>
      )}

      {coupons.map((c) => {
        const status = statusOf(c)
        return (
          <div key={c._id} className="flex flex-col gap-3 rounded border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm">
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-base font-semibold text-gray-800">{c.code}</span>
                <span className={`rounded px-2 py-0.5 text-xs ${status.cls}`}>{status.label}</span>
              </p>
              <p className="mt-1 text-gray-700">
                {c.description}
                {c.minOrder > 0 && ` · orders over ${formatMoney(c.minOrder)}`}
              </p>
              <p className="mt-1 text-gray-500">
                Used {c.usedCount}{c.usageLimit ? ` of ${c.usageLimit}` : ''} times
                {' · '}{c.perCustomerLimit ? `${c.perCustomerLimit} per customer` : 'no per-customer limit'}
                {c.expiresAt && ` · until ${new Date(c.expiresAt).toLocaleDateString('en-GB', { timeZone: 'Asia/Colombo' })}`}
              </p>
              {c.discountGiven > 0 && (
                <p className="mt-1 text-gray-500">Given away {formatMoney(c.discountGiven)} on {formatMoney(c.salesWithCode)} of orders</p>
              )}
              {c.note && <p className="mt-1 italic text-gray-400">{c.note}</p>}
            </div>
            <div className="flex flex-wrap gap-2 text-sm">
              <button onClick={() => toggle(c)} className="rounded border border-gray-300 px-3 py-1.5">{c.active ? 'Turn off' : 'Turn on'}</button>
              <button onClick={() => startEdit(c)} className="rounded border border-gray-300 px-3 py-1.5">Edit</button>
              <button onClick={() => remove(c)} className="rounded border border-red-200 px-3 py-1.5 text-red-600">Delete</button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default Discounts
