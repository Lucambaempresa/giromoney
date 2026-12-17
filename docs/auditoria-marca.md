# Auditoria da identidade visual Aptus — Fase 0

## Âmbito

Inventário estático de `src/App.tsx`, páginas, componentes, `src/index.css` e `tailwind.config.ts`. A auditoria não altera a interface, rotas, autenticação, consentimentos, regras de negócio, dados ou dependências. As contagens abaixo são resultados de pesquisa e podem incluir várias ocorrências na mesma área.

## Resumo executivo

1. A identidade Aptus já aparece em várias superfícies e os logótipos claro/escuro são usados conforme o fundo. Ainda existe texto visível “Giro” em páginas, navegação, carregamento, conteúdo legal e áreas autenticadas.
2. Os tokens centrais não correspondem de forma consistente à tipografia e às cores já usadas na interface. Há cores colocadas directamente em JSX/CSS e múltiplas convenções de cantos, estados hover e animação.
3. Há uma divergência estrutural: a rota `/` usa `src/App.tsx`, enquanto `src/pages/LandingPage.tsx` exporta um componente `Login`. A página `ArquivosSection.tsx` não tem importações encontradas e aparenta ser conteúdo legado.
4. Esta entrega é apenas o diagnóstico. Não foram alterados ficheiros de aplicação.

## Achados

### A. Marca e texto visível

