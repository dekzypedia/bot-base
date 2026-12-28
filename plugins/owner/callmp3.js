/**
 * Call MP3
 * .callmp3 <nomor> | <judul lagu>  -> telepon nomor WhatsApp sambil memutar lagu YouTube (owner)
 * .endcall                         -> putuskan panggilan aktif
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg'
import { makeVoipClient } from '@dekzypedia/baileys-dekzy'
import yts from '../../lib/ytsearch.js'
import { fetchYoutubeAudio } from '../../lib/channelSend.js'

const ffmpegPath = ffmpegInstaller?.path || 'ffmpeg'

let voipClient = null
let voipSock = null

function audioDuration(file, fallback = 180) {
	return new Promise(resolve => {
		execFile(ffmpegPath, ['-i', file], { timeout: 10000 }, (_error, _stdout, stderr) => {
			const match = String(stderr || '').match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/)
			if (match) {
				const seconds = +match[1] * 3600 + +match[2] * 60 + +match[3]
				if (Number.isFinite(seconds) && seconds > 0) {
					return resolve(Math.ceil(seconds))
				}
			}
			resolve(Math.ceil(fallback))
		})
	})
}

const cleanupFile = file => {
	try {
		if (file && fs.existsSync(file)) fs.unlinkSync(file)
	} catch {
		// abaikan
	}
}

export default {
	name: 'callmp3',
	command: ['callmp3', 'endcall', 'tutuptelepon', 'stopcall'],
	category: 'owner',
	description: 'Telepon nomor WhatsApp sambil memutar lagu YouTube',
	ownerOnly: true,

	async run({ sock, msg, jid, argText, command, config, reply }) {
		const react = async emoji => {
			try {
				await sock.sendMessage(jid, { react: { text: emoji, key: msg.key } })
			} catch {
				// abaikan
			}
		}

		// endcall
		if (/^(endcall|tutuptelepon|stopcall)$/i.test(command)) {
			const active = global.activeCall
			if (!active) {
				return reply({ text: 'Tidak ada panggilan yang sedang aktif.' })
			}

			try {
				for (const method of ['terminate', 'end', 'close']) {
					if (typeof active[method] === 'function') {
						active[method]()
						break
					}
				}
				if (typeof global.activeCallCleanup === 'function') global.activeCallCleanup()
				else global.activeCall = null
				return reply({ text: 'Panggilan berhasil diputus.' })
			} catch (error) {
				return reply({ text: `Gagal memutus panggilan: ${error?.message || error}` })
			}
		}

		// callmp3
		const raw = String(argText ?? '').trim()
		const prefix = config?.prefix?.[0] ?? '.'
		if (!raw) {
			return reply({
				text: [
					'*CALL MP3*',
					'',
					`Format: ${prefix}callmp3 628xxx | judul lagu`,
					`Contoh: ${prefix}callmp3 628123456789 | on my way`,
					'',
					`Putus: ${prefix}endcall`
				].join('\n')
			})
		}

		const [targetRaw, ...rest] = raw.split('|')
		const target = String(targetRaw ?? '').replace(/\D/g, '')
		const judul = rest.join('|').trim()
		if (!target || target.length < 10) return reply({ text: 'Nomor tidak valid.' })
		if (!judul) return reply({ text: 'Judul lagu kosong.' })

		if (typeof makeVoipClient !== 'function') {
			return reply({
				text: 'Versi Baileys bot ini belum menyediakan `makeVoipClient`, jadi fitur telepon belum bisa dipakai. Update `@dekzypedia/baileys-dekzy` ke versi terbaru lalu restart bot.'
			})
		}

		try {
			await import('@roamhq/wrtc')
		} catch {
			return reply({
				text: 'Paket `@roamhq/wrtc` belum terpasang. Jalankan `npm install` lalu restart bot.'
			})
		}

		let file = null
		try {
			await react('⏳')
			await reply({ text: `Mencari lagu: *${judul}*...` })
			const video = (await yts(judul)).videos?.[0]
			if (!video) return reply({ text: 'Lagu tidak ditemukan.' })

			await reply({ text: `Mengunduh audio: *${video.title}*...` })
			file = path.join(os.tmpdir(), `call_${Date.now()}.mp3`)
			await fetchYoutubeAudio(video.url, file)

			const seconds = (await audioDuration(file, video.seconds || 180)) + 3
			if (!voipClient || voipSock !== sock) {
				voipClient = await makeVoipClient(sock, { ffmpegPath })
				voipSock = sock
			}

			await reply({
				text: `Memanggil *${target}* sambil memutar *${video.title}* (${seconds} detik)...`
			})

			const call = await voipClient.call(target, {
				durationMs: seconds * 1000,
				audioSource: file
			})

			let cleaned = false
			const cleanup = () => {
				if (cleaned) return
				cleaned = true
				if (global.activeCall === call) global.activeCall = null
				if (global.activeCallCleanup === cleanup) global.activeCallCleanup = null
				cleanupFile(file)
				try {
					call?.end?.()
				} catch {
					// abaikan
				}
			}

			global.activeCall = call
			global.activeCallCleanup = cleanup
			call.on?.('ended', cleanup)
			call.on?.('error', error => {
				console.error('[CALLMP3]', error?.message || error)
				cleanup()
			})
			await react('✅')
		} catch (error) {
			console.error('[CALLMP3]', error)
			cleanupFile(file)
			await react('❌')
			return reply({ text: `Error: ${error?.detail || error?.message || error}` })
		}
	}
}
