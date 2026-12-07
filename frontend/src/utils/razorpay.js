import api from '../services/api';

function loadRazorpayScript() {
    return new Promise((resolve) => {
        if (window.Razorpay) {
            resolve(true);
            return;
        }
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.async = true;
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
    });
}

export async function startSubscriptionCheckout({ planPayload = null, onSuccess, onError }) {
    try {
        const loaded = await loadRazorpayScript();
        if (!loaded) {
            throw new Error('Failed to load Razorpay Checkout SDK. Check your internet connection.');
        }

        const orderRes = await api.post('/billing/create-order', planPayload || {});
        const {
            order_id,
            amount_paise,
            currency,
            key_id,
            shop_name,
            owner_email,
            plan_label,
        } = orderRes.data;

        const options = {
            key: key_id,
            amount: amount_paise,
            currency: currency || 'INR',
            name: 'ChhotaShop POS & ERP',
            description: plan_label || 'ChhotaShop Subscription License',
            order_id,
            prefill: {
                name: shop_name || '',
                email: owner_email || '',
            },
            theme: {
                color: '#ea580c',
            },
            handler: async (response) => {
                try {
                    const verifyRes = await api.post('/billing/verify-payment', {
                        razorpay_order_id: response.razorpay_order_id,
                        razorpay_payment_id: response.razorpay_payment_id,
                        razorpay_signature: response.razorpay_signature,
                    });
                    onSuccess?.(verifyRes.data);
                } catch (verifyErr) {
                    onError?.(verifyErr.response?.data?.detail || 'Payment verification failed');
                }
            },
            modal: {
                ondismiss: () => {
                    onError?.('Payment cancelled');
                },
            },
        };

        const rzp = new window.Razorpay(options);
        rzp.on('payment.failed', (resp) => {
            onError?.(resp.error?.description || 'Payment failed');
        });
        rzp.open();
    } catch (err) {
        onError?.(err.response?.data?.detail || err.message || 'Unable to start Razorpay checkout');
    }
}

export async function startYearlySubscriptionCheckout(args) {
    return startSubscriptionCheckout(args);
}
