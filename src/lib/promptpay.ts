import qrcode from 'qrcode-generator'

function crc16(s: string): string {
  let crc = 0xffff
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

function tlv(id: string, val: string): string {
  return id + String(val.length).padStart(2, '0') + val
}

export function buildPromptPayPayload(rawId: string, amount: number): string {
  const d = String(rawId || '').replace(/\D/g, '')
  const target =
    d.length >= 15
      ? tlv('03', d)
      : d.length === 13
        ? tlv('02', d)
        : tlv('01', `0066${d.replace(/^0/, '')}`)
  const merchant = tlv('29', tlv('00', 'A000000677010111') + target)
  const amt = Number(amount) > 0 ? tlv('54', Number(amount).toFixed(2)) : ''
  const body =
    tlv('00', '01') +
    tlv('01', amt ? '12' : '11') +
    merchant +
    tlv('58', 'TH') +
    tlv('53', '764') +
    amt +
    '6304'
  return body + crc16(body)
}

export function generateQrSvg(payload: string, cellSize = 4): string {
  const qr = qrcode(0, 'M')
  qr.addData(payload)
  qr.make()
  return qr.createSvgTag(cellSize, 0)
}
