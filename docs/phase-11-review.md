# Entrega para revisão — fase 11

Data: 30/11/2026, com ajustes em 02/12/2026 (0.11.1, 0.11.2 e 0.11.3). Versão: 0.11.3. Escopo: identidade visual e câmera, a partir da pasta de referências no Pinterest (HUDs técnicos, telas de seleção, faixas de luta e ringues). O online passa a ser a fase 12.

## O que entrou

### Câmera em terceira pessoa (revista na 0.11.1)
- A arena é **sempre em 3ª pessoa**; a vista de Transmissão e o seletor de câmera saíram.
- A câmera fica **presa à cabeça do seu robô**: acima dela, um pouco atrás e por cima do ombro direito, a cerca de 2,5 m.
  - Ela acompanha a cabeça de perto (inclinar, esquivar e abaixar movem a câmera junto) e gira com a linha até o adversário.
  - Inclina até cerca de 4° com o corpo do robô.
  - O ponto de apoio nunca desce abaixo de 1,5 m nem se afasta mais de 0,5 m dos pés, para uma queda ou uma falha do rastreamento não jogarem a câmera no chão.
- O seu robô fica à esquerda e o adversário à direita, como no HUD. Em telas estreitas, a câmera recua e sobe na mesma linha.

### Ringue e cenários
- **Ringue de boxe de verdade:** lona com o logo STEEL SYNC no centro, saia com a marca, quatro postes e três cordas por lado (a do meio colorida).
  - Corner do jogador em ciano e do adversário em laranja.
  - O tamanho da área de luta e as regras não mudaram.
- **Três cenários novos** no lugar dos antigos:
  - **Academia subterrânea:** paredes de tijolo, vigas e canos no teto, claraboia, luminárias pendentes sobre o ringue, sacos de pancada, armários e o letreiro "TREINE PESADO / LUTE LEVE".
  - **Arena principal:** arquibancada em seis degraus com plateia, faixas de LED em ciano e laranja, treliça de holofotes com facho de luz e dois telões com a marca.
  - **Galpão clandestino:** pilares de aço, janelas altas, contêineres, tambores (dois com fogo), luminária industrial única e plateia em pé em volta do ringue.
- A plateia nunca fica entre as câmeras e o ringue, e é desenhada em um único lote, para não pesar na GPU.
- Perfis, carreira e replays salvos com os cenários antigos abrem no substituto:
  - Fundição → Galpão
  - Porto → Arena principal
  - Cânion → Academia

### Identidade visual (UI)
- **Fontes** locais, sem chamada externa: **Teko** para títulos, nomes, relógio e faixas, e **Chakra Petch** para o texto da interface.
- **Paleta** carbono com laranja `#ff6a1a`, ciano `#3fd3e0` para o jogador e vermelho de alerta. Os cinzas azulados das fases anteriores viraram cinzas neutros.
- **Painéis** com cantos chanfrados e um traço laranja no topo; **botões** principais em lâmina inclinada laranja.
- **HUD de luta:**
  - Barras de vida inclinadas e segmentadas, preenchidas a partir das pontas.
  - Nomes grandes em itálico, relógio em placa recortada.
  - O aviso do golpe do adversário virou uma faixa de alerta listrada, embaixo da barra dele, para não cobrir o centro.
- **Faixas de luta:**
  - Contagem gigante com "ROUND N".
  - **"LUTE!"** no início de cada round e **"NOCAUTE!"** no nocaute (não aparecem em replay nem no treino).
  - Os banners de fim de round e de resultado também seguem o novo estilo.
- **Seleção de luta:** cards recortados, adversários e dificuldade em tipografia de luta.

