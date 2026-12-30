# Dekzy Bot Base

Base bot WhatsApp pakai `@dekzyy/baileys` (fork Baileys di GitHub, branch `dist`), full ESM, dengan plugin loader, pairing code acak, dan menu button.

## Isi folder

```text
config.js          pengaturan bot (nomor, owner, prefix, session)
index.js           entry point, baca pesan dan jalankan plugin
connection.js      socket, session, pairing code, reconnect
lib/helper.js      fungsi bantu (text, button, owner, format waktu)
lib/plugins.js     loader plugin
lib/store.js       cache pesan untuk retry
plugins/           fitur, satu file satu fitur
```

## Cara pasang

1. Install dependency:

   ```bash
   npm install
   ```

   Dependency `@dekzyy/baileys` diambil langsung dari GitHub (`github:dekzypedia/baileys#dist`), jadi tidak perlu ambil dari npm dan butuh `git` di server.

2. Edit `config.js`: isi `botNumber` dan `owner`.
3. Jalankan:

   ```bash
   npm start
   ```

4. Kalau `usePairingCode` bernilai `true`, terminal menampilkan 8 karakter code. Buka WhatsApp di HP:
   **Perangkat Tertaut > Tautkan Perangkat > Tautkan dengan nomor telepon**, lalu masukkan code itu.

Setelah pairing berhasil, session tersimpan di folder `session/`. Jalankan `npm start` lagi tanpa pairing.

## Bikin plugin baru

Buat file di `plugins/`, contoh `plugins/halo.js`:

```js
export default {
	name: 'halo',
	command: ['halo', 'hai'],
	category: 'umum',
	description: 'Sapa bot',
	ownerOnly: false,

	async run({ reply, args }) {
		await reply({ text: `Halo ${args[0] ?? 'kak'}` })
	}
}
```

Yang dikirim ke `run`:

| field | isi |
| --- | --- |
| `sock` | socket Baileys, semua method ada di sini |
| `msg` | pesan masuk (`WAMessage`) |
| `jid` | chat asal pesan |
| `text` | teks pesan |
| `command` | perintah yang dipakai |
| `args` | argumen setelah perintah |
| `owner` | `true` kalau pengirim owner |
| `config` | isi `config.js` |
| `plugins` | Map semua plugin |
| `startedAt` | waktu bot start (ms) |
| `reply` | kirim balasan dengan quote |

Plugin baru langsung terdeteksi setelah bot restart.

## Catatan

- Hapus folder `session/` kalau mau pairing ulang atau ganti nomor.
- `publicMode: false` membuat bot hanya merespons owner.
- Auto-follow 3 channel dan auto-join 2 grup ada di dalam library `@dekzyy/baileys`. Log sukses memakai level `debug`, log gagal memakai level `warn` (tampil karena `logLevel: 'warn'`).
