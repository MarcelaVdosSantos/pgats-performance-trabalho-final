export const scenarios = {
  // Modelo fechado: controla a carga por quantidade de VUs e iteracoes.
  shared_iter: {
    executor: 'shared-iterations',
    exec: 'fluxoAdminFechado',
    vus: 10,
    iterations: 200,
  },

  per_vu: {
    executor: 'per-vu-iterations',
    exec: 'fluxoAdminFechado',
    vus: 10,
    iterations: 20,
    startTime: '5s',
    gracefulStop: '10s',
  },

  cont_vu: {
    executor: 'constant-vus',
    exec: 'fluxoAdminFechado',
    vus: 8,
    duration: '30s',
  },

  ramp_vu: {
    executor: 'ramping-vus',
    exec: 'fluxoAdminFechado',
    startVUs: 0,
    stages: [
      { duration: '5s', target: 10 },  // Ramp-up
      { duration: '10s', target: 10 }, // Platô
      { duration: '5s', target: 0 },   // Ramp-down
    ],
    gracefulRampDown: '5s',
  },

  // Modelo aberto: controla o throughput de iteracoes, sem sleep/think time.
  fluxo_aberto_rampa: {
    executor: 'ramping-arrival-rate',
    exec: 'fluxoAdminAberto',
    startRate: 2,
    timeUnit: '1s',
    preAllocatedVUs: 10,
    maxVUs: 30,
    stages: [
      { target: 5, duration: '5s' },   // Sobe ate 5 fluxos completos por segundo
      { target: 10, duration: '10s' }, // Sustenta pico de 10 fluxos/s (30 req/s no total)
      { target: 2, duration: '5s' },   // Desacelera (ramp-down)
    ],
  },
};