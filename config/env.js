// Variavel de ambiente do k6 para permitir configurar a URL sem alterar os testes.
export const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';