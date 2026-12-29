// 1250 -> "1,250.00"
export const formatMoney = (value) =>
  Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// The order's number, e.g. "NIM-1001". Orders made before numbers existed
// show the end of their database ID instead, e.g. "#5F3A9C21".
export const orderNumber = (order) =>
  order?.orderNumber || `#${String(order?._id ?? order ?? '').slice(-8).toUpperCase()}`

export const formatDate = (timestamp) =>
  new Date(timestamp).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

// Tailwind classes for each order status
export const statusStyle = (status) => ({
  'Order Placed': 'bg-blue-50 text-blue-700',
  'Packing': 'bg-amber-50 text-amber-700',
  'Shipped': 'bg-indigo-50 text-indigo-700',
  'Out for delivery': 'bg-purple-50 text-purple-700',
  'Delivered': 'bg-green-50 text-green-700',
  'Cancelled': 'bg-gray-100 text-gray-500',
}[status] || 'bg-gray-100 text-gray-700')
