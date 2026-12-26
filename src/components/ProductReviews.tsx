'use client';

import { useEffect, useState, type FormEvent } from 'react';
import type { ProductReviewData } from '@/lib/product-reviews';
import { REVIEW_MAX_PHOTO_BYTES } from '@/lib/review-policy';

type Eligible = { id: string; size: string; title: string; path: string; status: string | null };
export function Stars({ rating }: { rating: number }) {
  return <span aria-label={rating + ' out of 5 stars'} className="inline-flex text-lg tracking-wide text-[#99651b]">{'★'.repeat(Math.round(rating))}{'☆'.repeat(5 - Math.round(rating))}</span>;
}

export default function ProductReviews({ data, productId, size }: { data: ProductReviewData | null; productId: string; size: string }) {
  const [eligible, setEligible] = useState<Eligible | null>(null);
  const [author, setAuthor] = useState('');
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/customer/me', { cache: 'no-store' })
      .then(async (meRes) => {
        if (!meRes.ok) return;
        const me = await meRes.json();
        if (!me?.authenticated || cancelled) return;
        const r = await fetch('/api/product-reviews', { cache: 'no-store' });
        if (!r.ok || cancelled) return;
        const result = await r.json();
        if (!cancelled) {
          setEligible(result.eligibility?.find((r: Eligible) => r.id === productId && r.size === size) ?? null);
          setAuthor(result.author ?? '');
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [productId, size]);
  async function preparePhoto(file: File | undefined) {
    setPhoto(null);
    if (!file) return;
    if (file.size > 10_000_000 || !['image/jpeg','image/png','image/webp'].includes(file.type)) {
      setMessage('Choose a JPEG, PNG or WebP photo under 10 MB.'); return;
    }
    setPhotoLoading(true); setMessage('');
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) { bitmap.close(); throw new Error('Canvas unavailable'); }
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height); bitmap.close();
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve,'image/jpeg',0.72));
      if (!blob || blob.size > REVIEW_MAX_PHOTO_BYTES) throw new Error('Photo too large');
      setPhoto(new File([blob], 'review-photo.jpg', {type:'image/jpeg'}));
    } catch {
      if (file.size <= REVIEW_MAX_PHOTO_BYTES) setPhoto(file);
      else setMessage('Unable to resize this photo. Please choose a smaller one.');
    } finally { setPhotoLoading(false); }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (loading || photoLoading || rating < 1) return;
    setLoading(true); setMessage('');
    try {
      const form = new FormData();
      form.set('productId', productId); form.set('size', size); form.set('rating', String(rating)); form.set('comment', comment);
      if (photo) form.set('photo', photo);
      const r = await fetch('/api/product-reviews', { method: 'POST', body: form });
      const result = await r.json();
      setMessage(result.message || (r.ok ? 'Thank you for your review.' : 'Unable to submit.'));
      if (r.ok) { setEligible(old => old ? { ...old, status: 'PENDING' } : old); setOpen(false); }
    } catch { setMessage('Unable to submit your review. Please try again.'); }
    finally { setLoading(false); }
  }
  return (
    <section id="product-reviews" className="mt-10 rounded-3xl border border-[#e8ddc4] bg-white p-5 sm:p-8 scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#805b18]">From our customers</p>
          <h2 className="text-2xl font-bold" style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}>Product reviews</h2>
          {data && data.count > 0 && data.average !== null ?
            <div className="mt-2 flex flex-wrap items-center gap-2"><Stars rating={data.average}/><strong>{data.average.toFixed(1)} / 5</strong><span className="text-sm text-[#655b4d]">({data.count} verified reviews)</span></div>
            : <p className="mt-2 text-sm text-[#655b4d]">{data ? 'No reviews yet. Be the first to share your experience.' : 'Reviews are temporarily unavailable.'}</p>}
        </div>
        {eligible && !eligible.status ? <button onClick={() => setOpen(!open)} className="rounded-full bg-[#805b18] px-5 py-3 text-sm font-semibold text-white">{open ? 'Close review form' : 'Write a review'}</button> : null}
      </div>
      {eligible?.status && <p className="mt-3 text-sm text-[#655b4d]">{eligible.status === 'PENDING' ? 'Your review is awaiting moderation.' : eligible.status === 'PUBLISHED' ? 'Your review has been published.' : 'Your review is not currently published.'}</p>}
      {!eligible && <p className="mt-4 text-sm text-[#655b4d]">Purchased this honey? <a className="font-semibold text-[#805b18] underline" href="/product-reviews">Review your delivered orders</a>.</p>}
      {open && <form onSubmit={submit} className="mt-5 space-y-4 rounded-2xl border border-[#e8ddc4] bg-[#faf6ed] p-4 sm:p-6">
        <p className="text-sm text-[#655b4d]">Your review will appear as <strong>{author}</strong>, with a verified purchase badge. Honest reviews of every rating are welcome.</p>
        <fieldset><legend className="text-sm font-semibold">Overall rating</legend><div className="flex gap-1 mt-1">{[1,2,3,4,5].map(n => <button key={n} type="button" aria-label={n + ' stars'} aria-pressed={rating === n} onClick={() => setRating(n)} className="min-h-11 min-w-11 text-3xl text-[#a67828]">{n <= rating ? '★' : '☆'}</button>)}</div></fieldset>
        <label className="block text-sm font-semibold">Your experience<textarea required minLength={10} maxLength={1500} value={comment} onChange={e => setComment(e.target.value)} rows={4} className="mt-2 block w-full rounded-xl border border-[#d8c7a4] bg-white p-3 text-base font-normal" placeholder="Tell other shoppers what you liked or what could be improved."/></label>
        <label className="block text-sm font-semibold">Add a photo (optional)<input type="file" accept="image/jpeg,image/png,image/webp" disabled={photoLoading} onChange={e => { void preparePhoto(e.target.files?.[0]); }} className="mt-2 block w-full text-sm"/></label>
        <p className="text-xs text-[#655b4d]">JPEG, PNG or WebP, automatically resized for upload. Do not include personal information in photos or comments. Published reviews are public.</p>
        {photoLoading && <p className="text-xs text-[#655b4d]">Preparing your photo…</p>}
        <button type="submit" disabled={loading || photoLoading || !rating || comment.trim().length < 10} className="rounded-full bg-[#805b18] px-6 py-3 font-semibold text-white disabled:opacity-50">{loading ? 'Submitting…' : 'Submit review'}</button>
      </form>}
      {message && <p role="status" className="mt-3 text-sm font-semibold text-[#805b18]">{message}</p>}
      <div className="mt-5 divide-y divide-[#e8ddc4]">{data?.reviews.map(review => <article key={review.id} className="py-4">
        <div className="flex flex-wrap items-center gap-2"><strong>{review.author}</strong><span className="rounded-full bg-[#eaf5e9] px-2 py-1 text-xs font-medium text-green-800">✓ Verified purchase</span><time className="text-xs text-[#655b4d]" dateTime={review.date}>{new Date(review.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })}</time></div>
        <Stars rating={review.rating}/><p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#443c2e]">{review.comment}</p>
        {review.hasPhoto && <img loading="lazy" src={'/api/product-reviews/photo/' + review.id} width={120} height={120} alt="Customer product photo" className="mt-3 aspect-square rounded-xl object-cover"/>}
      </article>)}</div>
      {data && data.count > data.reviews.length && <p className="mt-3 text-xs text-[#655b4d]">Showing the latest {data.reviews.length} of {data.count} verified reviews.</p>}
    </section>
  );
}
