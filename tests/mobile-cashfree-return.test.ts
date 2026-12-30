import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Exercise the actual browser lifecycle helper used by the storefront.
const source = readFileSync(new URL('../public/script.js', import.meta.url), 'utf8');
const helper = source.slice(source.indexOf('function watchCashfreeReturn('), source.indexOf('function initKamadhenuApp()'));
const watch = runInNewContext(helper + '\nwatchCashfreeReturn') as (
  browser: EventTarget & { setTimeout: typeof setTimeout; clearTimeout: typeof clearTimeout },
  doc: EventTarget & { visibilityState: string },
  handlers: { isCurrent: () => boolean; onForeground: () => Promise<boolean>; onRestore: () => void },
) => () => void;
function setup() {
  vi.useFakeTimers();
  const browser = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const handlers = { isCurrent: vi.fn(() => true), onForeground: vi.fn(async () => false), onRestore: vi.fn() };
  const dispose = watch(browser, doc, handlers);
  const hide = () => { doc.visibilityState = 'hidden'; doc.dispatchEvent(new Event('visibilitychange')); };
  const show = () => { doc.visibilityState = 'visible'; doc.dispatchEvent(new Event('visibilitychange')); };
  const pageshow = (persisted: boolean) => browser.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));
  return { browser, doc, handlers, dispose, hide, show, pageshow };
}
afterEach(() => vi.useRealTimers());

describe('Cashfree mobile browser return', () => {
  it('does not verify merely because checkout was opened or the initial page appeared', async () => {
    const { browser, handlers, pageshow } = setup();
    pageshow(false);
    browser.dispatchEvent(new Event('focus'));
    await vi.runAllTimersAsync();
    expect(handlers.onForeground).not.toHaveBeenCalled();
    expect(handlers.onRestore).not.toHaveBeenCalled();
  });
  it('automatically recovers a frozen merchant page on Back without SDK completion or refresh', async () => {
    const { browser, hide, show, pageshow, handlers } = setup();
    browser.dispatchEvent(new Event('pagehide'));
    hide();
    pageshow(true);
    expect(handlers.onRestore).not.toHaveBeenCalled();
    show();
    browser.dispatchEvent(new Event('focus'));
    pageshow(true);
    expect(handlers.onRestore).toHaveBeenCalledTimes(1);
    expect(handlers.onForeground).not.toHaveBeenCalled();
  });
  it('checks on returning from the UPI app, polls delayed success and stops once paid', async () => {
    const { browser, hide, show, handlers } = setup();
    handlers.onForeground.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    hide(); show();
    browser.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(10000);
    expect(handlers.onForeground).toHaveBeenCalledTimes(2);
    expect(handlers.onRestore).not.toHaveBeenCalled();
    hide(); show();
    expect(handlers.onForeground).toHaveBeenCalledTimes(2);
  });
  it('does not turn unknown payment status into cancellation, and bounds polling', async () => {
    const { hide, show, handlers } = setup();
    hide(); show();
    await vi.advanceTimersByTimeAsync(30000);
    expect(handlers.onForeground).toHaveBeenCalledTimes(4);
    expect(handlers.onRestore).not.toHaveBeenCalled();
  });
  it('never runs recovery for a replaced or already resolved order', async () => {
    const { hide, show, pageshow, handlers } = setup();
    handlers.isCurrent.mockReturnValue(false);
    hide(); show(); pageshow(true);
    await vi.runAllTimersAsync();
    expect(handlers.onForeground).not.toHaveBeenCalled();
    expect(handlers.onRestore).not.toHaveBeenCalled();
  });
  it('does not leave old return listeners after explicit verification', async () => {
    const { dispose, hide, show, pageshow, handlers } = setup();
    dispose(); hide(); show(); pageshow(true);
    await vi.runAllTimersAsync();
    expect(handlers.onForeground).not.toHaveBeenCalled();
    expect(handlers.onRestore).not.toHaveBeenCalled();
  });
  it('registers the watcher before invoking Cashfree and uses the registered server return URL', () => {
    const launch = source.slice(source.indexOf('const launchIdentity = {}'), source.indexOf("console.error('Cashfree initialization error:"));
    expect(launch.indexOf('watchCashfreeReturn(window, document')).toBeLessThan(launch.indexOf('cashfree.checkout(checkoutOptions)'));
    expect(launch).toContain('checkPendingOrderReconciliation(createData.orderNumber)');
    expect(source).toContain("if (isCheckoutSubmitting && !activeOrderNumber) return false;");
    expect(source).not.toContain('window.__kamadhenuOnBfcacheReturn');
  });
});

describe('foreground verification safety', () => {
  const reconciliation = source.slice(source.indexOf('  const checkPendingOrderReconciliation ='), source.indexOf('  // Fresh loads and restored pages'));
  function setupReconciliation(paymentStatus: string) {
    const values = new Map([
      ['kamadhenu_pending_order', 'KHF-ORDER1'],
      ['kamadhenu_checkout_draft', 'saved draft'],
      ['kamadhenu_cart', JSON.stringify([{ id: 'p2', size: '500g', qty: 1 }])],
    ]);
    const replace = vi.fn();
    const fetchWithTimeout = vi.fn(async () => ({
      ok: true,
      json: async () => ({ success: true, order: { paymentStatus, items: [{ productId: 'p1', weightVariant: '1kg', quantity: 1 }] } }),
    }));
    const ctx = {
      isCheckoutSubmitting: true, URLSearchParams, encodeURIComponent,
      window: { location: { search: '', replace }, _isReconcilingPendingOrder: false },
      readPendingPayment: () => values.has('kamadhenu_pending_order') ? { orderNumber: values.get('kamadhenu_pending_order'), orderAccessToken: 'token' } : null,
      localStorage: { getItem: (k: string) => values.get(k), removeItem: (k: string) => values.delete(k), setItem: (k: string, v: string) => values.set(k,v) },
      fetchWithTimeout,
    };
    const reconcile = runInNewContext(reconciliation + '\ncheckPendingOrderReconciliation', ctx) as (id?: string) => Promise<boolean>;
    return { values, replace, fetchWithTimeout, reconcile, ctx };
  }
  it('skips background or mismatched order checks during checkout but accepts its exact active attempt', async () => {
    const { reconcile, fetchWithTimeout, replace, values } = setupReconciliation('PAID');
    expect(await reconcile()).toBe(false);
    expect(await reconcile('WRONG')).toBe(false);
    expect(fetchWithTimeout).not.toHaveBeenCalled();
    expect(await reconcile('KHF-ORDER1')).toBe(true);
    expect(replace).toHaveBeenCalledWith('/order-confirmation?orderNumber=KHF-ORDER1&token=token');
    expect(values.has('kamadhenu_pending_order')).toBe(false);
    expect(values.get('kamadhenu_cart')).toContain('p2');
  });
  it('does not advance to confirmation for an unverified payment', async () => {
    const { reconcile, replace, values } = setupReconciliation('PAYMENT_PENDING');
    expect(await reconcile('KHF-ORDER1')).toBe(false);
    expect(replace).not.toHaveBeenCalled();
    expect(values.has('kamadhenu_pending_order')).toBe(true);
  });
  it('does not release another in-flight reconciliation lock', async () => {
    const { reconcile, ctx, fetchWithTimeout } = setupReconciliation('PAID');
    ctx.window._isReconcilingPendingOrder = true;
    expect(await reconcile('KHF-ORDER1')).toBe(false);
    expect(ctx.window._isReconcilingPendingOrder).toBe(true);
    expect(fetchWithTimeout).not.toHaveBeenCalled();
  });
});
