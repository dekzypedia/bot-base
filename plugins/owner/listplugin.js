/**
 * List Plugin (native flow)
 * .listplugin [kategori|info <nama>]
 */
import fs from 'node:fs'
import path from 'node:path'
import { createCanvas, loadImage as loadCanvasImage } from '@napi-rs/canvas'
const ROOT = process.cwd()

const SMALL_CAPS = {
	a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ғ', g: 'ɢ', h: 'ʜ', i: 'ɪ',
	j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ',
	s: 's', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ'
}

const aest = text =>
	String(text)
		.split('')
		.map(c => SMALL_CAPS[c.toLowerCase()] ?? c)
		.join('')

const jakartaNow = () =>
	new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }))

let cachedImage

const loadImage = config => {
	if (cachedImage !== undefined) return cachedImage
	cachedImage = null

	const cfg = config || {}
	const files = [
		cfg.assets?.['menu-image'],
		cfg.assets?.['menu-thumb'],
		cfg.thumb,
		'Media/menu.png',
		'./media/thumb.jpg'
	].filter(Boolean)

	for (const file of files) {
		try {
			const full = path.isAbsolute(file) ? file : path.resolve(ROOT, file)
			if (fs.existsSync(full) && fs.statSync(full).isFile()) {
				cachedImage = fs.readFileSync(full)
				break
			}
		} catch {}
	}

	return cachedImage
}

const toJpeg = async buffer => {
	const image = await loadCanvasImage(buffer)
	const width = 320
	const height = Math.round((image.height / image.width) * width)
	const canvas = createCanvas(width, height)
	canvas.getContext('2d').drawImage(image, 0, 0, width, height)
	return canvas.toBuffer('image/jpeg', 85)
}

const getHeaderImage = async config => {
	const buffer = loadImage(config)
	if (!buffer) return undefined

	try {
		return await toJpeg(buffer)
	} catch {
		return undefined
	}
}

const headerFor = (botName, namaSaluran, image) => ({
	title: botName,
	subtitle: `📣 ${namaSaluran}`,
	...(image ? { image } : {})
})

const singleSelect = (title, sections) => ({ type: 'single_select', title, sections })

const quickReply = (text, id) => ({ type: 'quick_reply', id, text })

function relFile(plugin) {
	if (plugin?.__rel) return plugin.__rel
	if (!plugin?.__file) return '-'
	return path.relative(ROOT, plugin.__file).split(path.sep).join('/')
}

function pluginName(plugin) {
	return plugin.__command || plugin.name || plugin.command?.[0] || '-'
}

function pluginCategory(plugin) {
	return String(plugin.category || plugin.tags?.[0] || 'other').toLowerCase()
}

function fmtCommands(plugin) {
	return [...new Set([plugin.name, ...(plugin.command || [])].map(String))].filter(Boolean)
}

function flags(plugin) {
	const bits = []
	if (plugin.ownerOnly || plugin.owner) bits.push('owner')
	if (plugin.premium) bits.push('premium')
	if (plugin.group) bits.push('group')
	if (plugin.private) bits.push('private')
	return bits.length ? bits.join(', ') : '-'
}

const allPlugins = plugins => [...new Set(plugins.values())]

function byCategory(list) {
	const map = new Map()
	for (const plugin of list) {
		const cat = pluginCategory(plugin)
		if (!map.has(cat)) map.set(cat, [])
		map.get(cat).push(plugin)
	}
	for (const arr of map.values()) {
		arr.sort((a, b) => pluginName(a).localeCompare(pluginName(b)))
	}
	return map
}

function findPlugin(plugins, query) {
	const q = String(query || '').toLowerCase().trim()
	if (!q) return null
	const list = allPlugins(plugins)
	return (
		list.find(p => pluginName(p).toLowerCase() === q) ||
		list.find(p => fmtCommands(p).some(c => c.toLowerCase() === q)) ||
		list.find(p => relFile(p).toLowerCase().includes(q)) ||
		list.find(p => pluginName(p).toLowerCase().includes(q)) ||
		null
	)
}

