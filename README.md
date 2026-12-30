# Landing page — Grupo Nossa Farmácia

Página estática (HTML, CSS e JS embutidos, sem backend). Domínio de produção: **<https://grupo.nossafarmacia.pt/>**.

O código-fonte está em `site/`. Um build curto (`npm run build`) gera em `dist/` a versão a publicar: a página PT tal como está, as páginas EN e ES já traduzidas, o `sitemap.xml` e o `robots.txt`.

## Publicação

O site corre nos clusters Kubernetes do Grupo: uma imagem com `nginx` que serve o `dist/` (`Dockerfile` e `deploy/nginx.conf`). Os manifestos estão em `IT-NOSSA-FARMACIA/platform-gitops` (`apps/site-institucional/`) e o Argo CD aplica-os.

| Branch | Ambiente | Endereço |
|---|---|---|
| `develop` | dev | <https://site-grupodev.nossafarmacia.pt/> |
| `main` | prod | <https://site-grupo.nossafarmacia.pt/> (provisório; `grupo.nossafarmacia.pt` ainda serve o site antigo) |

- **Fluxo:** os PRs vão para a `develop`. Cada push na `develop` publica em dev e abre ou atualiza o PR `develop → main` (`.github/workflows/release-pr.yml`) com a lista do que entrou. O merge desse PR publica em prod. Tudo corre no `.github/workflows/ci.yml`: build da imagem (GHCR `it-nossa-farmacia/site-institucional`) e atualização da tag no platform-gitops.
- **Uma imagem por ambiente:** o endereço entra no build (`DEPLOY_URL`), por isso dev usa a tag `dev-<sha>` e prod `<sha>`. O Google Analytics (`GA_MEASUREMENT_ID`) só entra no build de prod.
- **Fora do domínio de produção** (hoje, os dois endereços acima), o build marca todas as páginas como `noindex` e o `robots.txt` bloqueia tudo, para o Google não indexar as cópias. O `og:url` e o `og:image` passam a apontar para o endereço publicado, para a pré-visualização dos links funcionar.
- **Testar localmente:** `DEPLOY_URL=http://localhost:8765/ npm run build` e `python3 -m http.server 8765 -d dist`. Para testar a imagem tal como no cluster: `docker build --build-arg DEPLOY_URL=http://localhost:8080/ -t site-institucional .` e `docker run --rm -p 8080:8080 site-institucional`.
- **Para mudar o domínio:** troquem `https://grupo.nossafarmacia.pt/` no `<head>` do `site/index.html` (canonical, hreflang, Open Graph e dados estruturados) e na constante `SITE_URL` de `scripts/build.mjs`.

### Passar a `grupo.nossafarmacia.pt`

1. No `ci.yml`, o endereço de prod passa a `https://grupo.nossafarmacia.pt/`. O build reconhece o domínio de produção e retira o `noindex`.
2. No platform-gitops, o host do Ingress de prod passa a `grupo.nossafarmacia.pt`.
3. DNS interno e público e a ACL do HAProxy para o novo host.

## SEO

- **Por página:** título e descrição próprios por língua, `canonical`, `hreflang` (pt-PT, en, es e x-default), Open Graph e Twitter com imagem 1200×630 (`media/og-1200x630.jpg`), e `robots` com `max-image-preview:large`.
- **Dados estruturados (JSON-LD no `<head>`):** `Organization` (nome legal Addo Pharm, S.A., contactos, redes sociais e prémios IAPMEI), `WebSite`, `WebPage` e `VideoObject` do vídeo institucional. Ao mudar contactos, redes sociais ou prémios no rodapé, atualizem também este bloco.
- **Idiomas:** `/`, `/en/` e `/es/` são páginas estáticas, cada uma no seu URL, e entram no `sitemap.xml`; o mesmo para cada página de tema dos serviços (`/servicos/<tema>/`, `/en/servicos/<tema>/`, `/es/servicos/<tema>/`), de emprego (`/emprego/`, `/emprego/<vaga>/`), da Completus (`/completus/`, `/completus/<produto>/`), das farmácias (`/farmacias/`) e das parcerias (`/parcerias/`). As páginas com `noindex` (agradecimento e rascunhos legais) não entram no sitemap. Os links antigos com `?lang=en` ou `?lang=es` redirecionam para `/en/` e `/es/`.
- **404 e URLs antigos:** em `grupo.nossafarmacia.pt`, os caminhos do site antigo (começam por maiúscula: `/Portal`, `/Emprego/`, …) seguem para o mesmo caminho em `portal.nossafarmacia.pt`, exceto a antiga Completus (`/MarcasProprias/` vai para `/completus/` e `/MarcasProprias/<CNP>` para a página do produto) e as Nossas Farmácias (`/NossasFarmacias/` vai para o mapa em `/farmacias/`). Os outros mostram a página 404 (ver Comportamento).
- **Portal antigo (nginx):** `/Portal` e `/Autenticar`, com qualquer subcaminho e sem distinguir maiúsculas, redirecionam (302) para `https://portal.nossafarmacia.pt/`. Está no `deploy/nginx.conf`, antes do reencaminhamento do `404.html`.
- **Fichas das farmácias (provisório):** `/Upload/FICHAFARMACIA/<ficheiro>` é encaminhado pelo nginx para o servidor antigo (`192.168.22.3`), porque as automações do IA Engine descarregam de lá os PDF. O resto de `/Upload/` não é encaminhado. Retirar quando as fichas saírem do servidor antigo.
- **Páginas de serviço antigas:** `/servicos/analytics/`, `/servicos/marketing/`, `/servicos/academia/` e `/servicos/nutricao/` passaram a secções das páginas de tema. O build deixa nesses endereços (e nos `/en/` e `/es/`) uma página `noindex` com `canonical` e `meta refresh` para a secção nova (ex.: `/servicos/consultoria/#analytics`), porque o site é só ficheiros estáticos. A lista está em `REDIRECTS`, no `scripts/build.mjs`. Podem passar a redirecionamentos 301 no `deploy/nginx.conf`.
- **Ícones:** `favicon.ico` (48 px), `favicon.svg`, `apple-touch-icon.png` (180 px) e `site.webmanifest` com ícones 192/512 em `img/icons/`.
- **Depois de o domínio estar no ar (Google Search Console):**
  1. Adicionar a propriedade do domínio `nossafarmacia.pt` (verificação por registo TXT no DNS) ou o prefixo `https://grupo.nossafarmacia.pt/`.
  2. Em Sitemaps, submeter `https://grupo.nossafarmacia.pt/sitemap.xml`.
  3. Em Inspeção de URL, pedir a indexação de `/`, `/en/` e `/es/`.
  4. Validar os dados estruturados em <https://search.google.com/test/rich-results>.
  5. Se o site antigo estava indexado com outras páginas em `grupo.nossafarmacia.pt`, acompanhar em Páginas → "Não encontradas (404)" e "Página com redirecionamento".

