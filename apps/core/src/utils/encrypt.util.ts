import { ENCRYPT } from '~/app.config'

import { SecretCodec } from './secret-codec'

/** Runtime facade: authenticated V2 writes, historical plaintext/ECB reads. */
export class EncryptUtil {
  private static readonly sharedCodec = new SecretCodec(ENCRYPT)

  static assertConfigured() {
    return this.sharedCodec.assertConfigured()
  }
  static isEncryptedString(value: string) {
    return this.sharedCodec.isEncryptedString(value)
  }
  static encrypt<T>(data: T, context = ''): T {
    return this.sharedCodec.encrypt(data, context)
  }
  static decrypt<T>(data: T, context = ''): T {
    return this.sharedCodec.decrypt(data, context)
  }
}
