# Como trazer um mundo antigo para o Anima Prime: REBOOT

Este programa converte um mundo do sistema antigo do Anima Prime (Foundry 11) para o **Anima Prime: REBOOT** (Foundry 14). O seu mundo antigo só é lido, nunca alterado.

Você precisa desta pasta, descompactada, e do Foundry 14 instalado no mesmo computador. Mais nada.

## Passo a passo

1. **Faça um backup** do seu mundo. O conversor não grava nada nele, mas todo mundo merece uma cópia.
2. **Feche o Foundry.**
3. Encontre a pasta do mundo antigo: na tela inicial do Foundry, em _Configuration_, aparece o _User Data Path_; o mundo fica em `Data/worlds`, dentro dele.
4. **Windows:** arraste a pasta do mundo para cima de `convert-world.cmd`. Se o Windows avisar que o arquivo é desconhecido, escolha _Mais informações_ e _Executar assim mesmo_. **macOS e Linux:** rode `sh convert-world.sh "/caminho/do/mundo"` em um terminal.
5. **Leia o relatório.** Ele fica em `converted/<seu mundo>`, em uma página em português e outra em inglês. A primeira parte lista o que vale a pena olhar; nada ali impede o mundo de abrir.
6. **Mova o mundo novo**, a pasta cujo nome termina em `-reboot`, para `Data/worlds` do Foundry 14.
7. Abra o Foundry 14, instale o Anima Prime: REBOOT se ainda não estiver lá, e abra o mundo novo.

Para converter de novo, apague antes a pasta que ficou em `converted`.

## Bom saber

- **Mundos na The Forge:** exporte o mundo lá, descompacte, converta aqui e importe o resultado. As imagens que você enviou para a The Forge continuam lá; o relatório lista os endereços.
- **Módulos** não são convertidos. Desative todos antes da primeira abertura e ligue um por um depois.
- **Um mundo do Foundry 10 ou mais antigo** precisa ser aberto uma vez no Foundry 11 com o sistema antigo e depois fechado.
- **O Foundry está instalado em outro lugar?** Defina a variável de ambiente `FOUNDRY_PROGRAM` com o caminho completo do programa. O Node 22 ou mais novo também serve, se você tiver.
- Unidades que carregavam vários conjuntos de ações básicas ficam com um só, o atual. Para manter todos, rode o programa à mão com `--keep-basic-sets`:

  ```
  node program/tools/convert-world/index.mjs <mundo antigo> <pasta vazia> --keep-basic-sets
  ```
