let scriptPromise = null;

export function loadRazorpayCheckout() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
  return scriptPromise;
}

export async function openRazorpayPaymentModal({ order, user, booking, method = '', upiId = '' }) {
  const keyId = order.key_id || import.meta.env.VITE_RAZORPAY_KEY_ID || '';
  if (order.mode === 'test_sandbox' || !keyId || keyId === 'rzp_test_sandbox') {
    return {
      razorpay_order_id: order.razorpay_order_id || order.order_id,
      razorpay_payment_id: `pay_test_${Date.now()}`,
      razorpay_signature: order.test_signature || 'test_mode_sig',
    };
  }

  const loaded = await loadRazorpayCheckout();
  if (!loaded || !window.Razorpay) {
    throw new Error('Could not load Razorpay Checkout SDK. Check your internet connection.');
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      fn(val);
    };

    const prefill = {
      name: user?.full_name || '',
      email: user?.email || '',
      contact: user?.phone || '',
    };
    if (method) prefill.method = method;
    if (method === 'upi' && upiId && upiId.includes('@')) {
      prefill.vpa = upiId.trim();
    }

    const rzp = new window.Razorpay({
      key: keyId,
      amount: order.amount_paise || order.amount,
      currency: order.currency || 'INR',
      name: 'Meetzy Jagdalpur',
      description: `Escrow for ${booking.occasion} (Booking #${booking.id})`,
      order_id: order.razorpay_order_id || order.order_id,
      prefill,
      theme: { color: '#E85D8F' },
      handler: (response) => {
        finish(resolve, {
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
        });
      },
      modal: {
        ondismiss: () => finish(reject, new Error('Payment cancelled — checkout modal was closed before completion.')),
      },
    });

    rzp.on('payment.failed', (failure) => {
      const desc =
        failure?.error?.description ||
        failure?.error?.reason ||
        'Payment failed at the bank or card gateway. Please try again.';
      finish(reject, new Error(desc));
    });

    rzp.open();
  });
}