## Estrutura

```text
site/             código-fonte do site (o que é publicado, mais as páginas EN/ES geradas)
scripts/build.mjs gera dist/: páginas EN/ES traduzidas a partir do i18n.js, sitemap.xml, robots.txt e noindex fora de produção
scripts/completus/ dados dos produtos Completus (produtos.json), gerador das páginas (gerar.mjs) e das imagens (imagens.py)
scripts/farmacias/ gerador dos dados de exemplo do mapa das farmácias (gerar-exemplo.mjs)
dist/             resultado do build (não vai para o git)
higgsfield/       originais e scripts de produção dos vídeos e imagens (só local, não vai para o git)
assets/           renders originais das embalagens Completus, uma pasta 3D_<produto>/ por produto (só local, não vai para o git)
```

Dentro de `site/`:

```text
index.html        página principal (CSS e JS inline), com o texto em português
servicos/         cinco páginas de tema (consultoria, compras-e-vendas, pessoas-e-saude, canais-digitais, nossa-ai), em
                  <tema>/index.html, com servico.css e servico.js partilhados (menu, rodapé e base de todas as páginas)
parcerias/        formulário de proposta de parceria para a indústria (index.html) e o agradecimento (obrigado/)
obrigado/         agradecimento do pedido de reunião (noindex): é a página de conversão no Google Analytics
privacidade/, cookies/  política de privacidade e de cookies (RASCUNHOS, noindex, para validação do DPO)
acessibilidade/   declaração de acessibilidade (RASCUNHO, noindex, para validação; ver Acessibilidade)
paginas.css       estilos das páginas parcerias/, obrigado/, privacidade/, cookies/ e acessibilidade/ (formulário e texto legal)
formulario.js     envio dos formulários de pedido de reunião e de parceria (ver Comportamento)
medicao.js        Google Analytics 4 com banner de cookies (ver Comportamento)
movimento.js      botão para pausar o carrossel dos parceiros e os vídeos em loop (ver Acessibilidade)
emprego/          lista de vagas (index.html) e uma pasta por vaga (candidatura-espontanea/, …), com emprego.css e
                  emprego.js; usa também o servico.css e o servico.js
completus/        a gama Completus® (index.html) e uma página por produto (<produto>/index.html), geradas por
                  scripts/completus/gerar.mjs, com completus.css e completus.js; usa também o servico.css e o servico.js
farmacias/        mapa das farmácias do Grupo (index.html), com farmacias.css, farmacias.js e os dados de exemplo
                  (farmacias-exemplo.json); usa também o servico.css e o servico.js
vendor/markerclusterer/ @googlemaps/markerclusterer 2.5.3 (licença Apache 2.0, ao lado): agrupa os marcadores do mapa
i18n.js           traduções EN e ES: o build gera as páginas com elas, e a página EN/ES carrega-o para os textos criados em JS
404.html          página de erro animada (PT/EN/ES pelo caminho), com o redirecionamento dos URLs antigos para portal.nossafarmacia.pt
favicon.svg, favicon.ico, apple-touch-icon.png, site.webmanifest
fonts/            Hanken Grotesk (variável) e Instrument Serif itálico, woff2, alojadas localmente
img/              logótipos GNF (SVG), foto de O Grupo (AVIF/WebP), serviços (WebP 760/1200), eDeliveries e parceiros (WebP)
                  premios/: selos PME Líder 2020, 2022-2025 e PME Excelência 2023 e 2025 (WebP transparente)
                  icons/: ícones 192/512 (e versão maskable) do site.webmanifest
media/            vídeo da hero (MP4 H.264 + WebM VP9, desktop 16:9 e mobile 4:5) e posters (AVIF/WebP)
                  og-1200x630.jpg: imagem de partilha (Open Graph): poster da hero com o logótipo, a assinatura da campanha («Estar com o Grupo. É ter com quem contar.») e «Mais de 400 farmácias». O modelo está em `higgsfield/og/og-imagem.html` (abrir no Chrome a 1200×630 e capturar); se a imagem mudar, troquem também o `og:image:alt` no `index.html` e no `i18n.js`
                  404.mp4/.webm/.webp: prateleira em loop da página 404 (1280×720, 12 s) e poster
                  proposta/: 9 clips em loop (MP4 H.264, 960×720, ~4 s) e posters (WebP), usados nas secções das páginas de tema
                  emprego.mp4/.webp: fundo em loop do cartão Emprego (1280×720) e poster
                  adesao.mp4/.webp: vídeo dos 4 passos de adesão (720×960, ~12 s, keyframe a cada 6 frames) e poster
                  servicos/: imagem animada do topo de cada página de serviço (MP4 H.264, 1200×800, 5 s em loop, sem som); o poster é a imagem em `img/servicos/`
```

## Requisitos do servidor

- **HTTPS.**
- **Tipos MIME:** `.avif` → `image/avif`, `.webm` → `video/webm`, `.mp4` → `video/mp4`, `.woff2` → `font/woff2`, `.svg` → `image/svg+xml`. Sem estes tipos, os browsers podem ignorar as imagens ou o vídeo.
- **Range requests** (`Accept-Ranges: bytes`) para os vídeos. Os servidores habituais (Nginx, Apache, IIS e CDNs) já o fazem por defeito.
- **Compressão gzip/brotli** para `index.html` e `.svg`.
- **Cache:**
  - `fonts/`, `img/` e `media/`: `Cache-Control: public, max-age=31536000, immutable`. Se substituírem um ficheiro, mudem-lhe o nome.
  - `index.html`, `en/`, `es/`, `sitemap.xml` e `robots.txt`: `no-cache` ou um `max-age` curto.
  - Tudo isto está no `deploy/nginx.conf` (o 404 também: `error_page 404 /404.html`).

## Comportamento

