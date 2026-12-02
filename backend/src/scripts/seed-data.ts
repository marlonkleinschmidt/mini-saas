// §24.1 — catálogos de demonstração (pt-BR) usados pelo `seed.ts`. Cada segmento tem 4–6 categorias
// com produtos e faixas de preço realistas (em reais; o seed converte para centavos).

export interface CatalogItem {
  name: string;
  minPrice: number;
  maxPrice: number;
}

export interface SegmentCatalog {
  /** Prefixo dos SKUs (ex.: AUR-0001). */
  skuPrefix: string;
  categories: Record<string, CatalogItem[]>;
  /** Frases para compor descrições. */
  descriptions: string[];
  /** Sufixos para variações quando o catálogo pede mais produtos do que os modelos base. */
  variants: string[];
}

export interface DemoCompany {
  name: string;
  /** Domínio dos emails (`owner@{domain}`). */
  domain: string;
  status: 'active' | 'suspended';
  segment: SegmentCatalog;
}

const item = (name: string, minPrice: number, maxPrice: number): CatalogItem => ({
  name,
  minPrice,
  maxPrice,
});

const electronics: SegmentCatalog = {
  skuPrefix: 'AUR',
  categories: {
    Smartphones: [
      item('Smartphone Nébula X 128 GB', 1299, 1899),
      item('Smartphone Nébula X Pro 256 GB', 2899, 3699),
      item('Smartphone Órion Lite 64 GB', 799, 1099),
      item('Smartphone Órion 5G 128 GB', 1499, 1999),
    ],
    Notebooks: [
      item('Notebook Atlas 14" Core i5 16 GB', 3499, 4299),
      item('Notebook Atlas 15" Ryzen 7 16 GB', 4299, 5299),
      item('Notebook Ultrafino Pluma 13"', 5199, 6499),
      item('Chromebook Escola 11"', 1299, 1699),
    ],
    Áudio: [
      item('Fone Bluetooth Onda ANC', 399, 699),
      item('Caixa de Som Portátil Maré 20 W', 249, 399),
      item('Soundbar Cinema 2.1 160 W', 899, 1299),
      item('Fone Esportivo Pulso à Prova de Suor', 149, 249),
    ],
    Acessórios: [
      item('Carregador Turbo USB-C 30 W', 89, 149),
      item('Cabo USB-C Trançado 2 m', 39, 69),
      item('Power Bank Fôlego 20.000 mAh', 149, 229),
      item('Capa Antichoque Transparente', 29, 59),
      item('Mouse Sem Fio Silencioso', 69, 119),
    ],
    'Casa inteligente': [
      item('Lâmpada Inteligente Wi-Fi RGB', 59, 99),
      item('Tomada Inteligente 16 A', 69, 109),
      item('Câmera de Segurança Wi-Fi 360°', 199, 329),
      item('Assistente de Voz Eco Mini', 299, 449),
    ],
    Games: [
      item('Controle Sem Fio Vórtice', 279, 399),
      item('Headset Gamer 7.1 Trovão', 299, 499),
      item('Teclado Mecânico Faísca RGB', 349, 549),
    ],
  },
  descriptions: [
    'Garantia de 12 meses direto com a loja.',
    'Acompanha manual em português e nota fiscal.',
    'Compatível com Android e iOS.',
    'Bateria de longa duração para o dia todo.',
    'Ótima opção para trabalho e estudo.',
    'Produto homologado pela Anatel.',
  ],
  variants: ['Preto', 'Branco', 'Grafite', 'Azul', 'Verde'],
};

const coffee: SegmentCatalog = {
  skuPrefix: 'CSV',
  categories: {
    'Cafés especiais': [
      item('Café Especial Serra Verde Torra Média 250 g', 39, 54),
      item('Café Especial Bourbon Amarelo 250 g', 44, 62),
      item('Café em Grãos Catuaí Vermelho 1 kg', 109, 149),
      item('Café Moído Tradicional 500 g', 29, 42),
      item('Cápsulas Compatíveis Intenso (10 un.)', 22, 32),
    ],
    Chás: [
      item('Chá Verde com Hortelã 30 g', 18, 28),
      item('Chá de Hibisco e Frutas Vermelhas 40 g', 19, 29),
      item('Chá Preto Assam 50 g', 24, 36),
      item('Chá Mate Tostado 250 g', 14, 22),
    ],
    'Acessórios para café': [
      item('Prensa Francesa Inox 600 ml', 129, 189),
      item('Coador de Pano Artesanal', 14, 24),
      item('Moedor Manual Cerâmico', 149, 229),
      item('Chaleira Bico de Ganso 1 L', 189, 279),
      item('Caneca de Cerâmica Serra 350 ml', 39, 59),
    ],
    Doces: [
      item('Brigadeiro Gourmet de Café (caixa com 6)', 29, 39),
      item('Cookie de Chocolate Belga 120 g', 14, 22),
      item('Bolo de Fubá com Goiabada', 34, 49),
      item('Pão de Mel Recheado (3 un.)', 18, 27),
    ],
    'Bebidas geladas': [
      item('Cold Brew Original 300 ml', 16, 24),
      item('Café Gelado com Leite de Aveia 300 ml', 17, 25),
      item('Chá Gelado de Pêssego 500 ml', 12, 18),
    ],
  },
  descriptions: [
    'Produzido no sul de Minas Gerais por pequenos produtores.',
    'Notas sensoriais de chocolate, caramelo e frutas amarelas.',
    'Embalagem com válvula para preservar o aroma.',
    'Feito artesanalmente em pequenos lotes.',
    'Perfeito para acompanhar o café da tarde.',
    'Validade de 6 meses a partir da fabricação.',
  ],
  variants: ['Edição Inverno', 'Edição Verão', 'Lote Especial', 'Microlote'],
};

