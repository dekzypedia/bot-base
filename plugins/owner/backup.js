/**
 * Backup Script Bot
 * Manual: .backup
 * Auto:   .backup auto <jam|off|status>
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import databaseApi from '../../lib/database.js'

const KEY_ENABLED = 'pluginBackupEnabled'
const KEY_HOURS = 'pluginBackupHours'
const KEY_LAST = 'pluginBackupLast'
const KEY_ERROR = 'pluginBackupError'

const FIRST_RUN_DELAY_MS = 10_000
const MIN_DELAY_MS = 5_000
const RETRY_DELAY_MS = 30 * 60 * 1000
const MAX_TIMEOUT_MS = 2_147_483_647

const state = (globalThis.__vioneraBackup ??= {
	timer: null,
	running: false,
	initialized: false,
	sock: null,
	config: null,
	db: null
})

function crc32(buffer) {
	let crc = 0xffffffff
	for (let i = 0; i < buffer.length; i++) {
		crc ^= buffer[i]
		for (let j = 0; j < 8; j++) {
			crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
		}
	}
	return (crc ^ 0xffffffff) >>> 0
}

function createZip(files) {
	const localParts = []
	const centralParts = []
	let offset = 0
	const now = new Date()
	const dosTime =
		(now.getHours() << 11) |
		(now.getMinutes() << 5) |
		Math.floor(now.getSeconds() / 2)
	const dosDate =
		((Math.max(1980, now.getFullYear()) - 1980) << 9) |
		((now.getMonth() + 1) << 5) |
		now.getDate()

	for (const file of files) {
		const data = fs.readFileSync(file.fullPath)
		const compressed = zlib.deflateRawSync(data, { level: 9 })
		const crc = crc32(data)
		const nameBuffer = Buffer.from(file.relativePath, 'utf8')

		const localHeader = Buffer.alloc(30)
		localHeader.writeUInt32LE(0x04034b50, 0)
		localHeader.writeUInt16LE(20, 4)
		localHeader.writeUInt16LE(0x0800, 6)
		localHeader.writeUInt16LE(8, 8)
		localHeader.writeUInt16LE(dosTime, 10)
		localHeader.writeUInt16LE(dosDate, 12)
		localHeader.writeUInt32LE(crc, 14)
		localHeader.writeUInt32LE(compressed.length, 18)
		localHeader.writeUInt32LE(data.length, 22)
		localHeader.writeUInt16LE(nameBuffer.length, 26)
		localHeader.writeUInt16LE(0, 28)
		localParts.push(localHeader, nameBuffer, compressed)

		const centralHeader = Buffer.alloc(46)
		centralHeader.writeUInt32LE(0x02014b50, 0)
		centralHeader.writeUInt16LE(20, 4)
		centralHeader.writeUInt16LE(20, 6)
		centralHeader.writeUInt16LE(0x0800, 8)
		centralHeader.writeUInt16LE(8, 10)
		centralHeader.writeUInt16LE(dosTime, 12)
		centralHeader.writeUInt16LE(dosDate, 14)
		centralHeader.writeUInt32LE(crc, 16)
		centralHeader.writeUInt32LE(compressed.length, 20)
		centralHeader.writeUInt32LE(data.length, 24)
		centralHeader.writeUInt16LE(nameBuffer.length, 28)
		centralHeader.writeUInt16LE(0, 30)
		centralHeader.writeUInt16LE(0, 32)
		centralHeader.writeUInt16LE(0, 34)
		centralHeader.writeUInt16LE(0, 36)
		centralHeader.writeUInt32LE(0, 38)
		centralHeader.writeUInt32LE(offset, 42)
		centralParts.push(centralHeader, nameBuffer)

		offset += localHeader.length + nameBuffer.length + compressed.length
	}

	const localDirectory = Buffer.concat(localParts)
	const centralDirectory = Buffer.concat(centralParts)
	const end = Buffer.alloc(22)
	end.writeUInt32LE(0x06054b50, 0)
	end.writeUInt16LE(0, 4)
	end.writeUInt16LE(0, 6)
	end.writeUInt16LE(files.length, 8)
	end.writeUInt16LE(files.length, 10)
	end.writeUInt32LE(centralDirectory.length, 12)
	end.writeUInt32LE(localDirectory.length, 16)
	end.writeUInt16LE(0, 20)

	return Buffer.concat([localDirectory, centralDirectory, end])
}

function collectFiles(rootDir) {
	const result = []
	const EXCLUDE_ROOTS = [
		'node_modules',
		'.git',
		'.npm',
		'.cache',
		'session',
		'tmp',
		'temp',
		'backups',
		'dist',
		'build',
		'logs'
	]

	function walk(dir, isInsidePlugins = false) {
		let entries
		try {
			entries = fs.readdirSync(dir, { withFileTypes: true })
		} catch {
			return
		}

		for (const entry of entries) {
			const fullPath = path.join(dir, entry.name)
			const relativePath = path.relative(rootDir, fullPath).replace(/\\/g, '/')

			if (entry.isDirectory()) {
				if (dir === rootDir && EXCLUDE_ROOTS.includes(entry.name)) continue
				if (dir === rootDir && entry.name.startsWith('.')) continue
				walk(fullPath, isInsidePlugins || relativePath === 'plugins')
			} else if (entry.isFile()) {
				if (
					dir === rootDir &&
					(entry.name.endsWith('.zip') ||
						entry.name === 'package-lock.json' ||
						entry.name === 'yarn.lock')
				) {
					continue
				}

				if (isInsidePlugins) {
					if (path.extname(entry.name).toLowerCase() === '.js') {
						result.push({ fullPath, relativePath })
					}
				} else {
					result.push({ fullPath, relativePath })
				}
			}
		}
	}

	walk(rootDir)
	return result.sort((a, b) => a.relativePath.localeCompare(b.relativePath))
}

function buildBackup(botName) {
	const files = collectFiles(process.cwd())
	if (!files.length) throw new Error('Tidak ada file yang bisa di-backup.')

	const now = new Date()
	const dd = String(now.getDate()).padStart(2, '0')
	const mm = String(now.getMonth() + 1).padStart(2, '0')
	const yy = String(now.getFullYear()).slice(-2)
	const date = `${dd}-${mm}-${yy}`
	const safeName =
		String(botName).trim().replace(/\s+/g, '-').replace(/[<>:"/\\|?*]/g, '') ||
		'VIONERA-MULTI-DEVICE'
	const buffer = createZip(files)

	return {
		buffer,
		count: files.length,
		date,
		size: buffer.length,
		fileName: `${safeName}-backup-${date}-${Date.now()}.zip`
	}
}

function formatSize(bytes) {
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

function formatDate(iso) {
	if (!iso) return '-'
	return new Date(iso).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })
}

function clampHours(value, fallback) {
	const n = Number(value)
	if (!Number.isFinite(n) || n <= 0) return fallback
	return Math.max(1, Math.min(168, Math.floor(n)))
}

function getOwnerJid(botConfig) {
	const owners = botConfig?.owner
	const first = Array.isArray(owners) ? owners[0] : owners
	const digits = String(first || '').replace(/[^0-9]/g, '')
	return digits ? `${digits}@s.whatsapp.net` : ''
}

function getStatus(db) {
	const s = db.getSettings()
	const hours = Math.max(1, Number(s[KEY_HOURS]) || 6)
	const last = s[KEY_LAST] || null
	const lastMs = last ? Date.parse(last) : NaN

	return {
		enabled: s[KEY_ENABLED] === true,
		hours,
		last,
		next: Number.isFinite(lastMs) ? new Date(lastMs + hours * 3600000).toISOString() : null,
		error: s[KEY_ERROR] || null
	}
}

function clearTimer() {
	if (state.timer) {
		clearTimeout(state.timer)
		state.timer = null
	}
}

async function runAutoBackup() {
	const { sock, config: botConfig, db } = state
	if (state.running) return false
	if (!sock || !botConfig || !db) return false

	const status = getStatus(db)
	if (!status.enabled) return true

	state.running = true
	try {
		const jid = getOwnerJid(botConfig)
		if (!jid) throw new Error('Nomor owner di config.js belum tersedia.')

		const botName = botConfig?.botName || 'VIONERA MULTI DEVICE'
		const backup = buildBackup(botName)

		await sock.sendMessage(jid, {
			document: backup.buffer,
			fileName: backup.fileName,
			mimetype: 'application/zip',
			caption:
				`> AUTO BACKUP BERHASIL\n\n` +
				`+ Bot      : ${botName}\n` +
				`+ File     : ${backup.fileName}\n` +
				`+ Isi      : ${backup.count} file\n` +
				`+ Ukuran   : ${formatSize(backup.size)}\n` +
				`+ Interval : ${status.hours} jam`
		})

		db.setSetting(KEY_LAST, new Date().toISOString())
		db.setSetting(KEY_ERROR, null)
		return true
	} catch (err) {
		const message = err?.message || String(err)
		console.error('[backup] Auto backup gagal:', message)
		db.setSetting(KEY_ERROR, { at: new Date().toISOString(), message })
		return false
	} finally {
		state.running = false
	}
}

function schedule(delayOverride = null) {
	clearTimer()
	if (!state.db) return

	const status = getStatus(state.db)
	if (!status.enabled) return

	const intervalMs = status.hours * 3600000
	const lastMs = status.last ? Date.parse(status.last) : NaN
	let delay

	if (delayOverride !== null) delay = delayOverride
	else if (Number.isFinite(lastMs)) delay = lastMs + intervalMs - Date.now()
	else delay = FIRST_RUN_DELAY_MS

	delay = Math.min(Math.max(delay, MIN_DELAY_MS), MAX_TIMEOUT_MS)

	state.timer = setTimeout(async () => {
		state.timer = null
		const ok = await runAutoBackup()
		schedule(ok ? null : Math.min(RETRY_DELAY_MS, intervalMs))
	}, delay)

	state.timer.unref?.()
}

function remember(sock, botConfig, db) {
	state.sock = sock
	state.config = botConfig
	state.db = db
}

async function onMessage({ sock, config }) {
	if (!sock) return
	const db = databaseApi
	remember(sock, config, db)

	if (!state.initialized) {
		state.initialized = true
		schedule()
	}
}

async function handleAuto({ reply, args, sock, config }) {
	const db = databaseApi
	remember(sock, config, db)
	state.initialized = true

	const arg = String(args?.[0] || 'status').toLowerCase()
	const current = getStatus(db)

	if (arg === 'on' || /^\d+$/.test(arg)) {
		const hours = clampHours(arg === 'on' ? args?.[1] : arg, current.hours)
		db.setSetting(KEY_ENABLED, true)
		db.setSetting(KEY_HOURS, hours)
		schedule()

		return reply({
			text:
				`> AUTO BACKUP AKTIF\n\n` +
				`+ Interval : ${hours} jam\n` +
				`+ Tujuan   : chat pribadi owner\n\n` +
				`[ ] Backup pertama dikirim beberapa detik lagi kalau belum pernah backup.\n` +
				`[ ] Setting tersimpan, jalan lagi setelah restart begitu ada pesan masuk.`
		})
	}

	if (arg === 'off') {
		db.setSetting(KEY_ENABLED, false)
		clearTimer()
		return reply({ text: '> AUTO BACKUP NONAKTIF\n\n[ ] Backup otomatis tidak akan berjalan lagi.' })
	}

	const errorLine = current.error
		? `+ Gagal terakhir : ${formatDate(current.error.at)}\n+ Alasan         : ${current.error.message}\n`
		: ''

	const prefix = config.prefix[0] ?? '.'

	return reply({
		text:
			`> AUTO BACKUP\n\n` +
			`+ Status     : ${current.enabled ? 'AKTIF' : 'NONAKTIF'}\n` +
			`+ Interval   : ${current.hours} jam\n` +
			`+ Terakhir   : ${formatDate(current.last)}\n` +
			`+ Berikutnya : ${
				current.enabled
					? current.next
						? formatDate(current.next)
						: 'Sebentar lagi'
					: '-'
			}\n` +
			errorLine +
			`\n[ ] ${prefix}backup auto <jam>\n` +
			`[ ] ${prefix}backup auto off`
	})
}

export default {
	name: 'backup',
	command: ['backup', 'backupsc', 'bck'],
	category: 'owner',
	description: 'Backup script bot',
	ownerOnly: true,

	async run({ sock, msg, jid, args, config, reply }) {
		if (String(args?.[0] || '').toLowerCase() === 'auto') {
			return handleAuto({ reply, args: args.slice(1), sock, config })
		}

		const db = databaseApi
		remember(sock, config, db)

		try {
			await reply({ text: '> BACKUP\n\n[ ] Mengumpulkan file...' })

			const botName = config?.botName || 'VIONERA MULTI DEVICE'
			const backup = buildBackup(botName)
			const isGroup = jid.endsWith('@g.us')
			const ownerJid = getOwnerJid(config)
			const target = isGroup ? ownerJid : jid

			if (!target) throw new Error('Nomor owner di config.js belum tersedia.')

			await sock.sendMessage(target, {
				document: backup.buffer,
				fileName: backup.fileName,
				mimetype: 'application/zip',
				caption:
					`> BACKUP BERHASIL\n\n` +
					`+ Bot     : ${botName}\n` +
					`+ File    : ${backup.fileName}\n` +
					`+ Isi     : ${backup.count} file\n` +
					`+ Ukuran  : ${formatSize(backup.size)}\n` +
					`+ Tanggal : ${backup.date}`
			})

			if (isGroup) {
				await reply({ text: '> Backup dikirim ke chat pribadi.' })
			}
		} catch (err) {
			console.error('[BACKUP ERROR]', err)
			await reply({ text: `> BACKUP GAGAL\n\n[ ] ${err?.message || err}` })
		}
	},

	onMessage
}
