# Projeto de Testes de Performance com k6

Este projeto contém testes de performance para a API local de e-commerce. Os cenários são executados com k6 e demonstram os conceitos listados neste documento.

## Estrutura

```text
.
|-- .gitignore
|-- config/
|   |-- env.js
|   `-- scenarios.js
|-- fixtures/
|   `-- massaDadosUsuario.json
|-- helpers/
|   `-- requests/
|       |-- getStatus.js
|       |-- metrics.js
|       |-- postCadastrarUsuario.js
|       |-- postCriarCategoria.js
|       |-- postProducts.js
|       `-- postLogin.js
|-- tests/
|   |-- test1.js
|   |-- test2.js
|   |-- test4.js
|   `-- test5.js
|-- Relatorio_de Evidencias_Bonus.pdf
|-- package.json
|-- relatorio.html
|-- src/
|   |-- app.js
|   |-- server.js
|   |-- middlewares/
|   |   |-- auth.js
|   |   |-- errors.js
|   |   `-- requestRate.js
|   |-- services/
|   |   `-- requestRateMonitor.js
|   |-- storage/
|   |   `-- db.js
|   `-- utils/
|       `-- performance.js
`-- README.md
```

Os cenários compartilhados estão em `config/scenarios.js` e são usados pelo `tests/test2.js`.

## Testes e cenários

- [`tests/test1.js`](./tests/test1.js): modelo fechado com 5 VUs durante 8 segundos.
- [`tests/test2.js`](./tests/test2.js): executa quatro cenários fechados e um cenário aberto importados de [`config/scenarios.js`](./config/scenarios.js).
- [`tests/test4.js`](./tests/test4.js): modelo fechado `ramping-vus`, com ramp-up, platô e ramp-down.
- [`tests/test5.js`](./tests/test5.js): teste bônus que seleciona um endpoint com `ENDPOINT`, executa carga aberta e avalia duração média e falhas HTTP.

Os helpers em [`helpers/requests/`](./helpers/requests/) isolam chamadas HTTP. A massa de usuários está em [`fixtures/massaDadosUsuario.json`](./fixtures/massaDadosUsuario.json), lida pelos testes `test1.js`, `test2.js` e `test4.js`. As métricas compartilhadas pelo `test2.js` ficam em [`helpers/requests/metrics.js`](./helpers/requests/metrics.js). O helper [`postProducts.js`](./helpers/requests/postProducts.js) gera dados dinâmicos para produtos, mas atualmente não é chamado por nenhum teste.

## Validação dos conceitos

Todos os conceitos solicitados foram encontrados no código atual.

| Conceito | Onde é aplicado |
|---|---|
| Ramp-up e ramp-down (`stages`) | `tests/test4.js` e cenários `ramp_vu`/`fluxo_aberto_rampa` em `config/scenarios.js`. |
| Think time (`sleep`) | `tests/test1.js` e `tests/test4.js`; em `tests/test2.js` somente no fluxo fechado. Os fluxos abertos de `test2.js` e `test5.js` não aplicam `sleep`. |
| Checks | Os testes verificam login `200`, status `200`, cadastro `201` e categoria `201`; `test5.js` verifica que houve resposta HTTP e que ela não é 5xx. |
| Thresholds | `options.thresholds` está configurado em `tests/test1.js`, `tests/test2.js`, `tests/test4.js` e `tests/test5.js`. |
| Dados dinâmicos únicos | `test1.js`, `test2.js` e `test4.js` acrescentam VU, iteração e timestamp ao nome/e-mail; `postCriarCategoria.js` gera nome único para categoria. `postProducts.js` gera `categoryId`, `price` e `stock` dinamicamente, mas ainda não é usado pelos testes. |
| Reaproveitamento entre requests | O token do login feito no `setup()` é repassado aos helpers de cadastro e criação de categoria e enviado como Bearer token. |
| Variáveis de ambiente | `config/env.js` lê `__ENV.BASE_URL` (padrão `http://localhost:3000`); `test5.js` lê `__ENV.ENDPOINT` (padrão `products`). |
| Massa externa com `SharedArray` | Apenas `test1.js`, `test2.js` e `test4.js` carregam `fixtures/massaDadosUsuario.json` em um `SharedArray`; `test5.js` não usa essa massa. |
| Função `setup` | Os quatro testes com setup fazem login antes da carga e disponibilizam o token; `test1.js`, `test2.js`, `test4.js` e `test5.js` interrompem a execução se o login não for válido. |
| Métricas customizadas | `Trend`, `Counter`, `Rate` e `Gauge`, definidas nos testes e em `helpers/requests/metrics.js`. |
| Modelo fechado | `test1.js`, `test4.js` e cenários `shared_iter`, `per_vu`, `cont_vu` e `ramp_vu` de `config/scenarios.js`. |
| Modelo aberto | `fluxo_aberto_rampa` em `config/scenarios.js` e `tests/test5.js`, com executor `ramping-arrival-rate`. |
| Modularização | Configuração em `config/`, requests em `helpers/requests/`, métricas compartilhadas e jornadas/cenários em `tests/`. |

