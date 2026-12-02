/** One credited artist as Discogs gives it: the main name, the name printed on the release, and the joining word. */
export interface ArtistCredit {
  name: string
  credited: string
  join: string
}

/**
 * Joins a track's credited artists as printed on the release (name variations), and by their
 * main Discogs names when those differ. Discogs' "(2)" numbering is dropped from both.
 */
export function artistNames(credits: ArtistCredit[]): { artist: string; mainArtist?: string } {
  const artist = joined(credits.map((credit) => ({ ...credit, name: credit.credited || credit.name })))
  const main = joined(credits)
  return main && main !== artist ? { artist, mainArtist: main } : { artist }
}

function joined(credits: ArtistCredit[]): string {
  return credits
    .map((credit, index) => {
      const name = credit.name.replace(/\s\(\d+\)$/, "")
      const join = index < credits.length - 1 ? credit.join.trim() || "," : ""
      return join === "," ? `${name}, ` : join ? `${name} ${join} ` : name
    })
    .join("")
    .trim()
}
