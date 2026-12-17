# Relatório geral da plataforma Aptus

**Data:** 17 de Dezembro de 2026  
**Âmbito:** leitura do código e das migrações presentes no workspace; não foi feita ligação à base de dados de produção.

## 1. Resumo executivo

A Aptus é uma plataforma para preparar informação empresarial e dossiers de financiamento, encaminhá-los para financiadores escolhidos pela empresa e registar decisões, desembolsos e reembolsos. A plataforma não concede crédito nem decide a aprovação: essa decisão pertence ao financiador.

O projecto usa React/Vite no frontend, Supabase para autenticação, base de dados e armazenamento privado, funções Edge para tarefas de servidor e políticas RLS para restringir o acesso aos dados. Há fluxos funcionais e controlos relevantes no código, mas também existem demonstrações estáticas, módulos em preparação e algumas diferenças entre o conceito de conta empresarial e a forma como certos ecrãs procuram os dados.

**Conclusão principal:** a base do produto está montada, mas não é correcto considerar todos os módulos prontos para operação real. A experiência do financiador, a gestão de membros, a validação definitiva do SAF-T, a auditoria integrada e a configuração de serviços externos precisam de confirmação ou trabalho adicional.

## 2. Como se organiza o acesso

Existem três conceitos diferentes que não devem ser confundidos:

1. **Sessão:** a pessoa entra com conta Supabase ou usa, durante tempo limitado, o modo visitante guardado no dispositivo.
2. **Papel na plataforma:** determina as páginas institucionais ou de utilizador que pode abrir.
3. **Função na conta empresarial:** define a relação de uma pessoa com uma empresa específica.

| Perfil / função | Uso previsto e acesso observado |
|---|---|
| Visitante | Pode conhecer a plataforma e iniciar alguns percursos de demonstração. As rotas institucionais bloqueiam o modo visitante. |
| Particular / comprador | Acesso a áreas de perfil, simulação e funcionalidades de comprador; não equivale a uma conta empresarial. |
| Operador / empresa (MPME) | Prepara dados da empresa, SAF-T e pedidos de crédito, sujeito ao estado de aprovação. |
| Contador | Papel de plataforma separado, destinado às áreas empresariais permitidas pelo mapa de acesso. Não é uma escolha autónoma no formulário de registo actual. |
| Financiador / banco | O registo de financiador é convertido no papel técnico `banco`. A instituição tem de estar associada e activa para usar o fluxo real do banco. |
| Seguradora | Acesso às funcionalidades de seguro quando a instituição está verificada e activa. |
| Administrador da plataforma | Gere operações da Aptus no `/admin`; não é o mesmo que o proprietário de uma empresa. |
| Proprietário / gestor / operador / contador / visualizador da empresa | Funções internas de uma conta empresarial, independentes do papel da plataforma. O proprietário e o gestor podem gerir membros. |

O registo institucional (empresa, banco/financiador ou seguradora) fica pendente de aprovação. A conta particular é tratada de forma diferente. O perfil e o papel são carregados após a autenticação; as rotas também verificam bloqueio, aprovação, papel e, em determinadas páginas, a existência de uma conta empresarial activa.

### Limites importantes dos papéis

- O papel de plataforma e a função interna da empresa são conceitos separados.
- A interface de membros avisa expressamente que **“Visualizador” ainda não tem as alterações bloqueadas**. Não deve ser usado como garantia de acesso só de leitura.
- A selecção de conta empresarial existe, mas os principais hooks de empresa, SAF-T e crédito ainda consultam registos pelo utilizador autenticado, em vez de aplicarem consistentemente a conta empresarial activa. Isto pode fazer com que membros não trabalhem sobre os dados do proprietário como esperado.
- Convites para endereços que ainda não têm conta ficam pendentes e não há, no frontend analisado, um percurso completo de aceitação após o registo. O texto informa que não é enviado email.
- O mapa de rotas é restritivo: por exemplo, `/auditoria` e `/banco` estão associados ao papel `banco`; o painel `/admin` é uma área própria. Ser administrador não significa que todas as rotas de todos os perfis estejam automaticamente abertas.