Comentários nos pontos de aplicação do código identificam os conceitos acima.

## Detalhes de execução dos modelos

### Modelo fechado

O modelo fechado controla a carga por quantidade de VUs e/ou iterações. Em `config/scenarios.js`, o `test2.js` define:

- `shared_iter`: 10 VUs compartilham 200 iterações;
- `per_vu`: 10 VUs executam 20 iterações cada;
- `cont_vu`: 8 VUs durante 30 segundos;
- `ramp_vu`: varia de 0 a 10 VUs, mantém o platô e reduz a 0.

| Teste | Perfil de carga |
|---|---|
| `test1.js` | Mantém 5 VUs durante 8 segundos. |
| `test4.js` | Sobe de 0 para 5 VUs em 5 segundos, mantém 5 VUs por 10 segundos e reduz a 0 em 5 segundos. O `gracefulRampDown` é de 5 segundos. |

Os dois testes executam a mesma jornada e usam os mesmos thresholds; a diferença principal está no perfil de carga.

### Modelo aberto

O cenário `fluxo_aberto_rampa`, em `config/scenarios.js`, usa `ramping-arrival-rate`: começa em 2 iterações por segundo, sobe para 5 e depois 10, e reduz para 2. A taxa de chegada é controlada pelo executor; `preAllocatedVUs` e `maxVUs` configuram a disponibilidade de VUs para atender essa taxa.

### Checks e thresholds

`check()` valida resultados sem interromper por si só a execução. Os thresholds, por sua vez, determinam se a execução atende aos limites de desempenho: percentis de duração, taxa de falhas, tamanho de resposta e conclusão de pelo menos um fluxo.

### Dados e autenticação

O `SharedArray` lê a massa JSON fora das iterações e a compartilha entre VUs nos testes `test1.js`, `test2.js` e `test4.js`; cada iteração seleciona um usuário-base para montar o cadastro. `test5.js` não depende dessa massa. Para evitar cadastros duplicados, os testes de fluxo combinam os dados-base com `exec.vu.idInTest`, `exec.vu.iterationInInstance` e `Date.now()`. `postProducts.js` também gera categoria, preço e estoque dinamicamente, embora esse helper não esteja ligado a um cenário de carga. O token retornado pelo login no `setup()` é enviado nos headers `Authorization` dos requests autenticados.

Nos testes `test1.js`, `test2.js`, `test4.js` e `test5.js`, o `setup()` verifica o status do login e interrompe a execução em caso de falha. `test1.js`, `test4.js` e `test5.js` também interrompem a execução se a resposta não incluir token.

## Atividade bônus: SLO e evidências

O [`tests/test5.js`](./tests/test5.js) permite testar individualmente os endpoints abaixo. Defina `ENDPOINT` para selecionar a rota; se omitida, o teste usa `products`.

