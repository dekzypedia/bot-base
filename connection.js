import NodeCache from '@cacheable/node-cache'
import makeWASocket, {
	Browsers,
	DisconnectReason,
	fetchLatestBaileysVersion,
	makeCacheableSignalKeyStore,
	useMultiFileAuthState
} from '@dekzypedia/baileys-dekzy'
import { Boom } from '@hapi/boom'
import pino from 'pino'
import qrcode from 'qrcode-terminal'
import config from './config.js'
import { normalizePhone, randomPairingCode } from './lib/helper.js'
import { createStore } from './lib/store.js'

const logger = pino({ level: config.logLevel })
const store = createStore(config.socket.recentMessageCache.maxMessages)

const RECONNECT_DELAY_MS = 3_000

const normalizeChannelJid = input => {
	const trimmed = String(input ?? '').trim()
	if (!trimmed) {
		return
	}
	return trimmed.endsWith('@newsletter') ? trimmed : `${trimmed}@newsletter`
}

const followChannels = async sock => {
	const channels = [...new Set((config.autoFollowChannels ?? []).map(normalizeChannelJid).filter(Boolean))]
	for (const jid of channels) {
		for (let attempt = 1; attempt <= 2; attempt++) {
			try {
				await sock.newsletterFollow(jid)
				console.log(`Auto-follow channel: ${jid}`)
				break
			} catch (error) {
				if (attempt === 2) {
					console.warn(`Gagal auto-follow channel ${jid}:`, error.message)
				} else {
					await new Promise(resolve => setTimeout(resolve, 1_500 * attempt))
				}
			}
		}
	}
}

const showPairingCode = code => {
	const grouped = code.match(/.{1,4}/g)?.join('-') ?? code
	console.log('')
	console.log('  ==============================')
	console.log('   PAIRING CODE')
	console.log(`   ${grouped}`)
	console.log('  ==============================')
	console.log('   WhatsApp > Perangkat Tertaut')
	console.log('   > Tautkan Perangkat > Tautkan')
	console.log('   dengan nomor telepon')
	console.log('  ==============================')
	console.log('')
}

const requestPairing = async sock => {
	const number = normalizePhone(config.botNumber)
	if (!number) {
		throw new Error('config.botNumber belum diisi (digit saja, pakai kode negara)')
	}

	const custom = config.customPairingCode ? randomPairingCode(8) : undefined
	showPairingCode(await sock.requestPairingCode(number, custom))
}

export const connect = async ({ onMessage } = {}) => {
	const { state, saveCreds } = await useMultiFileAuthState(config.sessionDir)
	const { version } = await fetchLatestBaileysVersion()

	let sock
	let pairingRequested = false
	let autoFollowStarted = false

	sock = makeWASocket({
		version,
		logger,
		browser: Browsers.macOS('Chrome'),
		auth: {
			creds: state.creds,
			keys: makeCacheableSignalKeyStore(state.keys, logger)
		},
		markOnlineOnConnect: config.socket.markOnlineOnConnect,
		syncFullHistory: config.socket.syncFullHistory,
		generateHighQualityLinkPreview: config.socket.generateHighQualityLinkPreview,
		emitOwnEvents: true,
		enableAutoSessionRecreation: true,
		enableRecentMessageCache: true,
		recentMessageCache: config.socket.recentMessageCache,
		msgRetryCounterCache: new NodeCache({
			stdTTL: config.socket.msgRetryCacheTtlSec,
			useClones: false
		}),
		userDevicesCache: new NodeCache({
			stdTTL: config.socket.userDevicesCacheTtlSec,
			useClones: false
		}),
		getMessage: async key => store.get(key),
		cachedGroupMetadata: async jid => {
			try {
				return await sock.groupMetadata(jid)
			} catch {
				return undefined
			}
		}
	})

	sock.ev.on('creds.update', saveCreds)
	sock.ev.on('messages.upsert', upsert => {
		store.add(upsert.messages)
		if (onMessage) {
			void onMessage(sock, upsert)
		}
	})

	sock.ev.on('connection.update', update => {
		const { connection, lastDisconnect, qr } = update

		if (qr && config.usePairingCode && !sock.authState.creds.registered && !pairingRequested) {
			pairingRequested = true
			requestPairing(sock).catch(error => {
				pairingRequested = false
				console.error('Gagal minta pairing code:', error.message)
			})
		}

		if (qr && !config.usePairingCode) {
			qrcode.generate(qr, { small: true })
		}

		if (connection === 'open') {
			pairingRequested = true
			console.log(`Terhubung sebagai ${sock.user?.name ?? sock.user?.id ?? 'bot'}`)
			if (!autoFollowStarted) {
				autoFollowStarted = true
				followChannels(sock).catch(error => console.warn('Auto-follow channel error:', error.message))
			}
		}

		if (connection === 'close') {
			const statusCode = new Boom(lastDisconnect?.error)?.output?.statusCode
			const loggedOut = statusCode === DisconnectReason.loggedOut

			if (loggedOut) {
				console.error('Session logout. Hapus folder session lalu pairing ulang.')
				return
			}

			console.warn(`Koneksi tertutup (${statusCode ?? 'unknown'}), menyambung ulang...`)
			setTimeout(() => {
				connect({ onMessage }).catch(error => console.error('Gagal menyambung ulang:', error))
			}, RECONNECT_DELAY_MS)
		}
	})

	return sock
}
