import type { LookupRequest, Track } from "../types"
import { artistNames } from "./credits"
import { clock } from "./dom"

type Ref = { __ref: string }
type Credit = { displayName?: string; nameVariation?: string | null; joiningText?: string | null }
type CachedTrack = {
  title?: string
  position?: string
  durationInSeconds?: number | null
  trackType?: string
  primaryArtists?: Credit[]
}
type CachedRelease = { primaryArtists?: Credit[]; tracks?: Ref[]; keyRelease?: Ref }

/**
 * Reads the tracklist shown on a Discogs release or master page: from the data Discogs embeds
 * in the page when it is for this page, otherwise from the tracklist table itself.
 */
export function readTracks(request: LookupRequest, table: HTMLTableElement): Track[] {
  const fromData = readPageData(request)
  return fromData.length > 0 ? fromData : readTable(table)
}

/** The page's embedded data (`#dsdata`): the same credits the Discogs API gives. */
function readPageData({ kind, id }: LookupRequest): Track[] {
  try {
    const data: Record<string, unknown> = JSON.parse(document.getElementById("dsdata")?.textContent ?? "{}").data ?? {}
    const entry = (key: string): CachedRelease | undefined => data[key] as CachedRelease | undefined
    const release =
      kind === "releases"
        ? entry(`Release:{"discogsId":${id}}`)
        : entry(entry(`MasterRelease:{"discogsId":${id}}`)?.keyRelease?.__ref ?? "")
    if (!release?.tracks) return []
    return release.tracks
      .map((ref) => data[ref.__ref] as CachedTrack | undefined)
      .filter((track): track is CachedTrack => track?.trackType === "TRACK" && Boolean(track.title))
      .map((track) => {
        const credits = track.primaryArtists?.length ? track.primaryArtists : (release.primaryArtists ?? [])
        const names = artistNames(
          credits.map((credit) => ({
            name: credit.displayName ?? "",
            credited: credit.nameVariation || credit.displayName || "",
            join: credit.joiningText ?? ""
          }))
        )
        return {
          position: track.position ?? "",
          ...names,
          title: track.title ?? "",
          duration: track.durationInSeconds ? clock(track.durationInSeconds) : ""
        }
      })
  } catch {
    return []
  }
}

/** The tracklist table, for when the embedded data is missing or for another page. */
function readTable(table: HTMLTableElement): Track[] {
  const headline = document.querySelector("h1")?.textContent?.split(" – ")[0] ?? ""
  return [...table.querySelectorAll<HTMLTableRowElement>("tr[data-track-position]")].flatMap((row) => {
    // The title is its own span; the cell can also hold the track's credits.
    const title = (row.querySelector("span[class^='trackTitle']") ?? row.querySelector("[class^='trackTitle']"))?.textContent?.trim()
    if (!title) return []
    const credited = row.querySelector("[class^='artist']")?.textContent?.replace(/\s*–\s*$/, "").trim()
    const artist = cleanName(credited || headline)
    return [
      {
        position: row.dataset.trackPosition ?? "",
        artist,
        title,
        duration: row.querySelector("[class^='duration']")?.textContent?.trim() ?? ""
      }
    ]
  })
}

/** Drops the marks Discogs prints after names: "*" for a name variation and "(2)" numbering. */
function cleanName(value: string): string {
  return value.replace(/\*/g, "").replace(/\s\(\d+\)/g, "").replace(/\s+/g, " ").trim()
}
