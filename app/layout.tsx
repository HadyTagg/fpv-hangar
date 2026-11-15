import type {Metadata} from 'next';import './globals.css';
export const metadata:Metadata={title:'FPV Hangar',description:'Track your FPV aircraft, spare parts, flight gear and purchases.',manifest:'/manifest.webmanifest',icons:{icon:'/favicon.svg?v=2',apple:'/hangar-icon-192.png'}};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en-GB"><head><meta name="theme-color" content="#101416"/><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/></head><body>{children}</body></html>}
