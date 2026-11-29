# Vitrine pública Matilha Prado

A página inicial atende visitantes. O endereço `/loja` também abre a vitrine para clientes conectados. Os acessos da equipe e do cliente continuam nos respectivos portais.

## Componentes e fontes

| Parte da página | Implementação | Origem |
| --- | --- | --- |
| Animação e banner de banho | StoreHero, StoreMotion e as imagens WebP em public/images/vitrine | Arte do Husky com bandana e objetos separados. Movimento condicionado à visibilidade, preferência do visitante e capacidade do dispositivo. |
| Categorias, marcas e pesquisa | ShopNavigation, PublicProducts e storefront-catalog | Uma leitura de /api/public/produtos por carregamento ou nova tentativa. Os filtros de disponibilidade, cor, tamanho, marca e categoria usam o catálogo em memória. As marcas exibem a arte da referência aprovada quando disponível e fotos do catálogo nas demais. A navegação por espécie e finalidade apresenta apenas grupos com produtos correspondentes. O estoque segue a regra do hub e o agrupamento das variações. |
| Coleções | API pública de produtos | Mais vendidos agrega quantidades de vendas concluídas dos últimos 30 dias, pela mesma política do dashboard. Novidades considera o primeiro cadastro da família nesses 30 dias. Ofertas mostra preços promocionais vigentes. A semana funciona como vitrine dos descontos em vigor. Os cadastros atuais não indicam uma data de encerramento por produto. Os destaques usam a seleção da loja ou o ranking de vendas. As recomendações usam categoria e marca das visualizações da aba e os produtos com vendas confirmadas. |
| Detalhes e favoritos | ProductDetailsDialog e API de preferências | Variações reais, produtos da mesma categoria ou marca, link público indexável por SKU em /loja/produto/ID e favoritos na conta. Links antigos com ?produto=ID continuam válidos. O atalho de carrinho retoma o carrinho existente do cliente após o login. Os últimos 12 produtos vistos guardam somente os IDs na sessão da aba. A ficha com ?vitrine=1 consulta preço, promoção e saldo do SKU no ERP. O Preview usa os dados já sincronizados e a foto cadastrada. Em produção, a integração existente pode complementar a galeria e a descrição. |
| Spa e planos | StoreCare e /api/public/vitrine | Lista de serviços estéticos existente. Preços e faixas vêm dos mesmos grupos de porte e raça confirmados no catálogo da agenda. O portal calcula o preço do pet e os horários efetivamente disponíveis. Planos usam registros ativos do portal. A comparação mostra sessões, validade, total e preço por sessão. |
| Agendamento e contratação | ClientPortal, BookingRequests e ClientCareHub | Os atalhos retomam o destino após entrar. A contratação passa pela seleção do pet e aprovação já existentes. O cliente consulta horários pelo atendimento ou escolhe no portal uma vaga disponível para o pet. |
| Conteúdo e confiança | ClientBlog, GoogleReviews e StoreFooter | O leitor do blog reúne os artigos editoriais publicados e quatro guias permanentes sobre banho, higiene, alimentação e comportamento. Os guias participam da mesma busca e não criam registros comerciais. Diários e fotos de clientes permanecem sob o alcance do consentimento do portal. As avaliações vêm da integração do Google. Quando a prévia não possui a chave do Google Places, consulta a API pública de avaliações no domínio oficial, sem cookies. Há um link para o Google Maps em caso de indisponibilidade. |
| Contato, atendimento e instalação | /atendimento, /privacidade e InstallAppCard | Contatos e horários da loja, formas de entrega do checkout e instruções de instalação para o dispositivo. |

## Configuração opcional