### Ajustes da 0.11.1: tremor, nocaute e brilho
- **Tremor:** além da vibração, golpes fortes empurram a câmera. Ela avança com o seu soco e recua quando você apanha, abrindo o campo de visão por um instante, e gira levemente.
- **Nocaute em câmera lenta:**
  - Dura mais (1,6 s lento, contra 1,1 s).
  - A câmera desce e gira em volta do robô caído, começando fora da linha do seu robô, e fecha o enquadramento como uma lente longa.
  - O placar do round espera o fim da câmera lenta; o "NOCAUTE!" fica embaixo, sem cobrir a queda.
- **Brilho cinematográfico** (opcional, só na qualidade Equilibrada):
  - Brilho só nas luzes, LEDs, faíscas e no especial, sem estourar cordas e lona.
  - Vinheta e contraste leves; franjas de cor nos golpes pesados; imagem desbotada e mais dura durante o nocaute.
- Com "reduzir movimento" ligado no sistema, tremor, inclinação e câmera lenta continuam desligados, e a câmera segue mais devagar.

### 0.11.2: interface mais simples
- **Preparação antes da luta:** a aba Arena virou uma tela só de escolhas:
  - modo (luta rápida, circuito, treino);
  - adversário e dificuldade, ou a escada do circuito;
  - cenário, que saiu da Garagem;
  - cartão **Sua webcam** com os dois passos (ligar a câmera, calibrar) e o botão **Lutar**.
  - Os painéis de leitura de gestos e de diagnóstico ficaram só no Laboratório.
- **Luta em janela inteira:** do "Vá para a sua posição" até o resultado, a arena ocupa a janela toda.
  - A webcam vira uma janelinha no canto inferior direito, só com a imagem e o esqueleto.
  - Uma barra no canto inferior esquerdo tem Pausar/Retomar, engrenagem, tela cheia (**F**) e Sair.
  - Pausa e resultado têm os próprios botões sobre o ringue; as estatísticas ficam num "Estatísticas da partida" recolhível.
  - O replay ganha uma barra própria embaixo.
  - Voltar à preparação sai da tela cheia do navegador.
- **Engrenagem de configurações:** uma janela com som e volume, efeitos, qualidade 3D e FPS, webcam (esqueleto, espelho, resolução) e atalhos. Ela fica no topo da página, na barra lateral e sobre a luta. Abrir durante a luta pausa o combate.

### 0.11.3: cara de jogo
- **Menu de jogo** no lugar do layout de site:
  - a página abre num menu com Jogar (botão grande), Garagem, Carreira, Laboratório e Configurações;
  - cada tela tem só uma barra com **Menu** (voltar), o título e a engrenagem;
  - saíram a barra lateral de ícones, o cabeçalho, as abas, o bloco de título, o selo de fase e o rodapé de fases, e o CSS deles foi apagado.
- **Durante a luta** não há navegação: a barra some e só o ringue fica na tela.
- **Webcam só onde faz sentido:** no Laboratório, no cartão da preparação e no canto da luta. Na Garagem, na Carreira e no menu ela continua ligada, se estiver, mas fora da tela.
- **Guia "Pronto para sincronizar?":** no topo do Laboratório e no fim da preparação da luta. Saiu da Garagem e da Carreira.
- **Webcam encaixada no HUD**, como a câmera de uma live:
  - cantos cortados e o traço laranja dos painéis do HUD;
  - sombra escura embaixo e a marca **VOCÊ** com **AO VIVO** (ponto vermelho) ou **FORA DO QUADRO** (amarelo).
- O título da aba virou "STEEL SYNC — Motion Combat", e Garagem e Carreira perderam o selo "FASE 07".

## Verificações executadas

