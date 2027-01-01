import {useState} from 'react';
import {Package} from 'lucide-react';
import type {Product} from '../config/store';

interface ProductMediaProps {
  product: Product;
  eager?: boolean;
  className?: string;
}

function TelurArtwork() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#F3EFE6]">
      <svg
        viewBox="0 0 240 180"
        className="h-full w-full"
        aria-hidden="true"
        role="presentation"
      >
        <defs>
          <radialGradient id="eggWarm" cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#FFF9EF" />
            <stop offset="65%" stopColor="#E9D3B0" />
            <stop offset="100%" stopColor="#C9A87C" />
          </radialGradient>
          <radialGradient id="eggDeep" cx="42%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FAF0DF" />
            <stop offset="60%" stopColor="#DCBE93" />
            <stop offset="100%" stopColor="#B89364" />
          </radialGradient>
        </defs>
        <ellipse cx="120" cy="144" rx="76" ry="12" fill="#D8CBB8" opacity="0.55" />
        <path
          d="M52 118C52 104 66 96 120 96C174 96 188 104 188 118L178 136C175 142 162 146 120 146C78 146 65 142 62 136L52 118Z"
          fill="#C59D6C"
          opacity="0.28"
        />
        <ellipse cx="92" cy="96" rx="22" ry="29" transform="rotate(-12 92 96)" fill="url(#eggDeep)" />
        <ellipse cx="148" cy="96" rx="22" ry="29" transform="rotate(11 148 96)" fill="url(#eggDeep)" />
        <ellipse cx="120" cy="84" rx="24" ry="32" fill="url(#eggWarm)" />
        <path
          d="M54 118C68 130 172 130 186 118"
          stroke="#9E7B52"
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
          opacity="0.45"
        />
        <path
          d="M72 128C92 136 148 136 168 128"
          stroke="#9E7B52"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
          opacity="0.3"
        />
      </svg>
    </div>
  );
}

function TehArtwork() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#EDF1EA]">
      <svg
        viewBox="0 0 240 180"
        className="h-full w-full"
        aria-hidden="true"
        role="presentation"
      >
        <defs>
          <linearGradient id="teaCup" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#DFE5DC" />
          </linearGradient>
          <linearGradient id="teaTin" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#264C2C" />
            <stop offset="55%" stopColor="#1B5E20" />
            <stop offset="100%" stopColor="#153E1A" />
          </linearGradient>
        </defs>
        <ellipse cx="120" cy="146" rx="74" ry="10" fill="#BFCBB9" opacity="0.55" />
        {/* Tea canister */}
        <rect x="74" y="48" width="54" height="92" rx="8" fill="url(#teaTin)" />
        <rect x="71" y="42" width="60" height="14" rx="5" fill="#D4A017" />
        <rect x="86" y="74" width="30" height="34" rx="4" fill="#F7F8F5" opacity="0.9" />
        {/* Tea cup */}
        <path
          d="M132 104H182C182 128 172 142 157 142C142 142 132 128 132 104Z"
          fill="url(#teaCup)"
          stroke="#C7D0C2"
          strokeWidth="1.5"
        />
        <ellipse cx="157" cy="104" rx="25" ry="6" fill="#C99A4E" />
        <path
          d="M180 112C191 112 193 128 179 131"
          stroke="#C7D0C2"
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
        />
        {/* Gentle jasmine leaf & blossom */}
        <circle cx="101" cy="91" r="6" fill="#D4A017" opacity="0.85" />
        <path
          d="M150 92C148 84 152 80 150 74"
          stroke="#8FA18C"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
          opacity="0.55"
        />
        <path
          d="M163 92C165 84 161 79 164 72"
          stroke="#8FA18C"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
          opacity="0.45"
        />
      </svg>
    </div>
  );
}

