import { createContext, useEffect, useState } from "react";
import React from "react";
import { toast } from "react-toastify";
import { useNavigate } from 'react-router-dom'
import axios from 'axios'

export const ShopContext = createContext();

const backendUrl = import.meta.env.VITE_BACKEND_URL

// Same limit as MAX_QUANTITY_PER_LINE in backend/config/shop.js
const MAX_QUANTITY_PER_ITEM = 20

const ShopContextProvider = (props) => {

    const currency = 'Rs. ';
    // Display only: the server adds its own DELIVERY_FEE (backend/config/shop.js).
    // Keep the two values the same.
    const delivery_fee = 350;
    const [search, setSearch] = useState('');
    const [showSearch, setShowSearch] = useState(false);
    const [cartItems, setCartItems] = useState({});
    const [products, setProducts] = useState([]);
    const [token, setToken] = useState(localStorage.getItem('token') || '');
    const navigate = useNavigate();

    // Returns true if the item was added, so the page can show feedback.
    const addToCart = async (itemId, size) => {

        if (!size) {
            toast.error('Please select a size');
            return false;
        }

        const current = cartItems[itemId]?.[size] || 0;
        if (current >= MAX_QUANTITY_PER_ITEM) {
            toast.error(`You can add at most ${MAX_QUANTITY_PER_ITEM} of one item`);
            return false;
        }

        let cartData = structuredClone(cartItems);
        cartData[itemId] = { ...cartData[itemId], [size]: current + 1 };
        setCartItems(cartData);

        // Show the result straight away; the server is updated in the background
        toast.success(
            <span className='flex items-center justify-between gap-3'>
                <span>Added to cart (size {size})</span>
                <button type='button' onClick={() => navigate('/cart')} className='underline font-medium whitespace-nowrap'>
                    View cart
                </button>
            </span>
        );

        if (token) {
            try {
                await axios.post(backendUrl + '/api/cart/add', { itemId, size }, { headers: { token } })
            } catch (error) {
                handleCartSyncError(error)
            }
        }
        return true;
    }

    // The server refused the change (e.g. quantity limit): show why, and
    // reload the saved cart so the screen matches what the server has.
    const handleCartSyncError = (error) => {
        console.log(error)
        toast.error(error.response?.data?.message || 'Could not sync cart, please try again')
        if (token) getUserCart(token)
    }


    const getCartCount = () => {
        let totalCount = 0;
        for (const items in cartItems) {
            // Don't count products that no longer exist in the store
            if (!products.some((product) => product._id === items)) continue;
            for (const item in cartItems[items]) {
                if (cartItems[items][item] > 0) {
                    totalCount += cartItems[items][item];
                }
            }
        }
        return totalCount;
    }

    const updateQuantity = async (itemId, size, quantity) => {
        let cartData = structuredClone(cartItems);
        if (!cartData[itemId]) cartData[itemId] = {};
        if (quantity > 0) {
            cartData[itemId][size] = quantity;
        } else {
            delete cartData[itemId][size];
            if (Object.keys(cartData[itemId]).length === 0) delete cartData[itemId];
        }
        setCartItems(cartData);

        if (token) {
            try {
                await axios.post(backendUrl + '/api/cart/update', { itemId, size, quantity }, { headers: { token } })
            } catch (error) {
                handleCartSyncError(error)
            }
        }
    }

    const getCartAmount = () => {
        let totalAmount = 0;
        for (const items in cartItems) {
            let itemInfo = products.find((product) => product._id === items);
            for (const item in cartItems[items]) {
                if (cartItems[items][item] > 0 && itemInfo) {
                    totalAmount += itemInfo.price * cartItems[items][item];
                }
            }
        }
        return totalAmount;
    }

    const getProductsData = async () => {
        try {
            const response = await axios.get(backendUrl + '/api/product/list')
            if (response.data.success) {
                setProducts(response.data.products)
            } else {
                toast.error(response.data.message)
            }
        } catch (error) {
            console.log(error)
            toast.error('Could not load products')
        }
    }

    const getUserCart = async (userToken) => {
        try {
            const response = await axios.post(backendUrl + '/api/cart/get', {}, { headers: { token: userToken } })
            if (response.data.success) {
                setCartItems(response.data.cartData)
            }
        } catch (error) {
            console.log(error)
        }
    }

    const logout = () => {
        setToken('')
        localStorage.removeItem('token')
        setCartItems({})
        navigate('/login')
    }

    useEffect(() => {
        getProductsData()
    }, [])

    useEffect(() => {
        if (!token && localStorage.getItem('token')) {
            setToken(localStorage.getItem('token'))
        }
        if (token) {
            getUserCart(token)
        }
    }, [token])

    const value = {
        products, currency, delivery_fee,
        search, setSearch, showSearch, setShowSearch,
        cartItems, addToCart, setCartItems,
        getCartCount, updateQuantity,
        getCartAmount, navigate,
        backendUrl, token, setToken, logout
    }

    return (
        <ShopContext.Provider value={value}>
            {props.children}
        </ShopContext.Provider>
    )
}

export default ShopContextProvider;
