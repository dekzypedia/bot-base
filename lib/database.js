import fs from 'node:fs'
import path from 'node:path'

const DB_DIR = path.join(process.cwd(), 'database')
const SETTINGS_FILE = path.join(DB_DIR, 'settings.json')

const readSettings = () => {
	try {
		const data = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'))
		return data && typeof data === 'object' ? data : {}
	} catch {
		return {}
	}
}

const writeSettings = data => {
	fs.mkdirSync(DB_DIR, { recursive: true })
	fs.writeFileSync(SETTINGS_FILE, JSON.stringify(data, null, 2))
}

export const getSettings = () => readSettings()

export const getSetting = key => readSettings()[key]

export const setSetting = (key, value) => {
	const data = readSettings()
	if (value === undefined || value === null) {
		delete data[key]
	} else {
		data[key] = value
	}
	writeSettings(data)
	return data
}

export default { getSettings, getSetting, setSetting }
