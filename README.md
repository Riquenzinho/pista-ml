# Pista ML 🏁

Laboratório de neuroevolução no navegador: carros com redes neurais **aprendem a pilotar sozinhos** em **Interlagos**, **Daytona** e **Le Mans**, sem receber nenhum exemplo de como dirigir.

**▶ Demo ao vivo:** `https://SEU-USUARIO.github.io/pista-ml/`

<!-- Grave um GIF da simulação e coloque aqui: ![demo](demo.gif) -->

## Circuitos

| Circuito | Local | Extensão real | Dificuldade |
|---|---|---|---|
| Oval de Treino | — | — | ●○○○ |
| Le Mans (Circuit de la Sarthe) | Le Mans, França | 13,63 km | ●●○○ |
| Interlagos (José Carlos Pace) | São Paulo, Brasil | 4,31 km | ●●●○ |
| Daytona (road course do Rolex 24) | Daytona Beach, EUA | 5,73 km | ●●●● |

> Os traçados são simplificados a partir dos mapas oficiais e não estão em escala. As curvas principais aparecem com o nome na pista: S do Senna, Bico de Pato, Bus Stop, Mulsanne, Arnage e outras.

## Como funciona

| Etapa | O que acontece |
|---|---|
| **Sensores** | Cada carro lança 7 raios (90°, 45° e 15° para cada lado, mais a frente) e mede a distância até o muro. |
| **Cérebro** | Uma rede neural `8 → 8 → 2` recebe as distâncias e a velocidade, e devolve **volante** e **acelerador**. |
| **Fitness** | +1 ponto por checkpoint cruzado na ordem certa, com uma pequena penalidade por tempo (incentiva velocidade). Bater ou ficar parado elimina o carro. |
| **Seleção** | Quando todos param, os 3 melhores passam direto para a próxima geração (elitismo). |
| **Reprodução** | Os outros nascem do cruzamento de pais escolhidos por torneio, com mutação gaussiana nos pesos. |

Troque de circuito com a população já treinada para ver se ela **generalizou** ou só decorou o caminho.

## Recursos da interface

- Seleção de circuito com miniaturas e nível de dificuldade
- Painel no canto da pista (HUD) com geração, estado ao vivo e barra de progresso da geração
- Classificação ao vivo (top 5) com progresso e velocidade
- Visualização da rede neural do líder em tempo real
- Gráfico de evolução (% da prova completada por geração, marcando as trocas de pista)
- Salvar, carregar, baixar e importar o cérebro (`.json`)
- Atalhos: `Espaço` pausar · `N` próxima geração · `1`–`4` velocidade · `S` sensores · `R` recomeçar

## Rodando localmente

Abra o `index.html` no navegador, ou suba um servidor simples:

```bash
python -m http.server 8000
# abra http://localhost:8000
```

## Estrutura

```
pista-ml/
├── index.html      # página e layout
├── style.css       # visual (tema escuro, responsivo)
└── js/
    ├── track.js    # circuitos, paredes, checkpoints (curvas Catmull-Rom)
    ├── network.js  # rede neural feed-forward (tanh), mutação e cruzamento
    ├── car.js      # física, sensores, colisão, fitness, cronômetro
    ├── genetic.js  # população, seleção por torneio, elitismo
    └── main.js     # loop, renderização, painéis e controles
```

## Criando um circuito novo

Em `js/track.js`, adicione um objeto em `TRACK_DEFS`. Com `fit: true`, você pode copiar as coordenadas direto de uma imagem do mapa (em pixels), e o código escala e centraliza sozinho:

```js
{
  id: "monza", name: "Monza", location: "Itália", realLength: "5,79 km",
  difficulty: 2, width: 42, fit: true,
  points: [[x1, y1], [x2, y2], ...],          // centro da pista, no sentido da corrida
  labels: [{ at: [x, y], text: "Parabolica" }],
}
```

## Tecnologias

JavaScript puro e Canvas 2D, sem dependências.
