# Entrega para revisão — fase 11

Data: 30/11/2026. Versão: 0.11.0. Escopo: identidade visual e câmera, a partir da pasta de referências no Pinterest (HUDs técnicos, telas de seleção, faixas de luta e ringues). O online passa a ser a fase 12.

## O que entrou

### Câmera em terceira pessoa
- A câmera fica atrás do seu robô, acima da cabeça e por cima do ombro direito.
  - Ela acompanha a distância entre os lutadores e quase toda a esquiva lateral, com suavização.
  - Assim o seu robô fica à esquerda e o adversário à direita, como no HUD.
- **Câmera** abaixo da arena alterna entre **3ª pessoa** (padrão) e **Transmissão** (a vista lateral das fases anteriores).
  - A escolha fica salva; preferências antigas abrem em 3ª pessoa.
- Em telas estreitas, a câmera recua na mesma linha para não cortar o adversário.
- O nocaute em câmera lenta, o tremor e o especial continuam valendo nas duas câmeras.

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

## Verificações executadas

| Verificação | Resultado |
| --- | --- |
| `npm test` | **587 testes aprovados** (10 novos nesta fase) |
| TypeScript estrito e `npm run build` | Aprovados |
| Chrome, build de produção | Os três cenários nas duas câmeras; demonstrações com contagem, "LUTE!", aviso de golpe e rótulo de impacto; garagem e laboratório com a nova identidade; largura de 390 px sem rolagem lateral |
| FPS da arena (Intel UHD, sem webcam) | Leve: 67 a 72 (academia e galpão) e 54 a 64 (arena principal). Equilibrada: 61 a 69, 53 a 60 e 51 a 58, respectivamente. |

**Testes novos:**
- Enquadramento da 3ª pessoa: o adversário inteiro e a cabeça do jogador na tela, em proporções de 0,55 a 21:9.
- Linha de visão até a cabeça e o peito do adversário passando a mais de 0,5 m da cabeça e dos ombros do seu robô.
- Jogador à esquerda e adversário à direita na tela.
- Câmera girando com a linha entre os lutadores e recuando em telas estreitas.
- Entrada inválida.
- Preferência de câmera salva.
- Mapeamento dos cenários antigos.

**Não verificado:**
- A 3ª pessoa jogando de verdade com a webcam.
- O FPS com MediaPipe e a cena 3D rodando juntos.

## Roteiro de revisão manual

1. Lute em 3ª pessoa com a webcam. Ao esquivar e ao trocar golpes curtos, o adversário fica sempre visível?
2. Troque entre **3ª pessoa** e **Transmissão** durante a luta.
3. Passe pelos três cenários na Garagem ou abaixo da arena e veja o FPS da arena em cada um.
4. Confira a nova interface nas abas Arena, Laboratório, Garagem e Carreira.

## Limitações

- Mesmo com a câmera por cima do ombro, um braço estendido do seu robô pode cobrir parte do adversário por um instante.
- A plateia é estática (silhuetas sem animação).
- A cena do Laboratório 3D e a prévia da Garagem continuam com o fundo antigo; só a arena ganhou os cenários novos.
- Os golpes, o tamanho dos robôs e o motor de combate não mudaram.
- Duas dependências novas, só de fontes: `@fontsource/teko` e `@fontsource/chakra-petch`. Elas são empacotadas no build, sem acesso ao Google Fonts.

Commit sugerido: `feat: add third-person camera, boxing ring sceneries and visual identity`.
