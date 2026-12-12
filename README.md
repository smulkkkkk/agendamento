# Orvalho

Sistema de agendamento de servicos com arquitetura distribuida em tres linguagens: **Java**, **Go** e **JavaScript**.
Permite gerenciar clientes, profissionais, servicos e a agenda de atendimentos, com validacao de conflitos de horario,
controle de expediente, fluxo de status e indicadores de desempenho.

## Arquitetura

```
                    +---------------------------+
   Navegador  --->  |  web (Node.js)  :5173     |
                    |  interface + gateway      |
                    +------+-------------+------+
                           |             |
              /api/catalog |             | /api/scheduling
                           v             v
        +------------------------+   +--------------------------+
        | catalog-service (Java) |<--| scheduling-service (Go)  |
        | Spring Boot :8081      |   | net/http :8082           |
        | H2 / JPA               |   | SQLite                   |
        +------------------------+   +--------------------------+
```

| Servico | Tecnologia | Responsabilidade |
|---|---|---|
| `catalog-service` | Java 21, Spring Boot 3.5, Spring Data JPA, Bean Validation, H2, OpenAPI | CRUD de clientes, profissionais e servicos |
| `scheduling-service` | Go 1.26, `net/http`, SQLite (driver puro Go) | CRUD de agendamentos, disponibilidade, regras de agenda e estatisticas |
| `web` | JavaScript (ES Modules), Node.js sem dependencias | Interface SPA e gateway HTTP para as APIs |

O servico de agendamentos consulta o catalogo via HTTP para validar cliente, profissional e servico, e grava uma copia
dos nomes e do preco no agendamento. Assim o historico permanece correto mesmo que um cadastro seja alterado ou removido.

## Funcionalidades

- CRUD completo de clientes, profissionais, servicos e agendamentos
- Busca textual, filtros e paginacao em todas as listagens
- Bloqueio de conflito de horario por profissional e por cliente
- Expediente configuravel (padrao 08:00 as 18:00, segunda a sabado)
- Grade de horarios disponiveis calculada conforme a duracao do servico
- Fluxo de status: Agendado, Confirmado, Concluido, Cancelado e Nao compareceu, com transicoes validadas
- Painel com indicadores do dia e do mes, faturamento realizado e previsto
- Interface editorial minimalista com tema claro e escuro (segue o sistema e lembra a escolha)
- Acessibilidade: navegacao completa por teclado, link para pular ao conteudo, foco preso em janelas modais,
  erros de formulario associados aos campos, anuncios para leitores de tela, contraste AA e respeito a reducao de movimento
- Respostas de erro padronizadas com mensagens por campo
- Dados de demonstracao carregados automaticamente na primeira execucao
- Documentacao interativa da API Java em `http://localhost:8081/swagger-ui.html`

## Requisitos

- JDK 21 ou superior
- Go 1.26 ou superior
- Node.js 20 ou superior

Maven nao precisa estar instalado: o projeto usa o Maven Wrapper.

## Como executar

Tudo de uma vez (abre tres terminais e o Firefox ao final):

```powershell
.\start.ps1
```

Ou cada servico separadamente, nesta ordem:

```powershell
cd catalog-service; .\mvnw.cmd spring-boot:run
```

```powershell
cd scheduling-service; go run ./cmd/api
```

```powershell
cd web; node server.js
```

Acesse `http://localhost:5173`.

## Testes

```powershell
cd catalog-service; .\mvnw.cmd test
```

```powershell
cd scheduling-service; go test ./...
```

## Endpoints

### catalog-service (Java)

| Metodo | Rota | Descricao |
|---|---|---|
| GET | `/api/clients?search=&page=&size=&sort=` | Lista clientes |
| GET | `/api/clients/{id}` | Detalha cliente |
| POST | `/api/clients` | Cadastra cliente |
| PUT | `/api/clients/{id}` | Atualiza cliente |
| DELETE | `/api/clients/{id}` | Remove cliente |
| GET | `/api/professionals?search=&active=` | Lista profissionais |
| GET/POST/PUT/DELETE | `/api/professionals/{id}` | CRUD de profissionais |
| GET | `/api/services?search=&active=` | Lista servicos |
| GET/POST/PUT/DELETE | `/api/services/{id}` | CRUD de servicos |

### scheduling-service (Go)

| Metodo | Rota | Descricao |
|---|---|---|
| GET | `/api/appointments?date=&from=&to=&professionalId=&clientId=&status=&search=&page=&size=` | Lista agendamentos |
| GET | `/api/appointments/{id}` | Detalha agendamento |
| POST | `/api/appointments` | Cria agendamento |
| PUT | `/api/appointments/{id}` | Atualiza agendamento |
| PATCH | `/api/appointments/{id}/status` | Altera o status |
| DELETE | `/api/appointments/{id}` | Remove agendamento |
| GET | `/api/appointments/stats` | Indicadores do dia e do mes |
| GET | `/api/availability?professionalId=&serviceId=&date=&excludeId=` | Horarios livres |

Exemplo de criacao:

```json
POST /api/appointments
{
  "clientId": 1,
  "professionalId": 1,
  "serviceId": 1,
  "startAt": "2026-12-14T09:00:00",
  "notes": "Primeira visita"
}
```

## Configuracao

| Variavel | Servico | Padrao |
|---|---|---|
| `PORT` | todos | 8081 / 8082 / 5173 |
| `SEED_ENABLED` | catalog, scheduling | `true` |
| `CATALOG_URL` | scheduling, web | `http://localhost:8081` |
| `SCHEDULING_URL` | web | `http://localhost:8082` |
| `DATABASE_PATH` | scheduling | `data/scheduling.db` |
| `TIMEZONE` | scheduling | `America/Sao_Paulo` |
| `OPEN_HOUR` / `CLOSE_HOUR` | scheduling | `8` / `18` |
| `SLOT_MINUTES` | scheduling | `30` |

## Estrutura

```
orvalho/
  catalog-service/      API Java (Spring Boot)
  scheduling-service/   API Go
    cmd/api/            ponto de entrada
    internal/
      appointment/      dominio, regras, repositorio e testes
      catalog/          cliente HTTP do catalogo
      config/           configuracao por variaveis de ambiente
      database/         conexao e schema SQLite
      httpapi/          rotas, middlewares e respostas
  web/                  interface e gateway Node.js
    public/js/pages/    telas da aplicacao
  start.ps1             inicializacao completa
```
