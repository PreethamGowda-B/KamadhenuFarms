import type { Metadata } from 'next';
import AdminExperience from './AdminExperience';
export const metadata: Metadata = { title:'Honey Experience Administration', robots:{index:false,follow:false} };
export default function Page(){return <AdminExperience/>;}
