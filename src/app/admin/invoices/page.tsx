'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileText,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Settings,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  amountToIndianWords,
  calculateInvoiceItemLineTotal,
  calculateInvoiceTotals,
  INVOICE_PRODUCT_OPTIONS,
  INVOICE_UNIT_OPTIONS,
} from '@/lib/invoiceMath';

interface LineItemDraft {
  productName: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

const DEFAULT_ITEM: LineItemDraft = {
  productName: 'Pure Raw Honey',
  description: '',
  quantity: 1,
  unit: 'kg',
  unitPrice: 449,
};

export default function AdminInvoicesPage() {
  const [activeTab, setActiveTab] = useState<'create' | 'history' | 'settings'>('create');
  const [settings, setSettings] = useState<any>(null);
  const [settingsForm, setSettingsForm] = useState({
    fssaiNumber: '21226010001201',
    gstin: '',
    gstEnabled: false,
    defaultGstRate: 0,
    businessEmail: '',
    upiId: '',
    bankName: '',
    bankAccountName: '',
    bankAccountNumber: '',
    bankIfsc: '',
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Invoice Form State
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [editingInvoiceType, setEditingInvoiceType] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [customerState, setCustomerState] = useState('Karnataka');
  const [customerCity, setCustomerCity] = useState('Bengaluru');
  const [customerPincode, setCustomerPincode] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [items, setItems] = useState<LineItemDraft[]>([{ ...DEFAULT_ITEM }]);
  const [discount, setDiscount] = useState<number>(0);
  const [deliveryCharges, setDeliveryCharges] = useState<number>(0);
  const [taxMode, setTaxMode] = useState<'NONE' | 'EXCLUSIVE' | 'INCLUSIVE'>('NONE');
  const [gstRate, setGstRate] = useState<number>(0);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  // History State
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // PDF Preview Modal
  const [previewInvoice, setPreviewInvoice] = useState<{
    id: string;
    invoiceNumber: string;
  } | null>(null);

  const loadSettings = async () => {
    try {
      const res = await fetch('/api/admin/business-settings');
      const data = await res.json();
      if (data.success && data.settings) {
        setSettings(data.settings);
        setSettingsForm({
          fssaiNumber: data.settings.fssaiNumber || '',
          gstin: data.settings.gstin || '',
          gstEnabled: Boolean(data.settings.gstEnabled),
          defaultGstRate: Number(data.settings.defaultGstRate || 0),
          businessEmail: data.settings.businessEmail || '',
          upiId: data.settings.upiId || '',
          bankName: data.settings.bankName || '',
          bankAccountName: data.settings.bankAccountName || '',
          bankAccountNumber: data.settings.bankAccountNumber || '',
          bankIfsc: data.settings.bankIfsc || '',
        });
        if (data.settings.gstEnabled && Number(data.settings.defaultGstRate) > 0) {
          setGstRate(Number(data.settings.defaultGstRate));
          setTaxMode('EXCLUSIVE');
        }
      }
    } catch (e) {
      console.error('Failed to load business settings', e);
    }
  };

  const loadInvoices = async () => {
    try {
      setLoadingHistory(true);
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (fromDate) params.set('fromDate', fromDate);
      if (toDate) params.set('toDate', toDate);
      const res = await fetch(`/api/admin/invoices?${params.toString()}`);
      const data = await res.json();
      if (data.success) setInvoices(data.invoices || []);
    } catch (e) {
      console.error('Failed to load invoices', e);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadSettings();
    loadInvoices();
  }, []);

  const liveCalc = useMemo(() => {
    try {
      return calculateInvoiceTotals({
        items,
        discount,
        deliveryCharges,
        taxMode,
        gstRate,
        gstEnabled: Boolean(settings?.gstEnabled),
        customerState,
      });
    } catch {
      const subtotal = items.reduce(
        (s, it) => s + calculateInvoiceItemLineTotal(it.quantity, it.unit, it.unitPrice),
        0
      );
      const totalAmount = Math.max(0, subtotal - (Number(discount) || 0) + (Number(deliveryCharges) || 0));
      return {
        subtotal,
        discount: Number(discount) || 0,
        deliveryCharges: Number(deliveryCharges) || 0,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        totalTaxAmount: 0,
        totalAmount,
        amountInWords: amountToIndianWords(totalAmount),
      };
    }
  }, [items, discount, deliveryCharges, taxMode, gstRate, settings?.gstEnabled, customerState]);

  const resetForm = () => {
    setEditingInvoiceId(null);
    setEditingInvoiceType(null);
    setCustomerName('');
    setCustomerMobile('');
    setCustomerEmail('');
    setBillingAddress('');
    setDeliveryAddress('');
    setCustomerState('Karnataka');
    setCustomerCity('Bengaluru');
    setCustomerPincode('');
    setCustomerGstin('');
    setItems([{ ...DEFAULT_ITEM }]);
    setDiscount(0);
    setDeliveryCharges(0);
    setNotes('');
    setFormError('');
    setFormSuccess('');
  };

  const handleSubmitInvoice = async (
    documentType: 'DRAFT' | 'ESTIMATE' | 'TAX_INVOICE',
    paymentStatus: 'UNPAID' | 'PAID' = 'UNPAID'
  ) => {
    try {
      setSubmitting(true);
      setFormError('');
      setFormSuccess('');

      const payload = {
        documentType,
        paymentStatus,
        customerName,
        customerMobile,
        customerEmail,
        billingAddress,
        deliveryAddress,
        customerState,
        customerCity,
        customerPincode,
        customerGstin,
        items,
        discount,
        deliveryCharges,
        taxMode,
        gstRate,
        gstEnabled: Boolean(settings?.gstEnabled),
        notes,
      };

      const res = await fetch(
        editingInvoiceId ? `/api/admin/invoices/${editingInvoiceId}` : '/api/admin/invoices',
        {
          method: editingInvoiceId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(editingInvoiceId ? { action: 'EDIT', ...payload } : payload),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFormError(data.message || 'Failed to save invoice.');
        return;
      }

      setFormSuccess(`Saved ${data.invoice.documentType} (${data.invoice.invoiceNumber})!`);
      setPreviewInvoice({ id: data.invoice.id, invoiceNumber: data.invoice.invoiceNumber });
      if (documentType === 'TAX_INVOICE') {
        resetForm();
      } else {
        setEditingInvoiceId(data.invoice.id);
      }
      loadInvoices();
    } catch {
      setFormError('Network error while saving invoice.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoadDraftForEdit = (inv: any) => {
    setEditingInvoiceId(inv.id);
    setEditingInvoiceType(inv.documentType || null);
    setCustomerName(inv.customerName || '');
    setCustomerMobile(inv.customerMobile || '');
    setCustomerEmail(inv.customerEmail || '');
    setBillingAddress(inv.billingAddress || '');
    setDeliveryAddress(inv.deliveryAddress || '');
    setCustomerState(inv.customerState || 'Karnataka');
    setCustomerCity(inv.customerCity || '');
    setCustomerPincode(inv.customerPincode || '');
    setCustomerGstin(inv.customerGstin || '');
    setItems(
      (inv.items || []).map((it: any) => ({
        productName: it.productName,
        description: it.description || '',
        quantity: it.quantity,
        unit: it.unit,
        unitPrice: it.unitPrice,
      }))
    );
    setDiscount(inv.discount || 0);
    setDeliveryCharges(inv.deliveryCharges || 0);
    setTaxMode((inv.taxMode as any) || 'NONE');
    setGstRate(inv.gstRate || 0);
    setNotes(inv.notes || '');
    setFormError('');
    setFormSuccess('');
    setActiveTab('create');
  };

  const handleInvoiceAction = async (
    inv: any,
    action: 'MARK_PAID' | 'CANCEL' | 'VOID' | 'CREDIT_NOTE'
  ) => {
    let cancelReason = '';
    if (action === 'CANCEL' || action === 'VOID' || action === 'CREDIT_NOTE') {
      const promptRes = prompt(
        `Enter reason to ${action.replace('_', ' ').toLowerCase()} invoice ${inv.invoiceNumber}:`,
        'Customer requested cancellation'
      );
      if (promptRes === null) return;
      cancelReason = promptRes;
    } else if (!confirm(`Mark invoice ${inv.invoiceNumber} as PAID?`)) {
      return;
    }

    const res = await fetch(`/api/admin/invoices/${inv.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, cancelReason }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      alert(data.message || 'Action failed');
      return;
    }
    loadInvoices();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingSettings(true);
      const res = await fetch('/api/admin/business-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settingsForm),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.message || 'Failed to save settings');
        return;
      }
      setSettings(data.settings);
      alert('Invoice Business Settings saved!');
    } finally {
      setSavingSettings(false);
    }
  };

  const fssaiConfigured = Boolean(settings ? settings.fssaiNumber?.trim() : true);

  return (
    <div className="min-h-screen bg-[#FDFBF7] text-[#2C2416] pb-12">
      {/* Header Bar */}
      <div className="bg-white border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-amber-950 flex items-center justify-center shadow">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-serif font-bold text-stone-900">
                KMD Farms — Instant Invoice Generator
              </h1>
              <p className="text-xs text-stone-500">
                Create retail &amp; bulk B2B invoices, quotations, and A4 PDFs with FSSAI compliance
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className={`px-3.5 py-2 rounded-xl border transition ${
                activeTab === 'create'
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-stone-100 text-stone-700 border-stone-200 hover:bg-stone-200'
              }`}
            >
              {editingInvoiceId ? 'Editing Draft' : '+ New Invoice'}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('history');
                loadInvoices();
              }}
              className={`px-3.5 py-2 rounded-xl border transition ${
                activeTab === 'history'
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-stone-100 text-stone-700 border-stone-200 hover:bg-stone-200'
              }`}
            >
              Invoice History ({invoices.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`px-3.5 py-2 rounded-xl border flex items-center gap-1.5 transition ${
                activeTab === 'settings'
                  ? 'bg-amber-500 text-amber-950 border-amber-500'
                  : 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>FSSAI &amp; Tax Settings</span>
            </button>
          </div>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {!fssaiConfigured && (
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5 text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong>FSSAI Licence Number Not Configured:</strong> You can save drafts or estimates, but a verified FSSAI registration number is mandatory before issuing a final Tax Invoice.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="bg-amber-500 hover:bg-amber-400 text-amber-950 font-bold px-3.5 py-2 rounded-xl shrink-0"
            >
              Configure FSSAI Now
            </button>
          </div>
        )}

        {/* TAB 1: CREATE / EDIT INVOICE */}
        {activeTab === 'create' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              {/* Customer Details Card */}
              <div className="bg-white rounded-2xl p-6 border border-stone-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-stone-900">
                    1. Customer Details
                  </h2>
                  {editingInvoiceId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="text-xs text-rose-700 font-semibold hover:underline"
                    >
                      Cancel Edit &amp; Start Fresh
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="font-bold text-stone-700 block mb-1">Customer Full Name *</label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Rajesh Kumar"
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-700 block mb-1">Mobile Number *</label>
                    <input
                      type="tel"
                      value={customerMobile}
                      onChange={(e) => setCustomerMobile(e.target.value)}
                      placeholder="10-digit mobile"
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-700 block mb-1">Email Address (Optional)</label>
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="customer@example.com"
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-700 block mb-1">Customer GSTIN (Optional)</label>
                    <input
                      type="text"
                      value={customerGstin}
                      onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
                      placeholder="15-character GSTIN"
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 font-mono uppercase"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-bold text-stone-700 block mb-1">Billing Address *</label>
                    <textarea
                      rows={2}
                      value={billingAddress}
                      onChange={(e) => setBillingAddress(e.target.value)}
                      placeholder="Street, apartment, landmark"
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-bold text-stone-700 block mb-1">Delivery Address (Optional — defaults to Billing)</label>
                    <textarea
                      rows={2}
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Leave blank if same as billing address"
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-700 block mb-1">City *</label>
                    <input
                      type="text"
                      value={customerCity}
                      onChange={(e) => setCustomerCity(e.target.value)}
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-700 block mb-1">State *</label>
                    <input
                      type="text"
                      value={customerState}
                      onChange={(e) => setCustomerState(e.target.value)}
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-700 block mb-1">PIN Code *</label>
                    <input
                      type="text"
                      maxLength={6}
                      value={customerPincode}
                      onChange={(e) => setCustomerPincode(e.target.value.replace(/\D/g, ''))}
                      placeholder="560001"
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Product Details Card */}
              <div className="bg-white rounded-2xl p-6 border border-stone-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-stone-900">
                    2. Product Details
                  </h2>
                  <button
                    type="button"
                    onClick={() => setItems([...items, { ...DEFAULT_ITEM }])}
                    className="bg-amber-500 hover:bg-amber-400 text-amber-950 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {items.map((item, idx) => (
                    <div
                      key={idx}
                      className="bg-[#FAF7F0] border border-amber-200/70 rounded-xl p-3.5 space-y-2.5 text-xs"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                        <div className="sm:col-span-4">
                          <label className="font-bold text-stone-700 block mb-1">Product</label>
                          <select
                            value={item.productName}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx].productName = e.target.value;
                              setItems(next);
                            }}
                            className="w-full bg-white border border-stone-200 rounded-lg px-2.5 py-2 font-semibold"
                          >
                            {INVOICE_PRODUCT_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="font-bold text-stone-700 block mb-1">Qty</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={item.quantity}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx].quantity = Number(e.target.value);
                              setItems(next);
                            }}
                            className="w-full bg-white border border-stone-200 rounded-lg px-2.5 py-2 font-mono"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="font-bold text-stone-700 block mb-1">Unit</label>
                          <select
                            value={item.unit}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx].unit = e.target.value;
                              setItems(next);
                            }}
                            className="w-full bg-white border border-stone-200 rounded-lg px-2.5 py-2"
                          >
                            {INVOICE_UNIT_OPTIONS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-3">
                          <label className="font-bold text-stone-700 block mb-1">
                            Rate (₹ / {item.unit === 'gram' || item.unit === 'kg' ? 'kg' : item.unit === 'pieces' ? 'piece' : item.unit === 'boxes' ? 'box' : 'unit'})
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={item.unitPrice}
                            onChange={(e) => {
                              const next = [...items];
                              next[idx].unitPrice = Number(e.target.value);
                              setItems(next);
                            }}
                            className="w-full bg-white border border-stone-200 rounded-lg px-2.5 py-2 font-mono"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          {items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setItems(items.filter((_, i) => i !== idx))}
                              className="p-2 text-rose-700 hover:bg-rose-100 rounded-lg"
                              title="Remove item"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) => {
                            const next = [...items];
                            next[idx].description = e.target.value;
                            setItems(next);
                          }}
                          placeholder="Custom description (optional, e.g. Bulk harvest batch)"
                          className="flex-1 bg-white border border-stone-200 rounded-lg px-2.5 py-1.5 text-[11px]"
                        />
                        <div className="text-right font-mono font-bold text-amber-950 shrink-0">
                          Line Total: ₹{calculateInvoiceItemLineTotal(item.quantity, item.unit, item.unitPrice).toLocaleString('en-IN')}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column: Totals & Actions */}
            <div className="space-y-6">
              <div className="bg-white rounded-2xl p-6 border border-stone-200 shadow-sm space-y-4 text-xs">
                <h2 className="text-sm font-bold uppercase tracking-wider text-stone-900">
                  3. Charges, Tax &amp; Summary
                </h2>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-stone-700 block mb-1">Discount (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={discount}
                      onChange={(e) => setDiscount(Number(e.target.value))}
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-stone-700 block mb-1">Delivery (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={deliveryCharges}
                      onChange={(e) => setDeliveryCharges(Number(e.target.value))}
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 font-mono"
                    />
                  </div>
                </div>

