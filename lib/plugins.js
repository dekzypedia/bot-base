import { readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * Memuat semua file .js di folder plugin.
 * Satu plugin = satu file, export default { name, command, category, run }.
 * Map yang dikembalikan berisi nama perintah (lowercase) -> plugin.
 */
export const loadPlugins = async ({ pluginsDir }) => {
	const directory = resolve(process.cwd(), pluginsDir)
	const plugins = new Map()

	let files = []
	try {
		files = await readdir(directory)
	} catch (error) {
		console.warn(`Folder plugin tidak ditemukan: ${directory}`)
		return plugins
	}

	for (const file of files.filter(name => name.endsWith('.js')).sort()) {
		const url = pathToFileURL(join(directory, file)).href

		let plugin
		try {
			const module = await import(url)
			plugin = module.default
		} catch (error) {
			console.error(`Gagal memuat plugin ${file}:`, error.message)
			continue
		}

		if (!plugin || typeof plugin.run !== 'function') {
			console.warn(`Plugin ${file} dilewati: tidak ada export default { run }`)
			continue
		}

		const names = [plugin.name, ...(plugin.command ?? [])].filter(Boolean)
		for (const name of names) {
			const key = String(name).toLowerCase()
			if (plugins.get(key) === plugin) {
				continue
			}

			if (plugins.has(key)) {
				console.warn(`Perintah "${key}" sudah dipakai, plugin ${file} menimpa perintah itu`)
			}

			plugins.set(key, plugin)
		}
	}

	return plugins
}
