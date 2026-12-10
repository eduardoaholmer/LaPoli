/**
 * Base de "como fazer" do Consultor. Cada resposta cita os botões com o nome que aparece na tela.
 * `must`: pelo menos uma destas palavras precisa estar na pergunta (o assunto). `also`: reforçam.
 * As palavras são comparadas sem acento e pelo começo (cancel → cancelar, cancelo). Com ponto no
 * fim, precisam ser a palavra inteira ("ver." não acha "verde"; "tex." não acha "texto").
 */

export interface AnswerLink {
  label: string;
  to: string;
}

export interface HelpEntry {
  id: string;
  must: string[];
  also?: string[];
  text: string;
  steps?: string[];
  links?: AnswerLink[];
}

export const HELP: HelpEntry[] = [
  {
    id: 'cancelar-pedido',
    must: ['cancel', 'desist', 'desmarc', 'devolv', 'devoluc', 'estorno', 'reembols'],
    also: ['pedido', 'encomenda', 'cliente', 'dinheiro'],
    text: 'Abra o pedido e toque em ⋯ (Mais ações) › Cancelar pedido.',
    steps: [
      'Se você já recebeu algo, o app pergunta quanto devolveu: a devolução entra no caixa como estorno.',
      'O que ficou com você continua contando como recebido.',
      'Cancelar guarda o histórico. Excluir apaga o pedido de vez.'
    ],
    links: [{ label: 'Ver pedidos', to: '/orders' }]
  },
  {
    id: 'exemplos',
    must: ['exemplo'],
    also: ['exclu', 'apag', 'tirar', 'remov', 'limpar'],
    text: 'Configurações › Outras ações › Excluir dados de exemplo.',
    steps: ['Somem só os dados que vieram de exemplo. O que você cadastrou fica.'],
    links: [{ label: 'Configurações', to: '/settings' }]
  },
  {
    id: 'excluir-pedido',
    must: ['exclu', 'apag', 'delet', 'remov'],
    also: ['pedido', 'encomenda'],
    text: 'No pedido, toque em ⋯ (Mais ações) › Excluir pedido.',
    steps: [
      'Logo depois aparece “Desfazer” por alguns segundos, caso tenha sido sem querer.',
      'Se a cliente desistiu, prefira Cancelar pedido: o histórico e o caixa ficam certos.',
      'Produto e compra de material têm o botão Excluir na própria tela.'
    ],
    links: [{ label: 'Ver pedidos', to: '/orders' }]
  },
  {
    id: 'pagamento',
    must: ['pagament', 'pagou', 'pago', 'recebi', 'sinal', 'saldo', 'baixa', 'quit'],
    also: ['registr', 'lanc', 'marc', 'dar', 'dou', 'cliente', 'pedido', 'anot'],
    text: 'Abra o pedido › Registrar pagamento. Escolha Sinal ou Saldo e a data em que o dinheiro entrou.',
    steps: ['Em Financeiro › A pagar e a receber dá para dar baixa com um toque e cobrar pelo WhatsApp.'],
    links: [{ label: 'A pagar e a receber', to: '/financeiro/contas' }]
  },
  {
    id: 'whatsapp',
    must: ['whatsapp', 'zap', 'mensag', 'cobr'],
    also: ['cliente', 'mandar', 'enviar', 'pedido'],
    text: 'No pedido, toque em WhatsApp: o app escreve a mensagem e abre a conversa com a cliente.',
    steps: ['Em A pagar e a receber, o botão Cobrar pelo WhatsApp manda o lembrete do valor em aberto.'],
    links: [{ label: 'A pagar e a receber', to: '/financeiro/contas' }]
  },
  {
    id: 'novo-pedido',
    must: ['pedido', 'encomenda', 'orcamento', 'venda'],
    also: ['novo', 'nova', 'cri', 'cadastr', 'registr', 'lanc', 'anot', 'fac', 'faz', 'abr', 'adicion', 'comec'],
    text: 'Toque em Novo (no alto da tela) › Novo pedido. São 6 etapas: Cliente, Peça, Detalhes, Preço e prazo, Sinal e Revisão.',
    steps: [
      'Escolha a peça do catálogo: o app avisa se faltar material e mostra o lucro estimado.',
      'O sinal vem da porcentagem padrão e o prazo é sugerido pelas horas da peça.',
      'Depois o pedido anda pelas etapas: orçamento, produção e entrega.'
    ],
    links: [{ label: 'Novo pedido', to: '/orders/new' }]
  },
  {
    id: 'etapas',
    must: ['etapa', 'status', 'fase', 'avanc', 'pront', 'conclu', 'entreg'],
    also: ['pedido', 'mud', 'pass', 'marc', 'mov', 'registr'],
    text: 'Abra o pedido e toque no botão da próxima etapa (o último é Concluir entrega).',
    steps: [
      'Quando a peça fica pronta, o app desconta o material do estoque e fecha os números: custo real × estimado.',
      'Se avançou sem querer, dá para voltar a etapa no próprio pedido.'
    ],
    links: [{ label: 'Ver pedidos', to: '/orders' }]
  },
  {
    id: 'horas-pedido',
    must: ['cronometr', 'horas trabalh', 'anotar horas', 'anoto as horas', 'registrar horas', 'tempo gasto', 'marcar tempo', 'anotac'],
    also: ['pedido', 'peca', 'producao'],
    text: 'No pedido, em Anotações da produção, ligue o cronômetro ou anote as horas, o material a mais e os gastos extras.',
    steps: ['O modo crochê também liga o cronômetro do pedido e mede o tempo de cada carreira.'],
    links: [{ label: 'Ver pedidos', to: '/orders' }]
  },
  {
    id: 'produto',
    must: ['produto', 'peca', 'amigurumi', 'catalogo'],
    also: ['novo', 'nova', 'cri', 'cadastr', 'registr', 'adicion', 'inclu', 'coloc'],
    text: 'Toque em Novo › Cadastrar produto.',
    steps: [
      'Informe os materiais e quanto vai de cada um, as horas e o preço que você cobra.',
      'O app calcula o custo, o lucro e o preço para a sua meta de margem.'
    ],
    links: [{ label: 'Cadastrar produto', to: '/products/new' }]
  },
  {
    id: 'foto-produto',
    must: ['foto', 'fotograf', 'imagem'],
    also: ['produto', 'peca', 'coloc', 'adicion', 'troc', 'mud'],
    text: 'Abra o produto › Editar produto › Foto da peça: tire a foto ou escolha da galeria.',
    steps: ['A foto fica salva neste aparelho e entra no backup.'],
    links: [{ label: 'Ver produtos', to: '/products' }]
  },
  {
    id: 'valor-hora',
    must: ['valor da hora', 'valor da minha hora', 'minha hora', 'hora de trabalho', 'meta', 'padrao', 'padroes', 'horas por dia', 'horas de croche'],
    also: ['mud', 'alter', 'configur', 'troc', 'defin', 'ajust', 'onde'],
    text: 'Em Configurações › Valores padrão: Valor da sua hora de trabalho, Meta de margem de lucro, Percentual padrão do sinal e Horas de crochê por dia.',
    steps: [
      'Mudar o valor da hora atualiza o custo de todos os produtos.',
      'Pedidos já entregues guardam os números do dia em que foram fechados.'
    ],
    links: [{ label: 'Configurações', to: '/settings' }]
  },
  {
    id: 'preco',
    must: ['preco', 'precific', 'custo', 'margem', 'sugerid'],
    also: ['calcul', 'defin', 'cobrar', 'funciona', 'monta', 'chega', 'cheg'],
    text: 'O custo de uma peça soma os materiais (pelo preço médio que você pagou), as horas × o valor da sua hora e os outros custos, como embalagem e etiqueta.',
    steps: [
      'Preço sugerido = custo ÷ (1 − meta de margem). Com custo de R$ 60 e meta de 40%, dá R$ 100.',
      'Abra o produto para ver a conta e simular outro preço.'
    ],
    links: [{ label: 'Ver produtos', to: '/products' }]
  },
  {
    id: 'lista-compras',
    must: ['lista de compras', 'lista', 'comprar', 'repor', 'reposic'],
    also: ['ver.', 'onde', 'acho', 'copiar', 'mandar', 'loja', 'falt'],
    text: 'Estoque › aba Lista de compras (ou Novo › Ver lista de compras).',
    steps: [
      'Ela junta o que os pedidos confirmados vão gastar e o que está abaixo do mínimo.',
      'Para fios, prefere o mesmo lote, para não dar diferença de tom.',
      'Copiar lista copia o texto para mandar para a loja.'
    ],
    links: [{ label: 'Lista de compras', to: '/stock?tab=compras' }]
  },
  {
    id: 'perda',
    must: ['perda', 'perdi', 'ajust', 'contei', 'contagem', 'estrag', 'sumiu', 'corrig'],
    also: ['estoque', 'material', 'fio', 'quantidade'],
    text: 'Estoque › Perda ou ajuste.',
    steps: [
      'Registrar perda: o que estragou ou se perdeu.',
      'Ajustar contagem: você contou e a quantidade é outra; o app corrige a diferença.'
    ],
    links: [{ label: 'Estoque', to: '/stock' }]
  },
  {
    id: 'minimo',
    must: ['minimo', 'alerta', 'estoque baixo', 'aviso de estoque'],
    also: ['estoque', 'mud', 'defin', 'alter', 'configur'],
    text: 'Abra o material no Estoque, toque em Editar na compra e mude o Estoque mínimo.',
    steps: ['Abaixo dele o material aparece como Estoque baixo e entra na lista de compras.'],
    links: [{ label: 'Estoque', to: '/stock' }]
  },
  {
    id: 'compra',
    must: ['compra', 'comprei', 'material', 'materiais', 'fio', 'fios', 'novelo', 'barbante', 'linha', 'estoque'],
    also: ['registr', 'lanc', 'cadastr', 'adicion', 'nova', 'novo', 'entrada', 'anot', 'coloc', 'inclu'],
    text: 'Toque em Novo › Registrar compra de material (ou Estoque › Registrar compra).',
    steps: [
      'Informe material, cor, quantidade e quanto pagou. Compra parcelada vira conta a pagar no Financeiro.',
      'Em Mais detalhes você anota lote, fibra, peso e metragem do novelo e a agulha indicada.'
    ],
    links: [{ label: 'Registrar compra', to: '/stock?new=1' }]
  },
  {
    id: 'despesa',
    must: ['despesa', 'gasto', 'gastei', 'conta de', 'conta a pagar', 'aluguel', 'luz', 'internet', 'entrada', 'saida', 'movimentac', 'lancament'],
    also: ['lanc', 'registr', 'anot', 'nova', 'novo', 'manual', 'adicion', 'coloc'],
    text: 'Financeiro › Lançar. Escolha entrada ou saída, o valor, a categoria e se já foi paga.',
    steps: ['Compras de material e pagamentos de pedidos entram sozinhos: não lance de novo.'],
    links: [{ label: 'Financeiro', to: '/financeiro' }]
  },
  {
    id: 'caixa-lucro',
    must: ['diferenc', 'fatur', 'lucro', 'caixa'],
    also: ['saldo', 'resultado', 'calcul', 'funciona', 'ver.'],
    text: 'Faturamento, caixa e lucro são coisas diferentes no LaPoli:',
    steps: [
      'Faturamento: o valor dos pedidos entregues no período.',
      'Caixa: o dinheiro que de fato entrou e saiu (sinal, saldo, compras e despesas), pela data do pagamento.',
      'Lucro: faturamento menos materiais, suas horas, outros custos e despesas.'
    ],
    links: [{ label: 'Financeiro', to: '/financeiro' }]
  },
  {
    id: 'restaurar',
    must: ['restaur', 'importar backup', 'import', 'recuper', 'celular novo', 'outro celular', 'troquei de', 'trocar de celular', 'aparelho novo'],
    also: ['backup', 'dados', 'arquivo'],
    text: 'Configurações › Backup › Importar backup… e escolha o arquivo.',
    steps: [
      'O app confere o arquivo antes e guarda uma cópia de segurança do que existe agora.',
      'Com a conta (Entrar com e-mail), os dados aparecem sozinhos no aparelho novo.'
    ],
    links: [{ label: 'Configurações e backup', to: '/settings' }]
  },
  {
    id: 'backup',
    must: ['backup', 'copia', 'seguranc', 'export', 'salvar os dados', 'salvar meus dados', 'perder'],
    also: ['fazer', 'fac', 'onde', 'guardar', 'arquivo'],
    text: 'Configurações › Backup › Fazer backup de tudo. Guarde o arquivo no Drive, no e-mail ou no computador.',
    steps: [
      'O Lembrete periódico avisa quando faz tempo desde o último backup.',
      'Os vídeos das referências não entram no backup, porque são grandes.'
    ],
    links: [{ label: 'Configurações e backup', to: '/settings' }]
  },
  {
    id: 'nuvem',
    must: ['nuvem', 'sincroniz', 'login', 'entrar com', 'e mail', 'email', 'dois aparelhos', 'outro aparelho', 'varios aparelhos', 'no tablet', 'no iphone'],
    also: ['entrar', 'sair', 'usar', 'ver.', 'mesmo'],
    text: 'Configurações › Entrar com e-mail. Com a conta, os dados vão para a nuvem e aparecem no iPhone e no tablet.',
    steps: ['Sem conta, tudo fica só neste aparelho.', 'Os vídeos das referências ficam só no aparelho em que foram salvos.'],
    links: [{ label: 'Configurações', to: '/settings' }]
  },
  {
    id: 'senha',
    must: ['senha', 'pin.', 'bloque', 'trancar', 'travar', 'esqueci'],
    also: ['coloc', 'mud', 'tirar', 'remov', 'ativ'],
    text: 'Configurações › Senha de acesso: 4 números pedidos ao abrir o app. Bloquear agora fecha na hora.',
    steps: [
      'A senha não pode ser recuperada. Se esquecer, é preciso apagar os dados do aparelho e restaurar pelo backup.',
      'Faça um backup antes de pôr a senha.'
    ],
    links: [{ label: 'Configurações', to: '/settings' }]
  },
  {
    id: 'tutorial',
    must: ['tutorial', 'primeiros passos', 'apresentac', 'boas vindas'],
    text: 'Configurações › Outras ações › Ver tutorial novamente.',
    links: [{ label: 'Configurações', to: '/settings' }]
  },
  {
    id: 'pedal',
    must: ['pedal', 'teclado', 'bluetooth'],
    also: ['usar', 'conect', 'parear', 'funciona', 'ligar'],
    text: 'Pareie o pedal no tablet (ele funciona como um teclado) e abra o modo crochê.',
    steps: ['→, Page Down ou Espaço: próxima carreira.', '← ou Page Up: voltar.', '↑ e ↓: contador +1 e −1. R: lê a carreira em voz alta.'],
    links: [{ label: 'Crochê', to: '/croche' }]
  },
  {
    id: 'relogio',
    must: ['relogio', 'smartwatch', 'watch', 'fone', 'pulseira', 'huawei', 'xiaomi'],
    also: ['usar', 'conect', 'funciona', 'control', 'ligar'],
    text: 'No modo crochê, toque em Relógio / fone. Os botões de música do relógio passam a controlar a receita.',
    steps: [
      'Próxima música avança a carreira, anterior volta e play/pause lê a carreira de novo.',
      'Funciona com relógios que controlam a música do celular, como os da Xiaomi e da Huawei.'
    ],
    links: [{ label: 'Crochê', to: '/croche' }]
  },
  {
    id: 'voz',
    must: ['voz', 'falar', 'comando', 'microfone', 'ouvir', 'leitura', 'maos livres', 'sem as maos', 'maos ocupadas'],
    also: ['usar', 'ligar', 'funciona', 'ativ', 'croche'],
    text: 'No modo crochê, ligue Comandos de voz e diga “próxima”, “volta”, “conta”, “repete”, “pausa” ou “continua”.',
    steps: ['O botão de alto-falante lê a carreira em voz alta.', 'No iPhone e no Android, o reconhecimento de fala usa a internet.'],
    links: [{ label: 'Crochê', to: '/croche' }]
  },
  {
    id: 'receita',
    must: ['receita', 'pdf', 'ravelry', 'ingles', 'apostila'],
    also: ['import', 'coloc', 'adicion', 'abr', 'ler', 'cadastr', 'colar', 'traduz', 'escane', 'fotograf', 'foto'],
    text: 'Abra o produto › Adicionar receita (ou Ver ou editar a receita).',
    steps: [
      'Cole o texto ou toque em Abrir PDF ou imagem: o app lê o PDF e também a foto da página.',
      'Receita em inglês (Ravelry, Etsy) é reconhecida: sc vira pb, inc vira aum.',
      'Confira ao lado como o app separou as carreiras e salve.'
    ],
    links: [{ label: 'Ver produtos', to: '/products' }]
  },
  {
    id: 'modo-croche',
    must: ['modo croche', 'croche', 'passo a passo', 'contador', 'carreira', 'seguir a receita'],
    also: ['usar', 'abr', 'funciona', 'seguir', 'contar', 'continuar'],
    text: 'Abra o produto › Receita e crochê › Modo crochê (ou Mais › Crochê).',
    steps: [
      'A receita aparece uma carreira por vez, em letra grande.',
      'Toque em Próxima ao terminar a carreira e use o +1 para contar pontos ou repetições.',
      'O app guarda onde você parou e mede o tempo de cada carreira para prever o término.'
    ],
    links: [{ label: 'Crochê', to: '/croche' }]
  },
  {
    id: 'glossario',
    must: ['glossario', 'pontos', 'sigla', 'abreviac', 'abreviat'],
    also: ['ver.', 'onde', 'significa', 'video', 'aprender'],
    text: 'Mais › Crochê › Glossário de pontos.',
    steps: ['Nas receitas, as siglas (pb, aum, dim…) ficam sublinhadas: toque para ver a explicação e um vídeo.'],
    links: [{ label: 'Glossário de pontos', to: '/croche/glossario' }]
  },
  {
    id: 'referencias',
    must: ['referencia', 'instagram', 'tiktok', 'reels', 'video', 'youtube', 'pinterest', 'link'],
    also: ['salvar', 'guardar', 'compartilh', 'import', 'resum', 'baixar'],
    text: 'Mais › Crochê › Referências.',
    steps: [
      'No Android: no Instagram ou no TikTok, toque em Compartilhar › LaPoli.',
      'No iPhone: crie o Atalho uma vez (o passo a passo está na tela) e use Compartilhar › o atalho.',
      'O app monta um resumo com materiais e carreiras, lê o texto que aparece no vídeo e pode virar receita.',
      'O vídeo em si você anexa da galeria; pelo link, ele toca no player oficial.'
    ],
    links: [{ label: 'Referências', to: '/croche/referencias' }]
  },
  {
    id: 'etiqueta',
    must: ['etiqueta', 'qr', 'cuidado', 'lavar', 'lavagem', 'tag.'],
    also: ['imprim', 'fazer', 'cri', 'gerar'],
    text: 'Abra o produto › Etiqueta com QR Code. Escolha os cuidados de lavagem e imprima.',
    steps: ['Quem ler o QR vê só os cuidados da peça, sem acesso aos seus dados.'],
    links: [{ label: 'Ver produtos', to: '/products' }]
  },
  {
    id: 'cores',
    must: ['simul', 'cores', 'outra cor', 'combinac', 'colorir', 'mudar a cor', 'trocar a cor'],
    also: ['ver.', 'testar', 'produto', 'peca'],
    text: 'Abra o produto › Simular cores. Toque numa parte da ilustração e escolha a cor.',
    steps: ['As cores do seu estoque aparecem para escolher, e a combinação fica salva no produto.'],
    links: [{ label: 'Ver produtos', to: '/products' }]
  },
  {
    id: 'contar-foto',
    must: ['contar na foto', 'contar pontos', 'contar', 'conto', 'contagem de pontos'],
    also: ['foto', 'ponto', 'carreira'],
    text: 'Mais › Crochê › Contar pontos na foto. Tire a foto, toque em cada ponto e o app numera e soma.',
    steps: ['Quem conta é você: o app só não deixa perder a conta. A foto não é salva.'],
    links: [{ label: 'Contar pontos na foto', to: '/croche/contar-na-foto' }]
  },
  {
    id: 'sobras',
    must: ['sobra', 'resto', 'restinho', 'aproveit'],
    also: ['fio', 'fazer', 'usar', 'estoque'],
    text: 'Estoque › Sobras: os fios com pouca quantidade e os produtos que dá para fazer só com eles.',
    links: [{ label: 'Sobras', to: '/stock?tab=sobras' }]
  },
  {
    id: 'troca-fio',
    must: ['trocar o fio', 'trocar fio', 'troca de fio', 'substitu', 'outro fio', 'troco o fio', 'troca o fio', 'trocar de fio', 'troco de fio', 'troca fio', 'troco fio', 'tex.', 'equivalent', 'parecido'],
    also: ['fio', 'produto', 'receita'],
    text: 'Abra o produto › Planejar peças › Trocar por outro fio do estoque.',
    steps: [
      'O app compara metros por grama (TEX) e a agulha.',
      'Para isso, anote o peso e a metragem do novelo: Estoque › material › Editar › Mais detalhes.'
    ],
    links: [{ label: 'Ver produtos', to: '/products' }]
  },
  {
    id: 'lote',
    must: ['lote', 'banho', 'tom.', 'tons.', 'tingimento'],
    also: ['fio', 'anot', 'mesmo', 'diferen'],
    text: 'Anote o lote em Registrar compra › Mais detalhes.',
    steps: ['Em Planejar peças (no produto), o app avisa se um lote só dá a peça inteira.', 'A lista de compras prefere o mesmo lote.'],
    links: [{ label: 'Estoque', to: '/stock' }]
  },
  {
    id: 'busca',
    must: ['busca', 'buscar', 'procur', 'pesquis', 'filtr', 'achar'],
    also: ['produto', 'frase'],
    text: 'Em Produtos, escreva na busca como você falaria: “amigurumi iniciante até 100 g”, “até R$ 50”.',
    links: [{ label: 'Produtos', to: '/products' }]
  },
  {
    id: 'lembrete',
    must: ['lembrete', 'notificac', 'avis', 'alarme'],
    also: ['prazo', 'entrega', 'pausa', 'backup'],
    text: 'O app avisa dos prazos de entrega próximos com uma notificação: permita quando ele pedir, no primeiro pedido com prazo.',
    steps: ['O lembrete de backup fica em Configurações › Backup, e o de pausa no modo crochê, em Valores padrão.'],
    links: [{ label: 'Configurações', to: '/settings' }]
  },
  {
    id: 'offline',
    must: ['internet', 'offline', 'onde ficam', 'meus dados', 'privacidade', 'dados ficam', 'seguro'],
    also: ['funciona', 'precisa', 'usar'],
    text: 'O LaPoli funciona sem internet. Sem conta, os dados ficam só neste aparelho; com Entrar com e-mail, vão também para a nuvem.',
    steps: ['Faça backup de vez em quando: Configurações › Fazer backup de tudo.'],
    links: [{ label: 'Configurações', to: '/settings' }]
  },
  {
    id: 'instalar',
    must: ['instal', 'tela inicial', 'tela de inicio', 'icone'],
    also: ['iphone', 'android', 'tablet', 'celular'],
    text: 'No iPhone: no Safari, Compartilhar › Adicionar à Tela de Início. No Android: menu ⋮ › Instalar app.',
    steps: ['Instalado, ele abre como aplicativo e funciona sem internet.']
  },
  {
    id: 'consultor',
    must: ['consultor', 'o que voce', 'o que posso perguntar', 'ajuda', 'voce sabe', 'voce faz', 'pode fazer'],
    text: 'Eu respondo perguntas sobre os seus dados e sobre como usar o LaPoli, direto no aparelho, sem internet.',
    steps: [
      'Pedidos: atrasados, entregas da semana, a situação de uma cliente.',
      'Dinheiro: lucro, faturamento, caixa, a receber e a pagar.',
      'Estoque: quanto tem de um material, o que comprar, o que dá para fazer.',
      'Produtos: custo, preço, margem, os mais vendidos.',
      'Como fazer: backup, cancelar pedido, modo crochê, pedal, etiqueta e outros.'
    ]
  },
  {
    id: 'editar',
    must: ['edit', 'alter', 'corrig', 'mud', 'troc'],
    also: ['pedido', 'produto', 'compra', 'data', 'valor', 'preco', 'cliente', 'prazo'],
    text: 'Pedido: ⋯ (Mais ações) › Editar detalhes. Produto: abra e toque em Editar produto. Compra: Estoque › material › Editar.',
    links: [{ label: 'Ver pedidos', to: '/orders' }]
  }
];
