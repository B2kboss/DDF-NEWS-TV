import { usePortal } from '../context/PortalContext.tsx';

interface BrandLogoProps {
  className?: string;
  inverted?: boolean;
}

export function BrandLogo({ className = '', inverted = false }: BrandLogoProps) {
  const { settings } = usePortal();
  const logoSrc = settings.logo_url || '/assets/aistudio/image_95f26446.png';
  const siteName = (settings.site_name || 'DDF NEWS').trim();
  const nameParts = siteName.split(/\s+/);
  const firstWord = nameParts[0] || 'DDF';
  const restWords = nameParts.slice(1).join(' ');

  return (
    <span className={`inline-flex items-center gap-2 sm:gap-2.5 whitespace-nowrap shrink-0 select-none ${className}`}>
      <img
        src={logoSrc}
        alt={siteName}
        referrerPolicy="no-referrer"
        className="h-9 w-9 sm:h-10 sm:w-10 lg:h-11 lg:w-11 rounded-full object-cover shrink-0"
      />
      <span className="inline-flex items-baseline gap-1 font-editorial font-extrabold tracking-tight">
        <span className="text-lg sm:text-xl lg:text-2xl leading-none text-red-700">
          {firstWord}
        </span>
        {restWords && (
          <span
            className={`text-lg sm:text-xl lg:text-2xl leading-none ${
              inverted ? 'text-white' : 'text-neutral-950'
            }`}
          >
            {restWords}
          </span>
        )}
      </span>
    </span>
  );
}
