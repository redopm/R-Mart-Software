import axios from 'axios';
import { auth } from '../firebase';

const api = axios.create({
    baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api',
});

// Add a request interceptor to inject the Firebase token
api.interceptors.request.use(
    async (config) => {
        const user = auth.currentUser;
        if (user) {
            try {
                const token = await user.getIdToken(false);
                config.headers.Authorization = `Bearer ${token}`;
            } catch (tokenError) {
                console.error("Failed to get Firebase ID token:", tokenError);
            }
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// Notify UI when subscription gate returns HTTP 402; do NOT auto-logout on 401
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 402) {
            window.dispatchEvent(
                new CustomEvent('chhotashop:subscription-required', {
                    detail: error.response.data?.detail || {},
                })
            );
        }
        return Promise.reject(error);
    }
);

export default api;
