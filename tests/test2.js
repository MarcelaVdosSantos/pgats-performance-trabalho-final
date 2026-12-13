import { sleep, check, group } from 'k6';
import exec from 'k6/execution';
import { SharedArray } from 'k6/data';

import { scenarios } from '../config/scenarios.js';
import { BASE_URL } from '../config/env.js';
// Helpers e metricas sao reutilizados para separar requisicoes, dados e carga.
import realizarLogin from '../helpers/requests/postLogin.js';
import statusAplicacao from '../helpers/requests/getStatus.js';
import cadastrarUsuario from '../helpers/requests/postCadastrarUsuario.js';
import criarCategoria from '../helpers/requests/postCriarCategoria.js';
import {
  statusDuration,
  statusFailed,
  cadUserDuration,
  cadUserReqs,
  cadUserFailed,
  categoriaDuration,
  categoriaReqs,
  categoriaFailed,
  categoriaLastBodyLength,
  fluxosCompletos,
} from '../helpers/requests/metrics.js';

// SharedArray le a massa externa uma vez e a compartilha entre os VUs.
const usersData = new SharedArray('user', function () {
  return JSON.parse(open('../fixtures/massaDadosUsuario.json'));
});

export const options = {
  scenarios,
  // Thresholds sao criterios objetivos de aprovacao para esta execucao.
  thresholds: {
    get_status_duration: ['p(95)<200'],
    get_status_failed: ['rate<0.01'],
    cad_user_duration: ['p(95)<500'],
    cad_user_failed: ['rate<0.01'],
    criar_categoria_duration: ['p(95)<400'],
    criar_categoria_failed: ['rate<0.01'],
    criar_categoria_last_body_length: ['value>0'],
    fluxos_completos_sucesso: ['count>0'],
  },
};

// Executado uma unica vez antes da carga comecar
export function setup() {
  const resLogin = realizarLogin('admin@ecommerce.local', '123456');
  // Check confirma o sucesso do login antes de iniciar os cenarios.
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

  // Repassa o token do login para as iteracoes que precisam de autenticacao.
  return { token: resLogin.json('token') };
}

// Função nucleo reutilizavel para ambos os modelos
function executarJornadaAdmin(data, comThinkTime) {
  let statusOk = false;
  let cadUserOk = false;
  let categoriaOk = false;

  group('01. Health Check / Status', () => {
    const resStatus = statusAplicacao();
    statusDuration.add(resStatus.timings.duration);
    statusFailed.add(resStatus.status !== 200);
    // Check valida que o health check respondeu com HTTP 200.
    statusOk = check(resStatus, {
      'getStatus - O status deve ser 200': (r) => r.status === 200,
    });
  });

  // Think time aplicado somente no modelo fechado.
  if (comThinkTime) sleep(1);

  group('02. Cadastro de Usuário', () => {
    const usuarioBase = usersData[Math.floor(Math.random() * usersData.length)];
    // VU, iteracao e timestamp tornam nome e e-mail unicos.
    const sufixo = `${exec.vu.idInTest}_${exec.vu.iterationInInstance}_${Date.now()}`;
    const usuario = {
      ...usuarioBase,
      name: `${usuarioBase.name}_${sufixo}`,
      email: usuarioBase.email.replace('@', `_${sufixo}@`),
    };

    // Reutiliza o token obtido no setup para autenticar o cadastro.
    const resCadUser = cadastrarUsuario(usuario, data.token);
    cadUserDuration.add(resCadUser.timings.duration);
    cadUserReqs.add(1);
    cadUserFailed.add(resCadUser.status !== 201);
    // Check valida que o cadastro foi criado com HTTP 201.
    cadUserOk = check(resCadUser, {
      '/postCadastrarUsuario - O status deve ser 201': (r) => r.status === 201,
    });
  });

  // Think time aplicado somente no modelo fechado.
  if (comThinkTime) sleep(0.5);

  group('03. Criação de Categoria', () => {
    // Reutiliza o token do setup para criar uma categoria autenticada.
    const resCategoria = criarCategoria(data.token);
    categoriaDuration.add(resCategoria.timings.duration);
    categoriaReqs.add(1);
    categoriaFailed.add(resCategoria.status !== 201);
    // Check valida que a categoria foi criada com HTTP 201.
    categoriaOk = check(resCategoria, {
      '/postCriarCategoria - O status deve ser 201': (r) => r.status === 201,
    });
    categoriaLastBodyLength.add(resCategoria.body ? resCategoria.body.length : 0);
  });

  // Registro da metrica de negocio (so soma se as 3 etapas passaram)
  if (statusOk && cadUserOk && categoriaOk) {
    fluxosCompletos.add(1);
  }

  // Think time aplicado somente no modelo fechado.
  if (comThinkTime) sleep(0.5);
}

// Cenário 1: Modelo Fechado (VUs com think time)
export function fluxoAdminFechado(data) {
  executarJornadaAdmin(data, true);
}

// Cenário 2: Modelo Aberto (Throughput / Arrival Rate sem think time)
export function fluxoAdminAberto(data) {
  executarJornadaAdmin(data, false);
}