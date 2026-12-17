import { BrowserQRCodeReader } from '@zxing/browser'
import { ChecksumException, DecodeHintType, FormatException, NotFoundException, type BinaryBitmap } from '@zxing/library'

class TicketQrReader extends BrowserQRCodeReader {
  private readonly cleanReader = new BrowserQRCodeReader(new Map([[DecodeHintType.PURE_BARCODE, true]]))

  constructor() {
    super(new Map([[DecodeHintType.TRY_HARDER, true]]))
  }

  override decodeBitmap(bitmap: BinaryBitmap) {
    try {
      return super.decodeBitmap(bitmap)
    } catch (error) {
      if (!(error instanceof NotFoundException || error instanceof ChecksumException || error instanceof FormatException)) throw error
      // A straight, high-contrast QR can be read directly if finder-pattern detection fails.
      return this.cleanReader.decodeBitmap(bitmap)
    }
  }
}

export function createQrReader() {
  return new TicketQrReader()
}

export async function decodeTicketImage(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  if (image.naturalWidth * image.naturalHeight > 16_000_000) return null

  return (await createQrReader().decodeFromImageElement(image)).getText()
}
