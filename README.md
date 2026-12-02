# 🖍️ Lousa

**Desenhe no celular, veja no PC — ao vivo, pela rede de casa.**

Uma lousa digital simples para dar aula, explicar ideias ou gravar vídeos: você escreve no celular (ou tablet) e tudo aparece na hora na tela do computador, pronto para compartilhar numa chamada ou gravar.

Sem instalar app, sem conta, sem internet: só o Node.js no PC e o navegador no celular.

---

## ✨ O que dá pra fazer

| | |
|---|---|
| ✏️ **Caneta** | 8 cores e 3 espessuras |
| 🖍️ **Marca-texto** | traço largo e transparente, para grifar |
| 🧽 **Borracha** | apaga o que estiver por baixo |
| 🔤 **Texto** | toque, digite e pronto |
| 🖼️ **Imagens** | da galeria ou da câmera do celular |
| ✋ **Mover e redimensionar** | imagens e textos, arrastando o canto azul |
| 🔍 **Quadro infinito** | zoom com pinça (celular) ou roda do mouse (PC) |
| 🔗 **Visão sincronizada** | o PC acompanha o zoom e a posição do celular |
| 📄 **Várias páginas** | criar, navegar e apagar |
| 💾 **Exportar PNG** | salva a página inteira, recortada no conteúdo |
| ↩️ **Desfazer** | desfaz o seu último traço |
| 💽 **Salvamento automático** | o quadro sobrevive a reiniciar o servidor |

No celular, as ferramentas ficam escondidas num botão flutuante para sobrar espaço para desenhar.

---

## 🚀 Como usar

### 1. Pré-requisito

Ter o [Node.js](https://nodejs.org/) instalado no PC (qualquer versão recente). Nenhuma dependência extra.

### 2. Iniciar

**Windows:** clique duas vezes em **`Iniciar Quadro.bat`**.

**Qualquer sistema:**

```bash
node server.js
```

A janela do servidor mostra o endereço para o celular, algo como:

```
  Quadro rodando! Deixe esta janela aberta.

  No CELULAR (mesmo Wi-Fi), abra:
  http://192.168.0.10:3000
```

### 3. Conectar

- **PC:** abra `http://localhost:3000` (o `.bat` já abre sozinho) e aperte ⛶ para tela cheia.
- **Celular:** conectado no **mesmo Wi-Fi**, abra o endereço que apareceu na janela.

> 💡 Dica: no navegador do celular, use **"Adicionar à tela inicial"** para ter um ícone de app.

---

## 🎮 Controles

| Ação | Celular | PC |
|---|---|---|
| Zoom | pinça com dois dedos | roda do mouse |
| Arrastar o quadro | dois dedos, ou 🖐️ + um dedo | botão direito/meio segurando, ou 🖐️ |
| Voltar ao início | ⌂ | ⌂ |
| Nova linha no texto | — | Shift + Enter |
| Cancelar texto | toque fora com a caixa vazia | Esc |

---

## 🛠️ Como funciona

São só dois arquivos, sem frameworks nem dependências:

- **`server.js`** — servidor HTTP em Node puro. Recebe as ações por `POST /op` e repassa para todos os aparelhos conectados via **Server-Sent Events** (`/stream`). Guarda o histórico em `quadro.json`.
- **`index.html`** — a lousa inteira: canvas, ferramentas, zoom, páginas e sincronização.

Cada traço, texto ou imagem vira uma operação pequena em JSON. Quem entra depois recebe o histórico completo e vê o quadro como ele está.

### Opções

- **Porta:** padrão `3000`; para mudar, use a variável `PORT` (ex.: `PORT=8080 node server.js`).
- **Apagar tudo:** feche o servidor e exclua o arquivo `quadro.json`.

---

## ❓ Problemas comuns

**O celular não abre a página**
- Confira se celular e PC estão no **mesmo Wi-Fi**.
- Na primeira execução, o Windows pergunta sobre o firewall do Node: libere em **Redes privadas**. Se negou sem querer, procure "Permitir um aplicativo pelo Firewall do Windows" e marque o Node.js.

**O endereço mudou**
- O roteador pode dar outro IP ao PC. Veja o endereço novo na janela do servidor ou fixe o IP do PC no roteador.

**"EADDRINUSE" ao iniciar**
- Já tem um servidor rodando na porta 3000. Feche a outra janela ou use outra porta.

---

## ⚠️ Aviso

A lousa não tem senha: qualquer pessoa na mesma rede que souber o endereço pode ver e desenhar. Use em redes de confiança (casa, escritório).
