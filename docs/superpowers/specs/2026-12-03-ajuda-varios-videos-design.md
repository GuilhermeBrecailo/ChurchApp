# Ajuda: vários tutoriais por tela, agrupados por tópico

## Por quê
Hoje cada tela aceita um único tutorial (`PageHelpVideo.pageKey` é único). Telas como Escalas
precisam de vários vídeos (criar escala, pedir troca, criar culto) e o usuário quer vê-los
"separados bonitinho" por tópico.

## Decidido (aprovado na conversa de 2026-12-02/03)
- **Banco:** `pageKey` deixa de ser único (vira índice). Novos campos `topic String?` (texto livre,
  ex.: "Para o líder") e `sortOrder Int @default(0)`. Migration só remove o índice único e adiciona
  colunas: os tutoriais existentes ficam intactos.
- **API:** `PUT /api/help-videos` cria quando não vem `id` e atualiza pelo `id` quando vem.
  `DELETE /api/help-videos?id=` remove um tutorial. `GET` devolve `id`, `topic`, `sortOrder`,
  ordenado por tela, ordem e data.
- **Ajuda (modal):** um tutorial só → igual a hoje. Vários → lista de cartões agrupados por tópico
  (sem tópico = "Geral", primeiro); tocar abre o vídeo/passos com "Voltar para a lista".
- **Admin:** escolhe a tela, vê os tutoriais dela; adicionar, editar, remover, tópico e ordem.

## Abordagens consideradas
1. **Tópico como texto livre por tutorial (escolhida)** — simples, sem tabela nova, flexível.
2. Lista fixa de tópicos — engessa e exige deploy para mudar.
3. Tópico como entidade própria — mais tabelas e telas de admin sem ganho real agora.

## Fora do escopo
- Mapear `/cultos` separado: a rota redireciona para `/scale`, então "Criar culto" fica em Escalas.

## Plano
1. Schema + migration + adapter + testes da API.
2. Composable `useHelpVideos` (lista por tela, salvar/remover por id).
3. `PageHelpButton` com lista agrupada; admin com lista por tela.
4. Demo handler; checks (testes API, typecheck/lint web, build).
