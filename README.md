# Lousa

**Desenhe no celular, veja no PC — ao vivo, pela rede de casa.**

Uma lousa digital simples para dar aula, explicar ideias ou gravar vídeos. Você escreve no celular ou tablet e tudo aparece na hora na tela do computador, pronto para compartilhar numa chamada ou gravar.

Sem instalar app, sem conta e sem internet: só o Node.js no PC e o navegador no celular.

<p align="center">
  <img src="docs/pc.jpg" alt="Lousa aberta no PC" width="68%">
  &nbsp;
  <img src="docs/celular.jpg" alt="Lousa no celular com o menu de ferramentas aberto" width="24%">
</p>
<p align="center"><sub>No PC (esquerda) e no celular com o menu de ferramentas aberto (direita).</sub></p>

---

## Recursos

- **Caneta** com 8 cores e 3 espessuras
- **Marca-texto** largo e transparente, para grifar
- **Borracha**
- **Texto**: toque no quadro e digite
- **Imagens** da galeria ou da câmera do celular
- **Vídeos** (mp4, webm, mov) que tocam e pausam juntos em todos os aparelhos
- **Mover e redimensionar** imagens e textos
- **Quadro infinito** com zoom (pinça no celular, roda do mouse no PC)
- **Visão sincronizada**: o PC acompanha o zoom, a posição e a página do celular
- **Várias páginas**: criar, navegar e apagar
- **Exportar PNG** da página atual, recortado no conteúdo
- **Exportar PDF** com todas as páginas, uma por folha
- **Desfazer** o último traço
- **Salvamento automático**: o quadro continua lá depois de reiniciar o servidor

No celular, as ferramentas ficam escondidas num botão flutuante, para sobrar espaço para desenhar.

### Modo caneta

O botão **✍️** (só aparece no celular ou tablet) transforma o aparelho numa mesa digitalizadora: a tela fica lisa, branca ou preta, e o que você desenha, escreve ou insere **aparece só no PC**. Cada toque no botão alterna entre tela branca, tela preta e desligado.

No modo caneta, o PC mostra exatamente a área do celular. Com o celular deitado, a área fica no mesmo formato da tela do PC e o aproveitamento é melhor. A pinça continua dando zoom e arrastando, e o PC acompanha.

---

## Como usar

### 1. Pré-requisito

