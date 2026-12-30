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
    expect(launch.indexOf('watchCashfreeSettlement(window, document')).toBeLessThan(launch.indexOf('cashfree.checkout(checkoutOptions)'));
    expect(launch).toContain('checkPendingOrderReconciliation(createData.orderNumber, true)');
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
    const fetchWithTimeout = vi.fn(async (_url: string, _options?: unknown, _timeout?: number) => ({
      ok: true,
      json: async () => ({ success: true, order: { orderNumber: 'KHF-ORDER1', paymentStatus, items: [{ productId: 'p1', weightVariant: '1kg', quantity: 1 }] } }),
    }));
    const ctx = {
      isCheckoutSubmitting: true, URLSearchParams, encodeURIComponent,
      window: { location: { search: '', replace }, _isReconcilingPendingOrder: false },
      readPendingPayment: () => values.has('kamadhenu_pending_order') ? { orderNumber: values.get('kamadhenu_pending_order'), orderAccessToken: 'token' } : null,
      localStorage: { getItem: (k: string) => values.get(k), removeItem: (k: string) => values.delete(k), setItem: (k: string, v: string) => values.set(k,v) },
      fetchWithTimeout,
    };
    const reconcile = runInNewContext(reconciliation + '\ncheckPendingOrderReconciliation', ctx) as (id?: string, readOnly?: boolean) => Promise<boolean>;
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
  it('observes only database-confirmed state while the modal is open (no mutating verify call)', async () => {
    const { reconcile, fetchWithTimeout, replace, values } = setupReconciliation('PAYMENT_PENDING');
    expect(await reconcile('KHF-ORDER1', true)).toBe(false);
    expect(fetchWithTimeout).toHaveBeenCalledWith(
      '/api/orders/invoice?orderNumber=KHF-ORDER1&token=token',
      expect.objectContaining({ cache: 'no-store' }),
      8000
    );
    expect(replace).not.toHaveBeenCalled();
    expect(values.has('kamadhenu_pending_order')).toBe(true);
  });
  it('automatically confirms the same paid invoice even if Cashfree never resolves its modal promise', async () => {
    const { reconcile, fetchWithTimeout, replace } = setupReconciliation('COD_ADVANCE_PAID');
    expect(await reconcile('KHF-ORDER1', true)).toBe(true);
    expect(fetchWithTimeout).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith('/order-confirmation?orderNumber=KHF-ORDER1&token=token');
  });
  it('ignores a settled response from an older order if a newer order has replaced it', async () => {
    const { reconcile, values, replace } = setupReconciliation('PAID');
    const result = reconcile('KHF-ORDER1', true);
    values.set('kamadhenu_pending_order', 'KHF-NEW');
    expect(await result).toBe(false);
    expect(replace).not.toHaveBeenCalled();
    expect(values.get('kamadhenu_pending_order')).toBe('KHF-NEW');
  });
  it('does not release another in-flight reconciliation lock', async () => {
    const { reconcile, ctx, fetchWithTimeout } = setupReconciliation('PAID');
    ctx.window._isReconcilingPendingOrder = true;
    expect(await reconcile('KHF-ORDER1')).toBe(false);
    expect(ctx.window._isReconcilingPendingOrder).toBe(true);
    expect(fetchWithTimeout).not.toHaveBeenCalled();
  });
});


describe('mobile modal and lost callback recovery', () => {
  const classify = runInNewContext(helper + '\nclassifyCashfreeModalResult') as (result?: unknown) => string;
  const watchSettlement = runInNewContext(helper + '\nwatchCashfreeSettlement') as (
    browser: EventTarget & { setTimeout: typeof setTimeout; clearTimeout: typeof clearTimeout },
    doc: EventTarget & { visibilityState: string },
    handlers: { isCurrent: () => boolean; checkConfirmed: () => Promise<boolean> },
  ) => () => void;
  const setupSettlement = () => {
    vi.useFakeTimers();
    const browser = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
    const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    const handlers = { isCurrent: vi.fn(() => true), checkConfirmed: vi.fn(async () => false) };
    const stop = watchSettlement(browser, doc, handlers);
    const hide = () => { doc.visibilityState = 'hidden'; doc.dispatchEvent(new Event('visibilitychange')); };
    const show = () => { doc.visibilityState = 'visible'; doc.dispatchEvent(new Event('visibilitychange')); };
    return { browser, doc, handlers, stop, hide, show };
  };
  it('does not misread a redirect, missing result or empty result as payment completion', () => {
    expect(classify(undefined)).toBe('UNKNOWN');
    expect(classify({})).toBe('UNKNOWN');
    expect(classify({ redirect: true, error: 'external handoff' })).toBe('REDIRECT');
    expect(classify({ paymentDetails: { paymentMessage: 'attempt completed' } })).toBe('COMPLETED');
    expect(classify({ error: 'closed' })).toBe('CLOSED');
  });
  it('observes settlement even when the SDK never calls back and the browser never changes focus', async () => {
    const { handlers } = setupSettlement();
    handlers.checkConfirmed.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(handlers.checkConfirmed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(20000);
    expect(handlers.checkConfirmed).toHaveBeenCalledTimes(2);
  });
  it('pauses polling in an external UPI app and immediately checks after returning', async () => {
    const { handlers, hide, show } = setupSettlement();
    hide();
    await vi.advanceTimersByTimeAsync(30000);
    expect(handlers.checkConfirmed).not.toHaveBeenCalled();
    show();
    await vi.advanceTimersByTimeAsync(1);
    expect(handlers.checkConfirmed).toHaveBeenCalledTimes(1);
  });
  it('bounds polling and disposes when the launch is replaced', async () => {
    const { handlers } = setupSettlement();
    await vi.advanceTimersByTimeAsync(10000);
    handlers.isCurrent.mockReturnValue(false);
    await vi.advanceTimersByTimeAsync(300000);
    expect(handlers.checkConfirmed).toHaveBeenCalledTimes(1);
  });
  it('uses the documented in-page checkout on both initial and resumed payment and waits on ambiguous SDK results', () => {
    const confirmation = readFileSync(new URL('../src/app/order-confirmation/page.tsx', import.meta.url), 'utf8');
    expect(source).toContain("redirectTarget: '_modal'");
    expect(source).not.toContain("useRedirectCheckout");
    expect(source).toContain("outcome === 'REDIRECT' || outcome === 'UNKNOWN'");
    expect(source).toContain("setTimeout(offerStatusCheck, 15000)");
    expect(confirmation).toContain("redirectTarget: '_modal'");
    expect(confirmation).not.toContain("redirectTarget: '_self'");
    expect(confirmation).toContain("result?.redirect || (!result?.paymentDetails && !result?.error)");
    expect(source).toContain("notStarted && !completedCallback");
    expect(source).toContain("params.set('attempted', '1')");
    expect(confirmation).toContain("Date.now() < settlementGraceRef.current");
  });
});
