import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { generateWAMessageFromContent, proto } from '@dekzypedia/baileys'
import { formatDuration, userNumber } from '../../lib/helper.js'

const require = createRequire(import.meta.url)
const botVersion = require('../../package.json').version
const baileysVersion = require('@dekzypedia/baileys/package.json').version
const menuImage = fileURLToPath(new URL('../../Media/menu.png', import.meta.url))
const separator = '────────────────────'
const thumbnailWidth = 320

let thumbnailPromise

const getThumbnail = () => {
	thumbnailPromise ??= loadImage(menuImage).then(image => {
		const height = Math.round((image.height / image.width) * thumbnailWidth)
		const canvas = createCanvas(thumbnailWidth, height)
		canvas.getContext('2d').drawImage(image, 0, 0, thumbnailWidth, height)
		return canvas.toBuffer('image/jpeg', 70)
	})
	return thumbnailPromise
}

const buildBody = ({ config, plugins, startedAt, senderName, senderNumber, owner }) => {
	const categories = new Map()

	for (const plugin of new Set(plugins.values())) {
		const category = plugin.category ?? 'lainnya'
		const list = categories.get(category) ?? []
		list.push(plugin)
		categories.set(category, list)
	}

	const lines = []
	lines.push(`*${config.botName}*`)
	lines.push(separator)
	lines.push('')
	lines.push(`Halo, ${senderName}!`)
	lines.push('')
	lines.push('*INFO PENGGUNA*')
	lines.push(`Nama    : ${senderName}`)
	lines.push(`Nomor   : ${senderNumber || '-'}`)
	lines.push(`Status  : ${owner ? 'Owner' : 'Pengguna'}`)
	lines.push('')
	lines.push('*INFO BOT*')
	lines.push(`Versi   : v${botVersion}`)
	lines.push(`Baileys : v${baileysVersion}`)
	lines.push(`Runtime : ${formatDuration(Date.now() - startedAt)}`)
	lines.push(`Mode    : ${config.publicMode ? 'Public' : 'Owner'}`)
	lines.push(`Prefix  : ${config.prefix.join(' ')}`)
	lines.push(`Plugin  : ${new Set(plugins.values()).size}`)
	lines.push('')
	lines.push(separator)
	lines.push('*DAFTAR MENU*')
	lines.push('')

	for (const [category, list] of categories) {
		lines.push(`*${category.toUpperCase()}*`)
		for (const plugin of list) {
			const commands = [plugin.name, ...(plugin.command ?? [])].filter(Boolean)
			const unique = [...new Set(commands)].map(name => `${config.prefix[0]}${name}`).join(', ')
			lines.push(`• ${unique}${plugin.description ? `\n  ${plugin.description}` : ''}`)
		}
		lines.push('')
	}

	lines.push('Kirim perintahnya langsung, ya.')

	return lines.join('\n')
}

const buildButtonsMessage = async ({ config, body, senderName }) => {
	const thumbnail = await getThumbnail()

	return proto.Message.fromObject({
		buttonsMessage: {
			contentText: `Halo, ${senderName}!`,
			footerText: body,
			headerType: proto.Message.ButtonsMessage.HeaderType.LOCATION,
			locationMessage: {
				degreesLatitude: 0,
				degreesLongitude: 0,
				name: config.botName,
				address: config.footer || config.botName,
				jpegThumbnail: thumbnail
			},
			buttons: [
				{
					buttonId: 'ping',
					buttonText: { displayText: 'Ping' },
					type: proto.Message.ButtonsMessage.Button.Type.RESPONSE
				},
				{
					buttonId: 'menu',
					buttonText: { displayText: 'Menu' },
					type: proto.Message.ButtonsMessage.Button.Type.RESPONSE
				}
			]
		}
	})
}

export default {
	name: 'menu',
	command: ['menu', 'help'],
	category: 'info',
	description: 'Tampilkan daftar perintah',
	ownerOnly: false,

	async run({ sock, msg, jid, config, plugins, startedAt, owner }) {
		const senderJid = msg.key.participant ?? jid
		const senderName = msg.pushName?.trim() || userNumber(senderJid) || 'Pengguna'
		const senderNumber = userNumber(senderJid)
		const body = buildBody({
			config,
			plugins,
			startedAt,
			senderName,
			senderNumber,
			owner
		})

		try {
			const content = await buildButtonsMessage({ config, body, senderName })
			const waMessage = generateWAMessageFromContent(jid, content, {
				quoted: msg,
				userJid: sock.user?.id ?? jid
			})
			await sock.relayMessage(jid, waMessage.message, { messageId: waMessage.key.id })
		} catch (error) {
			await sock.sendMessage(jid, { text: body }, { quoted: msg })
		}
	}
}
