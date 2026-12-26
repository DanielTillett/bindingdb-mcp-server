import axios from 'axios';

const attempts = new Map();
axios.defaults.adapter = async config => {
  const { url, params } = config;
  if (params.response !== 'application/json') throw new Error('Wrong format');
  const attempt = (attempts.get(params.uniprot) ?? 0) + 1;
  attempts.set(params.uniprot, attempt);
  if (params.uniprot === 'empty' && attempt <= 3) return { status: 200, data: '' };
  if (params.uniprot === 'transient' && attempt === 1) return { status: 200, data: ' ' };
  if (params.uniprot === 'interrupted' && attempt <= 2) {
    return { status: 200, data: attempt === 1 ? '' : '{"getLindsByUniprotsResponse":' };
  }
  if (params.uniprot === 'missing' && attempt === 1) {
    return { status: 200, data: { getLindsByUniprotsResponse: {} } };
  }
  if (params.uniprot === 'invalid-row') {
    return { status: 200, data: { getLindsByUniprotsResponse: { affinities: [null] } } };
  }
  if (params.uniprot === 'busy' && attempt === 1) {
    return { status: 200, data: '', headers: { 'retry-after': '60' } };
  }
  if (params.uniprot === 'denied' && attempt === 1) {
    return { status: 200, data: { error: 'Access denied' } };
  }
  if (params.uniprot === 'partial') return { data: { getLindsByUniprotsResponse: { affinities: [
    { affinity_type: 'Kd', affinity: '' }, { affinity_type: 'IC50', affinity: '2' }, { affinity_type: 'IC50' },
  ] } } };
  if (params.uniprot === 'none' && attempt === 1) return { status: 200, data: { getLindsByUniprotsResponse: { affinities: [] } } };
  if (url === '/getTargetByCompound' && params.cutoff === 0.85) {
    return { data: { getLindsByUniprotResponse: { 'bdb.affinities': [{ id: 1 }, { id: 2 }] } } };
  }
  if (url !== '/getLigandsByUniprots' || !params.uniprot) throw new Error('Unexpected route');
  return { data: { getLindsByUniprotsResponse: { affinities: [
    { affinity_type: 'Ki', affinity: '>1' }, { affinity_type: 'IC50', affinity: '2' },
  ] } } };
};