Referências: [rotas](../src/main.tsx), [controlo das rotas](../src/components/auth/ProtectedRoute.tsx), [mapa de acesso](../src/lib/access-control.ts), [autenticação](../src/contexts/AuthContext.tsx), [conta activa](../src/contexts/ActiveAccountContext.tsx), [gestão de membros](../src/pages/EmpresaMembros.tsx).

## 3. Fluxo geral de utilização

### 3.1 Descoberta e criação da conta

1. A pessoa conhece a Aptus na landing page, consulta perguntas frequentes e pode iniciar a criação de conta ou subscrever a lista de espera.
2. Escolhe um perfil e fornece os dados correspondentes.
3. Antes do registo, o sistema prepara um consentimento temporário associado ao email e às versões dos Termos e da Política de Privacidade.
4. A conta é criada no Supabase e a pessoa recebe o pedido de confirmação de email.
5. O backend cria o perfil e o papel. Contas institucionais ficam pendentes para análise administrativa.

### 3.2 Preparação da empresa e do dossier

1. A empresa regista os seus dados, incluindo NIF, actividade e, quando aplicável, informação bancária.
2. O dashboard apresenta a preparação do dossier e uma estimativa de score.
3. O score é calculado no dispositivo a partir de meses SAF-T considerados validados. É uma estimativa informativa, não uma decisão nem uma avaliação fiscal confirmada.
4. A empresa pode carregar documentos adicionais, como certidões, extractos, proformas e facturas de fornecedores.

### 3.3 Envio de SAF-T

1. A pessoa aceita o consentimento para análise do SAF-T.
2. O navegador lê o XML localmente e faz uma pré-validação de estrutura, certificado, presença de HashControl/hash e correspondência do NIF.
3. O ficheiro é enviado para o bucket privado `saft`, sob uma pasta identificada pelo utilizador, e é criado um registo em `saft_uploads`.
4. O estado inicial é `pendente_verificacao`. Mesmo quando a pré-validação local falha, o código permite guardar o ficheiro para revisão, mas informa que ele não deve ser usado no score ou no crédito.
5. A administração pode abrir o XML e registar uma revisão manual ou rejeição. A revisão manual não é validação fiscal e a regra de base de dados impede que este fluxo defina o estado `validado`.
6. Só registos que já estejam no estado `validado` entram no score e podem ser disponibilizados ao banco, com pedido e consentimento activos.

**Limite técnico:** a validação no navegador não verifica criptograficamente a assinatura ou autenticidade do SAF-T. A função Edge `saft-submit` é um processo distinto: gera SAF-T a partir de facturas da plataforma e pode submetê-lo à AGT; se o endpoint da AGT não estiver configurado, funciona em modo de ensaio. Não foi encontrada uma chamada dessa função no fluxo de upload da página `/saft`, nem foi confirmada a sua configuração ou execução em produção.

### 3.4 Pedido de crédito e decisão

1. A empresa precisa de dados empresariais e de SAF-T validado para apresentar um pedido pela interface actual.
2. Calcula-se localmente uma estimativa de capacidade; o pedido é submetido sem score confiável nem dossier calculado pelo cliente. As políticas de base de dados também restringem esses campos na criação.
3. A empresa pode escolher um banco, seleccionar ficheiros a associar e dar consentimento explícito para a partilha daquele pedido.
4. O consentimento é registado no servidor com banco, pedido, versão do documento e contexto técnico. A base de dados só permite ao banco consultar o pedido e os ficheiros partilhados quando o consentimento está activo e o pedido lhe está associado.
5. No fluxo de banco ligado a dados reais, o financiador regista a decisão através de uma função de servidor. Uma aprovação pode criar o registo de desembolso; a Aptus regista o fluxo, mas não transfere o dinheiro nem decide por conta do financiador.
6. Existem funções para acompanhar desembolsos, cronogramas de reembolso e comprovativos de pagamento.

**Risco de operação parcial:** a criação do pedido, a associação de ficheiros e o registo do consentimento são pedidos separados. Uma falha a meio pode deixar um pedido criado sem todos os anexos ou sem partilha concluída; a interface apresenta mensagens de falha, mas não executa uma transacção única que reverta tudo.

