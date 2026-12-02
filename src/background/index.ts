import type { LookupMessage, LookupStart, Track, TrackMatch } from "../types"
import { findTrackVideos } from "./match"
import { registerYouTubeHeaders } from "./headers"

const searchGapMs = 1_500
const cachePrefix = "lookup:"
const headersReady = registerYouTubeHeaders()

/**
 * Streams a release's tracklist, then each track's YouTube matches, to the page as they are
 * found. Finished lookups are kept for the browser session so a revisit is instant.
 */
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "lookup") return
  let open = true
  port.onDisconnect.addListener(() => (open = false))
  const send = (message: LookupMessage): void => {
    if (open) port.postMessage(message)
  }
  port.onMessage.addListener((start: LookupStart) => {
    lookup(start, send, () => open).catch((error: unknown) =>
      send({ type: "error", message: error instanceof Error ? error.message : String(error) })
    )
  })
})

async function lookup(
  start: LookupStart,
  send: (message: LookupMessage) => void,
  isOpen: () => boolean
): Promise<void> {
  const key = `${cachePrefix}${start.kind}/${start.id}`
  const cached = (await chrome.storage.session.get(key))[key] as { tracks: Track[]; matches: TrackMatch[] } | undefined
  if (cached) {
    send({ type: "release", tracks: cached.tracks })
    for (const match of cached.matches) send({ type: "match", match })
    send({ type: "done" })
    return
  }

  await headersReady
  const tracks = start.tracks
  send({ type: "release", tracks })
  const matches: TrackMatch[] = []
  for (const [index, track] of tracks.entries()) {
    if (!isOpen()) return
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, searchGapMs))
    send({ type: "searching", position: track.position })
    let match: TrackMatch
    try {
      match = { position: track.position, videos: await findTrackVideos(track) }
    } catch (error) {
      console.warn(`Search failed for ${track.position}`, error)
      match = { position: track.position, videos: [], failed: true }
    }
    matches.push(match)
    send({ type: "match", match })
  }
  if (matches.every((match) => !match.failed))
    await chrome.storage.session.set({ [key]: { tracks, matches } })
  send({ type: "done" })
}