function LpgArtwork() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#ECF4EE]">
      <svg
        viewBox="0 0 240 180"
        className="h-full w-full"
        aria-hidden="true"
        role="presentation"
      >
        <defs>
          <linearGradient id="lpgBody" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#66BB6A" />
            <stop offset="40%" stopColor="#81C784" />
            <stop offset="75%" stopColor="#43A047" />
            <stop offset="100%" stopColor="#2E7D32" />
          </linearGradient>
        </defs>
        <ellipse cx="120" cy="148" rx="54" ry="9" fill="#B8CBB9" opacity="0.6" />
        {/* Foot ring */}
        <rect x="88" y="132" width="64" height="14" rx="5" fill="#2E7D32" />
        {/* Handle collar */}
        <path
          d="M95 54V36C95 31 99 28 104 28H136C141 28 145 31 145 36V54"
          fill="none"
          stroke="#2E7D32"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <rect x="112" y="38" width="16" height="16" rx="3" fill="#B0BEC5" />
        <circle cx="120" cy="40" r="6" fill="#C62828" />
        {/* Main cylinder */}
        <rect x="76" y="48" width="88" height="88" rx="32" fill="url(#lpgBody)" />
        {/* Red top collar band */}
        <path d="M84 64C98 54 142 54 156 64" stroke="#C62828" strokeWidth="6" fill="none" strokeLinecap="round" />
        {/* Subtle weld seam */}
        <line x1="78" y1="92" x2="162" y2="92" stroke="#1B5E20" strokeWidth="1.5" opacity="0.25" />
        {/* Label badge */}
        <rect x="96" y="99" width="48" height="22" rx="4" fill="#FFFFFF" opacity="0.92" />
        <text x="120" y="114" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1B5E20" fontFamily="sans-serif">
          3 KG
        </text>
      </svg>
    </div>
  );
}

function MinyakitaArtwork() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#FBF4E1]">
      <svg
        viewBox="0 0 240 180"
        className="h-full w-full"
        aria-hidden="true"
        role="presentation"
      >
        <defs>
          <linearGradient id="oilPouch" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFE082" />
            <stop offset="50%" stopColor="#F4B41A" />
            <stop offset="100%" stopColor="#C98A00" />
          </linearGradient>
        </defs>
        <ellipse cx="120" cy="148" rx="52" ry="9" fill="#DDD0AF" opacity="0.65" />
        {/* Spout cap */}
        <rect x="134" y="25" width="16" height="12" rx="3" fill="#1B5E20" />
        <rect x="136" y="34" width="12" height="10" fill="#FFFFFF" />
        {/* Standing pouch */}
        <path
          d="M84 44C84 38 89 36 96 36H144C151 36 156 38 156 44L168 134C169 142 162 148 153 148H87C78 148 71 142 72 134L84 44Z"
          fill="url(#oilPouch)"
        />
        {/* Crisp top highlight */}
        <path d="M90 48H150" stroke="#FFF8DC" strokeWidth="3" opacity="0.6" strokeLinecap="round" />
        {/* White clean label */}
        <rect x="88" y="66" width="64" height="54" rx="10" fill="#FFFFFF" opacity="0.94" />
        <path d="M120 75C120 75 111 86 111 92C111 97 115 101 120 101C125 101 129 97 129 92C129 86 120 75 120 75Z" fill="#E0A106" />
        <rect x="98" y="106" width="44" height="6" rx="3" fill="#1B5E20" opacity="0.85" />
        {/* Green corner stripe */}
        <path d="M74 134H166L164 142C162 146 158 148 153 148H87C82 148 78 146 76 142L74 134Z" fill="#1B5E20" opacity="0.85" />
      </svg>
    </div>
  );
}

