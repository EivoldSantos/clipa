<p align="center">
  <img src="assets/icon.png" width="96" height="96" alt="Clipa">
</p>

<h1 align="center">Clipa</h1>

<p align="center">
  <strong>App para salvar vídeos de redes sociais direto na galeria do celular.</strong><br>
  Expo · React Native · TypeScript · Android
</p>

---

O Clipa baixa vídeos a partir de um link e salva o arquivo na galeria. A primeira rede suportada é o **TikTok** (vídeo sem marca d'água); o suporte a outras redes sociais está nos planos.

O objetivo é baixar sem atrito: em vez de abrir o app e colar o link, você pode usar o menu **Compartilhar** da rede social, uma **bolha flutuante** sobre os outros apps ou simplesmente abrir o Clipa com o link já copiado.

> 🇺🇸 **English:** Clipa is an Expo / React Native app that saves social media videos to the phone's gallery. It currently supports TikTok (no watermark), with downloads started from the share menu, a floating bubble or the clipboard.

## Funcionalidades

- **Download pelo link**: aceita links completos ou curtos (`vm.tiktok.com`) e até o texto inteiro que o app de origem cola junto com o link.
- **Sem marca d'água**: lê os dados do vídeo da própria página e prefere o stream H.264 (toca em qualquer aparelho), com H.265 como alternativa. Se a página não trouxer o vídeo, usa o SSSTik como plano B.
- **Menu Compartilhar** (Android): o Clipa aparece como destino de compartilhamento e começa o download sozinho.
- **Bolha flutuante** (Android): fica sobre os outros apps; copie um link e toque na bolha para baixar.
- **Download automático ao abrir**: se houver um link copiado que ainda não foi baixado, o download começa ao abrir o app (pode ser desligado nas configurações).
- **Histórico local em SQLite**: evita baixar o mesmo link duas vezes; os registros expiram em 7 dias.
- **Tema claro e escuro** seguindo o sistema.

## Stack

| Camada | Tecnologias |
|---|---|
| App | Expo SDK 58, React Native, Expo Router, TypeScript |
| Armazenamento | expo-sqlite (histórico e configurações), expo-file-system, expo-media-library |
| Nativo (Android) | Módulo Expo próprio em Kotlin (`modules/share-bubble`): receptor do Compartilhar e serviço da bolha flutuante |

## Estrutura

```
src/
  app/              telas (Expo Router): início e configurações
  tiktok.ts         leitura e validação de links e extração dos dados do vídeo
  download.ts       resolução do vídeo, download e gravação na galeria
  useDownloader.ts  fontes automáticas: Compartilhar, bolha e área de transferência
  store.ts          histórico e configurações sobre SQLite
modules/share-bubble/  módulo nativo Android (Kotlin)
```

## Como rodar

Pré-requisitos: Node.js e o ambiente Android configurado (Android Studio / SDK).

```bash
npm install
npx expo run:android   # build de desenvolvimento com o módulo nativo
```

O menu Compartilhar e a bolha flutuante dependem do módulo nativo, então só funcionam no app Android instalado (não no Expo Go nem na web). Para testar só a interface: `npm start`.

### Testes

As funções de leitura de links e o histórico têm testes em Node puro (Node 24, que executa TypeScript nativamente):

```bash
node src/tiktok.test.ts
node src/store.test.ts
```

## Aviso

Use o Clipa apenas para baixar vídeos que você tem direito de salvar e respeite os termos de uso de cada rede social.