const fashion: SegmentCatalog = {
  skuPrefix: 'MLT',
  categories: {
    Camisetas: [
      item('Camiseta Básica Algodão Orgânico', 59, 89),
      item('Camiseta Estampada Onda', 69, 99),
      item('Camiseta Gola V Linho', 99, 149),
      item('Regata Dry Fit Corrida', 49, 79),
    ],
    Vestidos: [
      item('Vestido Midi Floral', 179, 259),
      item('Vestido Longo Brisa', 219, 329),
      item('Vestido Chemise Linho', 199, 289),
    ],
    'Moda praia': [
      item('Biquíni Cortininha Coral', 99, 159),
      item('Maiô Decote Nadador', 139, 199),
      item('Bermuda Tactel Surf', 79, 129),
      item('Saída de Praia Crochê', 119, 179),
      item('Chapéu de Palha Aba Larga', 69, 109),
    ],
    Calçados: [
      item('Sandália Rasteira Couro', 89, 139),
      item('Tênis Casual Lona', 149, 219),
      item('Chinelo Slide Conforto', 39, 69),
      item('Alpargata Juta', 79, 119),
    ],
    Acessórios: [
      item('Bolsa de Palha Artesanal', 129, 199),
      item('Óculos de Sol Proteção UV400', 99, 179),
      item('Canga Estampada Tropical', 49, 79),
      item('Boné Aba Curva Litoral', 59, 89),
    ],
  },
  descriptions: [
    'Tecido leve e fresco, ideal para dias quentes.',
    'Produção nacional com modelagem confortável.',
    'Disponível do P ao GG; consulte a tabela de medidas.',
    'Lavar à mão ou em ciclo delicado.',
    'Peça da nova coleção Verão Litoral.',
    'Acabamento artesanal feito por costureiras locais.',
  ],
  variants: ['Azul-marinho', 'Off-white', 'Terracota', 'Verde-oliva', 'Areia'],
};

const tools: SegmentCatalog = {
  skuPrefix: 'PCF',
  categories: {
    'Ferramentas manuais': [
      item('Jogo de Chaves Combinadas (12 peças)', 129, 189),
      item('Martelo Unha Cabo de Fibra', 39, 59),
      item('Alicate Universal 8"', 34, 54),
    ],
    'Ferramentas elétricas': [
      item('Furadeira de Impacto 650 W', 229, 329),
      item('Parafusadeira a Bateria 12 V', 279, 399),
      item('Esmerilhadeira Angular 4 1/2"', 249, 349),
    ],
    Fixação: [
      item('Kit Buchas e Parafusos (300 peças)', 39, 59),
      item('Fita Veda Rosca 18 mm', 6, 12),
    ],
    EPI: [item('Óculos de Proteção Incolor', 14, 24), item('Luva de Vaqueta Reforçada', 22, 34)],
  },
  descriptions: [
    'Garantia de 6 meses contra defeitos de fabricação.',
    'Indicado para uso doméstico e profissional leve.',
    'Atende às normas técnicas brasileiras.',
  ],
  variants: ['Profissional', 'Compacto'],
};

/** As 3 empresas ativas da §24.1, na ordem; a 4ª (suspensa) demonstra o bloqueio de acesso. */
export const DEMO_COMPANIES: DemoCompany[] = [
  { name: 'Aurora Eletrônicos', domain: 'aurora.demo', status: 'active', segment: electronics },
  { name: 'Café Serra Verde', domain: 'serraverde.demo', status: 'active', segment: coffee },
  { name: 'Moda Litoral', domain: 'litoral.demo', status: 'active', segment: fashion },
];

export const SUSPENDED_COMPANY: DemoCompany = {
  name: 'Ponto Certo Ferramentas',
  domain: 'pontocerto.demo',
  status: 'suspended',
  segment: tools,
};

/** Segmentos reaproveitados quando `--tenants` pede mais empresas que as 3 da demonstração. */
export const EXTRA_SEGMENTS: SegmentCatalog[] = [electronics, coffee, fashion];

export const DEMO_PASSWORD = 'Demo@12345';
export const DEMO_SUPERADMIN = { email: 'superadmin@mini-saas.demo', name: 'Operação Mini SaaS' };
