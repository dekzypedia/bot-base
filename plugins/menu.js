import { formatDuration } from '../lib/helper.js'

const buildBody = ({ config, plugins, startedAt }) => {
	const categories = new Map()

	for (const plugin of new Set(plugins.values())) {
		const category = plugin.category ?? 'lainnya'
		const list = categories.get(category) ?? []
		list.push(plugin)
		categories.set(category, list)
	}

	const lines = [`Halo, saya ${config.botName}.`, `Runtime: ${formatDuration(Date.now() - startedAt)}`, '']

	for (const [category, list] of categories) {
		lines.push(`*${category.toUpperCase()}*`)
		for (const plugin of list) {
			const commands = [plugin.name, ...(plugin.command ?? [])].filter(Boolean)
			const unique = [...new Set(commands)].map(name => `${config.prefix[0]}${name}`).join(', ')
			lines.push(`• ${unique}${plugin.description ? ` — ${plugin.description}` : ''}`)
		}

		lines.push('')
	}

	lines.push('Klik tombol di bawah atau kirim perintahnya langsung.')

	return lines.join('\n')
}

export default {
	name: 'menu',
	command: ['menu', 'help'],
	category: 'info',
	description: 'Tampilkan daftar perintah',
	ownerOnly: false,

	async run({ sock, msg, jid, config, plugins, startedAt }) {
		await sock.sendMessage(
			jid,
			{
				interactive: {
					body: buildBody({ config, plugins, startedAt }),
					footer: config.footer,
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
	}
}
