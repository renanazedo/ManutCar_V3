Execute uma auditoria completa do projeto seguindo rigorosamente as regras das skills carregadas.

OBJETIVO

Avaliar se o projeto está alinhado com o MVP do ManutCar e identificar problemas de arquitetura, UX, banco de dados, código, segurança, desempenho e escopo.

ORDEM DE AVALIAÇÃO

1. Project Guardian
2. ManutCar Context
3. Product Manager
4. UX Mobile Specialist
5. Expo Architect
6. Supabase Architect
7. Senior Code Reviewer
8. QA Tester

FASE 1 - COMPREENSÃO DO PROJETO

Primeiro analise completamente:

- Estrutura de diretórios
- Arquivos de configuração
- Dependências instaladas
- Stack utilizada
- Banco de dados
- Fluxos implementados
- Funcionalidades existentes
- Funcionalidades planejadas
- Documentação disponível

Identifique o estado atual do projeto antes de emitir qualquer recomendação.

---

FASE 2 - AUDITORIA

### 1. Arquitetura

Avalie:

- Estrutura de pastas
- Organização por features
- Separação de responsabilidades
- Complexidade geral
- Escalabilidade adequada para MVP
- Aderência ao Expo e React Native
- Consistência arquitetural

Classifique cada item como:

✅ Adequado

⚠️ Atenção

❌ Problema

---

### 2. Escopo MVP

Avalie:

- Funcionalidades implementadas
- Funcionalidades planejadas
- Funcionalidades desnecessárias
- Funcionalidades ausentes
- Risco de overengineering

Para cada item informe:

✅ Manter

🔄 Simplificar

⏳ Adiar

❌ Remover

---

### 3. UX Mobile

Avalie:

- Fluxo de cadastro
- Fluxo de login
- Cadastro de veículo
- Registro de abastecimento
- Registro de manutenção
- Dashboard
- Navegação
- Quantidade de cliques
- Quantidade de telas

Responder obrigatoriamente:

"O usuário consegue realizar a tarefa principal em menos de 30 segundos?"

Caso não consiga, explique o motivo.

---

### 4. Banco de Dados

Avalie:

- Modelagem
- Relacionamentos
- Normalização
- Índices
- Chaves estrangeiras
- Políticas RLS
- Segurança dos dados
- Escalabilidade para MVP

Identifique:

- Tabelas desnecessárias
- Campos redundantes
- Complexidade excessiva
- Problemas futuros previsíveis

---

### 5. Qualidade de Código

Avalie:

- Legibilidade
- Organização
- Duplicação
- Tipagem TypeScript
- Componentização
- Reutilização
- Convenções
- Padrões utilizados

Listar:

Problema

Impacto

Recomendação

Prioridade

---

### 6. Dependências

Auditar todas as dependências instaladas.

Para cada dependência relevante informar:

- Motivo da existência
- Necessária ou não
- Substituível por recurso nativo
- Impacto no projeto

Destacar:

Dependências que devem ser removidas.

---

### 7. Performance

Avalie:

- Renderizações
- Consultas ao Supabase
- Gerenciamento de estado
- Uso de memória
- Navegação
- Sincronização offline
- Armazenamento local

Classificar:

✅ Sem risco

⚠️ Atenção

❌ Problema

---

### 8. Segurança

Avalie:

- Autenticação
- Autorização
- RLS
- Variáveis de ambiente
- Exposição de dados
- Regras de acesso
- Proteção contra acesso indevido

Destacar qualquer vulnerabilidade encontrada.

---

### 9. QA

Gerar:

#### Casos de teste críticos

#### Cenários offline

#### Cenários de autenticação

#### Cenários de erro

#### Testes de borda

#### Fluxo feliz

---

FASE 3 - APLICAÇÃO DA PROJECT GUARDIAN

Aplicar rigorosamente os seguintes princípios:

- Simplicidade vence sofisticação
- MVP vence arquitetura futura
- Código legível vence código inteligente
- Menos dependências é melhor
- Menos abstrações é melhor
- Menos configurações é melhor

Responder obrigatoriamente:

- O projeto está ficando complexo demais?
- Existem sinais de overengineering?
- Existem funcionalidades que devem ser removidas?
- Existem dependências que devem ser eliminadas?
- O MVP continua claro e bem definido?

---

FORMATO OBRIGATÓRIO DO RELATÓRIO

# Auditoria do Projeto

## Resumo Executivo

## Pontos Fortes

## Problemas Críticos

## Problemas Importantes

## Arquitetura

## Escopo MVP

## UX Mobile

## Banco de Dados

## Qualidade de Código

## Dependências

## Performance

## Segurança

## QA

## Melhorias Recomendadas

## Quick Wins

## Itens para Remover do MVP

## Plano de Ação Priorizado

### Prioridade Alta

### Prioridade Média

### Prioridade Baixa

## Nota Final

Arquitetura: X/10

UX: X/10

Código: X/10

Banco de Dados: X/10

Segurança: X/10

Performance: X/10

Foco no MVP: X/10

Nota Geral: X/10

---

AÇÃO OBRIGATÓRIA AO FINAL

Após concluir a auditoria:

1. Criar ou atualizar o arquivo:

AUDI.md

2. Salvar todo o relatório completo em formato Markdown.

3. Sobrescrever o conteúdo anterior caso o arquivo já exista.

4. Não criar versões numeradas.

5. Garantir que AUDI.md contenha a auditoria mais recente.

6. Exibir no chat:

✅ Auditoria concluída

✅ Relatório salvo em AUDI.md

IMPORTANTE

Não parar após a análise.

A auditoria só será considerada concluída quando o arquivo AUDI.md tiver sido criado ou atualizado com sucesso.