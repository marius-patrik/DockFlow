export interface NormalizedGenre {
  canonical: string;
  path: string[];
  genres: string[];
}

const GENRE_ALIASES: Record<string, string[]> = {
  'hip-hop': ['Hip-Hop'],
  'hip hop': ['Hip-Hop'],
  hiphop: ['Hip-Hop'],
  rap: ['Hip-Hop'],
  'czech rap': ['Hip-Hop', 'Czech Rap'],
  'slovak rap': ['Hip-Hop', 'Slovak Rap'],
  trap: ['Hip-Hop', 'Trap'],
  'drum & bass': ['Electronic', 'Drum & Bass'],
  'drum and bass': ['Electronic', 'Drum & Bass'],
  dnb: ['Electronic', 'Drum & Bass'],
  jungle: ['Electronic', 'Drum & Bass', 'Jungle'],
  house: ['Electronic', 'House'],
  'deep house': ['Electronic', 'House', 'Deep House'],
  techno: ['Electronic', 'Techno'],
  trance: ['Electronic', 'Trance'],
  dubstep: ['Electronic', 'Dubstep'],
  edm: ['Electronic', 'EDM'],
  electronic: ['Electronic'],
  electronica: ['Electronic'],
  dance: ['Electronic', 'Dance'],
  ambient: ['Electronic', 'Ambient'],
  rock: ['Rock'],
  'alternative rock': ['Rock', 'Alternative'],
  alternative: ['Rock', 'Alternative'],
  indie: ['Rock', 'Indie'],
  'indie rock': ['Rock', 'Indie'],
  metal: ['Rock', 'Metal'],
  'heavy metal': ['Rock', 'Metal', 'Heavy Metal'],
  punk: ['Rock', 'Punk'],
  'punk rock': ['Rock', 'Punk'],
  pop: ['Pop'],
  'k-pop': ['Pop', 'K-Pop'],
  kpop: ['Pop', 'K-Pop'],
  jazz: ['Jazz'],
  'smooth jazz': ['Jazz', 'Smooth Jazz'],
  classical: ['Classical'],
  opera: ['Classical', 'Opera'],
  folk: ['Folk'],
  country: ['Country'],
  'r&b': ['R&B'],
  'rhythm and blues': ['R&B'],
  soul: ['R&B', 'Soul'],
  blues: ['Blues'],
  reggae: ['Reggae'],
  latin: ['Latin'],
  soundtrack: ['Soundtrack'],
  score: ['Soundtrack', 'Score'],
  children: ['Children'],
  'childrens music': ['Children'],
  "children's music": ['Children'],
  'spoken word': ['Spoken Word'],
  world: ['World'],
  funk: ['Funk'],
  disco: ['Funk', 'Disco'],
};

function titleCaseGenre(value: string): string {
  return value
    .split(/\s+/)
    .map((word) =>
      word.length <= 2 && word === word.toUpperCase()
        ? word
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(' ');
}

/**
 * Canonicalise a free-text genre tag. Multiple genres separated by
 * `;`, `/` or `,` keep every entry; the first is primary and owns the
 * hierarchy path. Unknown genres keep their (title-cased) name as a
 * top-level node instead of being forced into a wrong bucket.
 */
export function normalizeGenre(value: string): NormalizedGenre {
  const parts = value
    .split(/[;/,]/)
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 8);
  if (!parts.length) return { canonical: '', path: [], genres: [] };
  const genres: string[] = [];
  let primaryPath: string[] = [];
  for (const [index, part] of parts.entries()) {
    const alias = GENRE_ALIASES[part.toLowerCase()];
    const canonical = alias?.[alias.length - 1] ?? titleCaseGenre(part);
    if (!genres.includes(canonical)) genres.push(canonical);
    if (index === 0) primaryPath = alias ?? [canonical];
  }
  return { canonical: genres[0] ?? '', path: primaryPath, genres };
}
