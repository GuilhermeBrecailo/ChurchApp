# Tom por músico

## Por quê

Cada músico precisa ler a cifra no tom que é cômodo para ele: o tecladista que usa a função de transpor do teclado, o violonista com capotraste. O que um músico escolhe não pode mexer no que os outros veem. O pedido explícito é que funcione "tanto na parte de cada música quanto na parte de tocar música" (o repertório da escala).

## Como está hoje

- `SongReader` (música avulsa) tem −1/+1 escondidos no menu de controles. A transposição fica só na memória: some ao fechar.
- `PlaylistReader` ("tocar música" da escala) não tem troca de tom.
- `UserSongPreference` já guarda, por pessoa e por música, "Meu tom" e "Minha cifra". Trocar "Meu tom" reescreve a cifra pessoal, e só vale depois de salvar.

## Abordagens

1. **Salvar no servidor o deslocamento em semitons (escolhida).** Campo `transposeSteps` (0–11) em `UserSongPreference`. Funciona em qualquer aparelho e em música sem tom cadastrado. Se o tom oficial mudar, o músico mantém o mesmo deslocamento, o que é o certo para capotraste e para teclado transpositor.
2. **Salvar só no aparelho (localStorage).** Dispensa migration, mas se perde ao trocar de celular ou limpar o navegador.
3. **Reaproveitar "Meu tom".** Mudaria o significado de um campo que já está em uso e quebraria cifras pessoais existentes. Também não funciona sem tom cadastrado.

## Desenho

- **Banco:** `UserSongPreference.transposeSteps Int @default(0)`.
- **API:** o PATCH `/api/church/songs/:songId/preference` passa a ser parcial: só muda os campos enviados. Hoje um PATCH sem `chords` apagaria a cifra pessoal. O GET e o `my-song-preferences` devolvem `transposeSteps`. O valor é normalizado para um inteiro de 0 a 11; valor inválido gera erro.
- **Regra única de cifra** (`resolveReaderChords` em `web/app/utils`), usada pelos dois leitores:
  - teclado com cifra de teclado cadastrada: cifra de teclado, base = tom oficial;
  - cifra pessoal cadastrada: cifra pessoal, base = "Meu tom" ou o tom oficial;
  - nos outros casos: cifra oficial, base = tom oficial.

  O resultado é o texto transposto em `transposeSteps` mais o tom exibido.
- **Leitor de música avulsa:** na aba Cifra, uma barra visível com `Tom [−] D [+]` e "Original" quando o tom estiver alterado. A mudança salva sozinha (com debounce) só para o usuário. O "Trocar para" do menu também salva. O deslocamento separado por instrumento, que vivia só na memória, sai: cada pessoa tem um tom por música.
- **Repertório da escala:** no cabeçalho de cada música, na aba Cifra, aparece o mesmo controle. O repertório carrega `my-song-preferences` uma vez ao abrir e passa a respeitar "Minha cifra", como o leitor de música avulsa já faz.
- **Demo:** o handler e o tipo acompanham o campo.

## Fora do escopo

- Tom do culto definido pelo ministro na escala.
- Mudanças em "Minha cifra" e "Meu tom".