function SphpArtwork() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#EEF3EC]">
      <svg
        viewBox="0 0 240 180"
        className="h-full w-full"
        aria-hidden="true"
        role="presentation"
      >
        <ellipse cx="120" cy="148" rx="56" ry="9" fill="#C4CFC1" opacity="0.6" />
        {/* Rice sack body */}
        <path
          d="M78 44C88 38 152 38 162 44L172 132C173 141 165 147 154 147H86C75 147 67 141 68 132L78 44Z"
          fill="#FFFFFF"
          stroke="#D3DBD0"
          strokeWidth="2"
        />
        {/* Top stitched hem */}
        <path d="M80 42H160" stroke="#1B5E20" strokeWidth="6" strokeLinecap="round" />
        {/* Green & gold accent bands */}
        <path d="M74 84H166L168 106H72L74 84Z" fill="#1B5E20" />
        <path d="M72 106H168L169 112H71L72 106Z" fill="#D4A017" />
        {/* Grains emblem */}
        <ellipse cx="114" cy="67" rx="5" ry="9" transform="rotate(-20 114 67)" fill="#D4A017" opacity="0.85" />
        <ellipse cx="126" cy="67" rx="5" ry="9" transform="rotate(20 126 67)" fill="#D4A017" opacity="0.85" />
        <text x="120" y="99" textAnchor="middle" fontSize="13" fontWeight="800" fill="#FFFFFF" fontFamily="sans-serif" letterSpacing="1">
          SPHP
        </text>
        <text x="120" y="132" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1B5E20" fontFamily="sans-serif">
          BERAS 5 KG
        </text>
      </svg>
    </div>
  );
}

function PupukArtwork() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#EDF2F7]">
      <svg
        viewBox="0 0 240 180"
        className="h-full w-full"
        aria-hidden="true"
        role="presentation"
      >
        <ellipse cx="120" cy="148" rx="58" ry="9" fill="#C4CED9" opacity="0.6" />
        {/* Fertilizer sack */}
        <path
          d="M76 42H164L174 134C175 142 167 148 156 148H84C73 148 65 142 66 134L76 42Z"
          fill="#FAF8F2"
          stroke="#CED6DF"
          strokeWidth="2"
        />
        {/* Stitched top */}
        <path d="M77 40H163" stroke="#1E4D7B" strokeWidth="7" strokeLinecap="round" />
        {/* Leaf icon */}
        <path
          d="M120 60C106 62 98 73 98 86C111 86 121 78 123 64Z"
          fill="#2E7D32"
        />
        <path
          d="M120 62C132 64 141 72 141 85C129 85 121 77 120 62Z"
          fill="#66BB6A"
        />
        {/* Blue label band */}
        <path d="M71 96H169L171 122H69L71 96Z" fill="#1E4D7B" />
        <text x="120" y="114" textAnchor="middle" fontSize="13" fontWeight="800" fill="#FFFFFF" fontFamily="sans-serif" letterSpacing="0.8">
          PUPUK
        </text>
        <rect x="92" y="130" width="56" height="6" rx="3" fill="#D4A017" opacity="0.9" />
      </svg>
    </div>
  );
}

export function ProductMedia({product, eager = false, className = ''}: ProductMediaProps) {
  const [hasError, setHasError] = useState(false);

  if (product.foto_url && !hasError) {
    return (
      <img
        src={product.foto_url}
        alt={product.nama}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className={`h-full w-full object-cover transition-transform duration-300 ${className}`}
      />
    );
  }

  if (product.illustrationKey === 'telur') {
    return <TelurArtwork />;
  }

  if (product.illustrationKey === 'teh') {
    return <TehArtwork />;
  }

  if (product.illustrationKey === 'lpg') {
    return <LpgArtwork />;
  }

  if (product.illustrationKey === 'minyakita') {
    return <MinyakitaArtwork />;
  }

  if (product.illustrationKey === 'sphp') {
    return <SphpArtwork />;
  }

  if (product.illustrationKey === 'pupuk') {
    return <PupukArtwork />;
  }

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#EEF1EC] px-4 text-center text-[#556056]">
      <Package className="h-7 w-7 opacity-55" strokeWidth={1.6} />
      <span className="line-clamp-1 text-xs font-medium opacity-75">{product.kategori}</span>
    </div>
  );
}
