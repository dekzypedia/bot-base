/**
 * Get Plugin Source
 * .getplugin <command|nama|path>
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const PLUGINS_DIR = path.join(ROOT, 'plugins')

function resolvePluginPath(input, plugins) {
	if (!input) return null
	const query = String(input).trim().replace(/^plugins[\\/]/, '')
	if (!query) return null

	const byCommand = plugins.get(query.toLowerCase())?.__file
	if (byCommand && fs.existsSync(byCommand)) return byCommand

	const candidates = []
	candidates.push(path.resolve(PLUGINS_DIR, query))
	if (!query.endsWith('.js') && !query.endsWith('.mjs')) candidates.push(path.resolve(PLUGINS_DIR, query + '.js'))

	try {
		const walk = dir => {
			for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
				const full = path.join(dir, entry.name)
				if (entry.isDirectory()) {
					walk(full)
					continue
				}
				if (entry.name.toLowerCase() === query.toLowerCase()) candidates.push(full)
				if (
					!query.endsWith('.js') && !query.endsWith('.mjs') &&
					entry.name.toLowerCase() === query.toLowerCase() + '.js'
				) {
					candidates.push(full)
				}
			}
		}
		walk(PLUGINS_DIR)
	} catch {}

	for (const candidate of candidates) {
		const resolved = path.resolve(candidate)
		if (!resolved.startsWith(PLUGINS_DIR + path.sep)) continue
		if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) return resolved
	}

	return null
}

export default {
	name: 'getplugin',
	command: ['getplugin', 'gp', 'getplug'],
	category: 'owner',
	description: 'Ambil source code plugin',
	ownerOnly: true,

	async run({ sock, msg, jid, argText, config, plugins, reply }) {
		const prefix = config.prefix[0] ?? '.'
		const input = String(argText || '').trim().split(/\s+/)[0] || ''
		if (!input) {
			return reply({
				text: [
					'Contoh:',
					`• ${prefix}getplugin owner/backup`,
					`• ${prefix}getplugin brat`
				].join('\n')
			})
		}

		const file = resolvePluginPath(input, plugins)
		if (!file) return reply({ text: `Plugin ${input} tidak ditemukan.` })

		try {
			const rel = path.relative(PLUGINS_DIR, file).replace(/\\/g, '/')
			const source = fs.readFileSync(file, 'utf8')

			return sock.sendMessage(
				jid,
				{
					document: Buffer.from(source, 'utf8'),
					fileName: path.basename(file),
					mimetype: 'application/javascript',
					caption: [
						'» *GET PLUGIN*',
						'',
						`» File : plugins/${rel}`,
						`» Size : ${Buffer.byteLength(source, 'utf8')} bytes`
					].join('\n')
				},
				{ quoted: msg }
			)
		} catch (err) {
			return reply({ text: `Gagal mengambil plugin.\n${err.message}` })
		}
	}
}
