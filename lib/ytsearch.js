import yts from 'yt-search'

/**
 * Cari video YouTube berdasarkan kata kunci.
 * Mengembalikan bentuk yang sama dengan `yt-search`: { videos: [{ title, url, seconds, ... }] }.
 */
export default async function search(query) {
	const text = String(query ?? '').trim()
	if (!text) {
		return { videos: [] }
	}

	const result = await yts(text)
	const videos = (result.videos ?? []).map(video => ({
		title: video.title,
		url: video.url,
		videoId: video.videoId,
		seconds: video.seconds,
		duration: video.timestamp,
		thumbnail: video.thumbnail
	}))

	return { videos }
}
