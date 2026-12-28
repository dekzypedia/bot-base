import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { formatDuration, userNumber } from '../../lib/helper.js'

const require = createRequire(import.meta.url)
const botVersion = require('../../package.json').version
const baileysVersion = require('@dekzypedia/baileys-dekzy/package.json').version
const menuImage = readFileSync(fileURLToPath(new URL('../../Media/menu.png', import.meta.url)))
const separator = '────────────────────'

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
			await sock.sendMessage(
				jid,
				{
					interactive: {
						header: { title: config.botName, image: menuImage },
						body,
						footer: config.footer || config.botName,
						nativeFlow: {
							buttons: [
								{ type: 'quick_reply', id: 'ping', text: 'Ping' },
								{ type: 'quick_reply', id: 'menu', text: 'Menu' }
							]
						}
					}
				},
				{ quoted: msg }
			)
		} catch (error) {
			await sock.sendMessage(jid, { text: body }, { quoted: msg })
		}
	}
}