- A pesquisa encontrou **124 ocorrências de “Giro” em 36 ficheiros**, misturando texto apresentado ao utilizador e identificadores técnicos.
- Exemplos visíveis para rever: o título e a descrição do login em [Login.tsx](../src/pages/Login.tsx#L87), a navegação lateral em [Sidebar.tsx](../src/components/layout/Sidebar.tsx#L39), o rodapé em [MainLayout.tsx](../src/components/layout/MainLayout.tsx#L168), o carregamento em [LoadingGiro.tsx](../src/components/brand/LoadingGiro.tsx#L9), a rede em [MobileTabBar.tsx](../src/components/layout/MobileTabBar.tsx#L25), o simulador em [Simulador.tsx](../src/pages/Simulador.tsx#L100) e o texto legal em [LegalLayout.tsx](../src/components/legal/LegalLayout.tsx#L94). Há também ocorrências em dashboard, área bancária, administração, consentimento e documentos legais.
- “Rede Giro” aparece como texto de interface em vários locais. A regra indicada para manter esse nome apenas em rotas/identificadores técnicos ainda não está aplicada ao texto visível. Nomes como `RedeGiro`, `LoadingGiro`, `useGiroEventos` e o caminho `/rede-giro` são ocorrências técnicas distintas.
- Os logótipos Aptus claro/escuro e o símbolo Aptus são importados nas superfícies actuais. Os SVGs antigos `giro-logo-*` e `giro-symbol.svg` permanecem na pasta de assets, mas não foram encontradas importações que os usem.
- Antes da substituição do texto, convém decidir a nomenclatura visível de funcionalidades como “Giro Score” e “Rede Giro”. As referências em termos e privacidade devem trocar a marca sem alterar o sentido jurídico ou as regras descritas.

### B. Tokens, cores e tipografia

- Na auditoria inicial, os tokens de cor e tipografia não estavam alinhados; foram posteriormente ajustados à paleta dourada Aptus e à fonte Jost descritas na Fase 5.
- Na auditoria inicial, o primário claro era amarelo, o warning usava outro amarelo e faltavam os estados `primary-hover`, `primary-active` e `primary-ink`. A configuração actual define esses estados e mantém os tokens semânticos de aviso separados da marca.
- Foram encontrados **90 usos de cores explícitas ou classes de cor fora dos tokens em 12 ficheiros**. Exemplos: `#7A5600` repetido na landing em [App.tsx](../src/App.tsx#L69) e nos formulários de [Login.tsx](../src/pages/Login.tsx#L127); o componente legado `ArquivosSection.tsx` define uma paleta própria navy/ouro em [ArquivosSection.tsx](../src/components/landing/ArquivosSection.tsx#L46); [RedefinirSenha.tsx](../src/pages/RedefinirSenha.tsx#L20) usa hexadecimais para força da palavra-passe e erro.
- Cores de estado — sucesso, erro, pendente e warning — também aparecem em classes específicas, por exemplo em [GestaoFinanceira.tsx](../src/components/admin/GestaoFinanceira.tsx#L262) e [SubscriptionsManager.tsx](../src/components/admin/SubscriptionsManager.tsx#L181). Devem continuar semanticamente distintas; não devem ser convertidas automaticamente em cores de marca.
- A classe `text-primary` aparecia **214 vezes em 49 ficheiros** na auditoria inicial. Com o primário dourado actual, superfícies douradas usam texto escuro (`primary-foreground`); `primary-ink` serve para texto dourado escuro sobre fundos claros.

### C. Cantos e componentes-base

- A pesquisa encontrou **259 ocorrências de classes de raio em 48 ficheiros**, incluindo 74 `rounded-2xl` e 53 `rounded-3xl`. Há variação de forma entre páginas e componentes.
- O botão-base usa `rounded-full` em [button.tsx](../src/components/ui/button.tsx#L8); o cartão-base usa `rounded-lg` em [card.tsx](../src/components/ui/card.tsx#L6) e o input-base usa `rounded-md` em [input.tsx](../src/components/ui/input.tsx#L8). Várias páginas substituem estes valores localmente.
- A futura normalização deve estabelecer raios por função (botão, cartão, campo, painel) e manter excepções intencionais para chips/badges, em vez de substituir todas as classes indiscriminadamente.

### D. Estados hover, foco e contraste

- O botão e o badge base usavam opacidades genéricas de hover na auditoria inicial. A configuração actual usa o token `primary-hover` nos estados aplicáveis.
- As ocorrências de `text-primary` descritas acima devem ser revistas junto com os estados hover/focus/disabled e com o fundo real de cada componente. A pesquisa, por si só, não prova falha de contraste; é necessária verificação visual e medição de contraste nas combinações finais.

### E. Gradientes, vidro e animações

- Foram encontradas **27 linhas com gradientes, blur, glass ou glow em 7 ficheiros**. O caso mais concentrado é [RedefinirSenha.tsx](../src/pages/RedefinirSenha.tsx#L64), que define vários keyframes, elementos flutuantes, brilho, shimmer e superfícies glass por CSS inline.
- Foram encontradas **190 ocorrências de animações/transições em 68 ficheiros**. A maior concentração está em [RedefinirSenha.tsx](../src/pages/RedefinirSenha.tsx#L64), seguida por componentes de navegação e pelo dashboard de administração.
- O movimento reduzido tem suporte localizado: o carrossel da landing consulta `prefers-reduced-motion` em [App.tsx](../src/App.tsx#L339), e [index.css](../src/index.css#L22) desactiva a animação dos parceiros. [ArquivosSection.tsx](../src/components/landing/ArquivosSection.tsx#L108) também tem uma regra local, mas o componente não tem importações encontradas. Não foi encontrada uma regra global que cubra as restantes animações; `RedefinirSenha.tsx` não apresenta um bloco local de movimento reduzido.
- [App.css](../src/App.css#L1) contém estilos de demonstração Vite, incluindo cores e animação do logótipo. Não foram encontradas importações deste ficheiro; confirmar se deve permanecer antes de o tratar como estilo activo.

### F. Conteúdo legado e estrutura de páginas

- [ArquivosSection.tsx](../src/components/landing/ArquivosSection.tsx#L42) não tem importações encontradas e contém uma paleta independente, animações e duas promessas temporais: “Diagnóstico escrito em 48h” e “Resposta em 60 segundos” em [ArquivosSection.tsx](../src/components/landing/ArquivosSection.tsx#L376). Se este componente voltar a ser usado, essas promessas conflituam com a orientação de não garantir prazos.
- A rota `/` importa o componente de [App.tsx](../src/main.tsx#L8) e usa-o em [main.tsx](../src/main.tsx#L40); `/login` usa [Login.tsx](../src/main.tsx#L41). Entretanto, [LandingPage.tsx](../src/pages/LandingPage.tsx) exporta um componente chamado `Login`, não a landing page. É uma divergência de nomes/estrutura a resolver numa fase própria, sem alterações de rotas nesta auditoria.

## Inventário de referência

| Tema | Resultado | Referências principais |
|---|---:|---|
| Menções “Giro” (texto e identificadores) | 124 / 36 ficheiros | [Login.tsx](../src/pages/Login.tsx#L98), [Dashboard.tsx](../src/pages/Dashboard.tsx#L195), [PainelBanco.tsx](../src/pages/PainelBanco.tsx#L624), [Simulador.tsx](../src/pages/Simulador.tsx#L187), [termos.ts](../src/lib/legal/termos.ts#L10) |
| Cores explícitas/classes não centralizadas | 90 / 12 ficheiros | [App.tsx](../src/App.tsx#L69), [ArquivosSection.tsx](../src/components/landing/ArquivosSection.tsx#L46), [RedefinirSenha.tsx](../src/pages/RedefinirSenha.tsx#L20) |
| `text-primary` | 214 / 49 ficheiros | [AdminDashboard.tsx](../src/pages/AdminDashboard.tsx#L815), [Dashboard.tsx](../src/pages/Dashboard.tsx#L132), [PainelBanco.tsx](../src/pages/PainelBanco.tsx#L89), [button.tsx](../src/components/ui/button.tsx#L17) |
| Classes de raio | 259 / 48 ficheiros | [App.tsx](../src/App.tsx#L221), [FinanciadorPortal.tsx](../src/pages/FinanciadorPortal.tsx), [Proformas.tsx](../src/pages/Proformas.tsx), [PainelBanco.tsx](../src/pages/PainelBanco.tsx) |
| Animações/transições | 190 / 68 ficheiros | [RedefinirSenha.tsx](../src/pages/RedefinirSenha.tsx#L64), [ui/sidebar.tsx](../src/components/ui/sidebar.tsx#L163), [AdminDashboard.tsx](../src/pages/AdminDashboard.tsx#L871) |

## Sequência recomendada para fases seguintes

1. Confirmar nomenclatura Aptus para textos visíveis, sem alterar nomes técnicos nem o conteúdo das regras legais/financeiras.
2. Consolidar tokens de cor, tipografia e raio em CSS/Tailwind e definir estados hover/active/focus com contraste verificado.
3. Actualizar componentes-base e depois as páginas activas, removendo cores inline e variações não intencionais.
4. Rever animações com suporte consistente a `prefers-reduced-motion`; decidir se componentes e estilos sem uso, como `ArquivosSection.tsx` e `App.css`, devem ser mantidos.
5. Validar visualmente os temas claro/escuro, navegação, formulários, estados de erro/sucesso e superfícies com os dois logótipos Aptus.

## Limites desta auditoria

Esta fase foi uma revisão estática do código. Não foram medidos rácios WCAG em ecrã nem capturadas todas as páginas em execução. As contagens são indicadores de alcance, não uma afirmação de que cada ocorrência é um defeito; confirmar o contexto visual antes de alterar componentes.

## Fase 3 — entrega da identidade Aptus

### Concluído

- A landing page, autenticação, páginas internas e superfícies legais usam a identidade Aptus e os logótipos claro/escuro conforme o fundo. Metadados e página 404 também foram actualizados.
- A linguagem visível foi alinhada com Aptus, preservando rotas, identificadores técnicos e termos financeiros cujo significado não deve mudar.
- A landing page apresenta o percurso ilustrativo do dossier, FAQ, cartões com reveal e suporte a movimento reduzido. Não promete aprovação nem desembolso.
- Login, registo e recuperação de palavra-passe estão acessíveis; o redireccionamento da recuperação aponta para a rota de redefinição existente.
- O layout autenticado fornece `ActiveAccountProvider` e `TooltipProvider`, necessários para o dashboard funcionar.
- Uma fase intermédia usou azul-tinta como primário. A paleta actual repõe o dourado original da Aptus e usa tinta escura no texto sobre superfícies douradas.
- As áreas principais foram verificadas em viewports de 375, 768 e 1280 px e o modo de movimento reduzido foi confirmado.

### Validação e limites

- `npm run build`, `npm test` (2 ficheiros, 3 testes), `npx tsc --noEmit` e lint focado passaram.
- No browser, `/`, `/login`, `/registar`, `/privacidade`, `/redefinir-senha` e uma rota inexistente carregaram; o dashboard também foi verificado com sessão após a correcção dos providers.
- O build ainda apresenta avisos de `caniuse-lite` desactualizado, uma classe `ease-[cubic-bezier(...)]` ambígua e chunk principal acima de 500 kB.
- A verificação de contraste permanece contextual: não foi feita uma auditoria WCAG de todas as 214 ocorrências históricas de `text-primary`.
- Termos e privacidade mantêm campos explicitamente assinalados para preenchimento/confirmação e a indicação de revisão jurídica. Não devem ser publicados como documentos finais antes dessa revisão.
- O lint abrangente ainda reporta problemas preexistentes em componentes e páginas fora do âmbito desta entrega.

## Fase 5 — paleta dourada, Jost e movimento

- Tailwind expõe `primary.ink`, `primary.hover`, `primary.active` e `icon-tile`; as famílias sans, display e mono usam Jost com Futura como fallback.
- O dourado é a cor primária e usa texto escuro; o dourado escuro é reservado a texto dourado sobre fundos claros. Os estados semânticos de sucesso, aviso e erro permanecem separados.
- A página de entrada tem animação de título palavra a palavra, secção escura sobreposta, barra de progresso de leitura e entradas em cascata; páginas públicas e internas recebem uma transição breve.
- A rolagem, as animações e transições respeitam `prefers-reduced-motion`; o movimento contínuo está limitado ao carrossel de parceiros e ao indicador circular do dashboard.
- Pesos tipográficos de destaque foram limitados a `font-semibold`; a configuração tipográfica global activa números tabulares.
- As cores de marca são servidas por tokens. Cores semânticas de sucesso, aviso e erro permanecem distintas; tons neutros de gráficos não introduzem outra cor de marca.

### Validação final

- `npm run build` passou; a compilação ainda avisa que `caniuse-lite` está desactualizado.
- `npm test` passou: 3 ficheiros e 6 testes.
- A pesquisa final não encontrou `font-bold`, `font-extrabold`, `rounded-3xl`, cores `gold` obsoletas, classes amarelas fixas nem as famílias tipográficas anteriores.
- Não foi feito commit nem publicação. O repositório não disponibiliza o comando `git` neste ambiente.
