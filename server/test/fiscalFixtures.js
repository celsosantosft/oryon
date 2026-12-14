// Synthetic data for local fiscal tests only.
const addr = { logradouro: 'Rua de teste', numero: '10', bairro: 'Centro', municipio: 'Fortaleza', codigoMunicipio: '2304400', uf: 'CE', cep: '60000000' };
const settings = { cnpj: '11222333000181', razaoSocial: 'Empresa de teste', inscricaoEstadual: '123456789', inscricaoMunicipal: '1234',
    regimeTributario: 1, optanteSimplesNacional: 3, endereco: addr, nfeSerie: 1, nfseSerie: 1,
    nfeNextNumber: 31, nfseNextNumber: 51, ambiente: 'homologacao' };
const nfe = () => ({ type: 'nfe', request_key: crypto.randomUUID(), description: 'Venda de mercadoria',
    recipient: { nome: 'Destinatário de teste', document: '52998224725', endereco: addr },
    items: [{ codigo: 'A', descricao: 'Item de teste', ncm: '61091000', cfop: '5101', unidade: 'UN', quantidade: 3, valorUnitario: 10.10,
        origem: 0, csosn: '102', pisCst: '08', cofinsCst: '08' }], payment: '17', presence: '2' });
const nfse = () => ({ ...nfe(), type: 'nfse', service: { codigoTributacaoNacional: '010501', codigoMunicipioPrestacao: '2304400', valor: 30.30, percentualTributos: 6 } });

module.exports = { addr, settings, nfe, nfse };
