import http from 'k6/http';
import { BASE_URL } from '../../config/env.js';

function realizarLogin(email, senha) {
    const resLogin = http.post(
        `${BASE_URL}/auth/login`,
        JSON.stringify({
            email: email,
            password: senha
        }),
        {
            headers: {
                'Content-Type': 'application/json'
            }

        }
    )

    return resLogin
}

export default realizarLogin