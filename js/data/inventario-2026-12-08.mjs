// Levantamento de estoque de 08/12/2026 (catalogo enviado pelo escritorio).
// quantidade: saldo contado. null = contagem pendente (nao mexe no saldo).
// Lubrificantes: embalagens (galao 20 L / balde) -> saldo em litros = embalagens x 20.
const F = (n) => `assets/estoque/${n}.jpg`;

export const INVENTARIO_DATA = '2026-12-08';

export const INVENTARIO = [
    { ref: 'ipiranga-brutus', nome: 'OLEO MOTOR IPIRANGA BRUTUS PERFORMANCE CI 15W-40', categoria: 'LUBRIFICANTES', especificacao: 'SAE 15W-40 • API CI-4 • Motor diesel', embalagens: 3, litrosPorGalao: 20, foto: F('oleo-ipiranga-brutus-15w40') },
    { ref: 'evora-td-plus', nome: 'OLEO MOTOR EVORA TD PLUS 20W-50', categoria: 'LUBRIFICANTES', especificacao: 'SAE 20W-50 • API CH-4 • Mineral • Motor diesel', embalagens: 3, litrosPorGalao: 20, foto: F('oleo-evora-td-plus-20w50') },
    { ref: 'ipa-dm', nome: 'OLEO MOTOR ESTACIONARIO IPA DM 15W-40', categoria: 'LUBRIFICANTES', especificacao: 'SAE 15W-40 • Mineral • API nao indicada', embalagens: 4, litrosPorGalao: 20, foto: F('oleo-ipa-dm-estacionario-15w40') },
    { ref: 'gt-oil-gear', nome: 'OLEO TRANSMISSAO GT-OIL GEAR GL-5 SAE 140', categoria: 'LUBRIFICANTES', especificacao: 'SAE 140 • API GL-5 • Mineral • Engrenagens', embalagens: 3, litrosPorGalao: 20, foto: F('oleo-gt-oil-gear-gl5-140') },
    { ref: 'ypf-ep680', nome: 'OLEO TRANSMISSAO YPF EP 680', categoria: 'LUBRIFICANTES', especificacao: 'ISO VG 680 • EP • Transmissao industrial', embalagens: 1, litrosPorGalao: 20, foto: F('oleo-ypf-transmission-ep680') },
    { ref: 'evora-compress', nome: 'OLEO COMPRESSOR EVORA COMPRESS ISO 100', categoria: 'LUBRIFICANTES', especificacao: 'ISO VG 100 • Compressor', embalagens: 1, litrosPorGalao: 20, foto: F('oleo-evora-compress-vg100') },
    { ref: 'ipa-virtus-68', nome: 'OLEO HIDRAULICO IPA VIRTUS 68', categoria: 'LUBRIFICANTES', especificacao: 'Hidraulico ISO 68 • Mineral', embalagens: 9, litrosPorGalao: 20, foto: F('oleo-ipa-virtus-68') },
    { ref: 'evora-hd-68', nome: 'OLEO HIDRAULICO EVORA HD ISO 68', categoria: 'LUBRIFICANTES', especificacao: 'ISO VG 68 • Hidraulico', embalagens: 10, litrosPorGalao: 20, foto: F('oleo-evora-hd-68') },
    { ref: 'evora-hidra-220', nome: 'OLEO HIDRAULICO EVORA HIDRA ISO 220', categoria: 'LUBRIFICANTES', especificacao: 'ISO VG 220 • Hidraulico', embalagens: 1, litrosPorGalao: 20, foto: F('oleo-evora-hidra-220') },
    { ref: 'gt-oil-tasa', nome: 'FLUIDO TASA GT-OIL', categoria: 'LUBRIFICANTES', especificacao: 'Tipo A, Sufixo A • Mineral', embalagens: 1, litrosPorGalao: 20, foto: F('fluido-gt-oil-tasa') },
    { ref: 'maxx-x1-tasa', nome: 'FLUIDO TASA MAXX X1 SAE 20W', categoria: 'LUBRIFICANTES', especificacao: 'SAE 20W • Mineral • Direcoes hidraulicas', embalagens: 1, litrosPorGalao: 20, foto: F('fluido-maxx-x1-tasa') },
    { ref: 'gt-grax2', nome: 'GRAXA GT-OIL GT-GRAX2 NLGI 2', categoria: 'LUBRIFICANTES', especificacao: 'NLGI 2 • Pinos, chassis e mancais • Peso nao confirmado', embalagens: 3, litrosPorGalao: 20, unidadeEmbalagem: 'balde', foto: F('graxa-gt-oil-gt-grax2') },
    { ref: 'evora-lith-blue', nome: 'GRAXA EVORA LITH BLUE MP NLGI 2', categoria: 'LUBRIFICANTES', especificacao: 'NLGI 2 • Balde 20 kg', embalagens: 3, litrosPorGalao: 20, unidadeEmbalagem: 'balde', foto: F('graxa-evora-lith-blue-mp') },

    { ref: 'luva-raspa', nome: 'LUVA DE RASPA DE COURO', categoria: "EPI'S", especificacao: 'Raspa de couro • CA e tamanho nao informados', quantidade: 40, foto: F('luva-raspa-couro') },
    { ref: 'luva-pvc', nome: 'LUVA DE PVC', categoria: "EPI'S", especificacao: 'PVC • CA e tamanho nao informados', quantidade: null, nota: 'Quantidade pendente no levantamento', foto: F('luva-pvc') },
    { ref: 'luva-volk', nome: 'LUVA VOLK ORANGE TAM G (9)', categoria: "EPI'S", especificacao: 'Tamanho G (9) • CA 21.367 • Revestimento na palma', quantidade: 4, foto: F('luva-volk-orange') },
    { ref: 'oculos-kalipso', nome: 'OCULOS KALIPSO LEOPARDO INCOLOR', categoria: "EPI'S", especificacao: 'Lente incolor • CA 11.268 • UVA/UVB', quantidade: 6, foto: F('oculos-kalipso-leopardo') },
    { ref: 'protetor-ledan', nome: 'PROTETOR AURICULAR CONCHA LEDAN', categoria: "EPI'S", especificacao: 'Tipo concha • 16 dB • CA 10.468 • Ref. 2001', quantidade: 5, foto: F('protetor-auricular-ledan') },
    { ref: 'avental-raspa', nome: 'AVENTAL DE RASPA DE COURO', categoria: "EPI'S", especificacao: 'Raspa de couro • CA e tamanho nao informados', quantidade: 0, foto: F('avental-raspa-couro') },
    { ref: 'coturno', nome: 'COTURNO DE SEGURANCA BICO DE ACO', categoria: "EPI'S", especificacao: 'Couro Relax preto • Ref. 700398 • Numeracao 37 a 43 (1 par de cada)', quantidade: null, nota: '7 pares informados como necessidade de compra: confirme se e saldo fisico', foto: F('coturno-bico-aco') },

    { ref: 'papel-toalha', nome: 'PAPEL TOALHA', categoria: 'HIGIENE', especificacao: 'Tipo e embalagem nao informados', quantidade: 10, foto: F('papel-toalha') },
    { ref: 'papel-higienico', nome: 'PAPEL HIGIENICO', categoria: 'HIGIENE', especificacao: 'Tipo e embalagem nao informados', quantidade: 10, foto: F('papel-higienico') },
    { ref: 'copos', nome: 'COPOS DESCARTAVEIS', categoria: 'HIGIENE', especificacao: 'Capacidade e embalagem nao informadas', quantidade: 0, foto: F('copos-descartaveis') },
    { ref: 'correias', nome: 'CORREIAS (GERAL)', categoria: 'CORREIAS INDUSTRIAIS', especificacao: 'Modelo, perfil e medida nao informados', quantidade: 0, ignorarPadrao: true, nota: 'Generico: as correias ja cadastradas por modelo nao sao alteradas', foto: F('correias') }
];
