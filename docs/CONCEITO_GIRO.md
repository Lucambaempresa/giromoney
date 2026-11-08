# Conceito Giro e regras de interface

## 1. Conceito

O Giro é a plataforma que mostra o dinheiro a dar a volta, com prova em cada passo. Não é só um score: acompanha o ciclo completo do capital de giro: venda, dossier, pedido, desembolso, compra, retorno e reembolso. Cada fase tem documentos, data, autor e impressão digital, para o tomador ter um pedido claro e o financiador ficar tranquilo.

Pilares:
- **Circulação:** tudo na plataforma mostra em que fase do ciclo o dinheiro está.
- **Prova:** nada existe sem documento ligado (SAF-T, proforma, fatura, comprovativo).
- **Escolha do tomador:** três caminhos de compra: dentro da rede Giro (mais rápido), a outro fornecedor, ou receber o dinheiro e comprar ele (só se o financiador autorizar, com mais controlo depois). Nunca é obrigatório comprar na rede.
- **Segurança do financiador:** define a sua política, tem acesso só de leitura com validade e revogável, relatório mensal e registo de acessos.
- **Rede Giro:** fornecedores verificados, opcionais. Mais tarde, venda a prazo entre empresas da rede, registada pelo Giro.
- **Honestidade:** o Giro não é instituição financeira, não concede crédito, não move dinheiro, não garante entrega, pagamento nem aplicação do dinheiro. Verifica, regista, mostra e alerta. A decisão e o desembolso são sempre do financiador. O score não prevê incumprimento. Uma proforma não é documento fiscal.

Frase de marca: "O dinheiro do teu negócio a dar a volta, com prova em cada passo."

Motivo visual: o anel do ciclo com seis etapas (Venda, Dossier, Pedido, Desembolso, Compra, Reembolso) e um ponto que circula. Usa o componente Anel da landing, extraído para `src/components/brand/Anel.tsx`, e reutiliza-o em vez de recriar.

## 2. Voz e textos

- Escreve em português de Angola, trata a pessoa por "tu", usa frases curtas, verbos ativos e sentence case.
- Os botões dizem o que acontece: "Enviar SAF-T", "Guardar proforma", não "Submeter". Usa o mesmo nome para a mesma ação em todo o fluxo.
- Não uses emojis nem afirmes que o Giro garante, aprova, empresta ou paga.
- Usa "estimativa" para score e limite. Identifica demonstrações com "Exemplo ilustrativo".
- Os erros explicam o que falhou e como resolver, sem pedir desculpa. Os estados vazios convidam a agir.

## 3. Cores e tokens

- Usa só tokens do tema (`primary`, `foreground`, `background`, `muted`, `border`, `destructive`). Não uses hex nem cores soltas.
- A exceção atual de `emerald` para crescimento positivo deve passar a `primary`.
- Adiciona `--warning` e `--warning-foreground` para temas claro e escuro, com contraste AA. Usa-os para "em falta" e "em validação longa".
- `primary` representa movimento, progresso, confirmação e ação principal.
- `foreground` com texto `background` serve para secções de narrativa e destaque.
- `muted/40` serve para faixas alternadas e fundos de listas.
- `destructive` representa erro, desvio de orçamento e rejeição.

## 4. Formas e botões

- Botões principais, secundários, ghost e outline usam `rounded-full`.
- Tamanhos: `lg` usa `h-12 px-8` para CTAs de página; `default` usa `h-10 px-6`; `sm` usa `px-5`.
- Ícones Lucide ficam à esquerda com `mr-2 h-4 w-4` e `aria-hidden`. Não uses setas no texto, exceto na navegação "seguinte".
- Abas e filtros são pills `rounded-full`; a opção ativa usa `bg-primary text-primary-foreground`.
- Cartões grandes usam `rounded-3xl`; blocos internos e linhas usam `rounded-xl` a `rounded-2xl`; campos de formulário usam `rounded-xl`. Não uses o mesmo raio em tudo.
- Reserva sombras a elementos flutuantes, como menus e cartões de painel. Garante foco visível em tudo.
- Anima apenas o ponto do anel e respostas a ações (abrir, expandir, confirmar). Respeita `prefers-reduced-motion` e não uses animações de entrada em cada cartão.
- Atualiza `src/components/ui/button.tsx` com as variantes e remove estilos duplicados das páginas.

## 5. Componentes Giro

