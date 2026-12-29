import { createContext, useEffect, useState } from "react";
import React from "react";
import { toast } from "react-toastify";
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import { stockFor, notEnoughStockMessage } from '../utils/stock'

export const ShopContext = createContext();

const backendUrl = import.meta.env.VITE_BACKEND_URL

// A guest's cart is kept in the browser so it survives a refresh, and is
// merged into the saved cart when they log in.
const GUEST_CART_KEY = 'guestCart'

const readGuestCart = () => {
    try {
        const saved = JSON.parse(localStorage.getItem(GUEST_CART_KEY))
        return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
    } catch {
        return {}
    }
}

const ShopContextProvider = (props) => {

    const currency = 'Rs. ';
    // Defaults until /api/config answers; the server is the source of truth
    const [delivery_fee, setDeliveryFee] = useState(350);
    // Categories and their sub-categories, from the backend (backend/config/shop.js)
    const [catalog, setCatalog] = useState({});
    // Sri Lanka's 25 districts, for the delivery address (from the backend)
    const [districts, setDistricts] = useState([]);
    const [maxQuantity, setMaxQuantity] = useState(20);
    const [search, setSearch] = useState('');
    const [showSearch, setShowSearch] = useState(false);
    const [token, setToken] = useState(localStorage.getItem('token') || '');
    const [cartItems, setCartItems] = useState(() => (localStorage.getItem('token') ? {} : readGuestCart()));
    const [products, setProducts] = useState([]);
    const [productsLoaded, setProductsLoaded] = useState(false);
    const [productsError, setProductsError] = useState(false);
    const navigate = useNavigate();

    const findProduct = (itemId) => products.find((product) => product._id === itemId);

    // Returns true if the item was added, so the page can show feedback.
    const addToCart = async (itemId, size) => {

        if (!size) {
            toast.error('Please select a size');
            return false;
        }

        const current = cartItems[itemId]?.[size] || 0;
        if (current >= maxQuantity) {
            toast.error(`You can add at most ${maxQuantity} of one item`);
            return false;
        }

        const product = findProduct(itemId);
        const available = stockFor(product, size);
        if (current + 1 > available) {
            toast.error(notEnoughStockMessage(product?.name || 'This item', size, available));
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

    // The server refused the change (e.g. stock or quantity limit): show why,
    // and reload the saved cart so the screen matches what the server has.
    const handleCartSyncError = (error) => {
        console.log(error)
        if (error.response?.status === 401) return handleExpiredLogin();
        toast.error(error.response?.data?.message || 'Could not sync cart, please try again')
        if (token) getUserCart(token)
    }

    // The saved login no longer works (expired, or made by an older backend)
    const handleExpiredLogin = () => {
        setToken('')
        localStorage.removeItem('token')
        setCartItems({})
        toast.info('Please log in again.', { toastId: 'login-expired' })
    }

    const getCartCount = () => {
        let totalCount = 0;
        for (const items in cartItems) {
            // Don't count products that no longer exist in the store
            if (!findProduct(items)) continue;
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
            let itemInfo = findProduct(items);
            for (const item in cartItems[items]) {
                if (cartItems[items][item] > 0 && itemInfo) {
                    totalAmount += itemInfo.price * cartItems[items][item];
                }
            }
        }
        return totalAmount;
    }

    const getProductsData = async () => {
        setProductsError(false)
        try {
            const response = await axios.get(backendUrl + '/api/product/list')
            if (response.data.success) {
                setProducts(response.data.products)
            } else {
                toast.error(response.data.message)
                setProductsError(true)
            }
        } catch (error) {
            console.log(error)
            setProductsError(true)
        } finally {
            setProductsLoaded(true)
        }
    }

    const getShopConfig = async () => {
        try {
            const response = await axios.get(backendUrl + '/api/config')
            if (response.data.success) {
                setDeliveryFee(response.data.deliveryFee)
                setMaxQuantity(response.data.maxQuantityPerLine)
                if (response.data.catalog) setCatalog(response.data.catalog)
                if (response.data.districts) setDistricts(response.data.districts)
            }
        } catch (error) {
            // Keep the defaults
            console.log(error)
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
            if (error.response?.status === 401) handleExpiredLogin()
        }
    }

    // After login: add what the visitor put in the cart as a guest
    const mergeGuestCart = async (userToken, guestCart) => {
        try {
            const response = await axios.post(backendUrl + '/api/cart/merge', { cartData: guestCart }, { headers: { token: userToken } })
            if (response.data.success) {
                setCartItems(response.data.cartData)
            }
        } catch (error) {
            console.log(error)
            if (error.response?.status === 401) return handleExpiredLogin()
            getUserCart(userToken)
        }
    }

    const logout = () => {
        setToken('')
        localStorage.removeItem('token')
        setCartItems({})
        setWishlist([])
        navigate('/login')
    }

    // ---------- Wishlist (saved on the account, so it needs a login) ----------
    const [wishlist, setWishlist] = useState([]) // product IDs, newest first

    const loadWishlist = async (userToken) => {
        try {
            const response = await axios.get(backendUrl + '/api/user/wishlist', { headers: { token: userToken } })
            if (response.data.success) setWishlist(response.data.wishlist)
        } catch (error) {
            console.log(error)
        }
    }

    const isInWishlist = (productId) => wishlist.includes(productId)

    const toggleWishlist = async (productId) => {
        if (!token) {
            toast.info('Log in to save items to your wishlist', { toastId: 'wishlist-login' })
            navigate('/login')
            return
        }
        const wasSaved = wishlist.includes(productId)
        // Show the change straight away; undo it if the server refuses
        setWishlist((prev) => (wasSaved ? prev.filter((id) => id !== productId) : [productId, ...prev]))
        try {
            const response = await axios.post(backendUrl + '/api/user/wishlist/toggle', { productId }, { headers: { token } })
            if (response.data.success) {
                setWishlist(response.data.wishlist)
                toast.success(response.data.message, { toastId: 'wishlist', autoClose: 1500 })
            }
        } catch (error) {
            setWishlist((prev) => (wasSaved ? [productId, ...prev] : prev.filter((id) => id !== productId)))
            if (error.response?.status === 401) return handleExpiredLogin()
            toast.error(error.response?.data?.message || 'Could not update your wishlist')
        }
    }

    useEffect(() => {
        if (token) loadWishlist(token)
        else setWishlist([])
    }, [token])

    useEffect(() => {
        getProductsData()
        getShopConfig()
    }, [])

    // Logged out: keep the guest cart in the browser
    useEffect(() => {
        if (!token) localStorage.setItem(GUEST_CART_KEY, JSON.stringify(cartItems))
    }, [cartItems, token])

    // Logged in: load the saved cart, merging any guest cart into it first
    useEffect(() => {
        if (!token) return
        const guestCart = readGuestCart()
        localStorage.removeItem(GUEST_CART_KEY)
        if (Object.keys(guestCart).length > 0) {
            mergeGuestCart(token, guestCart)
        } else {
            getUserCart(token)
        }
    }, [token])

    const value = {
        products, productsLoaded, productsError, reloadProducts: getProductsData,
        currency, delivery_fee, maxQuantity, catalog, districts,
        search, setSearch, showSearch, setShowSearch,
        cartItems, addToCart, setCartItems,
        getCartCount, updateQuantity,
        getCartAmount, navigate,
        backendUrl, token, setToken, logout, handleExpiredLogin,
        wishlist, isInWishlist, toggleWishlist
    }

    return (
        <ShopContext.Provider value={value}>
            {props.children}
        </ShopContext.Provider>
    )
}

export default ShopContextProvider;