- **Vídeo da hero:** toca uma vez, a 2x (cerca de 4 s), depois do evento `load`. Ao centro, o símbolo da Nossa Farmácia enche-se de baixo para cima e a percentagem conta de 0 a 100% pelo tempo do próprio vídeo. No fim, o símbolo sai e entra o texto da hero.
  - Só começa quando o vídeo está todo carregado (`canplaythrough`), para a contagem não parar a meio. Se ao fim de 8 s ainda não estiver, toca o que já chegou; se não chegou nada, mostra o poster final com o texto.
  - A velocidade é a constante `SPEED` no script do `index.html`.
  - Em mobile (≤ 767 px) usa a versão 4:5, com o MP4 em primeiro lugar. O símbolo fica no centro do vídeo e o texto entra por baixo.
  - Quem chega aos botões da hero com o teclado vê logo o texto. Com `prefers-reduced-motion`, se o vídeo falhar ou se o browser recusar o autoplay, mostra apenas o poster final com o texto.
  - O letreiro "FARMÁCIA" (fonte Hanken Grotesk) e a cruz branca do logótipo na parede verde foram aplicados por composição, seguindo o movimento da câmara frame a frame; o resto do vídeo não foi alterado. Scripts e elementos em `higgsfield/hero-letreiro/`; o master editado é `higgsfield/video/final_1080p_master-letreiro.mp4` e a versão anterior está em `higgsfield/deliverables/sem-letreiro/`.
- **Clips das páginas de tema** (antes, da Proposta de valor): o poster e o clip de cada secção só carregam perto do ecrã, e o clip só toca enquanto se vê. Com `prefers-reduced-motion` mostra só o poster.
  - **Nossa AI:** o ecrã do tablet no clip é abstrato, sem texto, e as duas ilustrações da página (ficha de produto e gráfico) são SVG também sem texto nem números, para não mostrar dados inventados. O número «Testada em mais de 100 farmácias do Grupo» (em `servicos/nossa-ai/`, secção «Como aderir») deve ser atualizado, com o `i18n.js`, no dia da publicação e sempre que mudar.
  - Foram gerados no Higgsfield. Os originais e os prompts estão em `higgsfield/proposta/`.
  - Para o loop não ter salto, os últimos 0,75 s de cada clip fazem um crossfade para o início.
  - **COMPLETUS:** rotação 3D da caixa Completus Imunidade (12 s em loop, abranda na frente). Não é IA: as faces foram recortadas das 5 fotos da caixa (em `higgsfield/completus-3d/fotos/`) e a caixa é renderizada em 3D, por isso o texto da embalagem fica fiel. Texturas e script em `higgsfield/completus-3d/`; para gerar de novo: `python render.py <pasta das texturas> video completus.mp4` (precisa de numpy e opencv).
- **Vídeo dos passos de adesão:** avança e recua com o scroll pela timeline, com uma cena por passo. Fica fixo ao lado dos passos em desktop e, em mobile, numa faixa baixa no topo. Cada cena coincide com o passo destacado. Só carrega quando a secção se aproxima. Com `prefers-reduced-motion` mostra só o poster.
  - Os originais (4 imagens e 4 clips) estão em `higgsfield/adesao/`. Se o vídeo for substituído, deve manter um keyframe a cada 6 frames (`-g 6`) para recuar sem solavancos.
- **Fundo do cartão Emprego:** só é carregado e reproduzido quando o cartão está no ecrã. Com `prefers-reduced-motion` mostra só o poster.
- **Serviços em quatro temas e a Nossa AI:** o bloco Serviços da página principal tem quatro cartões (Consultoria e Apoio à Gestão, Compras e vendas, Pessoas e saúde, Canais digitais) e um quinto, a toda a largura, para a Nossa AI, cada um com o que inclui e «Saber mais», e acaba no convite «Quer saber por onde começar?». O antigo bloco Proposta de valor (separadores) saiu: as vantagens passaram para as páginas de tema.
- **Páginas de tema:** `servicos/<tema>/` tem o topo (com o índice da página), uma secção por serviço (texto, o que inclui, um botão e um clip), uma barra final com «Pedir reunião de diagnóstico» e «Ligar», e os outros temas. Os textos são os do Marketing (campanha «Estar com a Nossa», dezembro de 2026).
  - Os botões de pedido levam ao formulário da página principal com `?interesse=<chave>` (ex.: `../../?interesse=gestao#pedido`), que deixa já escolhida a resposta a «O que quer melhorar primeiro?» (chaves: `compras`, `gestao`, `formacao`, `digital`, `servicos`, `outro`).
  - **Farmácia Online (`servicos/canais-digitais/#farmacia-online`)** fala para o dono da farmácia, não para quem compra: apresenta os dois canais lado a lado (`.ch-list`), com o nossafarmacia.pt em destaque (cartão maior, de fundo escuro) e o canal de receitas médicas (rmf.nossafarmacia.pt) ao lado. Cada cartão diz o que a farmácia ganha, o que se vende e como se fecha a venda. Os números «Mais de 20.000 produtos» e «Mais de 100 farmácias aderentes» são os da página inicial da loja e devem acompanhá-la (com o `i18n.js`).
  - **Nossa AI (`servicos/nossa-ai/`)** tem página própria, por ser um serviço diferenciador do Grupo: saiu de `canais-digitais/`, que ficou com a Farmácia Online e as entregas. Segue a estrutura das páginas de tema, com uma secção por pilar (informação de referência, stock da farmácia, números da gestão), o dia a dia da equipa, «A decisão continua sempre com o farmacêutico» e «Como aderir» (associados: gestor comercial; os outros: reunião de diagnóstico). O pedido usa `?interesse=digital`, porque o formulário ainda não tem uma opção para a Nossa AI.
  - O texto PT edita-se em `site/servicos/<nome>/index.html` e a tradução no `i18n.js`, como na página principal. O build encontra sozinho as pastas novas dentro de `servicos/`.
  - **Menu e rodapé** são iguais em todas as páginas: menu O Grupo · Serviços (submenu com os quatro temas e a Nossa AI) · Completus® · Farmácias da rede · Emprego · Contactos, com «Aderir» como único botão cheio (cor de destaque). Com 1320 px ou menos, o menu passa ao botão ☰. O rodapé tem a barra «Mais de 400 farmácias já estão connosco. E a sua?» (exceto nas páginas de tema, nas farmácias, nas parcerias e nos agradecimentos, que têm o seu próprio fecho), a assinatura da campanha, os selos e a linha legal. Na página principal os links são âncoras (`#grupo`); nas outras, `../#grupo`. Se mudarem um, mudem todos (e corram `npm run completus`, que copia o menu e o rodapé de `emprego/index.html`). O CSS base está no `index.html` e no `servicos/servico.css`.
  - Os links entre páginas do site levam `data-local`: o build não os altera, e assim ficam na mesma língua. Os caminhos de imagens, CSS e JS partem sempre da raiz do site (`../../img/…`, `../../servicos/servico.css`).
  - **Imagem animada do topo:** a imagem do serviço aparece logo e o vídeo de `media/servicos/` entra por cima com um fade, depois do `load`. Pausa fora do ecrã e, com `prefers-reduced-motion`, fica só a imagem. O código está no `servico.js`/`servico.css` e serve também a página Emprego.
    - Foram gerados no Higgsfield com o Kling 3.0 (Pro), com a imagem original como primeiro e último frame, para o loop não ter salto. O Kling mantém o enquadramento 3:2 da imagem; o Seedance corta para 16:9 e o vídeo deixava de coincidir com a imagem. Os originais estão em `higgsfield/servicos/video/`.
    - Para trocar um vídeo: 1200×800, sem som, sem o último frame (é igual ao primeiro) e com `-movflags +faststart`, por exemplo `ffmpeg -i original.mp4 -vf "trim=end_frame=120,scale=1200:800:flags=lanczos,format=yuv420p" -an -c:v libx264 -preset slow -crf 27 -movflags +faststart site/media/servicos/<nome>.mp4`.
  - O antigo vídeo da Academia (youtu.be/FTXSur6-Tx8) não foi incluído porque tem a marca JUMP.
