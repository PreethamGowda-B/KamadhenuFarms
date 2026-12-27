import type { Metadata } from 'next';
import ShopOnboardingForm from '@/app/shop-form/ShopOnboardingForm';
export const metadata:Metadata={title:'Onboard Shop | Kamadhenu Admin',robots:{index:false,follow:false}};
export default function Page(){return <ShopOnboardingForm adminMode/>}
