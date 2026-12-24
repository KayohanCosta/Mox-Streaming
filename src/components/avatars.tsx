import type { ReactNode } from "react";

/** Avatares originais do MOX: bichinhos e personagens simples, desenhados para ficar bem sobre qualquer cor de perfil. */
const F = "#fff";            // rosto
const S = "#ffffffb3";       // sombra suave
const D = "#241a36";         // detalhes escuros
export type AvatarArt = { id: string; label: string; art: ReactNode };

export const AVATARS: AvatarArt[] = [
  { id: "gato", label: "Gato", art: <>
    <path d="M24 44 L28 16 L46 32 Z M76 44 L72 16 L54 32 Z" fill={F}/><ellipse cx="50" cy="58" rx="29" ry="25" fill={F}/>
    <circle cx="40" cy="55" r="3.4" fill={D}/><circle cx="60" cy="55" r="3.4" fill={D}/><path d="M46 63 L54 63 L50 68 Z" fill={D}/>
    <path d="M18 60 L34 63 M18 68 L34 66 M82 60 L66 63 M82 68 L66 66" stroke={S} strokeWidth="2" strokeLinecap="round"/></> },
  { id: "raposa", label: "Raposa", art: <>
    <path d="M18 28 L40 42 L60 42 L82 28 L80 60 Q50 90 20 60 Z" fill={F}/><path d="M38 72 Q50 84 62 72 Q50 66 38 72Z" fill={S}/>
    <circle cx="39" cy="54" r="3.4" fill={D}/><circle cx="61" cy="54" r="3.4" fill={D}/><circle cx="50" cy="73" r="4.4" fill={D}/></> },
  { id: "coruja", label: "Coruja", art: <>
    <path d="M24 26 L38 36 L62 36 L76 26 L80 66 Q50 92 20 66 Z" fill={F}/><circle cx="38" cy="52" r="11" fill={S}/><circle cx="62" cy="52" r="11" fill={S}/>
    <circle cx="38" cy="52" r="6.5" fill={F}/><circle cx="62" cy="52" r="6.5" fill={F}/><circle cx="39" cy="53" r="3.2" fill={D}/><circle cx="61" cy="53" r="3.2" fill={D}/><path d="M45 62 L55 62 L50 71 Z" fill={D}/></> },
  { id: "urso", label: "Urso", art: <>
    <circle cx="28" cy="32" r="11" fill={F}/><circle cx="72" cy="32" r="11" fill={F}/><circle cx="50" cy="56" r="29" fill={F}/><ellipse cx="50" cy="66" rx="13" ry="10" fill={S}/>
    <circle cx="40" cy="52" r="3.4" fill={D}/><circle cx="60" cy="52" r="3.4" fill={D}/><ellipse cx="50" cy="63" rx="4.6" ry="3.4" fill={D}/></> },
  { id: "coelho", label: "Coelho", art: <>
    <ellipse cx="37" cy="26" rx="8" ry="21" fill={F}/><ellipse cx="63" cy="26" rx="8" ry="21" fill={F}/><ellipse cx="37" cy="27" rx="3.6" ry="14" fill={S}/><ellipse cx="63" cy="27" rx="3.6" ry="14" fill={S}/>
    <circle cx="50" cy="62" r="26" fill={F}/><circle cx="41" cy="59" r="3.2" fill={D}/><circle cx="59" cy="59" r="3.2" fill={D}/><path d="M46 67 L54 67 L50 72 Z" fill={D}/></> },
  { id: "panda", label: "Panda", art: <>
    <circle cx="28" cy="32" r="11" fill={D}/><circle cx="72" cy="32" r="11" fill={D}/><circle cx="50" cy="57" r="29" fill={F}/>
    <ellipse cx="38" cy="54" rx="8" ry="10" fill={D} transform="rotate(20 38 54)"/><ellipse cx="62" cy="54" rx="8" ry="10" fill={D} transform="rotate(-20 62 54)"/>
    <circle cx="39" cy="54" r="2.8" fill={F}/><circle cx="61" cy="54" r="2.8" fill={F}/><ellipse cx="50" cy="66" rx="5" ry="3.6" fill={D}/></> },
  { id: "robo", label: "Robô", art: <>
    <path d="M50 16 V28" stroke={F} strokeWidth="4" strokeLinecap="round"/><circle cx="50" cy="14" r="5" fill={F}/>
    <rect x="22" y="28" width="56" height="48" rx="14" fill={F}/><rect x="31" y="42" width="14" height="12" rx="4" fill={D}/><rect x="55" y="42" width="14" height="12" rx="4" fill={D}/>
    <path d="M38 64 H62" stroke={D} strokeWidth="4" strokeLinecap="round"/><rect x="14" y="44" width="6" height="16" rx="3" fill={S}/><rect x="80" y="44" width="6" height="16" rx="3" fill={S}/></> },
  { id: "polvo", label: "Polvo", art: <>
    <circle cx="50" cy="44" r="27" fill={F}/><path d="M24 58 Q22 82 32 84 Q36 72 38 62 M40 66 Q40 88 50 88 Q60 88 60 66 M62 62 Q64 72 68 84 Q78 82 76 58" fill={F} stroke={F} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
    <circle cx="40" cy="44" r="3.6" fill={D}/><circle cx="60" cy="44" r="3.6" fill={D}/><path d="M44 54 Q50 59 56 54" stroke={D} strokeWidth="3" fill="none" strokeLinecap="round"/></> },
  { id: "dino", label: "Dino", art: <>
    <path d="M30 34 L36 20 L44 32 L52 18 L60 32 L68 22 L70 36" fill={S}/><rect x="22" y="32" width="58" height="46" rx="20" fill={F}/>
    <circle cx="42" cy="52" r="3.6" fill={D}/><circle cx="62" cy="52" r="3.6" fill={D}/><circle cx="70" cy="64" r="1.8" fill={D}/><circle cx="76" cy="64" r="1.8" fill={D}/><path d="M42 68 Q54 76 66 70" stroke={D} strokeWidth="3" fill="none" strokeLinecap="round"/></> },
  { id: "estrela", label: "Estrela", art: <>
    <path d="M50 14 L60 38 L86 40 L66 57 L73 82 L50 68 L27 82 L34 57 L14 40 L40 38 Z" fill={F} stroke={F} strokeWidth="6" strokeLinejoin="round"/>
    <circle cx="42" cy="52" r="3" fill={D}/><circle cx="58" cy="52" r="3" fill={D}/><path d="M44 61 Q50 66 56 61" stroke={D} strokeWidth="3" fill="none" strokeLinecap="round"/></> },
  { id: "astronauta", label: "Astronauta", art: <>
    <circle cx="50" cy="52" r="34" fill={F}/><rect x="26" y="38" width="48" height="30" rx="15" fill={D}/><path d="M34 46 Q40 42 48 44" stroke="#ffffff99" strokeWidth="3.5" fill="none" strokeLinecap="round"/>
    <circle cx="82" cy="52" r="5" fill={S}/><circle cx="18" cy="52" r="5" fill={S}/></> },
];
export const AVATAR_IDS = AVATARS.map(a => a.id);
export const avatarArt = (id?: string) => AVATARS.find(a => a.id === id);
