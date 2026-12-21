import { createWriteStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import ytdl from '@distube/ytdl-core'

/**
 * Unduh audio dari URL YouTube ke file lokal.
 * File hasil bisa berupa webm/m4a; ffmpeg di fitur call membaca formatnya langsung.
 */
export async function fetchYoutubeAudio(url, file) {
	if (!url) {
		throw new Error('URL YouTube kosong')
	}
	if (!ytdl.validateURL(url)) {
		throw new Error('URL YouTube tidak valid')
	}

	const stream = ytdl(url, {
		filter: 'audioonly',
		quality: 'highestaudio',
		highWaterMark: 1 << 25
	})

	await pipeline(stream, createWriteStream(file))
	return file
}
