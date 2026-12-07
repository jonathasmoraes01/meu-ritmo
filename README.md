# Meu Ritmo

Aplicativo web em português para planejar refeições, registrar a rotina e montar compras a partir do cardápio. O uso diário funciona sem conta ou servidor de dados.

## Rodar no computador

Requer Node.js 22 ou superior. Na pasta extraída do projeto:

```sh
npm ci
npm run dev
```

Abra `http://localhost:5173/meu-ritmo/`. Para testar instalação e uso offline, use o build de produção:

```sh
npm run build
npm run preview
```

Abra `http://localhost:4173/meu-ritmo/` online uma vez, espere a instalação do cache e recarregue. O modo de desenvolvimento mantém o service worker desativado.

## Primeiros passos

1. **Configurações → Perfil pessoal** permite preencher seu perfil antes ou depois de começar a usar o app. Se recebeu um arquivo de perfil privado, use **Configurações → Privacidade e backup → Importar backup** em uma instalação nova. Faça um backup antes de importar em uma instalação com dados, pois a importação substitui o conteúdo local.
2. Use **Hoje** para registrar água, refeições e hábitos em poucos toques. Use **Rotina** para ajustar horários, dias da semana e quais atividades geram lembretes.
3. Em **Cardápio**, escolha uma data, uma receita e o número de porções do cardápio por pessoa. Use **Estou sem tempo** para filtrar por tempo, método e ingredientes. Planeje sobras e marmitas usando os filtros e a duplicação das refeições.
4. Em **Despensa**, informe quantidades, validade e produtos recorrentes. Em **Compras**, escolha 7, 15 ou 30 dias e quantas pessoas serão atendidas. A lista identifica mudanças no cardápio e desconta estoque válido. Ajuste preços e quantidades antes de copiar, imprimir ou transferir os produtos comprados para a despensa.
5. Em **Comprar com Claude**, ajuste preferências e copie o prompt com produtos pendentes. Cole-o por conta própria na extensão. Revise o carrinho antes de concluir a compra.
6. Use **Diário**, **Saúde**, **Medicamento** e **Relatórios** para registros e exportações selecionáveis. As quantidades do aplicativo servem para planejar compras e registrar o que aconteceu. O aplicativo oferece campo opcional de referência de água e guarda a orientação médica que o próprio usuário informou.

## Instalação e lembretes no celular

- **Android:** abra o endereço HTTPS no Chrome e procure **Instalar app** ou **Adicionar à tela inicial** no menu.
- **iPhone:** abra no Safari, toque em **Compartilhar → Adicionar à Tela de Início** e mantenha **Abrir como App Web** ativo quando a opção aparecer. [Guia da Apple](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios)
- **Enquanto aberto:** em **Configurações → Notificações**, ative os lembretes e autorize as notificações quando seu navegador oferecer a opção. Use o teste de notificação para conferir. Os avisos internos também aparecem quando o app está ativo.
- **Enquanto fechado:** baixe o ICS em **Configurações → Agenda do celular** e importe-o no [Google Agenda pelo computador](https://support.google.com/calendar/answer/37118?hl=pt-BR) ou no [Calendário do Mac](https://support.apple.com/pt-br/guide/calendar/icl1023/mac). Use no celular a mesma conta de calendário. A tela também oferece um link para salvar um evento recorrente no Google Agenda. Confirme que o calendário colocou um alerta no evento.
- O horário silencioso e o adiamento do Meu Ritmo valem dentro do app. Ajuste as notificações e eventos importados diretamente no calendário, inclusive depois de editar a rotina. O calendário pode usar sua própria sincronização externa.

## Privacidade e limitações

- Registros e fotos comprimidas ficam no IndexedDB do navegador. A aplicação não configura serviços externos para os dados. Apagar o armazenamento do site pode remover os dados, e cada navegador e endereço têm armazenamento próprio.
- Exporte um backup JSON antes de mudar de dispositivo. O arquivo pode conter dados de saúde e deve ser guardado em local privado. Exporte apenas os campos necessários ao compartilhar relatórios. PDF usa o diálogo de impressão do navegador.
- O orçamento compara preços digitados pelo usuário. O app não consulta estoque, frete, preços ou contas de supermercado. O prompt copia apenas informações relacionadas à lista e pede revisão antes de checkout.
- O offline depende de uma primeira visita bem-sucedida em HTTPS ou localhost. O calendário externo, o supermercado e o Claude dependem de conectividade.
- A primeira versão usa um único perfil local. Alterações concorrentes no mesmo conjunto de registros em abas distintas podem ser sobrescritas. Feche abas antigas antes de restaurar um backup.
- GitHub Pages serve os arquivos estáticos. Alertas com o app fechado usam o calendário. Web Push real e sincronização são evoluções opcionais.

## Publicar no GitHub Pages

1. Confirme se o repositório [jonathasmoraes01/meu-ritmo](https://github.com/jonathasmoraes01/meu-ritmo) existe na conta correta. Se já existir, clone e revise antes de integrar. Se estiver vazio ou não existir, crie-o sem inicializar arquivos duplicados.
2. Envie o código extraído para a branch `main`, incluindo a pasta `.github`. Mantenha arquivos pessoais, backups e a pasta de anexos fora dos commits.
3. No repositório, escolha **Settings → Pages → Build and deployment → Source → GitHub Actions**. Se o workflow já tiver rodado antes da ativação, execute **Validar e publicar no GitHub Pages** novamente.
4. Depois do deploy bem-sucedido, abra `https://jonathasmoraes01.github.io/meu-ritmo/`. O projeto já usa a base `/meu-ritmo/`. Os links internos usam hash e funcionam quando abertos diretamente. Para outro nome de repositório, atualize `VITE_BASE_PATH` durante build e testes.

## Desenvolvimento

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

O Playwright usa projetos desktop e celular. Use `PLAYWRIGHT_CHROMIUM_EXECUTABLE` para apontar para um Chromium já instalado. As capturas e traces são produzidos em `test-results`.

A fonte é React, TypeScript e Vite. A interface usa CSS responsivo, Lucide e Recharts. O código separa modelos e validação, armazenamento, catálogo, motor de compras, geração de prompt, lembretes, relatórios e interface.

### Evolução opcional

`src/store.ts` concentra o acesso a dados. Para sincronizar, acrescente um adaptador opt-in para Supabase com autenticação, políticas RLS por usuário, versão por registro e resolução de conflitos. Mantenha a persistência local para uso offline e solicite consentimento por categoria antes de transferir dados.

`src/reminders.ts` centraliza recorrência e eventos. Um agendador futuro pode consumir eventos opt-in e enviar Web Push a partir de um servidor com VAPID. Guarde assinaturas por usuário, aplique fuso e horários silenciosos no servidor, elimine assinaturas revogadas e mantenha mensagens médicas genéricas.
