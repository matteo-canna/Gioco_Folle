// Cartoline vettoriali originali. I colori della via riprendono la fascia del tabellone.
export function postcard(kind: string, tint: string | null = null) {
  const train = kind === 'station';
  const gift = kind === 'sorte' || kind === 'quartiere' || kind === 'card';
  const color = tint ?? (gift ? '#995780' : train ? '#396c93' : '#22877d');
  const houses = [9,40,77,109,145,178,211].map((x,i) => {
    const y = 31 + (i*13)%18;
    return `<g transform="translate(${x} ${y})">
      <path d="M0 0h26v35H0z" fill="${i%2 ? '#f6c587' : '#fff3d4'}"/>
      <path d="M-3 1l16-13L29 1z" fill="${i%2 ? '#db7350' : color}"/>
      <path d="M5 6h5v7H5zM16 6h5v7h-5zM5 18h5v7H5zM16 18h5v10h-5z" fill="#365060"/>
    </g>`;
  }).join('');
  const subject = train ? `<g transform="translate(62 23)"><path fill="#f3c369" d="M0 34V6h91q18 0 28 28Z"/>
    <path d="M0 30h117M11 14h10m5 0h10m5 0h10m5 0h10m5 0h10m6 0h16" stroke="#264156" stroke-width="7"/>
    <circle cx="23" cy="34" r="6" fill="#172f40"/><circle cx="90" cy="34" r="6" fill="#172f40"/></g>`
    : gift ? `<g transform="translate(120 35) rotate(-10)"><rect x="-21" y="-26" width="42" height="52" rx="5" stroke="#ffe0a2" stroke-width="3" fill="#fff5da"/>
    <path fill="${color}" d="M0-19L5-6 16 0 5 5 0 18-5 5-16 0-5-6Z"/></g>`
    : kind === 'utility' ? '<path d="M134 6L99 37h19l-9 24 34-34h-18Z" fill="#ffdb72" stroke="#fef4bd" stroke-width="3"/>' : '';
  return `<svg class="postcard" aria-hidden="true" viewBox="0 0 246 68" preserveAspectRatio="xMidYMid slice">
    <path fill="${color}" d="M0 0h246v68H0z"/><path fill="#fff5dc" opacity=".3" d="M0 0h246v68H0z"/>
    <circle cx="175" cy="21" r="14" fill="#ffdf92"/>
    <path fill="#4a817a" d="M0 31L49 6 96 42 129 16 162 44 224 18 246 33V68H0Z"/>
    <path fill="#275b60" d="M0 43L68 22 117 54 164 30 225 48 246 37V68H0Z"/>
    <path d="M65 15q5-4 9 0 5-5 10-1m6-5q3-3 6 0 4-4 7 0" fill="none" stroke="#fff4e3" stroke-width="1.5"/>
    ${houses}<path d="M0 59H246V68H0z" fill="#194552"/>${subject}
  </svg>`;
}

export const gavel = `<svg class="gavel" aria-hidden="true" viewBox="0 0 52 48" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round">
  <path d="M4 43h28M10 38h16"/><g><path d="M9 10v19m14-19v19M24 20h22" />
  <path stroke-width="9" d="M16 14v11"/></g></svg>`;
