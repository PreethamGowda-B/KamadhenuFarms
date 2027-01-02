import React from 'react';
import Link from 'next/link';

export const metadata = {
  title: 'Privacy Policy | Kamadhenu Honey Farms',
  description: 'Privacy Policy for Kamadhenu Honey Farms Bangalore.',
};

export default function PrivacyPage() {
  return (
    <div style={{ width: '100%', maxWidth: 840, overflowWrap: 'anywhere', margin: '40px auto', padding: '0 24px', fontFamily: 'system-ui, -apple-system, sans-serif', color: '#2d3748', lineHeight: 1.7 }}>
      <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#b8860b', fontWeight: 600, textDecoration: 'none', marginBottom: 24 }}>
        ← Back to Kamadhenu Honey Farms
      </Link>
      
      <h1 style={{ fontSize: '2rem', color: '#1a202c', marginBottom: 8 }}>Privacy Policy</h1>
      <p style={{ color: '#718096', fontSize: '0.9rem', marginBottom: 32 }}>Last Updated: January 2027</p>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontSize: '1.25rem', color: '#2d3748', marginBottom: 12 }}>1. Information We Collect</h2>
        <p>When you visit or place an order on Kamadhenu Honey Farms (<b>kamadhenuhoneyfarms.in</b>), we collect personal information necessary to fulfill your order and deliver your honey:</p>
        <ul style={{ paddingLeft: 20, marginTop: 8 }}>
          <li><b>Customer Details:</b> Name, mobile phone number, and email address.</li>
          <li><b>Delivery Address:</b> Street address, city, state, postal pincode, and landmark.</li>
          <li><b>Payment Information:</b> Payment transactions are processed directly and securely through PCI-DSS compliant payment gateways (Cashfree Payments). We do not store your complete card details or UPI PIN on our servers.</li>
        </ul>
      </section>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontSize: '1.25rem', color: '#2d3748', marginBottom: 12 }}>2. How We Use Your Information</h2>
        <p>Your information is used strictly to:</p>
        <ul style={{ paddingLeft: 20, marginTop: 8 }}>
          <li>Process, package, and dispatch your order.</li>
          <li>Send order updates, tracking information, and delivery confirmations via SMS, WhatsApp, or email.</li>
          <li>Provide customer service and address inquiries.</li>
          <li>Detect and prevent fraudulent transactions.</li>
        </ul>
      </section>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontSize: '1.25rem', color: '#2d3748', marginBottom: 12 }}>3. Data Protection & Sharing</h2>
        <p>We do not sell, rent, or trade your personal data to third parties. For shipping, your delivery details are shared with trusted logistics partners (such as Shiprocket and regional express couriers) solely for the purpose of doorstep order delivery.</p>
      </section>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontSize: '1.25rem', color: '#2d3748', marginBottom: 12 }}>4. Cookies & Security</h2>
        <p>We use essential session cookies for shopping cart preferences. All communication between your device and our website is protected using industry-standard SSL/TLS encryption.</p>
        <p>With your permission, we use Google Analytics on the public shop and product pages to understand page visits, product interest, cart and checkout activity, and WhatsApp inquiry clicks. For fully paid online orders, we may also send a pseudonymous transaction identifier, public product information, quantities, order value and delivery fee to Google Analytics via our server. We do not include customer names, phone numbers, email addresses, addresses, WhatsApp message text, payment credentials, order-access tokens or payment IDs in these Analytics events. Google Analytics may use cookies to measure traffic. The Google tag is not loaded on private order-confirmation pages, and advertising personalization is disabled in this integration. You can allow or decline analytics and change your choice via Privacy preferences at the bottom of the shop.</p>
        <p>You may choose to submit a product review after a delivered, fully paid purchase. Published reviews display your first name, rating, comment and optional photo. We verify your purchase privately and do not display your contact details or order number. Reviews may be moderated for privacy, spam, abuse and relevance. Please do not include sensitive information in your comment or photo; you may contact us to request removal.</p>
        <p>Google Customer Reviews is a separate, optional review invitation on the confirmed order page. If you provide a valid email at checkout, Google may receive your order reference, checkout email, delivery country and estimated delivery date to display its invitation. Google may place or read cookies, use web beacons or similar technologies in connection with the program. You can manage cookies in your browser settings. Google sends the review survey only if you opt in through its invitation; declining does not affect your order. See <a href="https://policies.google.com/privacy" rel="noreferrer">Google's privacy policy</a>. We do not provide payment credentials or order-access tokens to the review module.</p>
        <p>Separately, if you allow advertising, we use Meta Pixel and (when configured) Meta Conversions API to measure Facebook and Instagram advertising. Meta may receive public page URLs, referrer, browser and cookie identifiers, IP address through browser requests, public product IDs, quantities, and purchase values. We send a pseudonymous event ID for a verified paid order, not customer names, email, phone, address, payment credentials, order-access tokens or payment IDs. We do not enable automatic advanced matching. You may decline or withdraw advertising consent separately from analytics through Privacy preferences. The Meta Pixel is not installed on private order-confirmation pages. For details see <a href="https://www.facebook.com/privacy/policy/" rel="noreferrer">Meta's privacy policy</a>.</p>
      </section>

      <section style={{ marginTop: 36, padding: 20, background: '#f7fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
        <h3 style={{ fontSize: '1.1rem', marginBottom: 8 }}>Contact Us</h3>
        <p style={{ margin: 0 }}>If you have any questions regarding our Privacy Policy or your personal information, contact us at:</p>
        <p style={{ margin: '8px 0 0' }}><b>Kamadhenu Honey Farms</b></p>
        <p style={{ margin: 0 }}>Email: contact@kamadhenuhoneyfarms.in / thepreethu01@gmail.com</p>
        <p style={{ margin: 0 }}>Phone: +91 9980114675 / +91 9535134351</p>
      </section>
    </div>
  );
}