### 3.5 Seguros e outras áreas

- Há um fluxo separado para pedir seguro a uma seguradora activa e verificada, com consentimento próprio para partilha.
- Existem módulos de facturação, proformas, documentos, sazonalidade, desembolsos, notificações, perfil e configurações.
- A plataforma mantém páginas públicas de termos, privacidade, simulador e exploração; as páginas administrativas também incluem gestão da landing, analytics e comunicações.

Referências: [registo](../src/pages/Registar.tsx), [SAF-T](../src/pages/EnviarSaft.tsx), [hooks de empresa e crédito](../src/hooks/useCredito.ts), [pedido de crédito](../src/pages/PedidosCredito.tsx), [funções do banco](../src/hooks/useBanco.ts), [consentimento](../supabase/functions/record-consent/index.ts).

## 4. Poderes da administração

O painel `/admin` oferece actualmente:

- indicadores gerais, listas e alertas de operação;
- aprovação, rejeição, reactivação e bloqueio/desbloqueio de contas;
- permissões por página para algumas áreas da plataforma;
- consulta de perfis, pedidos e registos SAF-T;
- revisão manual ou rejeição de SAF-T, sem validação fiscal definitiva;
- verificação/activação de financiadores e seguradoras;
- gestão de fornecedores da Rede Aptus;
- publicação ou remoção de parceiros na landing;
- consulta de registos de auditoria.

Há ainda páginas administrativas separadas para comunicações e analytics da landing. Isto não equivale a um painel único para alterar livremente todos os dados financeiros. As políticas de base de dados também impõem limites a alterações sensíveis.

### Administrador da plataforma vs. administrador da conta

- **Administrador da plataforma:** papel técnico `admin`, gere aprovação e controlos da Aptus.
- **Administrador da conta empresarial:** proprietário ou gestor de uma empresa, gere membros dessa empresa.

Um gestor empresarial não deve receber poderes de administrador da plataforma. Da mesma forma, o papel `visualizador` não deve ser considerado seguro enquanto as operações não forem restringidas no servidor.

## 5. Auditoria e registos

Existem trilhos diferentes, que actualmente não formam uma única auditoria:

1. **`audit_logs`:** regista alterações de facturas por trigger e acções administrativas feitas pelo painel. A implementação local do painel passou a guardar actor e dados anteriores/novos em determinadas acções, e a mostrar erro explícito se o registo falhar. O painel carrega no máximo 100 eventos.
2. **Eventos de crédito:** `papel_eventos`, `credito_decisoes` e `desembolsos` registam decisões, alterações e desembolsos. A página `/auditoria` pesquisa e exporta eventos, decisões e desembolsos, mas o código não verifica claramente os erros de cada consulta; uma falha pode parecer ausência de registos. O hook também aplica limites de 500/1.000 linhas.
3. **Consentimentos:** `consent_events` regista aceite/retirada, versão documental, pedido, banco ou seguradora e metadados técnicos. Estes eventos não aparecem integrados na auditoria administrativa examinada.
4. **Leitura de dossiers:** o painel do banco informa que o trilho existente não regista cada leitura de dossier. Portanto, não há evidência de um registo completo de “quem abriu que ficheiro e quando”.

**Estado da política administrativa:** a política de leitura global de `audit_logs` para o papel `admin` está numa migração local pendente. A migração precisa de ser aplicada à base Supabase para que a leitura global funcione em produção. Até isso acontecer, a política inicial da tabela limita a leitura aos registos do próprio utilizador. O relatório não confirma o estado remoto da migração.

O Supabase CLI não está disponível neste ambiente; por isso, a migração não foi aplicada através das ferramentas locais.

## 6. Funcionalidades reais e demonstrações