| Configuração | Efeito |
| --- | --- |
| NEXT_PUBLIC_MATILHA_CAMPANHA | Seleciona natal, pascoa ou halloween. O link /loja?campanha= seguido do nome abre a coleção da campanha ativa. Ofertas e novidades também possuem links permanentes. |
| MATILHA_PRODUTOS_DESTAQUE | IDs reais separados por vírgulas, até 24. Somente produtos presentes e disponíveis entram nos destaques. |
| MATILHA_MASCOTE_PRODUTOS | Objeto JSON que associa os espaços osso, frasco, tigela, corda e acessorios a IDs reais. A foto e o clique passam a ser do produto. Sem associação, a ilustração leva à categoria disponível. |
| MATILHA_CUPONS_PUBLICOS | Lista de códigos separados por vírgula, selecionados expressamente para divulgação pública. A vitrine confere atividade, datas e limite global. O checkout valida as condições de cada cliente. |
| MATILHA_PLANOS_EQUIVALENTES | Objeto JSON que associa o ID de um plano ao nome exato de um serviço avulso equivalente confirmado pela loja. Só há economia exibida se a diferença for positiva com um preço público conhecido. |
| NEXT_PUBLIC_MATILHA_FOTO_LOJA | URL HTTPS de uma fotografia do estabelecimento aprovada para publicação aberta. |
| NEXT_PUBLIC_MATILHA_GA4_ID, NEXT_PUBLIC_MATILHA_ADS_PURCHASE, NEXT_PUBLIC_MATILHA_META_ID | Destinos opcionais para adaptadores gtag e fbq de um gerenciador de tags autorizado. Os IDs públicos não são credenciais privadas. |

A medição começa desativada. O rodapé permite escolher ou revogar medição de uso e de anúncios separadamente. O evento de visualização nasce na abertura do produto, o de carrinho após a inclusão e o de compra na aprovação. Solicitação e confirmação de agendamento são eventos diferentes. Conversões usam o ID da operação para deduplicação. Um integrador pode consumir o evento de navegador `matilha:store-event` ou usar os adaptadores de destino. Escolha uma via para cada destino. O carregamento e a configuração das tags externas devem respeitar a escolha por finalidade e desativar coleta automática de URLs e dados de formulário.

## Validação e publicação

O build de Preview pula migrações, bootstrap e crons de produção. A PR identifica o commit e a Vercel conserva a implantação anterior. A aprovação da página é necessária antes de integrar em main. Para reverter depois de uma publicação autorizada, use o último deploy de produção validado e reverta a alteração da vitrine no Git. Esta mudança não contém migrações de dados.

Os testes storefront-catalog e storefront-api.integration cobrem o índice de pesquisa e a projeção pública com PostgreSQL isolado. O teste de interface usa as mesmas APIs com respostas controladas apenas no navegador. Compare os WebP em tests/visual em 390 e 1280 px. A rotina verifica 320, 375, 390, 430, 768, 1024, 1280, 1440 e 1920 px e confirma os limites do carrinho no cabeçalho. Exercita toque, teclado, movimento reduzido, retorno do login, filtros, API lenta ou indisponível, ausência de estoque e imagens. A alteração das referências visuais é explícita com UPDATE_STOREFRONT_BASELINES=1 após inspeção. O workflow Vitrine pública inclui Chrome, Edge, Firefox, WebKit e uma verificação com SafariDriver no macOS.

A rota /loja inclui os dados estruturados PetStore. As páginas de produtos fornecem preço e disponibilidade do SKU no servidor, URL canônica, metadados de compartilhamento e dados estruturados Product. O sitemap inclui SKUs ativos e mantém a lista por até uma hora. O robots da homologação bloqueia a indexação. A imagem social é exportada da própria vitrine.

As capturas de [desktop](vitrine/desktop.webp) e [celular](vitrine/celular.webp) registram a vitrine com os dados públicos verificados. O teste com PostgreSQL local isola pedidos, agendamentos e pagamentos da operação real. O relatório da PR associa os testes à versão exata da página. Resultados do Lighthouse são de laboratório. O INP de campo depende de tráfego suficiente e consentimento para a medição.

Para operar a vitrine, altere produtos, variações, estoque e planos nos cadastros que a loja já utiliza. No Preview, valide /loja, /loja/produto/ID, /atendimento e as APIs públicas em modo de leitura. Guarde o identificador do deploy de produção aprovado antes de uma futura promoção. Se necessário, restaure esse deploy pela Vercel e reverta a PR no Git. A recuperação de dados é independente da página e utiliza o [procedimento do banco](neon-lancamento-producao.md) com validação em uma base separada.

## Segunda etapa

Dependem de material ou autorização da loja a seleção da fotografia pública, dos cupons, de equivalências de preço e dos destinos de campanhas. A publicação aberta de relatos e fotos de primeiro banho exigiria um aceite específico para visitantes anônimos, com possibilidade de revisão e revogação. As alterações no painel e nas regras comerciais ou de pagamento ficam fora desta primeira entrega.
