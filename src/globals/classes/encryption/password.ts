import * as bcrypt from "bcrypt"

export function hash(password: string): string {
	return bcrypt.hashSync(password, 12)
}

export function verify(password: string, hash: string): boolean {
	return bcrypt.compareSync(password, hash)
}