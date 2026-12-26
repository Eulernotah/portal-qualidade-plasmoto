# Analista de Qualidade IA — Configuração e Ativação (SGQ 3.0)

O **Analista de Qualidade IA** já está integrado ao **Portal Qualidade SGQ 3.0** (`sgq3/`), escutando automaticamente todos os apontamentos feitos via `Store.addEvent()` (produção, refugo, paradas, setup/troca de molde, regulagem, RNCs, laudos e fichas técnicas).

## Recursos já incluídos
- **Camada 1 (Regras instantâneas + Base Técnica Plasmoto):** funciona imediatamente no navegador, inclusive offline.
- **Anti-spam (cooldown de 10 min):** agrupa eventos repetidos da mesma máquina/regra em um único card (`×2`, `×3`...), reabrindo alerta só se o risco subir.
- **Histórico real do molde:** cruza RNCs e laudos anteriores com ressalva/reprovado do mesmo molde para enriquecer a dica.
- **Atalhos diretos:** nos cards de risco **ALTO/CRÍTICO**, exibe botões para **Abrir RNC**, **Abrir OS**, **Abrir Máquina** e **Ishikawa 6Ms**.
- **Sincronização entre dispositivos:** o feed (`Analista_IA_Log`) e a configuração (`Visível: Só Qualidade` / `Todos`, IA on/off e Telegram on/off) são sincronizados com o Google Sheets via Apps Script.
- **LockService otimizado:** a chamada às IAs externas acontece **fora** do lock da planilha, evitando atrasar apontamentos simultâneos de outros tablets.

## Failover automático entre IAs gratuitas
Você pode cadastrar uma ou mais chaves nas **Propriedades do script** do Apps Script. O sistema tenta automaticamente na ordem abaixo — se uma bater limite de cota (`429`), falhar ou demorar, passa para a próxima:

1. **Gemini (`gemini-helium`)** — `GEMINI_API_KEY`
2. **Gemini Flash-Lite (`gemini-3.1-flash-lite`)** — mesma `GEMINI_API_KEY`
3. **Groq (grátis, muito rápido)** — `GROQ_API_KEY` *(modelo opcional: `GROQ_MODEL`, padrão `llama-3.3-70b-versatile`)*
4. **OpenRouter (modelos `:free`)** — `OPENROUTER_API_KEY` *(modelo opcional: `OPENROUTER_MODEL`, padrão `meta-llama/llama-3.3-70b-instruct:free`)*
5. **Motor de regras local Plasmoto** — sempre disponível (nunca falha)

Cada card mostra um selo indicando exatamente qual fonte respondeu (`Gemini IA`, `Gemini Lite`, `Groq IA`, `OpenRouter IA` ou `Regra instantânea`).

## Como ativar no Apps Script
1. Abra a planilha oficial do portal → **Extensões → Apps Script**.
2. Atualize o código com o arquivo [apps-script-portal-completo.gs](../apps-script-portal-completo.gs) e salve (`Ctrl+S`).
3. Vá em **Configurações do projeto → Propriedades do script → Adicionar propriedade** e adicione as chaves desejadas:
   - `GEMINI_API_KEY`
   - `GROQ_API_KEY` *(opcional — fallback grátis)*
   - `OPENROUTER_API_KEY` *(opcional — fallback grátis)*
   - `TELEGRAM_BOT_TOKEN` *(opcional — alertas altos/críticos)*
   - `TELEGRAM_CHAT_ID` *(opcional — grupo/chat da Qualidade)*
4. Clique em **Implantar → Gerenciar implantações → Editar → Versão: Nova versão → Implantar**.
   *(Executar como **Eu** | Quem pode acessar: **Qualquer pessoa**.)*

## Aba de log na planilha
O Apps Script cria automaticamente a aba `Analista_IA_Log` na planilha para manter o histórico compartilhado entre todos os tablets e o celular da Qualidade.