function detailText(plugin, prefix) {
	const cmds = fmtCommands(plugin)
	const desc = String(plugin.desc || plugin.description || '-')
		.replace(/\s+/g, ' ')
		.trim()

	return [
		`╭─── • *「 ${aest(pluginName(plugin).toUpperCase())} 」*`,
		`│ ◦ file     : \`${relFile(plugin)}\``,
		`│ ◦ kategori : *${pluginCategory(plugin)}*`,
		`│ ◦ command  : ${cmds.map(x => `\`${prefix}${x}\``).join(', ')}`,
		`│ ◦ alias    : ${cmds.length > 1 ? cmds.slice(1).join(', ') : '-'}`,
		`│ ◦ flag     : ${flags(plugin)}`,
		'╰───────────────────•',
		'',
		'*deskripsi*',
		desc
	].join('\n')
}

function rowsForPlugins(plugins, prefix, cat) {
	const rows = plugins.map(plugin => {
		const name = pluginName(plugin)
		const cmds = fmtCommands(plugin)
		return {
			title: aest(name),
			description: cmds.slice(0, 3).join(', ').slice(0, 72),
			id: `${prefix}listplugin info ${name}`
		}
	})

	const sections = []
	const size = 10
	for (let i = 0; i < rows.length; i += size) {
		const slice = rows.slice(i, i + size)
		const page = Math.floor(i / size) + 1
		const total = Math.ceil(rows.length / size)
		sections.push({
			title:
				total > 1
					? `⊹ ${cat.toUpperCase()} (${page}/${total}) ⊹`
					: `⊹ ${cat.toUpperCase()} ⊹`,
			rows: slice
		})
	}
	return sections
}

export default {
	name: 'listplugin',
	command: ['listplugin', 'listplugins', 'pluginlist', 'lp', 'plugins'],
	category: 'owner',
	description: 'Daftar plugin interaktif',
	ownerOnly: true,

	async run({ sock, msg, jid, args, config, plugins, reply }) {
		const prefix = config.prefix?.[0] || '.'
		const botName = config.botName || 'VIONERA MULTI DEVICE'
		const namaSaluran = config.channelName || botName
		const modeWord = (args?.[0] || '').toLowerCase()

		const now = jakartaNow()
		const tanggal = now.toLocaleDateString('id-ID', {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			year: 'numeric'
		})
		const jamStr = now.toLocaleTimeString('id-ID', {
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			hour12: false
		})
		const footerText = `${config.footer || botName}\n*${tanggal}*\n*${jamStr}*`

		const list = allPlugins(plugins)
		const catMap = byCategory(list)
		const categories = [...catMap.keys()].sort((a, b) => a.localeCompare(b))
		const total = list.length

		// ── DETAIL ──
		if (modeWord === 'info' || modeWord === 'detail' || modeWord === 'show') {
			const name = (args || []).slice(1).join(' ').trim()
			const plugin = findPlugin(plugins, name)
			if (!plugin) {
				return reply({
					text: `Plugin ${name || '?'} tidak ditemukan.\nKetik \`${prefix}listplugin\` untuk daftar.`
				})
			}

			const cat = pluginCategory(plugin)
			const image = await getHeaderImage(config)

			return sock.sendMessage(
				jid,
				{
					interactive: {
						header: headerFor(botName, namaSaluran, image),
						body: detailText(plugin, prefix),
						footer: footerText,
						nativeFlow: {
							buttons: [
								quickReply('◂ Kategori', `${prefix}listplugin ${cat}`),
								quickReply('◂ Semua', `${prefix}listplugin`)
							]
						}
					}
				},
				{ quoted: msg }
			)
		}

		// ── KATEGORI ──
		const maybeCat = modeWord && modeWord !== 'all' ? modeWord : ''
		if (maybeCat && catMap.has(maybeCat)) {
			const items = catMap.get(maybeCat)
			const body = [
				`╭─── • *「 ${aest(maybeCat.toUpperCase())} 」*`,
				`│ ◦ total plugin : *${items.length}*`,
				`│ ◦ total global : *${total}*`,
				`│ ◦ kategori     : *${categories.length}*`,
				'╰───────────────────•',
				'',
				'Pilih plugin di tombol bawah untuk lihat detail lengkap.'
			].join('\n')

			const sections = rowsForPlugins(items, prefix, maybeCat)
			const image = await getHeaderImage(config)

			return sock.sendMessage(
				jid,
				{
					interactive: {
						header: headerFor(botName, namaSaluran, image),
						body,
						footer: footerText,
						nativeFlow: {
							buttons: [singleSelect(`☱ ${maybeCat}`, sections)]
						}
					}
				},
				{ quoted: msg }
			)
		}

		// ── DIRECTORY ──
		let body = ''
		body += `╭─── • *「 ${aest('LIST PLUGIN')} 」*\n`
		body += `│ ◦ total fitur  : *${total}*\n`
		body += `│ ◦ kategori     : *${categories.length}*\n`
		body += `│ ◦ prefix       : *[${prefix}]*\n`
		body += '╰───────────────────•\n\n'
		body += `╭─── • *「 ${aest('KATEGORI')} 」*\n`
		for (const cat of categories) {
			body += `│ ◦ \`${cat}\` *(${catMap.get(cat).length})*\n`
		}
		body += '╰───────────────────•\n\n'
		body += 'Pilih kategori di tombol, lalu pilih plugin untuk detail.'

		const catRows = categories.map(cat => ({
			title: aest(cat),
			description: `${catMap.get(cat).length} plugin`,
			id: `${prefix}listplugin ${cat}`
		}))

		const catSections = []
		for (let i = 0; i < catRows.length; i += 10) {
			const slice = catRows.slice(i, i + 10)
			const page = Math.floor(i / 10) + 1
			const pages = Math.ceil(catRows.length / 10)
			catSections.push({
				title: pages > 1 ? `⊹ KATEGORI (${page}/${pages}) ⊹` : '⊹ KATEGORI ⊹',
				rows: slice
			})
		}

		const image = await getHeaderImage(config)

		return sock.sendMessage(
			jid,
			{
				interactive: {
					header: headerFor(botName, namaSaluran, image),
					body,
					footer: footerText,
					nativeFlow: {
						buttons: [singleSelect('☱ Pilih Kategori', catSections)]
					}
				}
			},
			{ quoted: msg }
		)
	}
}