- **Páginas de emprego:** o botão "Ver ofertas de emprego" e o link Emprego do rodapé abrem `emprego/`, a lista de vagas. Enquanto não houver vagas, a lista tem só a candidatura espontânea e uma nota a dizer que não há vagas abertas.
  - `emprego/candidatura-espontanea/` tem informação sobre o Grupo e o formulário: nome, email, telemóvel, distrito, área de interesse, LinkedIn e apresentação (opcionais), CV (PDF, DOC ou DOCX, até 5 MB) e consentimento para o tratamento de dados. A validação é feita no browser, com as mensagens na língua da página.
  - **Envio: para o CRM do Portal, no espaço do RH** (`data-crm="careers"`), com o CV, que fica nos anexos da lead. Funciona como os outros formulários (ver «Formulários»), mas pela entrada com ficheiros: o `emprego.js` envia `multipart/form-data` para `/api/formularios/ficheiros`, com o JSON da lead no campo `payload` e o CV em `files`, e o servidor do site passa-o a `POST /internal/api/v1/crm/intake/forms/with-files`. Os outros dados vão como nos outros formulários: o nome, o email, o telemóvel, o distrito e a apresentação com `data-lead`; a área, o LinkedIn, a vaga e o consentimento com `data-campo`. No Portal, a regra do formulário `careers` deve levar as candidaturas ao espaço do RH (é privado: só os membros veem as candidaturas e os CV). Sem servidor (GitHub Pages, `data-endpoint` vazio), o botão abre o email do candidato com os dados preenchidos para o endereço em `data-email` (`geral@nossafarmacia.pt`), e o candidato anexa o CV à mão: os browsers não deixam anexar ficheiros a um `mailto`.
  - O texto do consentimento e da nota sobre os dados deve ser validado por quem trata da proteção de dados do Grupo.
  - **Publicar uma vaga:** copiar `emprego/candidatura-espontanea/` para `emprego/<nome-da-vaga>/`, mudar o texto, o `value` do campo escondido `vaga` (é o que aparece em «Vaga» na lead do CRM), o `<title>`, a descrição, o canonical, o hreflang e os dados estruturados (para o Google Jobs, acrescentar um `JobPosting`, que não se usa na candidatura espontânea), e acrescentar um cartão `<li class="vaga">` em `emprego/index.html`, antes da candidatura espontânea. A nota "não temos vagas" desaparece sozinha, o build encontra a pasta nova, e os textos novos vão para o `i18n.js`.
- **Completus®:** a página `completus/` mostra a gama (14 produtos) e cada produto tem a sua página, com a descrição, o modo de utilização, a composição, as precauções, o CNP e o link para comprar na Farmácia Online.
  - **Dados:** em `scripts/completus/produtos.json`, em PT, EN e ES. Vêm da folha «Descrição de produtos_2026» do Marketing (dezembro de 2026), com as gralhas evidentes corrigidas: descrição, modo de utilização, composição, precauções, CNP e tamanho da embalagem. Os resumos dos cartões são do site e o PVP da folha não é mostrado. O aviso geral dos suplementos aparece uma vez em cada página, por isso não se repete nas precauções. O Microbiota e a Vitamina D têm CNP novo (7609354 e 7609362); os antigos continuam a encaminhar para a página do produto (ver `404.html`). Um produto sem `comprar` no `produtos.json` não está à venda na Farmácia Online (hoje: Microbiota, Própolis e Vitamina D) e o botão leva à gama Completus da loja.
  - **Nomes em latim:** as espécies e as famílias de plantas e de bactérias (*Ginkgo biloba*, *Asteraceae*, …) aparecem em itálico em todos os textos dos produtos, como na folha do Marketing. A lista está em `latim`, no `produtos.json`: um nome novo em latim tem de entrar lá e vir na mesma ordem da frase em PT, EN e ES (senão o `npm run completus` para com erro), porque o build traduz à parte cada trecho entre os nomes.
  - **Para mudar um produto:** editar `produtos.json` e correr `npm run completus`, que reescreve as páginas em `site/completus/` e as traduções no bloco "Completus" do `i18n.js`. As páginas geradas não se editam à mão. O menu e o rodapé vêm de `site/emprego/index.html`.
  - **Imagens:** `python3 scripts/completus/imagens.py` (precisa do Pillow) lê os renders de `assets/3D_<produto>/` e escreve em `site/img/completus/<produto>/` a capa (quadrada, 640 e 1200 px) e as vistas para rodar (1200 px), todas com a embalagem à mesma altura. Em `scripts/completus/angulos.json` escolhe-se a imagem da capa (a frente da embalagem: `Frente_Pack*` quando existe) e as vistas, pela ordem em que a embalagem roda. Detox Burn e Detox Depur não têm render 3D: usam a fotografia da Farmácia Online (frasco antigo, 900 px, fundo branco), que o `python3 scripts/completus/foto_loja.py <fotografia> <pasta em assets>` recorta e põe sobre um fundo de estúdio em `assets/Loja_<produto>/`, para o `imagens.py` a tratar como as outras. Quando houver renders novos, basta trocar a pasta no `angulos.json`.
  - **Topo da gama:** a fotografia de família das 12 embalagens sem fundo (`assets/familia.png`, só local; ainda não inclui os dois Detox), cortada à volta das embalagens e convertida em `img/completus/gama-1000.webp` e `gama-2000.webp` pelo `imagens.py`. Para mudar a imagem, substitui `assets/familia.png` e corre o script (se a proporção mudar, acerta o `height` da imagem em `gerar.mjs`). Na página de cada produto, ao lado da ficha "Sobre o produto", aparece a embalagem sem fundo (`recorte.webp`). Os recortes do Magnésio, do Sono e da Vitamina C são os PNG transparentes dos assets; os dos dois Detox são feitos pelo `foto_loja.py`; os outros 9 foram recortados no Higgsfield (Image Background Remover, 1 crédito cada) e estão em `higgsfield/completus/recortes/` (só local).
  - **Rodar a embalagem:** nos produtos com várias vistas, arrasta-se a imagem com o rato ou com o dedo (ou usam-se as setas do teclado e os botões) para ver a embalagem de outros ângulos. Não roda sozinha. As outras vistas só descarregam quando a pessoa chega à imagem. O Própolis e o Colesterol não têm vista do verso e rodam só entre os lados; Detox Burn, Detox Depur, Magnésio, Sono, Trânsito Intestinal e Vitamina C têm uma só vista. As imagens da Vitamina D ainda são as da embalagem antiga (dizem "60 comprimidos"; o produto passou a 60 cápsulas). Todas as imagens se podem ampliar.
  - Não é um modelo 3D: são os renders reais da embalagem, para o texto se ler sempre bem. Um modelo 3D gerado no Higgsfield foi testado e posto de parte porque inventava o texto da embalagem. Uma caixa 3D verdadeira precisa da arte plana das faces de cada embalagem.
