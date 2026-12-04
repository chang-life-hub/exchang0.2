import { useId } from 'react';

interface CoinIconProps {
  symbol: string;
  size?: number;
  className?: string;
}

export function CoinIcon({ symbol, size = 32, className = '' }: CoinIconProps) {
  const uid = useId();
  const sym = symbol.toUpperCase();

  switch (sym) {
    case 'BTC':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="16" cy="16" r="16" fill="#F7931A" />
          <path
            d="M22.5 14.1c.3-2-1.2-3.1-3.3-3.8l.7-2.7-1.6-.4-.7 2.6c-.4-.1-.9-.2-1.3-.3l.7-2.7-1.6-.4-.7 2.7c-.3-.1-.7-.2-1-.2l-2.2-.6-.4 1.7s1.2.3 1.2.3c.6.2.8.6.7.9l-.7 3c0 0 .1 0 .2.1h-.2l-1 4.1c-.1.2-.3.5-.7.4 0 0-1.2-.3-1.2-.3l-.8 1.9 2.1.5c.4.1.8.2 1.2.3l-.7 2.7 1.6.4.7-2.7c.4.1.9.2 1.3.3l-.7 2.7 1.6.4.7-2.7c2.8.5 4.9.3 5.8-2.2.7-2-.1-3.2-1.5-4 1.1-.2 1.9-1 2.1-2.5zm-3.8 5.3c-.5 2-3.9.9-5 .7l.9-3.6c1.1.3 4.6.8 4.1 2.9zm.5-5.3c-.5 1.8-3.3.9-4.2.7l.8-3.3c.9.2 3.9.7 3.4 2.6z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'ETH':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="16" cy="16" r="16" fill="#627EEA" />
          <polygon points="16,4.8 15.8,5.4 15.8,20.2 16,20.4 22.8,16.4" fill="#FFFFFF" fillOpacity="0.72" />
          <polygon points="16,4.8 9.2,16.4 16,20.4" fill="#FFFFFF" />
          <polygon points="16,21.7 15.9,21.8 15.9,27 16,27.3 22.8,17.7" fill="#FFFFFF" fillOpacity="0.72" />
          <polygon points="16,27.3 16,21.7 9.2,17.7" fill="#FFFFFF" />
          <polygon points="16,20.4 22.8,16.4 16,13.3" fill="#FFFFFF" fillOpacity="0.45" />
          <polygon points="9.2,16.4 16,20.4 16,13.3" fill="#FFFFFF" fillOpacity="0.82" />
        </svg>
      );

    case 'SOL':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`sol-${uid}`} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#9945FF" />
              <stop offset="50%" stopColor="#14F195" />
              <stop offset="100%" stopColor="#00FFA3" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="16" fill="#14161B" />
          <path
            d="M9.7 20.4a.8.8 0 0 1 .6-.3h13.8c.4 0 .6.5.3.7l-2.7 2.7a.8.8 0 0 1-.6.3H7.3c-.4 0-.6-.5-.3-.7l2.7-2.7zm0-11.5a.8.8 0 0 1 .6-.3h13.8c.4 0 .6.5.3.7L21.7 12a.8.8 0 0 1-.6.3H7.3c-.4 0-.6-.5-.3-.7l2.7-2.7zm11.4 5.7a.8.8 0 0 0-.6-.3H6.7c-.4 0-.6.5-.3.7l2.7 2.7a.8.8 0 0 0 .6.3h13.8c.4 0 .6-.5.3-.7l-2.7-2.7z"
            fill={`url(#sol-${uid})`}
          />
        </svg>
      );

    case 'AVAX':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="16" cy="16" r="16" fill="#E84142" />
          <path
            d="M21.2 21.8h3.1c.6 0 1-.6.7-1.1l-1.5-2.6c-.3-.5-1-.5-1.3 0l-1.6 2.6c-.3.5 0 1.1.6 1.1zm-10.9 0h4.9c.7 0 1.2-.4 1.5-1l4.4-7.6c.3-.5.3-1.2 0-1.7l-1.4-2.5c-.3-.6-1.1-.6-1.4 0L8.8 20.7c-.3.5 0 1.1.5 1.1h1z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'LINK':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="16" cy="16" r="16" fill="#2A5ADA" />
          <path
            d="M16 6.2l-2.1 1.2-5.6 3.2-2.1 1.2v8.4l2.1 1.2 5.6 3.2 2.1 1.2 2.1-1.2 5.6-3.2 2.1-1.2v-8.4l-2.1-1.2-5.6-3.2L16 6.2zm-5.6 11.6v-3.6l5.6-3.2 5.6 3.2v3.6L16 21l-5.6-3.2z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'ARB':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="16" cy="16" r="16" fill="#213147" />
          <polygon
            points="16,5.8 24.8,10.9 24.8,21.1 16,26.2 7.2,21.1 7.2,10.9"
            fill="none"
            stroke="#28A0F0"
            strokeWidth="2"
          />
          <path
            d="M14.7 10.6l-4.5 9.8h2.6l3-6.6 1.9 4.2-1.7 2.4h2.8l1.2-2 1.1 2h2.6l-4.4-9.8h-4.6z"
            fill="#FFFFFF"
          />
          <path d="M18.6 13.8l2.7 6.6h-2.1l-1.6-3.9 1-2.7z" fill="#28A0F0" />
        </svg>
      );

    case 'SUI':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="16" cy="16" r="16" fill="#4DA2FF" />
          <path
            d="M16 6.2c-2.6 3.5-6.7 8.1-6.7 12.1 0 3.9 3 6.9 6.7 6.9s6.7-3 6.7-6.9c0-4-4.1-8.6-6.7-12.1zm0 16.6c-2.4 0-4.3-1.9-4.3-4.3 0-1.6.9-3.6 2.2-5.6.7 1.7 2.4 2.7 3.8 3.6 1.2.8 2.2 1.5 2.4 2.8.1 2-1.8 3.5-4.1 3.5z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'AAVE':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`aave-${uid}`} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#B6509E" />
              <stop offset="100%" stopColor="#2EBAC6" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="16" fill={`url(#aave-${uid})`} />
          <path
            d="M21.4 22.8l-4.2-11.2c-.3-.8-1-.9-1.2-.9s-.9.1-1.2.9l-1.9 5h-1.8c-.6 0-1 .5-1 1s.4 1 1 1h1l-1.5 4.2c-.2.5 0 1.1.5 1.3.5.2 1.1 0 1.3-.5l1.8-5h1.6c.5 0 .9-.4.9-1s-.4-1-.9-1h-.8l1-2.8 3.2 8.8c.2.5.8.8 1.3.6.5-.2.8-.8.6-1.4z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'UNI':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="16" cy="16" r="16" fill="#FF007A" />
          <path
            d="M11.6 10.2c1.2-.8 2.6-.7 3.8.2l1.6-2.5 1.4 2.4c1.4-.3 3 .5 3.6 2 .5 1.3.1 2.9-.9 3.9-.6.6-.9 1.3-.8 2.2.2 1.5-.6 3.1-2.1 3.7-1.6.7-3.4.1-4.3-1.2-.4-.6-.5-1.4-.3-2.1-1.8-.3-3.2-1.8-3.3-3.7-.1-1.9 0-3.7 1.3-4.9z"
            fill="#FFFFFF"
          />
          <circle cx="14.5" cy="14.5" r="1.1" fill="#FF007A" />
        </svg>
      );

    case 'XRP':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="16" cy="16" r="16" fill="#23292F" />
          <path
            d="M22.4 8.5h2.5l-5.7 5.6c-1.8 1.7-4.6 1.7-6.4 0L7.1 8.5h2.5l4.4 4.3c1.1 1.1 2.9 1.1 4 0l4.4-4.3zm-12.8 15H7.1l5.7-5.6c1.8-1.7 4.6-1.7 6.4 0l5.7 5.6h-2.5L18 19.2c-1.1-1.1-2.9-1.1-4 0l-4.4 4.3z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'USDT':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="16" cy="16" r="16" fill="#26A17B" />
          <path
            d="M17.9 17.3v-.1c-.1 0-.7.1-1.9.1-1 0-1.7-.1-1.9-.1v.1c-3.8-.2-6.6-.8-6.6-1.6 0-.7 2.8-1.4 6.6-1.6v2.5c.2 0 .9.1 1.9.1 1.2 0 1.8-.1 1.9-.1v-2.5c3.8.2 6.6.8 6.6 1.6 0 .8-2.8 1.4-6.6 1.6zm0-3.4v-2.3h5.3V8.2H8.8v3.4h5.3v2.3c-4.3.2-7.5 1-7.5 2s3.2 1.8 7.5 2v7h3.8v-7c4.3-.2 7.5-1 7.5-2s-3.2-1.8-7.5-2z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'USDC':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="16" cy="16" r="16" fill="#2775CA" />
          <path
            d="M16 6.2a9.8 9.8 0 0 0-3.3.6v2a7.8 7.8 0 0 1 6.6 0v-2A9.8 9.8 0 0 0 16 6.2zm-7.5 3.6a9.8 9.8 0 0 0 0 12.4l1.4-1.4a7.8 7.8 0 0 1 0-9.6L8.5 9.8zm15 0l-1.4 1.4a7.8 7.8 0 0 1 0 9.6l1.4 1.4a9.8 9.8 0 0 0 0-12.4zM16 25.8a9.8 9.8 0 0 0 3.3-.6v-2a7.8 7.8 0 0 1-6.6 0v2a9.8 9.8 0 0 0 3.3.6z"
            fill="#FFFFFF"
            fillOpacity="0.85"
          />
          <path
            d="M16.9 10.6v1.2c1.4.2 2.3 1 2.4 2.2h-1.6c-.1-.6-.6-1-1.5-1-.9 0-1.4.4-1.4 1s.5.9 1.8 1.2c1.9.4 2.9 1.1 2.9 2.5 0 1.3-1 2.2-2.6 2.4v1.3h-1.5v-1.3c-1.6-.2-2.6-1.1-2.7-2.4h1.6c.1.7.7 1.2 1.8 1.2 1 0 1.6-.4 1.6-1.1 0-.6-.5-.9-1.8-1.2-1.9-.4-2.9-1.1-2.9-2.4 0-1.2 1-2.1 2.5-2.3v-1.3h1.4z"
            fill="#FFFFFF"
          />
        </svg>
      );

    default:
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="16" cy="16" r="16" fill="#F0B90B" />
          <text
            x="16"
            y="20"
            textAnchor="middle"
            className="fill-[#0B0E11] font-mono text-[10px] font-bold"
          >
            {sym.slice(0, 3)}
          </text>
        </svg>
      );
  }
}