| Valor de `ENDPOINT` | Request executada |
|---|---|
| `products` | `GET /products?page=1&limit=20` |
| `search` | `GET /search/products?q=a&page=1&limit=20` |
| `categories` | `GET /categories` |
| `orders` | `GET /orders` (autenticada) |
| `checkout` | `POST /orders` (autenticada) |

O teste aplica ao endpoint selecionado os SLOs definidos em `options.thresholds`:

- duração média (`http_req_duration avg`) abaixo de **400 ms**;
- taxa de requests falhas (`http_req_failed rate`) abaixo de **1%**.

Esses limites são avaliados por endpoint, não cobrem automaticamente todos os endpoints da API. O check `status > 0 && status < 500` não substitui os thresholds: ele rejeita a ausência de resposta HTTP e respostas 5xx, mas aceita respostas 4xx. O threshold `http_req_failed` continua avaliando as falhas HTTP, incluindo respostas 4xx. Para que a taxa represente falhas da aplicação, as requests precisam ser válidas e atender às precondições do endpoint.

**Atenção ao `checkout`:** o setup atual obtém somente o token e não adiciona produtos ao carrinho. Como o endpoint `POST /orders` exige carrinho não vazio, essa execução pode retornar `400` por uma precondição ausente no teste. Prepare um carrinho válido antes de usar essa rota para avaliar o SLO de erros da aplicação; não interprete essa resposta 400 como falha interna do serviço.

Execute os comandos a partir da raiz do projeto, com a API em execução:

```powershell
# 1. Listagem de produtos
k6 run -e ENDPOINT=products .\tests\test5.js

# 2. Busca de produtos
k6 run -e ENDPOINT=search .\tests\test5.js

# 3. Listagem de categorias
k6 run -e ENDPOINT=categories .\tests\test5.js

# 4. Listagem de pedidos (autenticado)
k6 run -e ENDPOINT=orders .\tests\test5.js

# 5. Fechamento de pedido (autenticado; requer carrinho válido)
k6 run -e ENDPOINT=checkout .\tests\test5.js
```

Para executar os cinco testes em sequência no PowerShell:

```powershell
foreach ($ep in "products","search","categories","orders","checkout") {
  Write-Host "=== TESTANDO: $ep ===" -ForegroundColor Cyan
  k6 run -e "ENDPOINT=$ep" .\tests\test5.js
}
```

O relatório com evidências da atividade bônus está em [`Relatorio_de Evidencias_Bonus.pdf`](<./Relatorio_de Evidencias_Bonus.pdf>). Ele deve ser consultado junto aos resumos do k6 para relacionar endpoint, request, duração média e taxa de falhas observadas; não se deve inferir valores medidos somente a partir da configuração do teste.

## Como executar

### Pré-requisitos

- Node.js e dependências do projeto instaladas;
- k6 instalado e disponível no terminal;
- API iniciada e acessível em `http://localhost:3000` ou na URL configurada em `BASE_URL`.

Em um terminal, instale as dependências (se necessário) e inicie a API:

```bash
npm install
npm start
```

Em outro terminal, execute um teste:

```bash
k6 run tests/test1.js
k6 run tests/test2.js
k6 run tests/test4.js
k6 run tests/test5.js
```

Para configurar outra URL, defina `BASE_URL` por meio do ambiente do k6:

```bash
k6 run -e BASE_URL=http://localhost:3000 tests/test2.js
```

No PowerShell:

```powershell
k6 run -e BASE_URL=http://localhost:3000 .\tests\test2.js
```

## Dashboard web do k6

O dashboard pode ser habilitado e exportado em HTML com estas variáveis:

```powershell
$env:K6_WEB_DASHBOARD = "true"
$env:K6_WEB_DASHBOARD_EXPORT = "relatorio.html"
$env:K6_WEB_DASHBOARD_PERIOD = "2s"
k6 run .\tests\test4.js
```

O relatório é gerado em `relatorio.html` na raiz do projeto. O dashboard fica disponível em `http://localhost:5665` enquanto o teste está em execução.