- **Farmácias (mapa):** a página `farmacias/` (link "Farmácias da rede" no menu e no rodapé, e "Encontrar uma farmácia" na Completus) mostra todas as farmácias do Grupo num mapa. Pesquisa-se pela localidade, código postal, nome, morada ou distrito (sem ligar a acentos); "Perto de mim" usa a localização do browser (só em HTTPS); Continente, Madeira e Açores levam o mapa a cada região. As farmácias próximas umas das outras juntam-se num círculo com o número, que se abre ao aproximar.
  - **Ao escolher uma farmácia** (no mapa ou na lista ao lado, que mostra as farmácias da zona visível do mapa), abrem-se por baixo do mapa o nome, a morada, o telefone, o email, a distância (com "Perto de mim"), o horário e os botões "Como chegar" (Google Maps) e "Ligar". O URL fica com `?farmacia=<id>`, para se partilhar o link de uma farmácia. Tudo funciona com o teclado: Tab chega aos marcadores e à lista, Enter ou Espaço abre.
  - **De onde vêm as farmácias: do Portal.** A rota é `GET /internal/api/v1/entities/pharmacy-directory/`, com a chave de API (header `X-Api-Key`) de um utilizador técnico do site que só tem a permissão `entities.view_pharmacy_directory`. Como se cria esse utilizador e a chave está em `docs/docs/integracoes/site-do-grupo.md`, no repositório do portal. O browser **nunca** fala com o Portal nem vê a chave: a página lê sempre `farmacias/farmacias.json` do próprio site, e o build põe esse caminho no `data-api` do `#f-map`, que no código fica vazio. Quem preenche esse ficheiro depende de como o site é construído. **Hoje, no cluster, ainda não está ligado** (nem `PORTAL_PROXY` nem `PORTAL_API_URL` no build): a página mostra os dados de exemplo (`farmacias-exemplo.json`) com o aviso.
    - **Build com a chave (sem servidor, como no GitHub Pages do repositório `nossafarmaciait/nossa-farmacia`):** o build pede as farmácias ao Portal e grava `dist/farmacias/farmacias.json`. Precisa da variável `PORTAL_API_URL` (ex. `https://portal.nossafarmacia.pt`, ou `https://portaldev.nossafarmacia.pt` para testes) e do secret `PORTAL_API_KEY`, em Settings → Secrets and variables → Actions (`gh variable set PORTAL_API_URL` e `gh secret set PORTAL_API_KEY`). Em local, põem-se no `.env`. No GitHub Pages, o workflow `pages.yml` corre também todos os dias, para que o que muda no Portal chegue ao mapa sem push; este repositório não tem esse workflow. Se o Portal falhar, o build falha e o site publicado fica como estava, sem passar a mostrar dados de exemplo.
    - **Servidor do site (o caminho previsto para o cluster):** o build corre com `PORTAL_PROXY=1` (o mesmo interruptor liga os formulários ao CRM, ver «Formulários»), que só aponta a página para `farmacias/farmacias.json`, e o nginx do site serve esse endereço em proxy para a API do Portal. A chave vem de um secret e a cache dura 10 minutos; se o Portal estiver em baixo, continua a servir a última resposta. Exemplo (confirmar o nome do serviço da api no `platform-gitops`; a chave entra pelos templates do nginx, com `envsubst`):

      ```nginx
      # no bloco http: proxy_cache_path /var/cache/nginx/farmacias keys_zone=farmacias:1m max_size=10m inactive=7d;
      location = /farmacias/farmacias.json {
          proxy_pass http://<api-do-portal>.portal-pt.svc.cluster.local:8000/internal/api/v1/entities/pharmacy-directory/;
          proxy_set_header Host portal.nossafarmacia.pt;   # um nome que o Portal aceita (ALLOWED_HOSTS)
          proxy_set_header X-Api-Key "${PORTAL_API_KEY}";
          proxy_set_header Cookie "";
          proxy_set_header Authorization "";
          proxy_ignore_headers Set-Cookie Cache-Control Expires Vary;
          proxy_hide_header Set-Cookie;
          proxy_cache farmacias;
          proxy_cache_valid 200 10m;
          proxy_cache_use_stale error timeout updating http_500 http_502 http_503 http_504;
          proxy_cache_background_update on;
          add_header Cache-Control "public, max-age=300";
      }
      ```

    - **Sem nada disto** (em local, sem `.env`): a página lê `farmacias/farmacias-exemplo.json`, com 412 farmácias fictícias em 89 localidades reais (telefones `+351 200 …`, emails em `@exemplo.nossafarmacia.pt`), geradas por `npm run farmacias:exemplo`, e mostra um aviso amarelo a dizer que os dados são de exemplo. Quando há dados do Portal, o aviso não aparece e o build não publica o ficheiro de exemplo.
  - **Que farmácias e que dados:** decide-o o Portal. Entram as ativas, que não são demo e que têm coordenadas GPS, de todos os tipos: farmácias, parafarmácias e postos farmacêuticos. O telefone é o «Contacto do site» da ficha (senão, o telefone), o email é o contacto com o cargo «Site» (senão, o email principal) e o horário é o da ficha. A resposta é `{ "pharmacies": [...] }`, cada farmácia com `id`, `name`, `latitude`, `longitude`, `address`, `postal_code`, `city`, `district`, `phone`, `email` e `opening_hours`. Só as coordenadas são obrigatórias; o que faltar não aparece. O `normaliza()` do `farmacias.js` aceita estes nomes e os do ficheiro de exemplo (`nome`, `morada`, `codigoPostal`, `localidade`, `distrito`, `telefone`, `horario`).
  - **Horário:** o campo `opening_hours` (Portal) ou `horario` (exemplo) tem um campo por dia (`mon`…`sun`, ou `seg`, `ter`, `qua`, `qui`, `sex`, `sab`, `dom`) com os períodos em que a farmácia está aberta, ex. `"mon": ["09:00-13:00", "14:30-19:30"]`; `[]` = encerrada nesse dia, `"00:00-24:00"` = 24 horas (o Portal envia `24:00` quando o horário fecha às 23:59), dia em falta = sem informação ("—"); sem horário nenhum, a linha do horário não aparece. Nos detalhes aparece cada dia da semana, com o intervalo em que fecha entre os períodos ("09:00 – 13:00 · Fechada 13:00 – 14:30 · 14:30 – 19:30"), o dia de hoje em destaque e, por cima, se está aberta agora ("Aberta agora · fecha às 19:30" / "Fechada agora · abre amanhã às 09:00"), na hora local da farmácia (os Açores têm menos uma hora). A página também aceita cada período como `["09:00", "13:00"]` ou `{ "abre": "09:00", "fecha": "13:00" }`. Períodos que passam da meia-noite (ex. 22:00–02:00) não são suportados: dividam-nos pelos dois dias.
  - **Mapa (Google Maps):** a página usa a Maps JavaScript API. A chave e o Map ID **não estão no código**: em `site/farmacias/index.html` os atributos `data-google-key` e `data-google-map-id` ficam vazios e o build preenche-os com as variáveis `GOOGLE_API_KEY` e `GOOGLE_MAP_ID`:
    - **em local**, do ficheiro `.env` na raiz (fora do git): `GOOGLE_API_KEY=AIza…` e `GOOGLE_MAP_ID=…`;
    - **na CI**, do secret `GOOGLE_API_KEY` e da variável `GOOGLE_MAP_ID` (Settings → Secrets and variables → Actions), que o `ci.yml` passa ao `docker build`. Para copiar do `.env`: `gh secret set GOOGLE_API_KEY` e `gh variable set GOOGLE_MAP_ID`.
    - A chave fica visível no HTML publicado (é sempre assim no Google Maps). Protegem-na as restrições na consola da Google (projeto do Grupo no Google Cloud): só os sites `grupo.nossafarmacia.pt`, `nossafarmaciait.github.io/nossa-farmacia` e `localhost:8765`, e só a Maps JavaScript API. Um domínio novo tem de ser acrescentado lá: falta acrescentar `site-grupodev.nossafarmacia.pt` e `site-grupo.nossafarmacia.pt`.
    - O **Map ID** (Google Maps Platform → Map Management) dá o estilo do mapa (Map Styles; "Silver", em cinzento, combina com o site) e é obrigatório para os marcadores personalizados. Sem ele o build avisa e o mapa usa o `DEMO_MAP_ID` da Google, só para testes.
    - **Sem chave**, ou se a Google a recusar (domínio não autorizado, faturação parada), a página mostra um aviso no lugar do mapa e a pesquisa, a lista e os detalhes continuam a funcionar.
    - **Custo:** o Google Maps tem uma quota mensal gratuita de carregamentos do mapa; acima dela é pago. Convém um limite diário na consola (Quotas) e um alerta de orçamento (Billing).
