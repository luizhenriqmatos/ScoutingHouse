export const MIN_PASSWORD = 8

export type SignupInput = { name: string; email: string; password: string; confirm: string; accepted: boolean }
export type SignupField = 'name' | 'email' | 'password' | 'confirm' | 'accepted'
export type SignupErrors = Partial<Record<SignupField, string>>

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Regras do cadastro. Vazio = pode enviar. O aceite dos Termos é obrigatório. */
export function validateSignup(input: SignupInput): SignupErrors {
  const errors: SignupErrors = {}
  if (input.name.trim().length < 3) errors.name = 'Informe seu nome completo.'
  if (!EMAIL.test(input.email.trim())) errors.email = 'Informe um e-mail válido.'
  if (input.password.length < MIN_PASSWORD) errors.password = `A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`
  if (input.confirm !== input.password) errors.confirm = 'As duas senhas não são iguais.'
  if (!input.accepted) errors.accepted = 'Para continuar, aceite os Termos de Uso e a Política de Privacidade.'
  return errors
}
