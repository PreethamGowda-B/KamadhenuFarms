'use client';
import { useState } from 'react';
import Image from 'next/image';

export default function ProductGallery({ images, title }: { images: string[]; title: string }) {
  const [active, setActive] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const image = images[active] || images[0];
  return <div className="space-y-3">
    <button type="button" aria-expanded={expanded} aria-label={expanded?'Show full product image':'Magnify product image'} onClick={()=>setExpanded(v=>!v)} className="block w-full overflow-hidden rounded-3xl border border-[#e8ddc4] bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#805b18]">
      <Image src={image} alt={title + ' — photo ' + (active+1)} width={800} height={800} priority={active===0} unoptimized className={'aspect-square w-full object-contain transition-transform motion-reduce:transition-none '+(expanded?'scale-150':'scale-100')}/>
    </button>
    <div className="flex flex-wrap gap-2" aria-label="Product photos">{images.map((src,i)=><button type="button" key={src} aria-pressed={i===active} aria-label={'View photo '+(i+1)} onClick={()=>{setActive(i);setExpanded(false);}} className={'rounded-xl border-2 bg-white overflow-hidden w-[68px] h-[68px] '+(i===active?'border-[#94671e]':'border-[#e8ddc4]')}><Image src={src} alt="" width={68} height={68} unoptimized className="h-full w-full object-contain"/></button>)}</div>
    <p className="text-xs text-[#6c604b]">Select a photo to view it. Tap the large image to magnify.</p>
  </div>;
}
