import axios from 'axios';

let retried = false;
axios.defaults.adapter = async config => {
  const { url, params } = config;
  if (params.response !== 'application/json') throw new Error('Wrong format');
  if (params.uniprot === 'empty') return { status: 200, data: '' };
  if (params.uniprot === 'transient' && !retried) {
    retried = true;
    return { status: 200, data: ' ' };
  }
  if (params.uniprot === 'partial') return { data: { getLindsByUniprotsResponse: { affinities: [
    { affinity_type: 'Kd', affinity: '' }, { affinity_type: 'IC50', affinity: '2' }, { affinity_type: 'IC50' },
  ] } } };
  if (params.uniprot === 'none') return { data: { getLindsByUniprotsResponse: { affinities: [] } } };
  if (url === '/getTargetByCompound' && params.cutoff === 0.85) {
    return { data: { getLindsByUniprotResponse: { 'bdb.affinities': [{ id: 1 }, { id: 2 }] } } };
  }
  if (url !== '/getLigandsByUniprots' || !params.uniprot) throw new Error('Unexpected route');
  return { data: { getLindsByUniprotsResponse: { affinities: [
    { affinity_type: 'Ki', affinity: '>1' }, { affinity_type: 'IC50', affinity: '2' },
  ] } } };
};
