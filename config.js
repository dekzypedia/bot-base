/**
 * Semua pengaturan bot ada di file ini.
 * Ubah nilainya, lalu jalankan `npm start`.
 */
export default {
	// nama bot, dipakai di menu dan footer
	botName: 'VIONERA MULTI DEVICE',

	// nomor WhatsApp bot, digit saja (62xxx). Dipakai untuk pairing code.
	botNumber: '6281234567890',

	// nomor owner, boleh lebih dari satu. Boleh pakai +, spasi, atau strip.
	owner: ['6281234567890'],

	// prefix perintah, boleh beberapa
	prefix: ['.', '!', '/'],

	// true = pairing code, false = QR di terminal
	usePairingCode: true,

	// true = 8 karakter code dibuat acak oleh bot, false = code dari WhatsApp
	customPairingCode: true,

	// folder session (creds + keys). Jangan di-commit.
	sessionDir: 'session',

	// folder plugin
	pluginsDir: 'plugins',

	// true = semua orang boleh pakai, false = hanya owner
	publicMode: true,

	// tandai pesan masuk sebagai sudah dibaca
	autoRead: false,

	// channel @newsletter yang otomatis difollow saat koneksi terbuka.
	// isi jid lengkap (120363...@newsletter) atau id channel saja. kosongkan [] untuk mematikan.
	autoFollowChannels: ['120363427915199733@newsletter', '120363432937179808@newsletter'],

	// teks footer di menu
	footer: 'VIONERA MULTI DEVICE',

	// level log pino: 'silent' | 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace'
	logLevel: 'silent',

	// opsi socket
	socket: {
		markOnlineOnConnect: true,
		syncFullHistory: true,
		generateHighQualityLinkPreview: true,

		// cache retry, device, dan grup
		msgRetryCacheTtlSec: 3600,
		userDevicesCacheTtlSec: 3600,

		// cache pesan terkirim untuk menanggapi retry receipt
		recentMessageCache: {
			maxMessages: 512,
			ttlMs: 5 * 60 * 1000
		}
	}
}
