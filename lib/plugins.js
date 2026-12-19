import { readdir } from 'node:fs/promises'
import { join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const listPluginFiles = async directory => {
	const files = []
	let entries = []

	try {
		entries = await readdir(directory, { withFileTypes: true })
	} catch {
		return files
	}

	for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
		const full = join(directory, entry.name)
		if (entry.isDirectory()) {
			files.push(...(await listPluginFiles(full)))
		} else if (entry.isFile() && /\.m?js$/i.test(entry.name)) {
			files.push(full)
		}
	}

	return files
}

const registerPlugin = (plugins, plugin) => {
	const names = [plugin.name, ...(plugin.command ?? [])].filter(Boolean)
	for (const name of names) {
		const key = String(name).toLowerCase()
		const current = plugins.get(key)
		if (current && current !== plugin) {
			console.warn(`Perintah "${key}" sudah dipakai, plugin ${plugin.__rel} menimpa perintah itu`)
		}
		plugins.set(key, plugin)
	}
}

export const unloadPluginFile = (plugins, filePath) => {
	const target = resolve(filePath)
	let removed = false
	for (const [key, plugin] of plugins) {
		if (plugin.__file === target) {
			plugins.delete(key)
			removed = true
		}
	}
	return removed
}

export const loadPluginFile = async (plugins, filePath) => {
	const target = resolve(filePath)
	unloadPluginFile(plugins, target)

	const url = pathToFileURL(target).href
	const module = await import(`${url}?v=${Date.now()}-${Math.random().toString(36).slice(2)}`)
	const plugin = module.default

	if (!plugin || typeof plugin.run !== 'function') {
		throw new Error('tidak ada export default { run }')
	}

	const pluginsRoot = resolve(process.cwd(), 'plugins')
	plugin.__file = target
	plugin.__rel = relative(pluginsRoot, target).split(sep).join('/')
	plugin.__command = plugin.name || plugin.command?.[0] || '-'
	registerPlugin(plugins, plugin)
	return plugin
}

export const getAllPlugins = plugins => [...new Set(plugins.values())]

/**
 * Memuat semua file .js/.mjs di folder plugin, termasuk subfolder kategori
 * seperti plugins/owner/.
 * Satu plugin = satu file, export default { name, command, category, run }.
 * Map yang dikembalikan berisi nama perintah (lowercase) -> plugin.
 */
export const loadPlugins = async ({ pluginsDir }) => {
	const directory = resolve(process.cwd(), pluginsDir)
	const plugins = new Map()
	const files = await listPluginFiles(directory)

	if (!files.length) {
		console.warn(`Folder plugin tidak ditemukan atau kosong: ${directory}`)
		return plugins
	}

	for (const file of files) {
		try {
			await loadPluginFile(plugins, file)
		} catch (error) {
			console.error(`Gagal memuat plugin ${relative(directory, file)}:`, error.message)
		}
	}

	return plugins
}
