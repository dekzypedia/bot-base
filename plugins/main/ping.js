export default {
	name: 'ping',
	command: ['ping'],
	category: 'info',
	description: 'Cek latensi bot',
	ownerOnly: false,

	async run({ msg, reply }) {
		const sentAt = Number(msg.messageTimestamp ?? 0) * 1000
		const latency = sentAt ? Date.now() - sentAt : 0

		await reply({
			text: `Pong!\n\nLatensi: ${latency} ms\nRuntime: ${Math.floor(process.uptime())} detik`
		})
	}
}
