// Mono, 16-bit PCM.
export function wave(rate, frames) {
  const bank = Buffer.alloc(44 + frames * 2)
  bank.write('RIFF', 0)
  bank.writeUInt32LE(bank.length - 8, 4)
  bank.write('WAVEfmt ', 8)
  bank.writeUInt32LE(16, 16)
  bank.writeUInt16LE(1, 20)
  bank.writeUInt16LE(1, 22)
  bank.writeUInt32LE(rate, 24)
  bank.writeUInt32LE(rate * 2, 28)
  bank.writeUInt16LE(2, 32)
  bank.writeUInt16LE(16, 34)
  bank.write('data', 36)
  bank.writeUInt32LE(bank.length - 44, 40)
  return bank
}