- **Imagens geradas com IA:** as fotos dos Serviços, o fundo do Emprego, os clips da Proposta e o vídeo da adesão foram gerados no Higgsfield. Os originais e os prompts estão em `higgsfield/servicos/`, `higgsfield/proposta/` e `higgsfield/adesao/`. As pessoas são geradas e servem só de ambiente; não devem ser apresentadas como colaboradores ou clientes reais.
- **Prémios (IAPMEI):** PME Líder em 2020, 2022, 2023, 2024 e 2025 (em 2021 não houve), com PME Excelência em 2023 e 2025. O rodapé mostra os 7 selos e o pedido de reunião mostra, em pequeno, os selos em vigor (PME Líder 2025 e PME Excelência 2025). A antiga faixa de prémios de O Grupo saiu da página principal. Os diplomas estão em `../premios/`, em nome da Addo Pharm, S.A., a denominação oficial do Grupo.
  - Os selos foram recortados dos diplomas. Não havia diploma da PME Excelência 2025, por isso esse selo foi feito a partir do de 2023, trocando o "3" por um "5" retirado do selo PME Líder '25 (a mesma fonte). Deve ser substituído pelo selo oficial quando o tiverem.
  - **Cada novo ano:** troquem os selos junto ao formulário (`form-seals`, no `index.html`) e acrescentem um selo ao `f-awards` do rodapé de todas as páginas, com a dica (`f-tip`) do novo selo, e a mesma frase no `i18n.js`.
