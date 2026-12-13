import http from 'k6/http';
import exec from 'k6/execution';
import { BASE_URL } from '../../config/env.js';

// Encapsula a request POST /products para reutilizacao nos testes.
function cadastrarProduto(produto = {}, token) {
    const sufixo = `${exec.vu.idInTest}_${exec.vu.iterationInInstance}_${Date.now()}`;

    return http.post(
            `${BASE_URL}/products`,
            JSON.stringify({
                name: produto.name || `produto_${sufixo}`,
                description: produto.description || `descricao_${sufixo}`,
                // O seed da API cria 50 categorias; preco e estoque variam por produto.
                categoryId: Math.floor(Math.random() * 50) + 1,
                price: Number((1 + Math.random() * 4999).toFixed(2)),
                stock: Math.floor(Math.random() * 201)
            }),
            {
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                }
            }
        )
}

export default cadastrarProduto;