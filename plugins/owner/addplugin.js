/**
 * Add / Save Plugin (auto-load)
 * .addplugin <kategori/nama.js> (reply kode / document .js, atau tulis kode di baris bawah)
 * .addplugin <kode plugin> (nama & kategori dideteksi otomatis)
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { downloadMediaMessage, normalizeMessageContent } from '@dekzypedia/baileys-dekzy'
import { loadPluginFile, unloadPluginFile } from '../../lib/plugins.js'

const ROOT = process.cwd()
const PLUGINS_DIR = path.join(ROOT, 'plugins')
const BACKUP_DIR = path.join(ROOT, 'database', 'plugin-backup')
const TMP_DIR = path.join(ROOT, 'tmp')

const PROTECTED = new Set([
	'owner/addplugin.js',
	'owner/delplugin.js',
	'owner/getplugin.js'
])

const CATEGORY_ALIASES = {
	downloader: 'download',
	tool: 'tools',
	games: 'game',
	users: 'user',
	stickers: 'sticker',
	funny: 'fun',
	searching: 'search',
	information: 'info',
	create: 'maker'
}

function cleanCode(raw) {
	return (
		String(raw || '')
			.replace(/\r\n?/g, '\n')
			.replace(/[\u200B-\u200D\uFEFF]/g, '')
			.replace(/\u00A0/g, ' ')
			.replace(/^\s*```[a-zA-Z]*\n/, '')
			.replace(/\n```\s*$/, '')
			.trim() + '\n'
	)
}

function looksLikePlugin(code) {
	return (
		/export\s+default/.test(code) &&
		(/\brun\s*(?:\(|:)/.test(code) ||
			/handler\.command/.test(code) ||
			/commands?\s*:/.test(code))
	)
}

function detectCategory(code) {
	const match =
		code.match(/category\s*:\s*['"`]([a-zA-Z0-9_-]+)['"`]/) ||
		code.match(/handler\.category\s*=\s*['"`]([a-zA-Z0-9_-]+)['"`]/) ||
		code.match(/tags\s*:\s*\[\s*['"`]([a-zA-Z0-9_-]+)['"`]/) ||
		code.match(/handler\.tags\s*=\s*\[\s*['"`]([a-zA-Z0-9_-]+)['"`]/)
	const value = (match?.[1] || 'tools').toLowerCase()
	return CATEGORY_ALIASES[value] || value
}

function detectName(code) {
	return (
		code.match(/\bname\s*:\s*['"`]([a-zA-Z0-9_-]+)['"`]/)?.[1] ||
		code.match(/handler\.command\s*=\s*\[\s*['"`]([a-zA-Z0-9_-]+)['"`]/)?.[1] ||
		code.match(/commands?\s*:\s*\[\s*['"`]([a-zA-Z0-9_-]+)['"`]/)?.[1] ||
		code.match(/handler\.command\s*=\s*['"`]([a-zA-Z0-9_-]+)['"`]/)?.[1] ||
		null
	)
}

function parseInput(text) {
	const raw = String(text || '')
	const nl = raw.indexOf('\n')
	return {
		head: (nl === -1 ? raw : raw.slice(0, nl)).trim(),
		inline: nl === -1 ? '' : raw.slice(nl + 1)
	}
}

function resolveTarget(head, code) {
	let category = detectCategory(code)
	let file = ''

	if (head) {
		const parts = head.replace(/^plugins[\\/]/, '').split('/')
		if (parts.length > 2) return null
		if (parts.length === 2) {
			category = CATEGORY_ALIASES[parts[0].toLowerCase()] || parts[0].toLowerCase()
		}
		file = parts[parts.length - 1]
	} else {
		const name = detectName(code)
		if (!name) return null
		file = `${name}.js`
	}

	if (!file.endsWith('.js') && !file.endsWith('.mjs')) file += '.js'
	if (!/^[a-zA-Z0-9_.-]+$/.test(file) || file.includes('..')) return null
	if (!/^[a-zA-Z0-9_-]+$/.test(category)) return null

	return { category, file, base: file.replace(/\.m?js$/i, '') }
}

function syntaxError(code) {
	fs.mkdirSync(TMP_DIR, { recursive: true })
	const tmp = path.join(TMP_DIR, `check-${Date.now()}.mjs`)
	try {
		fs.writeFileSync(tmp, code)
		execFileSync(process.execPath, ['--check', tmp], { encoding: 'utf8', stdio: 'pipe' })
		return null
	} catch (err) {
		return String(err.stderr || err.message || err)
			.split('\n')
			.slice(0, 8)
			.join('\n')
	} finally {
		fs.rmSync(tmp, { force: true })
	}
}

const getQuoted = msg => {
	const content = normalizeMessageContent(msg.message)
	const contextInfo =
		content?.extendedTextMessage?.contextInfo ??
		content?.imageMessage?.contextInfo ??
		content?.videoMessage?.contextInfo ??
		content?.documentMessage?.contextInfo
	if (!contextInfo?.quotedMessage) return null
	return {
		contextInfo,
		quotedMessage: normalizeMessageContent(contextInfo.quotedMessage)
	}
}

async function pullCode({ msg, jid, inline }) {
	if (inline && inline.trim()) return cleanCode(inline)

	const content = normalizeMessageContent(msg.message)
	if (content?.documentMessage) {
		try {
			const buf = await downloadMediaMessage(msg, 'buffer', {})
			if (buf) return cleanCode(buf.toString('utf8'))
		} catch {}
	}

	const quoted = getQuoted(msg)
	if (quoted) {
		const { contextInfo, quotedMessage } = quoted
		if (quotedMessage?.documentMessage) {
			try {
				const fake = {
					key: {
						remoteJid: jid,
						id: contextInfo.stanzaId,
						participant: contextInfo.participant
					},
					message: quotedMessage
				}
				const buf = await downloadMediaMessage(fake, 'buffer', {})
				if (buf) return cleanCode(buf.toString('utf8'))
			} catch {}
		}

		const text =
			quotedMessage?.conversation ??
			quotedMessage?.extendedTextMessage?.text ??
			''
		if (text) return cleanCode(text)
	}

	return ''
}

export default {
	name: 'addplugin',
	command: ['addplugin', 'addp', 'saveplugin', 'svp'],
	category: 'owner',
	description: 'Simpan/update plugin & langsung aktif',
	ownerOnly: true,

	async run({ sock, msg, jid, argText, config, plugins, reply }) {
		const prefix = config.prefix[0] ?? '.'
		const { head, inline } = parseInput(argText)
		const code = cleanCode(await pullCode({ msg, jid, inline }))

		if (!code.trim()) {
			return reply({
				text: [
					'*ADD PLUGIN*',
					'',
					`• ${prefix}addplugin tools/nama.js (reply kode / file .js)`,
					`• ${prefix}addplugin nama.js <kode di baris bawah>`,
					`• ${prefix}addplugin <kode plugin> (nama & kategori otomatis)`,
					'',
					'Plugin langsung aktif tanpa restart.'
				].join('\n')
			})
		}

		if (!looksLikePlugin(code)) {
			return reply({
				text: 'Format plugin belum ketemu. Minimal ada export default dengan run() atau command.'
			})
		}

		const target = resolveTarget(head, code)
		if (!target) {
			return reply({
				text: 'Nama file nggak valid. Pakai nama.js atau kategori/nama.js (huruf, angka, _ dan -).'
			})
		}

		const rel = `${target.category}/${target.file}`
		if (PROTECTED.has(rel)) {
			return reply({ text: `${rel} dilindungi, edit manual lewat server.` })
		}

		const errPlugin = syntaxError(code)
		if (errPlugin) {
			return reply({ text: `Syntax error, plugin tidak disimpan:\n\n${errPlugin}` })
		}

		const dir = path.join(PLUGINS_DIR, target.category)
		const filePath = path.join(dir, target.file)
		const existed = fs.existsSync(filePath)
		let backup = null

		try {
			if (existed) {
				fs.mkdirSync(BACKUP_DIR, { recursive: true })
				backup = path.join(BACKUP_DIR, `${target.category}__${target.file}.${Date.now()}.bak`)
				fs.copyFileSync(filePath, backup)
			}

			fs.mkdirSync(dir, { recursive: true })
			fs.writeFileSync(filePath, code)
		} catch (err) {
			return reply({ text: `Gagal nulis file: ${err.message}` })
		}

		const rollback = async () => {
			if (existed && backup) {
				fs.copyFileSync(backup, filePath)
				await loadPluginFile(plugins, filePath)
			} else {
				fs.rmSync(filePath, { force: true })
				unloadPluginFile(plugins, filePath)
			}
		}

		try {
			const plugin = await loadPluginFile(plugins, filePath)
			const commands = [...new Set([plugin.name, ...(plugin.command ?? [])].filter(Boolean))]

			return reply({
				text: [
					`*Plugin ${existed ? 'diupdate' : 'tersimpan'}*`,
					'',
					`File     : ${target.file}`,
					`Kategori : ${target.category}`,
					`Command  : ${commands.join(', ')}`,
					backup ? `Backup   : ${path.basename(backup)}` : null,
					'',
					`Langsung aktif, nggak perlu restart. (total ${new Set(plugins.values()).size} menu)`
				]
					.filter(line => line !== null)
					.join('\n')
			})
		} catch (err) {
			await rollback()
			return reply({
				text: `Plugin gagal dimuat${existed ? ', file lama dikembalikan' : ''}:\n\n${err.message}`
			})
		}
	}
}
