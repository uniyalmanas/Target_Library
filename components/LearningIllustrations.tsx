"use client";

export function LearningHeroSvg({ className = "w-full max-w-[260px] h-auto" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="88" cy="108" r="74" fill="#4285F4" fillOpacity="0.14" />
      <circle cx="222" cy="96" r="64" fill="#34A853" fillOpacity="0.14" />
      <circle cx="164" cy="148" r="56" fill="#FBBC05" fillOpacity="0.16" />

      <rect x="44" y="92" width="232" height="98" rx="18" fill="currentColor" fillOpacity="0.06" />
      <path
        d="M58 96C58 88.268 64.268 82 72 82H154V176H72C64.268 176 58 169.732 58 162V96Z"
        fill="#FFFFFF"
        stroke="#4285F4"
        strokeWidth="2.5"
      />
      <path
        d="M262 96C262 88.268 255.732 82 248 82H166V176H248C255.732 176 262 169.732 262 162V96Z"
        fill="#FFFFFF"
        stroke="#34A853"
        strokeWidth="2.5"
      />

      <rect x="76" y="102" width="58" height="8" rx="4" fill="#4285F4" fillOpacity="0.28" />
      <rect x="76" y="118" width="48" height="6" rx="3" fill="#4285F4" fillOpacity="0.18" />
      <rect x="76" y="132" width="54" height="6" rx="3" fill="#4285F4" fillOpacity="0.18" />
      <rect x="76" y="146" width="40" height="6" rx="3" fill="#4285F4" fillOpacity="0.18" />

      <circle cx="186" cy="107" r="6" fill="#34A853" />
      <path d="M183.5 107L185.3 108.8L189 105" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="198" y="104" width="44" height="6" rx="3" fill="#34A853" fillOpacity="0.3" />

      <circle cx="186" cy="127" r="6" fill="#FBBC05" />
      <rect x="198" y="124" width="38" height="6" rx="3" fill="#FBBC05" fillOpacity="0.35" />

      <circle cx="186" cy="147" r="6" fill="#EA4335" />
      <rect x="198" y="144" width="46" height="6" rx="3" fill="#EA4335" fillOpacity="0.25" />

      <g transform="translate(116, 18)">
        <path d="M44 8L86 24L44 40L2 24L44 8Z" fill="#1A73E8" />
        <path d="M18 31V47C18 52.5 29.6 58 44 58C58.4 58 70 52.5 70 47V31L44 41L18 31Z" fill="#174EA6" />
        <path d="M78 27V49" stroke="#FBBC05" strokeWidth="3" strokeLinecap="round" />
        <circle cx="78" cy="51" r="4" fill="#FBBC05" />
      </g>

      <path d="M270 36L273.8 46.2L284 50L273.8 53.8L270 64L266.2 53.8L256 50L266.2 46.2L270 36Z" fill="#FBBC05" />
      <path d="M48 44L50.5 50.5L57 53L50.5 55.5L48 62L45.5 55.5L39 53L45.5 50.5L48 44Z" fill="#EA4335" />
    </svg>
  );
}

export function QuizCardSvg({ className = "w-24 h-20" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 96" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <rect x="10" y="12" width="100" height="72" rx="14" fill="#4285F4" fillOpacity="0.12" />
      <rect x="20" y="22" width="80" height="52" rx="10" fill="#FFFFFF" stroke="#4285F4" strokeWidth="2" />
      <circle cx="34" cy="37" r="5" fill="#34A853" />
      <path d="M32 37L33.5 38.5L36.5 35.5" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="44" y="34" width="44" height="6" rx="3" fill="#4285F4" fillOpacity="0.35" />
      <circle cx="34" cy="52" r="5" fill="#E2E8F0" />
      <rect x="44" y="49" width="36" height="6" rx="3" fill="#CBD5E1" />
      <circle cx="34" cy="65" r="5" fill="#FBBC05" fillOpacity="0.85" />
      <rect x="44" y="62" width="40" height="6" rx="3" fill="#FBBC05" fillOpacity="0.3" />
      <path d="M98 10L100.5 16.5L107 19L100.5 21.5L98 28L95.5 21.5L89 19L95.5 16.5L98 10Z" fill="#FBBC05" />
    </svg>
  );
}

export function AiMentorSvg({ className = "w-24 h-20" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 96" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <circle cx="60" cy="48" r="36" fill="#34A853" fillOpacity="0.12" />
      <rect x="20" y="22" width="62" height="38" rx="12" fill="#FFFFFF" stroke="#34A853" strokeWidth="2" />
      <path d="M32 60L26 70L42 60H32Z" fill="#34A853" />
      <rect x="31" y="34" width="40" height="6" rx="3" fill="#34A853" fillOpacity="0.35" />
      <rect x="31" y="44" width="28" height="5" rx="2.5" fill="#34A853" fillOpacity="0.2" />
      <circle cx="90" cy="30" r="14" fill="#1A73E8" />
      <path d="M90 22L92.2 27.8L98 30L92.2 32.2L90 38L87.8 32.2L82 30L87.8 27.8L90 22Z" fill="#FFFFFF" />
    </svg>
  );
}

export function ExamTargetSvg({ className = "w-24 h-20" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 96" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <circle cx="58" cy="50" r="34" fill="#FBBC05" fillOpacity="0.16" />
      <circle cx="58" cy="50" r="24" fill="#FFFFFF" stroke="#EA4335" strokeWidth="2.5" />
      <circle cx="58" cy="50" r="13" fill="#FBBC05" fillOpacity="0.35" stroke="#FBBC05" strokeWidth="2" />
      <circle cx="58" cy="50" r="5" fill="#EA4335" />
      <path d="M88 20L61 47" stroke="#1A73E8" strokeWidth="3" strokeLinecap="round" />
      <path d="M88 20L80 20L88 28V20Z" fill="#1A73E8" />
    </svg>
  );
}
