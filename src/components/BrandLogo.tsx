import logo from '@/assets/mox-wordmark.png';

export default function BrandLogo({ decorative = false, className = '' }: { decorative?: boolean; className?: string }) {
  return <img className={`mox-brand-image ${className}`.trim()} src={logo} alt={decorative ? '' : 'MOX'} width={1312} height={366} draggable={false} />;
}
