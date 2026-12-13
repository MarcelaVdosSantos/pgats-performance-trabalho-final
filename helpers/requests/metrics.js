import { Trend, Counter, Rate, Gauge } from 'k6/metrics';

// Metricas customizadas compartilhadas entre os cenarios de carga.
export const statusDuration = new Trend('get_status_duration');
export const statusFailed = new Rate('get_status_failed');

export const cadUserDuration = new Trend('cad_user_duration');
export const cadUserReqs = new Counter('cad_user_reqs');
export const cadUserFailed = new Rate('cad_user_failed');

export const categoriaDuration = new Trend('criar_categoria_duration');
export const categoriaReqs = new Counter('criar_categoria_reqs');
export const categoriaFailed = new Rate('criar_categoria_failed');
export const categoriaLastBodyLength = new Gauge('criar_categoria_last_body_length');

// Metrica customizada de negocio (jornada completa)
export const fluxosCompletos = new Counter('fluxos_completos_sucesso');