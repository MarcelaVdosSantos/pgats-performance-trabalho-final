import http from 'k6/http';
import exec from 'k6/execution';
import { BASE_URL } from '../../config/env.js';

function criarCategoria(token) {
    const resCategoria = http.post(
        `${BASE_URL}/categories`,
        JSON.stringify({
            // VU, iteracao e timestamp evitam nomes de categoria duplicados.
            name: `produto_${exec.vu.idInTest}_${exec.vu.iterationInInstance}_${Date.now()} `
        }),
        {
            headers: {
                'Content-Type': 'application/json',
                // Reaproveita o token retornado pelo login executado no setup.
                Authorization: `Bearer ${token}`
            }

        }
    )

    return resCategoria
}

export default criarCategoria