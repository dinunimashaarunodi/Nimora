import { NavLink } from 'react-router-dom'

const links = [
  { to: '/add', label: 'Add Items' },
  { to: '/list', label: 'List Items' },
  { to: '/orders', label: 'Orders' },
]

const Sidebar = () => {
  return (
    <div className="w-16 border-r border-gray-200 bg-white sm:w-56">
      <div className="flex flex-col gap-2 pt-6">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            className={({ isActive }) =>
              `mx-2 rounded px-2 py-2.5 text-sm font-medium transition sm:px-4 ${
                isActive
                  ? 'bg-gray-800 text-white'
                  : 'text-gray-600 hover:bg-gray-100'
              }`
            }
          >
            <span className="hidden sm:inline">{link.label}</span>
            <span className="mx-auto block text-center sm:hidden">
              {link.label.charAt(0)}
            </span>
          </NavLink>
        ))}
      </div>
    </div>
  )
}

export default Sidebar
