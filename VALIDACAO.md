# Validação do Meu Ritmo

## Funcionalidades entregues

| Área | O que pode ser feito |
| --- | --- |
| Hoje e hidratação | Registrar água em um toque, desfazer, editar horário e volume, navegar por data e ver históricos diário, semanal e mensal. Consultar refeições, rotina, hábitos, peso, sono e bem-estar. |
| Cardápio e Estou sem tempo | Planejar o dia, semana ou mês. Duplicar e substituir refeições, editar ingredientes e criar receitas. Filtrar por ocasião, tempo, método e ingredientes disponíveis. Marcar receitas e petiscos favoritos e registrar o consumo. |
| Compras e despensa | Consolidar ingredientes de períodos de 7, 15 ou 30 dias e várias pessoas, converter massa e volume, descontar estoque válido, considerar embalagens e incluir favoritos e recorrentes. Ajustar lista e orçamento, guardar históricos e transferir compras confirmadas para o estoque. Gerar prompt de compra a partir dos itens pendentes. |
| Diário e saúde | Registrar refeições, bebidas e fotos comprimidas, peso, cintura, sono, humor, disposição e sintomas. Acompanhar gráficos e exportar relatórios. |
| Medicamento | Guardar as informações registradas e configurar lembrete de aplicação informado pelo usuário. A exportação de lembretes pessoais é opcional e usa título genérico. |
| Rotina e hábitos | Configurar atividades por dia da semana, adiar e ignorar lembretes, ver hábitos semanais, exportar ICS e abrir eventos no Google Agenda. |
| Configurações | Ajustar perfil, tema, notificações, horário silencioso, exportar e validar backup e apagar dados locais. |
| Aplicativo instalável | Manifesto, cache offline, atualização do service worker, rotas hash e workflow de deploy no GitHub Pages. |

## Revisão de uso diário

- O painel dá acesso direto às quantidades de água mais usadas, ao diário, aos petiscos e à lista de compras. O registro rápido pode ser desfeito.
- Os filtros de Estou sem tempo ficaram mais compactos em celulares. A primeira opção pode ser registrada sem rolagem no viewport de 390 × 844 usado na revisão. Em 320 × 640 é necessária alguma rolagem.
- A lista preserva edições manuais, sinaliza alterações nas necessidades de compra, mantém a lista selecionada ao trocar de tela e permite ocultar itens já comprados. A entrada em estoque exige confirmação e marca os itens na mesma transação.
- A rotina ganhou salto direto para os hábitos e nomes acessíveis que incluem o dia exibido. Os botões de cópia, backup e lembretes dão feedback de resultado.
- A biblioteca de gráficos de saúde é carregada sob demanda. O service worker guarda os arquivos essenciais, incluindo os módulos usados nas demais rotas, após a primeira visita.
- As capturas anexas usam apenas dados sintéticos dos testes.

## Testes executados

| Verificação | Resultado |
| --- | --- |
| TypeScript, ESLint e build Vite | Passaram. |
| Vitest | 15 testes passaram. Incluem conversões, agrupamento, estoque, arredondamento de embalagens, petiscos, prompt, backup, relatórios e calendário. |
| Playwright | 25 cenários passaram em Chromium desktop e mobile emulado. O cenário duplicado de atualização do service worker foi executado no desktop. |
| PWA | Validou manifesto, escopo no caminho do Pages, instalação do service worker, recarga offline, navegação offline e atualização do cache. |
| UX e acessibilidade | Foram inspecionadas capturas desktop e mobile, incluindo tema escuro. A auditoria automatizada axe nas 14 rotas em desktop claro e mobile escuro reportou zero violações. |
| Privacidade | Os cenários verificaram exclusão de medicamentos do relatório padrão, inclusão opcional de eventos pessoais com nome genérico e prompt limitado aos campos da lista de compras. |

## Limites da validação

A instalação foi validada por verificações de instalabilidade em Chromium, sem aparelhos físicos Android ou iPhone. O som, a aparência dos alertas do sistema e a abertura de arquivos ICS dependem do dispositivo e calendário usados. PDF é gerado por **Salvar como PDF** no diálogo de impressão. Supabase e Web Push em segundo plano estão descritos no README como opções futuras. O workflow do Pages está preparado. O endereço público depende da configuração e execução do deploy na conta GitHub.
