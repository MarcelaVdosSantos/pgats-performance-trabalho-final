import http from 'k6/http';
import { BASE_URL } from '../../config/env.js';

function cadastrarUsuario(usuario, token) {
    return http.post(
            `${BASE_URL}/auth/register`,
            JSON.stringify({
                name: usuario.name,
                email: usuario.email,
                password: usuario.password
    
            }),
    
            {
                headers: {
                    'Content-Type': 'application/json',
                    // Reaproveita o token retornado pelo login executado no setup.
                    Authorization: `Bearer ${token}`
                }
            }
        )
}

export default cadastrarUsuario