Os componentes novos ficam em `src/components/giro/`: `Anel` (ciclo, com prop `ativo`), `EtapaCiclo`, `FluxoDoDinheiro` (por categoria: aprovado, pago, comprovado e contador de documentos em falta), `CaminhoCompra` (os três caminhos), `Nivel` (rapidez e controlo em três segmentos), `DocumentoCard`, `EstadoBadge`, `DossierView`, `LinhaDoTempo` (fases do pedido), `PoliticaFinanciador` e `RegistoAcessos`.

O anel de marca deve ser extraído para `src/components/brand/Anel.tsx` e reutilizado; não recries o mesmo motivo visual.

## 6. Documentos e dossier

- `DocumentoCard` mostra ícone por tipo (SAF-T, proforma, fatura, comprovativo, certidão), nome, data, autor, impressão digital curta (primeiros 8 caracteres do hash) com ícone de cadeado, `EstadoBadge` e ação.
- Estados: Em falta (`warning`), Em validação (`muted`), Validado (`primary`), Rejeitado (`destructive`).
- Mostra listas de documentos em linhas `rounded-xl` com checkbox personalizado e barra de progresso por grupo, como na secção Documentos da landing. Atualiza `DocumentosAdicionais.tsx`.
- Organiza proformas por categoria; mostra validade e NIF do fornecedor verificado. Exige segunda proforma para valores altos, segundo o limite definido pelo financiador. Bloqueia fornecedor ligado ao tomador. A fatura real substitui a proforma.
- O dossier (ecrã e PDF) inclui capa com logo e empresa, score com aviso de estimativa, faturação e sazonalidade, conformidade, orçamento por proformas, fluxo do dinheiro, anexos, trilho de auditoria e aviso legal no rodapé.
- O estilo de impressão é limpo e não usa fundos escuros.

## 7. Sidebar e layout

- Reorganiza `Sidebar.tsx` e `Header.tsx` por ciclo, mantendo as rotas atuais e acrescentando as novas apenas como páginas simples.
- Tomador: Resumo, Enviar SAF-T, Pedidos de crédito (com fase), Dinheiro (fluxo), Documentos, Rede Giro, Sazonalidade, Minha empresa, Seguros.
- Financiador (`PainelBanco`): Pedidos recebidos, Política, Relatórios, Acessos.
- Admin: Utilizadores, Subscrições, Rede (verificação de fornecedores), Alertas (partes relacionadas, vendas circulares, volume sem comprovativo).
- No topo da sidebar, mostra um mini anel com a fase do pedido ativo. O item ativo usa `rounded-xl`, `bg-primary/10` e `text-primary`.
- Em mobile, o menu abre numa gaveta. `MainLayout` usa títulos em `font-display` e uma descrição curta.

## 8. Páginas

- Login e RecuperarSenha: layout dividido, anel e foto de um lado, formulário do outro, botões `rounded-full`.
- Dashboard: mantém score e KPIs; acrescenta o cartão "O teu ciclo" com o anel na fase atual. Quando houver crédito ativo, mostra "Para onde vai o dinheiro" no lugar de "Os teus pedidos". Mantém a nota "Estimativa, não decisão de crédito".
- EnviarSAFT: lista validações como na landing.
- PedidosCredito: mostra `LinhaDoTempo` por pedido, escolha de `CaminhoCompra`, anexação de proformas e estado do desembolso.
- Sazonalidade: mantém o gráfico de barras e destaca o mês de pico.
- MinhaEmpresa: mostra estado de verificação e participação opcional na Rede Giro.
- PainelBanco: mostra `PoliticaFinanciador` (o que aceita em cada caminho e limites), link de leitura com validade e revogação, `RegistoAcessos` e relatório mensal.
- AdminDashboard: mostra alertas de rede e anomalias.

## Regras de implementação

- A landing page em `src/pages/LandingPage.tsx` é a referência visual e de texto. Reutiliza o componente Anel; não redesenhes um substituto.
- Altera apenas interface, textos e componentes. Não alteres lógica de negócio, hooks, tipos do Supabase, rotas existentes nem `calcularScore`.
- Trabalha em fases pequenas. No fim de cada fase, executa `npx tsc --noEmit` e `npm run build`, e informa quais ficheiros foram alterados.
- Mantém o layout responsivo até 360 px, navegação por teclado e foco visível. Gráficos têm `aria-label`; ícones decorativos têm `aria-hidden`.
- Não uses `localStorage` para dados importantes e não acrescentes dependências sem autorização.
- Dados demonstrativos têm de estar marcados como "Exemplo ilustrativo".
- Alterações de esquema são apenas propostas em `supabase/migrations_propostas/`; nunca as apliques sem pedido explícito.
