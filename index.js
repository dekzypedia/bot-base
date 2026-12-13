import config from './config.js'
import { connect } from './connection.js'
import { getButtonId, getText, isOwner, normalizePhone } from './lib/helper.js'
import { loadPlugins } from './lib/plugins.js'

const startedAt = Date.now()

const printBanner = pluginCount => {
	console.log('')
	console.log('  ==============================')
	console.log(`   ${config.botName}`)
	console.log('  ==============================')
	console.log(`   plugin : ${pluginCount}`)
	console.log(`   mode   : ${config.publicMode ? 'public' : 'owner'}`)
	console.log(`   prefix : ${config.prefix.join(' ')}`)
	console.log('  ==============================')
	console.log('')
}

const reply = (sock, msg, content) => sock.sendMessage(msg.key.remoteJid, content, { quoted: msg })

const parseCommand = text => {
	const prefix = config.prefix.find(item => text.startsWith(item))
	if (!prefix) {
		return
	}

	const words = text.slice(prefix.length).trim().split(/\s+/)
	const command = (words.shift() ?? '').toLowerCase()
	if (!command) {
		return
	}

	return { command, args: words }
}

const handleMessage = async (sock, msg, plugins) => {
	const jid = msg.key.remoteJid
	if (!jid || !msg.message) {
		return
	}

	if (config.autoRead) {
		await sock.readMessages([msg.key]).catch(() => {})
	}

	// balasan button tidak perlu prefix: id button = nama perintah
	const buttonId = getButtonId(msg)
	const parsed = buttonId ? { command: buttonId.toLowerCase(), args: [] } : parseCommand(getText(msg))
	if (!parsed) {
		return
	}

	const plugin = plugins.get(parsed.command)
	if (!plugin) {
		return
	}

	const owner = isOwner(msg.key.participant ?? jid, config.owner)
	if (!config.publicMode && !owner) {
		return
	}

	if (plugin.ownerOnly && !owner) {
		await reply(sock, msg, { text: 'Perintah ini hanya untuk owner.' })
		return
	}

	const context = {
		sock,
		msg,
		jid,
		text: getText(msg),
		command: parsed.command,
		args: parsed.args,
		owner,
		config,
		plugins,
		startedAt,
		reply: content => reply(sock, msg, content),
		normalizePhone
	}

	try {
		await plugin.run(context)
	} catch (error) {
		console.error(`[plugin:${plugin.name}]`, error)
		await reply(sock, msg, { text: `Terjadi error: ${error.message}` }).catch(() => {})
	}
}

const main = async () => {
	const plugins = await loadPlugins(config)
	printBanner(new Set(plugins.values()).size)

	await connect({
		async onMessage(sock, upsert) {
			if (upsert.type !== 'notify') {
				return
			}

			for (const msg of upsert.messages) {
				if (!msg.message || msg.key.fromMe) {
					continue
				}

				await handleMessage(sock, msg, plugins)
			}
		}
	})
}

main().catch(error => {
	console.error('Gagal menjalankan bot:', error)
	process.exit(1)
})