| Verificação | Resultado |
| --- | --- |
| `npm test` | **579 testes aprovados** na 0.11.2 e na 0.11.3 (578 na 0.11.1, mais a regra de quando a luta ocupa a janela) |
| TypeScript estrito e `npm run build` | Aprovados |
| Chrome, build de produção | Os três cenários nas duas câmeras; demonstrações com contagem, "LUTE!", aviso de golpe e rótulo de impacto; garagem e laboratório com a nova identidade; largura de 390 px sem rolagem lateral |
| FPS da arena (Intel UHD, sem webcam) | Leve: 67 a 72 (academia e galpão) e 54 a 64 (arena principal). Equilibrada: 61 a 69, 53 a 60 e 51 a 58, respectivamente. |
| Chrome na 0.11.3 (1536 px) | Menu, idas e voltas para as quatro telas, Garagem e Carreira sem câmera e sem guia, guia no topo do Laboratório, preparação, demonstração com a webcam simulada no canto e Sair da luta |
| Chrome na 0.11.2 (1536 px) | Preparação, engrenagem (pausa a luta), demonstração em janela inteira até o resultado, replay e Voltar à preparação |
| FPS na 0.11.1 (academia, demonstração) | Leve: 70 a 72. Equilibrada: 51 a 71 (a 0.11.0 deu 57 a 74 na mesma sessão). Equilibrada com brilho: 32 a 57. |

**Testes novos:**
- Enquadramento da 3ª pessoa: tronco, cabeça e punhos do adversário e a cabeça do jogador na tela, em proporções de 0,55 a 21:9, com o jogador inclinado e abaixado.
- Linha de visão passando fora da cabeça, das ombreiras e da guarda do seu robô; câmera a menos de 2,6 m da cabeça.
- Ponto de apoio limitado na queda e com entrada inválida; órbita do nocaute baixa e se afastando do seu robô.
- Empurrão da câmera voltando ao repouso, estável com quadros longos.
- Jogador à esquerda e adversário à direita na tela.
- Câmera acompanhando a cabeça (inclinar, abaixar), girando com a linha entre os lutadores e recuando em telas estreitas.
- Entrada inválida.
- Mapeamento dos cenários antigos.

**Não verificado:**
- Na 0.11.2: a janelinha da webcam com a câmera de verdade (testei a posição e o tamanho simulando a imagem) e a interface nova em celular (a janela do navegador de teste não aceitou redimensionar).
- A 3ª pessoa jogando de verdade com a webcam.
- O FPS com MediaPipe e a cena 3D rodando juntos.

## Roteiro de revisão manual

1. Lute em 3ª pessoa com a webcam. Ao esquivar e ao trocar golpes curtos, o adversário fica sempre visível?
2. Abaixe e incline o corpo: a câmera deve acompanhar sem tremer com o ruído do rastreamento.
3. Passe pelos três cenários na Garagem ou abaixo da arena e veja o FPS da arena em cada um.
4. Confira a nova interface nas abas Arena, Laboratório, Garagem e Carreira.
5. Monte uma luta, ligue e calibre a webcam no cartão ao lado e clique Lutar: a luta deve tomar a janela, com você no canto inferior direito. Teste a engrenagem, o **F** e o Sair.

## Limitações

- Com a câmera colada, na troca de golpes bem de perto o ombro e o braço do seu robô cobrem parte do corpo do adversário; a cabeça e o tronco de cima continuam à vista.
- O brilho cinematográfico custa de 15 a 20 FPS numa placa Intel, por isso continua desligado por padrão.
- A plateia é estática (silhuetas sem animação).
- A cena do Laboratório 3D e a prévia da Garagem continuam com o fundo antigo; só a arena ganhou os cenários novos.
- Os golpes, o tamanho dos robôs e o motor de combate não mudaram.
- Duas dependências novas, só de fontes: `@fontsource/teko` e `@fontsource/chakra-petch`. Elas são empacotadas no build, sem acesso ao Google Fonts.

Commits sugeridos: `feat: add third-person camera, boxing ring sceneries and visual identity` (0.11.0) `feat(arena): attach third-person camera to the player's head and add cinematic knockout` (0.11.1) `feat(ui): add fight setup screen, full-window fight with webcam corner and settings dialog` (0.11.2) e `feat(ui): turn the app into a game menu with a facecam in the fight HUD` (0.11.3).
