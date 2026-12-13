
// Bonus
import http from 'k6/http';
import { check } from 'k6';

import { BASE_URL } from '../config/env.js';
import realizarLogin from '../helpers/requests/postLogin.js';

// Reutiliza o helper de login e seleciona o endpoint de carga por configuracao.
// ENDPOINT e uma variavel de ambiente do k6 que seleciona a rota sob teste.
const endpointName = __ENV.ENDPOINT || 'products';

const endpoints = {
  products: { method: 'GET', path: '/products?page=1&limit=20', auth: false },
  search:   { method: 'GET', path: '/search/products?q=a&page=1&limit=20', auth: false },
  categories: { method: 'GET', path: '/categories', auth: false },
  orders:   { method: 'GET', path: '/orders', auth: true },
  checkout: { method: 'POST', path: '/orders', auth: true },
};

// Seleciona a configuracaoo do endpoint escolhido com base na variável endpointName
const target = endpoints[endpointName];

// Interrompe a execucao imediatamente se o nome passado em ENDPOINT não existir no dicionario acima
if (!target) {
  throw new Error(`ENDPOINT inválido: ${endpointName}`);
}

export const options = {
  // Define os cenarios de execução do teste
  scenarios: {
    endpoint_over_60_rps: {
      // Executor de modelo aberto: dispara requisicoes pela taxa de chegada, independente da latencia da API
      executor: 'ramping-arrival-rate',
      exec: 'testEndpointFlow',
      startRate: 10,
      timeUnit: '1s',
      preAllocatedVUs: 150,
      // Limite maximo de VUs que o k6 pode escalar caso a API fique lenta e precise de mais threads simultâneas
      maxVUs: 200,
      // Estagios de variação da carga ao longo do tempo
      stages: [
        { duration: '15s', target: 70 }, // Ramp-up: sobe gradualmente de 10 para 70 req/s em 15 segundos
        { duration: '25s', target: 70 }, // Plato: mantem a carga constante em 70 req/s durante 25 segundos
        { duration: '15s', target: 0 },  // Ramp-down: reduz gradualmente de 70 para 0 req/s nos ultimos 15 segundos
      ],
      // Aplica a tag 'endpoint' em todas as requisicoes deste cenário para filtrar metricas depois
      tags: { endpoint: endpointName },
    },
  },
  // Critérios de aprovacao/reprovacao (SLOs) avaliados ao final do teste
  thresholds: {
    // Exige que o tempo medio de resposta do endpoint testado seja menor que 400ms
    [`http_req_duration{endpoint:${endpointName}}`]: ['avg<400'],
    // Exige que a taxa de falhas HTTP do endpoint testado seja menor que 1% (0.01)
    [`http_req_failed{endpoint:${endpointName}}`]: ['rate<0.01'],
  },
};

// setup autentica uma vez antes da carga e compartilha o token com as iteracoes.
export function setup() {
  const resLogin = realizarLogin('admin@ecommerce.local', '123456');
  const loginOk = check(resLogin, {
    'setup: postLogin status 200': (r) => r.status === 200,
  });

  if (!loginOk) {
    const detail = resLogin.error ? `: ${resLogin.error}` : '';
    throw new Error(
      `Falha no login de setup em ${BASE_URL}/auth/login: HTTP ${resLogin.status}${detail}. ` +
        'Verifique se a API está ativa e se BASE_URL está correta.'
    );
  }

  const token = resLogin.json('token');
  if (!token) {
    throw new Error(`Login de setup em ${BASE_URL}/auth/login retornou HTTP 200 sem token.`);
  }

  return token;
}

// Funcao principal executada repetidamente pelos VUs; recebe o 'token' retornado pelo setup()
export function testEndpointFlow(token) {
  // Parametros da requisição (tags para metricas e cabeçalho Authorization se o endpoint exigir login)
  const params = {
    tags: { endpoint: endpointName },
    headers: target.auth ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : {},
  };

  const res = target.method === 'GET'
    ? http.get(`${BASE_URL}${target.path}`, params)
    : http.post(`${BASE_URL}${target.path}`, null, params);

  // Exige uma resposta HTTP e rejeita erros 5xx; a taxa de falhas também é medida pelo threshold.
  check(res, {
    [`${endpointName}: resposta HTTP sem erro 5xx`]: (r) => r.status > 0 && r.status < 500,
  });
}