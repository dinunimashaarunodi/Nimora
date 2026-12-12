const Navbar = ({ setToken }) => {
  const logout = () => {
    setToken('')
    localStorage.removeItem('token')
  }

  return (
    <div className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3 sm:px-8">
      <p className="text-lg font-semibold tracking-tight text-gray-800">
        Nimora <span className="text-gray-400">Admin</span>
      </p>
      <button
        onClick={logout}
        className="rounded-full bg-gray-800 px-4 py-1.5 text-sm text-white transition hover:bg-black sm:px-6 sm:py-2"
      >
        Logout
      </button>
    </div>
  )
}

export default Navbar