- **Página 404:** "Esta página não está na prateleira." Por trás, uma prateleira da farmácia com um espaço vazio iluminado, em loop. No lugar do zero de "404" está a cruz do logótipo, que roda 90° a cada 3,2 s (é simétrica, por isso encaixa sempre).
  - A língua sai do caminho: `/en/…` e `/es/…` mostram a página em inglês e espanhol, e os botões levam à página dessa língua. Os textos estão no próprio `404.html`.
  - O vídeo só carrega depois do `load`. Até lá, e com `prefers-reduced-motion`, fica o poster e a cruz não roda. Em mobile a prateleira fica numa faixa no topo.
  - Gerado no Higgsfield: imagem com GPT Image 2.6 a partir da imagem de partilha (mesma farmácia e mesma luz) e animação com Seedance 2.5. O loop toca para a frente e para trás, por isso o foco de luz acende e apaga devagar. Originais e frames em `higgsfield/404/`.
- **Vídeo institucional:** o YouTube (`youtube-nocookie.com`) só é carregado quando o visitante carrega em reproduzir.
- **Formulários (pedido de reunião e proposta de parceria):** o `formulario.js` trata os dois (`<form data-form>`): valida, envia e leva à página de agradecimento (`obrigado/` ou `parcerias/obrigado/`, em `data-done`).
  - **Para onde vão: para o CRM do Portal** (Gestão › Relacionamento › CRM; a candidatura também, ver «Páginas de emprego»), pela entrada dos formulários do site: `POST /internal/api/v1/crm/intake/forms`, com a chave de API (header `X-Api-Key`) de um utilizador técnico que só tem a permissão `crm.receive_leads`. É o Portal que decide o espaço, o responsável e o prazo do 1.º contacto, pela regra de cada formulário (separador Encaminhamento das definições do espaço); um formulário sem regra vai para o espaço de triagem. Como funciona do lado do Portal: `docs/docs/utilizacao/crm.md` e `docs/docs/modelo-de-dados/crm.md`, no repositório do portal.
    - **Pedido de reunião** (`index.html`, `data-crm="join"`): farmácias que querem conhecer a rede. Pede o distrito, que o Portal usa para atribuir ao comercial da região (o valor «Fora de Portugal» vai para a fila do espaço).
    - **Proposta de parceria** (`parcerias/index.html`, `data-crm="industry"`): laboratórios e marcas; a regra deve levá-lo a Marketing › Parcerias de marca. No Portal tem de existir uma regra para `industry` (em DEV, `make seed-crm` cria-a).
    - **O que segue:** JSON com `form_key` (o `data-crm`), `kind` (o `data-kind`), os campos com `data-lead` (`organization`, `contact_name`, `email`, `phone`, `city`, `district`, `message`) e, em `fields`, os outros campos, com o nome em `data-campo` (é esse o rótulo que aparece na lead: «O que quer melhorar primeiro», «Cargo», «Tipo de parceria», «Consentimento»), mais «Página» (o URL, com `?interesse=` e UTMs) e «Idioma». Leva também `external_id` (`site-<uuid>`, gerado no browser: se o visitante repetir depois de um erro, o Portal não cria outra lead) e `submitted_at`. Um campo novo no formulário chega ao CRM sem mexer no JS: basta-lhe `data-lead` ou `data-campo`.
    - **A chave nunca vai para o browser.** O formulário envia para `/api/formularios` do próprio site e é o servidor do site que acrescenta a chave. Por isso o envio direto só existe quando o site é servido pelo seu servidor: o build corre com `PORTAL_PROXY=1` e põe `/api/formularios` no `data-endpoint` dos `<form data-crm>`; no código fica vazio. O nginx (mesmo bloco `server` das farmácias; a chave do CRM num secret próprio, `PORTAL_CRM_API_KEY`, de um utilizador técnico diferente do das farmácias, para a chave que está nos secrets do GitHub não poder criar leads):

      ```nginx
      # no bloco http: limit_req_zone $binary_remote_addr zone=formularios:1m rate=6r/m;
      # atrás do ingress, configurar o real_ip (set_real_ip_from + real_ip_header X-Forwarded-For) para o limite ser por visitante
      location = /api/formularios {
          limit_except POST { deny all; }
          limit_req zone=formularios burst=5 nodelay;
          limit_req_status 429;
          client_max_body_size 16k;
          proxy_pass http://<api-do-portal>.portal-pt.svc.cluster.local:8000/internal/api/v1/crm/intake/forms;
          proxy_set_header Host portal.nossafarmacia.pt;   # um nome que o Portal aceita (ALLOWED_HOSTS)
          proxy_set_header X-Api-Key "${PORTAL_CRM_API_KEY}";
          proxy_set_header Cookie "";
          proxy_set_header Authorization "";
          proxy_hide_header Set-Cookie;
          proxy_read_timeout 20s;
      }
      ```

      As candidaturas (com o CV) vão para um segundo endereço, no mesmo bloco `server`, com outro limite de tamanho (o CV pode ter 5 MB):

      ```nginx
      location = /api/formularios/ficheiros {
          limit_except POST { deny all; }
          limit_req zone=formularios burst=5 nodelay;
          limit_req_status 429;
          client_max_body_size 6m;
          proxy_pass http://<api-do-portal>.portal-pt.svc.cluster.local:8000/internal/api/v1/crm/intake/forms/with-files;
          proxy_set_header Host portal.nossafarmacia.pt;
          proxy_set_header X-Api-Key "${PORTAL_CRM_API_KEY}";
          proxy_set_header Cookie "";
          proxy_set_header Authorization "";
          proxy_hide_header Set-Cookie;
          proxy_read_timeout 60s;
      }
      ```

      O Portal responde 201 (lead criada) ou 200 (o envio já tinha entrado), e o site segue para a página de agradecimento. Com outra resposta (Portal em baixo, 409 `no_triage_space`, 429 do limite), o visitante vê o erro e o telefone, e pode tentar de novo sem duplicar.
  - **Sem `PORTAL_PROXY` (hoje, no cluster e no GitHub Pages; `data-endpoint` vazio):** o botão abre o programa de email com o pedido preenchido para `data-email` (`geral@nossafarmacia.pt`), e o pedido não entra no CRM sozinho. Quem não tiver programa de email configurado não consegue enviar: por isso o build do cluster deve passar a correr com `PORTAL_PROXY=1` (e o nginx com o proxy) antes da campanha. Pôr a chave no `data-endpoint` ou no JS não é alternativa: ficava visível a qualquer visitante.
  - O campo `_gotcha` é uma armadilha para robôs (com ele preenchido, nada é enviado).
  - O campo «O que quer melhorar primeiro?» chega já escolhido conforme a página de origem (`?interesse=…`, ver Páginas de tema). Os `value` das opções ficam em PT em todas as línguas, para a equipa receber sempre o mesmo texto.
  - As mensagens de erro e de estado estão no HTML (`.msgs`), para o build as traduzir.
