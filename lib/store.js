/**
 * Cache kecil untuk pesan yang baru dikirim/diterima.
 * Dipakai `getMessage`, supaya Baileys bisa mengirim ulang pesan saat ada retry receipt.
 */
export const createStore = (limit = 512) => {
	const messages = new Map()

	const keyOf = key => `${key.remoteJid}|${key.id}`

	return {
		add(list = []) {
			for (const message of list) {
				const { key } = message
				if (!key?.id || !key?.remoteJid || !message.message) {
					continue
				}

				messages.set(keyOf(key), message.message)

				if (messages.size > limit) {
					messages.delete(messages.keys().next().value)
				}
			}
		},

		get(key) {
			if (!key?.id || !key?.remoteJid) {
				return undefined
			}

			return messages.get(keyOf(key))
		},

		clear() {
			messages.clear()
		}
	}
}
