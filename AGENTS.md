# Meu Ritmo

- Interface e documentação em português brasileiro. Preserve os fluxos rápidos no celular e os textos de orientação sem julgamento alimentar.
- Nunca inclua perfis reais, fotos, dados de saúde ou backups nos commits. Use dados sintéticos nos testes. O prompt para o supermercado recebe apenas campos de compras.
- Use IndexedDB via `src/store.ts`. Adicione esquema em `src/validation.ts` quando adicionar chave persistida. Preserve backups antigos ou introduza migração explícita para mudanças de formato.
- Mantenha modelos compartilhados em `src/model.ts`. `catalog.ts` contém ingredientes estruturados e `shopping.ts` consolida unidades, estoque, embalagens e prompt. Mantenha funções determinísticas testáveis.
- Preserve as rotas hash e o caminho-base do Vite. O service worker usa o mesmo escopo e só é instalado em builds de produção. Mantenha em cache os chunks das rotas para navegação offline.
- Use controles acessíveis com rótulo, foco visível e feedback. Confirme restauração e exclusão de dados. Use o formato local YYYY-MM-DD para dias e ISO 8601 para instantes.
- Antes de integrar mudanças, execute `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` e `npm run test:e2e`.
