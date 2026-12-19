/**
 * Delete Plugin
 * .delplugin <nama.js|kategori/nama.js|command>
 */
import fs from 'node:fs'
import path from 'node:path'
import { unloadPluginFile } from '../../lib/plugins.js'

const ROOT = process.cwd()
const PLUGINS_DIR = path.join(ROOT, 'plugins')
const BACKUP_DIR = path.join(ROOT, 'database', 'plugin-backup')

const PROTECTED = new Set([
	'owner/addplugin.js',
	'owner/delplugin.js',
	'owner/getplugin.js'
])

function findFiles(dir, filename, out = []) {
	if (!fs.existsSync(dir)) return out
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name)
		if (entry.isDirectory()) findFiles(full, filename, out)
		else if (entry.name.toLowerCase() === filename.toLowerCase()) out.push(full)
	}
	return out
}

const relative = file => path.relative(PLUGINS_DIR, file).split(path.sep).join('/')

export default {
	name: 'delplugin',
	command: ['delplugin', 'dp', 'deleteplugin', 'rmplugin'],
	category: 'owner',
	description: 'Hapus plugin & langsung nonaktif',
	ownerOnly: true,

	async run({ argText, config, plugins, reply }) {
		const prefix = config.prefix[0] ?? '.'
		const input = String(argText || '').trim().split(/\s+/)[0] || ''

		if (!input) {
			return reply({
				text: [
					'*DEL PLUGIN*',
					'',
					`• ${prefix}delplugin brat.js`,
					`• ${prefix}delplugin tools/brat.js`,
					`• ${prefix}delplugin brat`
				].join('\n')
			})
		}

		let matches = []
		const looksLikeFile = /\.m?js$/i.test(input) || input.includes('/')

		if (looksLikeFile) {
			if (!/^[a-zA-Z0-9_./-]+$/.test(input) || input.includes('..')) {
				return reply({ text: 'Nama plugin nggak valid.' })
			}
			const parts = input.replace(/^plugins[\\/]/, '').split('/')
			if (parts.length > 2) return reply({ text: 'Nama plugin nggak valid.' })
			if (parts.length === 2) {
				const direct = path.join(PLUGINS_DIR, parts[0], parts[1])
				if (fs.existsSync(direct)) matches = [direct]
			} else {
				matches = findFiles(PLUGINS_DIR, parts[0])
			}
		} else {
			const byCommand = plugins.get(input.toLowerCase())?.__file
			matches = byCommand
				? [byCommand]
				: /^[a-zA-Z0-9_-]+$/.test(input)
					? [...findFiles(PLUGINS_DIR, `${input}.js`), ...findFiles(PLUGINS_DIR, `${input}.mjs`)]
					: []
		}

		if (!matches.length) return reply({ text: `Plugin ${input} nggak ketemu.` })
		if (matches.length > 1) {
			const list = matches.map((file, i) => `${i + 1}. ${relative(file)}`).join('\n')
			return reply({ text: `Ada ${matches.length} plugin:\n\n${list}\n\nPakai kategori/nama.js` })
		}

		const file = matches[0]
		const rel = relative(file)
		if (PROTECTED.has(rel)) return reply({ text: `${rel} dilindungi.` })

		try {
			fs.mkdirSync(BACKUP_DIR, { recursive: true })
			const backup = path.join(BACKUP_DIR, `${rel.replace(/\//g, '__')}.${Date.now()}.bak`)
			fs.copyFileSync(file, backup)
			fs.unlinkSync(file)
			unloadPluginFile(plugins, file)

			return reply({
				text: [
					'*Plugin dihapus*',
					'',
					`File    : ${rel}`,
					`Backup  : ${path.basename(backup)}`,
					'',
					'Command langsung nonaktif.'
				].join('\n')
			})
		} catch (err) {
			return reply({ text: `Gagal menghapus plugin: ${err.message}` })
		}
	}
}