                {settings?.gstEnabled ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-stone-700 block mb-1">GST Mode</label>
                      <select
                        value={taxMode}
                        onChange={(e) => setTaxMode(e.target.value as any)}
                        className="w-full bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-2"
                      >
                        <option value="NONE">No GST</option>
                        <option value="EXCLUSIVE">GST Exclusive</option>
                        <option value="INCLUSIVE">GST Inclusive</option>
                      </select>
                    </div>
                    <div>
                      <label className="font-bold text-stone-700 block mb-1">GST Rate (%)</label>
                      <input
                        type="number"
                        min="0"
                        max="28"
                        step="0.5"
                        value={gstRate}
                        onChange={(e) => setGstRate(Number(e.target.value))}
                        className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 font-mono"
                      />
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-stone-500 bg-stone-50 rounded-xl p-2.5 border border-stone-200">
                    GST is currently disabled in Business Settings (no GST applied).
                  </p>
                )}

                <div className="bg-[#FAF7F0] rounded-xl p-4 border border-amber-200/70 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-stone-600">Subtotal:</span>
                    <strong className="font-mono">₹{liveCalc.subtotal.toLocaleString('en-IN')}</strong>
                  </div>
                  {liveCalc.discount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount:</span>
                      <strong className="font-mono">-₹{liveCalc.discount.toLocaleString('en-IN')}</strong>
                    </div>
                  )}
                  {liveCalc.deliveryCharges > 0 && (
                    <div className="flex justify-between">
                      <span className="text-stone-600">Delivery:</span>
                      <strong className="font-mono">₹{liveCalc.deliveryCharges.toLocaleString('en-IN')}</strong>
                    </div>
                  )}
                  {liveCalc.totalTaxAmount > 0 && (
                    <div className="flex justify-between text-stone-700">
                      <span>Total GST:</span>
                      <strong className="font-mono">₹{liveCalc.totalTaxAmount.toLocaleString('en-IN')}</strong>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-bold text-amber-950 pt-2 border-t border-amber-200">
                    <span>Total Payable:</span>
                    <span className="font-mono">₹{liveCalc.totalAmount.toLocaleString('en-IN')}</span>
                  </div>
                  <p className="text-[11px] text-stone-600 pt-1 italic">{liveCalc.amountInWords}</p>
                </div>

                <div>
                  <label className="font-bold text-stone-700 block mb-1">Invoice Notes (Optional)</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Dispatch / payment instructions"
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2"
                  />
                </div>

                {formError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-3 font-semibold">
                    {formError}
                  </div>
                )}
                {formSuccess && (
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3 font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{formSuccess}</span>
                  </div>
                )}

                <div className="space-y-2 pt-2">
                  {editingInvoiceId && editingInvoiceType === 'TAX_INVOICE' ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSubmitInvoice('TAX_INVOICE', 'UNPAID')}
                      className="w-full bg-stone-900 hover:bg-stone-800 text-white font-bold py-2.5 px-4 rounded-xl transition disabled:opacity-60"
                    >
                      Save Changes to Invoice
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleSubmitInvoice('TAX_INVOICE', 'PAID')}
                        className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 px-4 rounded-xl transition disabled:opacity-60"
                      >
                        Issue Final Tax Invoice (Paid)
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleSubmitInvoice('TAX_INVOICE', 'UNPAID')}
                        className="w-full bg-amber-500 hover:bg-amber-400 text-amber-950 font-bold py-2.5 px-4 rounded-xl transition disabled:opacity-60"
                      >
                        Issue Final Tax Invoice (Unpaid)
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleSubmitInvoice('ESTIMATE', 'UNPAID')}
                          className="bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold py-2 px-3 rounded-xl transition"
                        >
                          Save Estimate
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleSubmitInvoice('DRAFT', 'UNPAID')}
                          className="bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold py-2 px-3 rounded-xl transition"
                        >
                          Save Draft
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: INVOICE HISTORY */}
        {activeTab === 'history' && (
          <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-stone-100 flex flex-wrap gap-3 items-center justify-between">
              <div className="flex flex-wrap gap-2 items-center flex-1">
                <div className="relative w-full sm:w-64">
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search invoice # or customer..."
                    className="w-full bg-stone-50 border border-stone-200 rounded-xl pl-8 pr-3 py-2 text-xs"
                  />
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
                </div>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-2 text-xs"
                />
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-2 text-xs"
                />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-2 text-xs font-semibold"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="DRAFT">Draft</option>
                  <option value="ISSUED">Issued</option>
                  <option value="PAID">Paid</option>
                  <option value="CANCELLED">Cancelled</option>
                  <option value="VOID">Void</option>
                </select>
                <button
                  type="button"
                  onClick={loadInvoices}
                  className="bg-stone-900 text-white px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingHistory ? 'animate-spin' : ''}`} />
                  <span>Filter</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F0] border-b border-stone-200 text-stone-600 uppercase text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Total</th>
                    <th className="py-3 px-4">Payment</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {invoices.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-stone-400">
                        No invoices found.
                      </td>
                    </tr>
                  ) : (
                    invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-stone-50/70">
                        <td className="py-3 px-4 font-mono font-bold text-stone-900">
                          {inv.invoiceNumber}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-md bg-stone-100 border border-stone-200 font-bold text-[10px]">
                            {inv.documentType}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <strong className="block text-stone-900">{inv.customerName}</strong>
                          <span className="text-[11px] text-stone-500 font-mono">{inv.customerMobile}</span>
                        </td>
                        <td className="py-3 px-4 text-stone-600">
                          {new Date(inv.invoiceDate).toLocaleDateString('en-IN')}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-amber-950">
                          ₹{Number(inv.totalAmount).toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              inv.status === 'CANCELLED' || inv.status === 'VOID'
                                ? 'bg-rose-100 text-rose-800 border-rose-200'
                                : inv.paymentStatus === 'PAID'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : 'bg-amber-100 text-amber-900 border-amber-200'
                            }`}
                          >
                            {inv.status === 'CANCELLED' || inv.status === 'VOID'
                              ? inv.status
                              : inv.paymentStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewInvoice({ id: inv.id, invoiceNumber: inv.invoiceNumber })
                              }
                              className="px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 font-semibold flex items-center gap-1"
                            >
                              <Eye className="w-3 h-3" />
                              <span>PDF</span>
                            </button>
                            <a
                              href={`/api/admin/invoices/${inv.id}/pdf?download=1`}
                              className="px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 font-semibold flex items-center gap-1"
                            >
                              <Download className="w-3 h-3" />
                            </a>
                            {inv.documentType !== 'CREDIT_NOTE' &&
                              inv.status !== 'CANCELLED' &&
                              inv.status !== 'VOID' && (
                                <button
                                  type="button"
                                  onClick={() => handleLoadDraftForEdit(inv)}
                                  className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 font-semibold flex items-center gap-1"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                              )}
                            {inv.documentType === 'TAX_INVOICE' &&
                              inv.status === 'ISSUED' &&
                              inv.paymentStatus !== 'PAID' && (
                                <button
                                  type="button"
                                  onClick={() => handleInvoiceAction(inv, 'MARK_PAID')}
                                  className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                                >
                                  Mark Paid
                                </button>
                              )}
                            {inv.documentType === 'TAX_INVOICE' &&
                              inv.status !== 'CANCELLED' &&
                              inv.status !== 'VOID' && (
                                <button
                                  type="button"
                                  onClick={() => handleInvoiceAction(inv, 'CANCEL')}
                                  className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold flex items-center gap-1"
                                >
                                  <XCircle className="w-3 h-3" />
                                  <span>Cancel</span>
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: BUSINESS & TAX SETTINGS */}
        {activeTab === 'settings' && (
          <form
            onSubmit={handleSaveSettings}
            className="bg-white rounded-2xl p-6 border border-stone-200 shadow-sm max-w-3xl space-y-4 text-xs"
          >
            <h2 className="text-sm font-bold uppercase tracking-wider text-stone-900">
              Invoice Business &amp; Compliance Settings
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-bold text-stone-700 block mb-1">
                  Verified FSSAI Licence / Reg. Number *
                </label>
                <input
                  type="text"
                  value={settingsForm.fssaiNumber}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, fssaiNumber: e.target.value })
                  }
                  placeholder="14-digit verified FSSAI number"
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Business GSTIN (Optional)</label>
                <input
                  type="text"
                  value={settingsForm.gstin}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, gstin: e.target.value.toUpperCase() })
                  }
                  placeholder="15-character GSTIN"
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 font-mono uppercase"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Business Email</label>
                <input
                  type="email"
                  value={settingsForm.businessEmail}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, businessEmail: e.target.value })
                  }
                  placeholder="orders@kamadhenuhoneyfarms.in"
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Business UPI ID</label>
                <input
                  type="text"
                  value={settingsForm.upiId}
                  onChange={(e) => setSettingsForm({ ...settingsForm, upiId: e.target.value })}
                  placeholder="kamadhenu@upi"
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 font-mono"
                />
              </div>
              <div className="sm:col-span-2 flex items-center gap-3 bg-[#FAF7F0] p-3 rounded-xl border border-amber-200">
                <input
                  type="checkbox"
                  id="gstEnabledToggle"
                  checked={settingsForm.gstEnabled}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, gstEnabled: e.target.checked })
                  }
                />
                <label htmlFor="gstEnabledToggle" className="font-bold text-stone-800">
                  Enable GST Calculation on Invoices
                </label>
                {settingsForm.gstEnabled && (
                  <input
                    type="number"
                    min="0"
                    max="28"
                    step="0.5"
                    value={settingsForm.defaultGstRate}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        defaultGstRate: Number(e.target.value),
                      })
                    }
                    className="ml-auto w-24 bg-white border border-stone-300 rounded-lg px-2 py-1 font-mono"
                    placeholder="5%"
                  />
                )}
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Bank Name (Optional)</label>
                <input
                  type="text"
                  value={settingsForm.bankName}
                  onChange={(e) => setSettingsForm({ ...settingsForm, bankName: e.target.value })}
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Account Holder Name</label>
                <input
                  type="text"
                  value={settingsForm.bankAccountName}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, bankAccountName: e.target.value })
                  }
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">Account Number</label>
                <input
                  type="text"
                  value={settingsForm.bankAccountNumber}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, bankAccountNumber: e.target.value })
                  }
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="font-bold text-stone-700 block mb-1">IFSC Code</label>
                <input
                  type="text"
                  value={settingsForm.bankIfsc}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, bankIfsc: e.target.value.toUpperCase() })
                  }
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 font-mono uppercase"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="bg-stone-900 hover:bg-stone-800 text-white font-bold px-5 py-2.5 rounded-xl flex items-center gap-2 transition"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'Saving...' : 'Save Business Settings'}</span>
            </button>
          </form>
        )}
      </main>

      {/* PDF Preview Modal */}
      {previewInvoice && (
        <div className="fixed inset-0 bg-stone-900/65 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-[#FAF7F0]">
              <strong className="font-serif text-stone-900">
                Invoice Preview — {previewInvoice.invoiceNumber}
              </strong>
              <div className="flex items-center gap-2">
                <a
                  href={`/api/admin/invoices/${previewInvoice.id}/pdf?download=1`}
                  className="bg-amber-500 hover:bg-amber-400 text-amber-950 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() =>
                    window.open(`/api/admin/invoices/${previewInvoice.id}/pdf`, '_blank', 'noopener,noreferrer')
                  }
                  className="bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewInvoice(null)}
                  className="w-8 h-8 rounded-lg bg-stone-100 hover:bg-stone-200 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              src={`/api/admin/invoices/${previewInvoice.id}/pdf`}
              title={`Invoice PDF ${previewInvoice.invoiceNumber}`}
              className="w-full h-[75vh] bg-stone-100"
            />
          </div>
        </div>
      )}
    </div>
  );
}