| Área | Estado observado no código |
|---|---|
| Autenticação, registo e consentimento legal | Fluxos ligados ao Supabase e funções de servidor presentes; a configuração do serviço remoto não foi testada nesta revisão. |
| Perfil de empresa, upload de SAF-T e documentos | Fluxos implementados com buckets privados e controlos de acesso; validação SAF-T final permanece manual/pendente e não equivale a certificação AGT. |
| Pedido de crédito e decisão do banco | Há inserção de pedidos, consentimento e RPC segura de decisão. A experiência depende de instituição associada, activa, aprovada e de dados válidos. |
| Painel `/banco` | É o fluxo que consulta pedidos e desembolsos reais quando existe instituição associada; sem essa associação, apresenta uma demonstração. |
| Rotas `/financiador/*` | Contêm dados de exemplo e componentes de demonstração. Alguns indicadores misturam contagens reais com valores ilustrativos; não devem ser usados como carteira operacional. |
| Painel de auditoria `/auditoria` | Focado nos eventos de crédito, decisões e desembolsos; não é a mesma coisa que `audit_logs` do painel `/admin`. |
| Comunicações Ziett | A interface guarda rascunhos, mas o envio SMS/WhatsApp está desactivado até existir integração técnica oficial da Ziett. |
| Submissão SAF-T à AGT e pagamentos | Existem funções Edge/código para esses serviços, mas esta revisão não verificou credenciais, callbacks, agendamento ou conectividade de produção. |

## 7. Melhorias recomendadas por prioridade

### Prioridade crítica

1. **Completar o isolamento por conta empresarial.** Usar a conta activa em todos os hooks e operações, aplicar RLS por `empresa_user_id` e fazer respeitar `owner`, `gestor`, `operador`, `contador` e `visualizador` no servidor. Testar com duas contas e dois utilizadores reais.
2. **Fechar o ciclo de convite.** Implementar envio, aceitação, associação da conta após registo, expiração e revogação. Até lá, não apresentar convites pendentes como acesso garantido.
3. **Separar demonstração de produção no financiador.** Integrar as rotas `/financiador/*` com dados e acções reais ou mantê-las claramente identificadas como demo, sem valores ilustrativos em indicadores operacionais.
4. **Aplicar e completar a auditoria administrativa.** Aplicar a migração de leitura global; centralizar logs de consentimento, alterações críticas, decisões e acessos a documentos; acrescentar filtros, paginação e exportação. Para operações críticas, preferir RPC/transacções ou triggers para que alteração e auditoria não fiquem separadas.
5. **Rever funções `SECURITY DEFINER`.** Em particular, confirmar permissões e restringir a função `get_user_companies` para que o utilizador só possa consultar as próprias associações. A função recebe um identificador como argumento e a definição analisada não valida explicitamente que corresponde à sessão autenticada.

### Prioridade alta

6. **Definir uma validação SAF-T no servidor.** Separar claramente “ficheiro recebido”, “revisão administrativa”, “validação técnica” e “confirmação AGT”; documentar evidências, hash, actor, data e motivo para cada transição.
7. **Tornar o pedido de crédito recuperável.** Mover criação, associação de anexos e registo de consentimento para uma operação transaccional/idempotente; fornecer uma opção segura de retomar pedidos parcialmente criados.
8. **Corrigir os estados de erro das auditorias e consultas administrativas.** Mostrar erro e botão de nova tentativa em vez de “sem registos”; paginar resultados sem limites silenciosos.
9. **Completar a governação de dados.** A Política de Privacidade ainda contém campos “A PREENCHER” e “CONFIRMAR”, incluindo prazos de conservação, fornecedores e transferências. Definir retenção, eliminação e resposta a pedidos antes de tratar estes textos como finais.
10. **Validar integrações em ambiente real.** Confirmar credenciais, endpoints, callbacks, monitorização e alertas para AGT, pagamentos e mensagens. A Ziett requer contrato técnico e não está activa no código de comunicações.

## 8. Limitações desta revisão

Este relatório resulta da leitura do código e das migrações locais. Não comprova que todas as migrações tenham sido aplicadas à base de dados remota, que os segredos e serviços externos estejam configurados, nem que as contas de produção tenham dados coerentes. A build e o comportamento em ambiente real precisam de validação separada após resolver as prioridades acima.

No momento da revisão, o workspace está na branch `main`, com alterações locais ainda não commitadas em `AdminDashboard.tsx`, na migração de auditoria e neste relatório. A migração ainda não foi aplicada à base remota.
