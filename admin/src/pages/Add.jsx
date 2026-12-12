import ProductForm from '../components/ProductForm'

const Add = ({ token }) => {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold text-gray-800">Add New Product</h1>
      <ProductForm token={token} />
    </div>
  )
}

export default Add
