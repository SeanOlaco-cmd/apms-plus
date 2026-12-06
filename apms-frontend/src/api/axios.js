import axios from 'axios';
import { clearSession, getToken } from '../lib/session';

const api = axios.create({
    // apms-plus: falls back to the local backend, never the live APMS on Railway.
    baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8001/api',
    headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    }
});

// Attach the login token to every request.
api.interceptors.request.use((config) => {
    const token = getToken();
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// If the server no longer accepts our token (expired, or the account was
// replaced or given a new password), clear the session and go to login.
// The login and forgot-password screens are excluded: a 401 there just
// means a wrong password.
api.interceptors.response.use(
    (response) => response,
    (error) => {
        const url = error.config?.url || '';
        const isPublic = url.includes('/login') || url.includes('/forgot-password');
        if (error.response?.status === 401 && !isPublic) {
            clearSession();
            if (window.location.pathname !== '/login') {
                // e.g. the account signed in on another computer, or the admin reset it
                window.location.href = '/login?ended=1';
            }
        }
        return Promise.reject(error);
    }
);

export default api;