- **Medição (Google Analytics 4) e cookies:** o `medicao.js` só carrega o GA4 depois de o visitante aceitar no banner de cookies (Aceitar e Recusar com o mesmo peso; a escolha fica no browser). O ID de medição (`G-…`) vem da variável `GA_MEASUREMENT_ID`: em local no `.env` e no GitHub em Settings → Secrets and variables → Actions → Variables (`gh variable set GA_MEASUREMENT_ID`). Sem ID não há medição nem banner.
  - **Eventos:** `generate_lead` (pedido enviado, com `form` e `interesse`), `form_mailto` (abriu o email) e um clique em cada elemento com `data-track` (ex.: `aderir_menu`, `vantagens_hero`, `parceria_hero`, `aderir_barra`, `ligar_barra`, `diagnostico_tema`). No GA4, marquem `generate_lead` como evento-chave; as visitas a `/obrigado/` e `/parcerias/obrigado/` também servem de conversão.
  - O botão «Alterar a escolha de cookies» (`data-cookies`, na página `cookies/`) volta a mostrar o banner.
- **Páginas legais:** `termos/` (termos de utilização), `privacidade/` e `cookies/` são **rascunhos** (com `noindex` e um comentário no `<head>` com o que falta validar: sede, conservatória e capital social, contacto do DPO, prazos e prestadores). Depois de validadas, troquem o `robots` para `index, follow`. O Livro de Reclamações liga a `https://www.livroreclamacoes.pt/`.
- **Identificação da empresa:** o rodapé de todas as páginas mostra a morada e «Addo Pharm, S.A. · NIPC 510 677 355», e o JSON-LD da organização (`index.html`) tem `address`, `taxID` e `vatID`. A morada vem do registo da ADDO PHARM SA no Odoo; se mudar, alterem-na no rodapé de cada página (o das páginas Completus® vem do `emprego/index.html`: corram `npm run completus`), nos termos, na privacidade, no JSON-LD e no `i18n.js`.
- **Idiomas (PT, EN, ES):** o seletor fica no menu: um botão abre a lista das línguas, e cada uma é uma ligação para a mesma página em `/`, `/en/` ou `/es/` (o `servico.js` e o `index.html` acertam o endereço pela página; sem JavaScript levam à página inicial da língua). O português está no `index.html`; o `i18n.js` tem as traduções, com o texto em PT como chave. As páginas EN e ES são geradas pelo build e não se editam à mão.
  - **Para alterar um texto:** mudem-no no `index.html` e atualizem a mesma chave no `i18n.js`. Se a chave deixar de coincidir, esse texto fica em PT nas outras línguas. `npm run build:report` lista os textos sem tradução (hoje só nomes de marcas e de produtos, distritos, CNP, emails, PT/EN/ES e os nomes das línguas).
  - O título, a descrição e o texto alternativo da imagem de partilha (`og:image:alt`) também se traduzem pelo `i18n.js`.
  - **Para acrescentar um texto:** escrevam-no em PT no `index.html` e acrescentem uma entrada no `i18n.js` com `en` e `es`.
  - Os títulos com uma parte em itálico (`<em class="s">`) são traduzidos por partes: cada lado do `<em>` tem a sua entrada.
- **Links externos:** Farmácia Online, Portal, Nossa AI, a loja Completus®, as redes sociais e o Livro de Reclamações abrem noutro separador, com o ícone de link externo e o aviso «(abre noutro separador)» para leitores de ecrã. As páginas do próprio site (incluindo a Completus® e as Farmácias da rede, `farmacias/`) abrem no mesmo separador.

## Acessibilidade

A referência é a WCAG 2.2, nível AA. O que o site faz de propósito, para não se perder numa alteração:

- **Movimento:** o que se mexe sozinho sem parar tem um botão de pausa (`movimento.js`): o carrossel dos parceiros e os vídeos em loop das páginas de tema, do Emprego e do cartão Emprego da página principal. Carregar num pausa todos os da página. A 404 tem o seu próprio botão (vídeo de fundo e cruz). Com `prefers-reduced-motion` nada disto se mexe e os botões não aparecem. Uma página nova com vídeos em loop tem de carregar o `movimento.js`.
- **Língua:** as línguas são ligações, e não um `<select>` que muda de página ao escolher (com o teclado, em Windows, a primeira seta já navegava).
- **Menu móvel:** com o menu aberto, o `<main>` e o rodapé ficam `inert`; Escape ou um toque fora fecham-no.
- **Foco:** contorno de 3 px em tudo o que recebe foco; nos campos dos formulários, a linha de baixo passa a 3 px verde-escuro.
- **Contraste:** o texto sobre vídeo ou imagem leva o seu próprio fundo quando sai da zona escurecida (etiquetas das figuras das páginas de tema). O verde `--emerald` não chega a 4,5:1 sobre branco: para texto usa-se o `--deep`.
- **Alvos:** ligações e botões com 24 px de altura ou mais (rodapé e caminho de navegação incluídos).
- **Tabelas largas** (`.doc-table`): a zona com scroll horizontal recebe foco (`tabindex="0"`) e tem nome.
- **Nome dos botões:** quando um botão tem `aria-label`, este começa pelo texto que se vê (ex.: «Ver o vídeo…»), em cada língua.
- **Declaração de acessibilidade:** `acessibilidade/` é um **rascunho** (`noindex`), com ligação no rodapé. Falta validar o estado de conformidade declarado, as legendas do vídeo no YouTube e o contacto, e depois trocar o `robots` para `index, follow`.
- **Por testar:** leitores de ecrã (VoiceOver, NVDA), o banner de cookies com teclado e o mapa do Google.

## Testes

Lighthouse 12.6 de 23/11/2026, no site publicado no GitHub Pages:

- Mobile: desempenho 99 (LCP 1,8 s, CLS 0), acessibilidade 97, boas práticas 100, SEO 100.
- Desktop: desempenho 100, acessibilidade 97, boas práticas 100, SEO 100.
- As páginas `/en/` e `/es/` geradas foram testadas localmente: sem pedidos falhados nem erros na consola, desempenho 96–98.
- Ponto que fica: a cache curta do GitHub Pages (ver Requisitos do servidor). O contraste dos passos de adesão ainda não ativos ficou resolvido em dezembro de 2026 (opacidade .8 em vez de .4: 4,5:1 ou mais).
