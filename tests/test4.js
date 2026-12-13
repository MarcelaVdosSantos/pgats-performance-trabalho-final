import { sleep, check } from 'k6';
import exec from 'k6/execution';
import { SharedArray } from 'k6/data';
import { Trend, Counter, Rate, Gauge } from 'k6/metrics';
// Os helpers isolam as requisicoes HTTP e mantem este arquivo focado no cenario.
import realizarLogin from '../helpers/requests/postLogin.js';
import statusAplicacao from '../helpers/requests/getStatus.js';
import cadastrarUsuario from '../helpers/requests/postCadastrarUsuario.js';
import criarCategoria from '../helpers/requests/postCriarCategoria.js';
import { BASE_URL } from '../config/env.js';

// Metricas customizadas para medir duracao, falhas, requisicoes e fluxos.
const statusDuration = new Trend('get_status_duration');
const statusFailed = new Rate('get_status_failed');

const cadUserDuration = new Trend('cad_user_duration');
const cadUserReqs = new Counter('cad_user_reqs');
const cadUserFailed = new Rate('cad_user_failed');

const categoriaDuration = new Trend('criar_categoria_duration');
const categoriaReqs = new Counter('criar_categoria_reqs');
const categoriaFailed = new Rate('criar_categoria_failed');
const categoriaLastBodyLength = new Gauge('criar_categoria_last_body_length');

// Metrica customizada de negócio (jornada completa)
const fluxosCompletos = new Counter('fluxos_completos_sucesso');

// SharedArray carrega a massa externa uma vez e a compartilha entre os VUs.
const user = new SharedArray('user', function () {
  return JSON.parse(open('../fixtures/massaDadosUsuario.json'));
});

export const options = {
  scenarios: {
    fluxo_ramp: {
      executor: 'ramping-vus',
      startVUs: 0,
      // Modelo fechado: cada VU repete a jornada no seu proprio ritmo.
      // Stages controlam ramp-up, plato e ramp-down da quantidade de VUs.
      stages: [
        { duration: '5s', target: 5 },  // Ramp-up: sobe gradualmente de 0 para 5 VUs
        { duration: '10s', target: 5 }, // Platô: mantém 5 VUs constantes
        { duration: '5s', target: 0 },  // Ramp-down: reduz gradualmente de 5 para 0 VUs
      ],
      gracefulRampDown: '5s', // Aguarda ate 5s para os VUs concluírem a iteracao em andamento ao reduzir
    },
  },
  // Thresholds definem os limites de aprovacao para as metricas do teste.
  thresholds: {
    get_status_duration: ['p(95)<200'],
    get_status_failed: ['rate<0.01'],
    cad_user_duration: ['p(95)<500'],
    cad_user_failed: ['rate<0.01'],
    criar_categoria_duration: ['p(95)<400'],
    criar_categoria_failed: ['rate<0.01'],
    criar_categoria_last_body_length: ['value>0'],
    // Garante que pelo menos 1 fluxo completo foi concluído no teste
    fluxos_completos_sucesso: ['count>0'],
  },
};

// setup executa uma vez antes da carga para autenticar e preparar o token.
export function setup() {
  const resLogin = realizarLogin('admin@ecommerce.local', '123456');
  // Check valida o status HTTP da requisicao de login.
  const loginOk = check(resLogin, { 'postLogin - O status deve ser 200': (r) => r.status === 200 });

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

  // O token retornado pelo login e repassado a todas as iteracoes.
  return token;
}

export default function (data) {
  // 1. Health check / Status
  const resStatus = statusAplicacao();
  statusDuration.add(resStatus.timings.duration);
  statusFailed.add(resStatus.status !== 200);
  // Check valida que o endpoint de status respondeu com HTTP 200.
  check(resStatus, { 'getStatus - O status deve ser 200': (r) => r.status === 200 });
  // Think time entre a consulta de status e o cadastro.
  sleep(1);

  // 2. Preparacao de dados e Cadastro de Usuario
  const usuarioBase = user[Math.floor(Math.random() * user.length)];
  // VU, iteracao e timestamp formam dados unicos para o cadastro.
  const sufixo = `${exec.vu.idInTest}_${exec.vu.iterationInInstance}_${Date.now()}`;
  const usuario = {
    ...usuarioBase,
    name: `${usuarioBase.name}_${sufixo}`,
    email: usuarioBase.email.replace('@', `_${sufixo}@`),
  };

  // Reutiliza o token obtido no setup para autenticar o cadastro.
  const resCadUser = cadastrarUsuario(usuario, data);
  cadUserDuration.add(resCadUser.timings.duration);
  cadUserReqs.add(1);
  cadUserFailed.add(resCadUser.status !== 201);
  // Check valida que o cadastro foi criado.
  check(resCadUser, {
    '/postCadastrarUsuario - O status deve ser 201': (r) => r.status === 201,
  });
  // Think time entre o cadastro e a criacao da categoria.
  sleep(0.5);

  // 3. Criacao de Categoria
  // Reutiliza o mesmo token do setup para criar a categoria.
  const resCategoria = criarCategoria(data);
  categoriaDuration.add(resCategoria.timings.duration);
  categoriaReqs.add(1);
  categoriaFailed.add(resCategoria.status !== 201);
  // Check valida que a categoria foi criada.
  check(resCategoria, {
    '/postCriarCategoria - O status deve ser 201': (r) => r.status === 201,
  });
  categoriaLastBodyLength.add(resCategoria.body ? resCategoria.body.length : 0);

  // 4. Registro da metrica de negocio (só soma se as 3 etapas passaram)
  if (resStatus.status === 200 && resCadUser.status === 201 && resCategoria.status === 201) {
    fluxosCompletos.add(1);
  }

  // Think time antes do fim da iteracao.
  sleep(0.5);
  console.log(resCategoria.status);
}