Ter o [Node.js](https://nodejs.org/) instalado no PC (qualquer versão recente). Não há dependências para instalar.

### 2. Iniciar

**Windows:** clique duas vezes em `Iniciar Quadro.bat`.

**Qualquer sistema:**

```bash
node server.js
```

A janela do servidor mostra um **QR code**, o endereço e o PIN:

```
  Quadro rodando! Deixe esta janela aberta.

  No CELULAR (mesmo Wi-Fi), aponte a câmera para o QR code:

  █████████████████████████████████
  ██ ▄▄▄▄▄ █▄▀ ▀  █▄█▀█▄▀█ ▄▄▄▄▄ ██
  ...

  ou abra:
  http://192.168.0.10:3000

  PIN de acesso: 482913
```

### 3. Conectar

- **PC:** abra `http://localhost:3000` (o `.bat` já abre sozinho) e use o botão de tela cheia.
- **Celular:** conectado no **mesmo Wi-Fi**, aponte a câmera para o QR code. Ele já leva o PIN, então o celular entra direto.

O QR também aparece na própria lousa, no PC: botão **📱 Conectar celular** na barra de ferramentas. Se o PC tiver mais de uma rede (cabo e Wi-Fi, por exemplo), a janela oferece os outros endereços.

Sem câmera? Abra o endereço no navegador do celular e digite o PIN.

> Dica: no navegador do celular, use **"Adicionar à tela inicial"** para ter um ícone, como se fosse um app.

---

## Controles

| Ação | Celular | PC |
|---|---|---|
| Zoom | pinça com dois dedos | roda do mouse |
| Arrastar o quadro | dois dedos, ou ferramenta de mão + um dedo | botão direito ou do meio segurando |
| Voltar ao início | botão ⌂ | botão ⌂ |
| Mover um texto | com a ferramenta de texto, arrastar o texto | arrastar o texto |
| Editar um texto | com a ferramenta de texto, tocar no texto | clicar no texto |
| Tocar/pausar vídeo | com a ferramenta de mão (mover), tocar no vídeo | clicar no vídeo |
| Confirmar texto | Enter ou tocar fora | Enter ou clicar fora |
| Nova linha no texto | — | Shift + Enter |
| Cancelar texto | tocar fora com a caixa vazia | Esc |

---

## Como funciona

São poucos arquivos, sem frameworks nem dependências:

- **`server.js`**: servidor HTTP em Node puro. Recebe as ações por `POST /op` e repassa para todos os aparelhos conectados via **Server-Sent Events** (`/stream`). Guarda o histórico em `quadro.json`.
- **`index.html`**: a lousa inteira, com canvas, ferramentas, zoom, páginas e sincronização.
- **`qr.js`**: gerador de QR code próprio, usado no terminal e no botão de conectar.

Cada traço, texto ou imagem vira uma operação pequena em JSON. Quem entra depois recebe o histórico completo e vê o quadro como ele está.

### Onde as coisas ficam salvas

Tudo fica no PC que roda o servidor, dentro da pasta do projeto:

| Arquivo | O que guarda |
|---|---|
| `quadro.json` | todas as páginas: traços, textos e imagens (as imagens vão dentro dele) |
| `media/` | os vídeos enviados |
| `pin.txt` | o PIN de acesso |

O servidor grava o `quadro.json` sozinho a cada 2 segundos quando algo muda. Fechar e abrir o servidor, ou reiniciar o PC, não perde nada. Os celulares não guardam nada: eles só mostram o que está no PC.

Para fazer **backup**, copie esses arquivos. Para **começar um quadro do zero**, feche o servidor e mova ou apague o `quadro.json` (e a pasta `media/`, se quiser).

### Vídeos

O vídeo é enviado para o PC e fica salvo na pasta `media/` (limite de 1 GB por arquivo). O som sai só no PC do servidor; nos outros aparelhos o vídeo toca mudo, para não dar eco. Para liberar espaço, apague a pasta `media/` com o servidor fechado (os vídeos somem do quadro).

Vídeos `.mov` de iPhone gravados em HEVC podem não abrir no navegador do PC. Se acontecer, grave em "Mais compatível" (Ajustes > Câmera > Formatos) ou converta para mp4.

### Opções

- **Porta:** o padrão é `3000`. Para mudar, use a variável `PORT` (ex.: `PORT=8080 node server.js`).
- **Apagar tudo:** feche o servidor e exclua o arquivo `quadro.json`.

---

## Problemas comuns

**O celular não abre a página**
- Confira se o celular e o PC estão no mesmo Wi-Fi.
- Na primeira execução, o Windows pergunta sobre o firewall do Node: libere em **Redes privadas**. Se negou sem querer, procure "Permitir um aplicativo pelo Firewall do Windows" e marque o Node.js.

**O endereço mudou**
- O roteador pode dar outro IP ao PC. Veja o endereço novo na janela do servidor, ou fixe o IP do PC no roteador.

**Erro `EADDRINUSE` ao iniciar**
- Já existe um servidor rodando na porta 3000. Feche a outra janela ou use outra porta.

---

## Acesso com PIN

Só quem sabe o PIN usa a lousa. Na primeira vez, o servidor cria um PIN de 6 dígitos e o mostra na janela:

```
  PIN de acesso: 482913
```

- O **PC** onde o servidor roda entra direto, sem PIN.
- **Outros aparelhos** entram pelo QR code (que já leva o PIN) ou digitando o PIN uma vez. Depois disso, ficam lembrados.
- Depois de 5 PINs errados, aquele aparelho fica bloqueado por 1 minuto.
- **Trocar o PIN:** apague o arquivo `pin.txt` e reinicie o servidor. Um PIN novo é gerado, e todos os aparelhos precisam digitar de novo.
- **Escolher o PIN:** use a variável `LOUSA_PIN` (ex.: `LOUSA_PIN=1234 node server.js`).

O PIN protege contra curiosos na mesma rede, mas a conexão não é criptografada (HTTP). Use em redes de confiança, como em casa ou no escritório, e não exponha a lousa na internet.
