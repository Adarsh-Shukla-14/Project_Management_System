import crypto from 'node:crypto'

const SCRYPT_KEY_LENGTH = 64
const SALT_BYTES = 16

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(SALT_BYTES).toString('hex')
    crypto.scrypt(password, salt, SCRYPT_KEY_LENGTH, (error, derivedKey) => {
      if (error) {
        reject(error)
        return
      }
      resolve(`${salt}:${derivedKey.toString('hex')}`)
    })
  })
}

export function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const [salt, keyHex] = storedHash.split(':')
    if (!salt || !keyHex) {
      resolve(false)
      return
    }

    const storedKey = Buffer.from(keyHex, 'hex')
    crypto.scrypt(password, salt, SCRYPT_KEY_LENGTH, (error, derivedKey) => {
      if (error) {
        reject(error)
        return
      }
      if (derivedKey.length !== storedKey.length) {
        resolve(false)
        return
      }
      resolve(crypto.timingSafeEqual(derivedKey, storedKey))
    })
  })
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex')
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}
