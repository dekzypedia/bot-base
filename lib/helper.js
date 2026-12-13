import { jidDecode, normalizeMessageContent } from '@dekzypedia/baileys'

// alfabet Crockford, sama seperti code bawaan WhatsApp
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

export const randomPairingCode = (length = 8) => {
	let code = ''
	for (let i = 0; i < length; i++) {
		code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
	}

	return code
}

export const normalizePhone = input => String(input ?? '').replace(/\D/g, '')

export const userNumber = jid => jidDecode(jid)?.user ?? ''

export const isOwner = (jid, owners = []) => {
	const number = userNumber(jid)
	if (!number) {
		return false
	}

	return owners.map(normalizePhone).includes(number)
}

export const getText = message => {
	const content = normalizeMessageContent(message?.message)
	if (!content) {
		return ''
	}

	return (
		content.conversation ??
		content.extendedTextMessage?.text ??
		content.imageMessage?.caption ??
		content.videoMessage?.caption ??
		content.buttonsResponseMessage?.selectedButtonId ??
		content.listResponseMessage?.singleSelectReply?.selectedRowId ??
		''
	)
}

// id balasan button / list, dipakai supaya button bisa jalan tanpa prefix
export const getButtonId = message => {
	const content = normalizeMessageContent(message?.message)
	const params = content?.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson
	if (!params) {
		return ''
	}

	try {
		return JSON.parse(params)?.id ?? ''
	} catch {
		return ''
	}
}

export const formatDuration = milliseconds => {
	const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000))
	const days = Math.floor(totalSeconds / 86400)
	const hours = Math.floor((totalSeconds % 86400) / 3600)
	const minutes = Math.floor((totalSeconds % 3600) / 60)
	const seconds = totalSeconds % 60

	const parts = []
	if (days) parts.push(`${days} hari`)
	if (hours) parts.push(`${hours} jam`)
	if (minutes) parts.push(`${minutes} menit`)
	parts.push(`${seconds} detik`)

	return parts.join(' ')
}
