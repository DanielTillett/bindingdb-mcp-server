#!/usr/bin/env node
/**
 * BindingDB MCP Server
 * Single-tool server providing access to BindingDB binding affinity data
 * for target and compound structure queries.
 */
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema, } from '@modelcontextprotocol/sdk/types.js';
import axios from 'axios';
// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function txt(data) {
    return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    };
}
function err(msg) {
    return {
        content: [{ type: 'text', text: JSON.stringify({ error: msg }) }],
        isError: true,
    };
}
// ---------------------------------------------------------------------------
// API client
// ---------------------------------------------------------------------------
const BASE_URL = 'https://www.bindingdb.org/rest';
const api = axios.create({
    baseURL: BASE_URL,
    timeout: 30000,
    headers: {
        Accept: 'application/json',
        'User-Agent': 'BindingDB-MCP-Server/1.0.0',
    },
});
async function request(path, options) {
    // BindingDB intermittently returns HTTP 200 with an empty body. A valid
    // zero-result response is JSON with an empty measurements array.
    const response = await api.get(path, options);
    if (response.status === 200 && typeof response.data === 'string' && !response.data.trim()) {
        await new Promise(resolve => setTimeout(resolve, 500));
        return api.get(path, options);
    }
    return response;
}
function records(value) {
    if (!Array.isArray(value) || value.some(row => !row || typeof row !== 'object' || Array.isArray(row))) {
        throw new Error('Invalid BindingDB response. Expected an array of measurements.');
    }
    return value;
}
async function getLigandsByTarget(args) {
    if (!args.uniprot_id)
        return err('uniprot_id is required');
    const type = args.method === 'get_ki_by_target' ? 'Ki' : args.affinity_type ?? 'IC50';
    const { data } = await request('/getLigandsByUniprots', {
        params: {
            uniprot: args.uniprot_id,
            cutoff: args.affinity_cutoff ?? 10000,
            response: 'application/json',
        },
    });
    const result = data?.getLindsByUniprotsResponse ?? data?.getLigandsByUniprotsResponse;
    const rows = records(result?.affinities);
    const selected = rows.filter(row => typeof row.affinity_type === 'string' &&
        row.affinity_type.toLowerCase() === String(type).toLowerCase());
    const affinities = selected.filter(row => row.affinity != null && String(row.affinity).trim());
    const incomplete = selected.length - affinities.length +
        rows.filter(row => typeof row.affinity_type !== 'string' || !row.affinity_type.trim()).length;
    if (incomplete && !affinities.length)
        return err('Incomplete BindingDB measurement');
    return txt({ uniprot_id: args.uniprot_id, affinity_type: type, affinities, incomplete_count: incomplete });
}
async function searchBySmiles(args) {
    if (!args.smiles)
        return err('smiles is required');
    const { data } = await request('/getTargetByCompound', {
        params: {
            smiles: args.smiles,
            cutoff: (args.similarity ?? 90) / 100,
            response: 'application/json',
        },
    });
    const rows = records(data?.getLindsByUniprotResponse?.['bdb.affinities'] ?? data?.getTargetByCompoundResponse?.affinities);
    const affinities = rows.slice(0, args.limit ?? 50);
    return txt({ affinities, total: rows.length, truncated: affinities.length < rows.length });
}
const METHODS = ['get_ligands_by_target', 'get_ki_by_target', 'search_by_smiles'];
const server = new Server({ name: 'bindingdb-server', version: '1.0.0' }, { capabilities: { tools: {} } });
const catalog = {
    tools: [
        {
            name: 'bindingdb_data',
            description: 'Retrieve BindingDB measurements by UniProt accession or search by compound structure.',
            inputSchema: {
                type: 'object',
                properties: {
                    method: {
                        type: 'string',
                        enum: METHODS,
                        description: [
                            'get_ligands_by_target - Get compounds binding a target protein by UniProt ID',
                            'search_by_smiles - Search by SMILES structure with Tanimoto similarity',
                            'get_ki_by_target - Get Ki values specifically for a target',
                        ].join('\n'),
                    },
                    uniprot_id: {
                        type: 'string', pattern: '\\S',
                        description: 'UniProt accession (e.g., "P00519"). For get_ligands_by_target, get_ki_by_target.',
                    },
                    smiles: {
                        type: 'string', pattern: '\\S',
                        description: 'SMILES string for structure search. For search_by_smiles.',
                    },
                    affinity_type: {
                        type: 'string',
                        enum: ['Ki', 'Kd', 'IC50', 'EC50'],
                        description: 'Type of affinity measurement (default: IC50). For get_ligands_by_target.',
                    },
                    affinity_cutoff: {
                        type: 'integer', minimum: 1,
                        description: 'Max affinity value in nM (default: 10000). For get_ligands_by_target, get_ki_by_target.',
                    },
                    similarity: {
                        type: 'number', minimum: 1, maximum: 100,
                        description: 'Tanimoto similarity threshold 1-100 (default: 90). For search_by_smiles.',
                    },
                    limit: {
                        type: 'integer', minimum: 1, maximum: 1000,
                        description: 'Max results (default: 50). For search_by_smiles.',
                    },
                },
                required: ['method'],
                additionalProperties: false,
            },
        },
    ],
};
const validate = new AjvJsonSchemaValidator().getValidator(catalog.tools[0].inputSchema);
server.setRequestHandler(ListToolsRequestSchema, async () => catalog);
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    if (request.params.name !== 'bindingdb_data') {
        return err(`Unknown tool: ${request.params.name}`);
    }
    const args = (request.params.arguments ?? {});
    const check = validate(args);
    if (!check.valid)
        return err(check.errorMessage);
    const allowed = args.method === 'search_by_smiles'
        ? ['method', 'smiles', 'similarity', 'limit']
        : ['method', 'uniprot_id', 'affinity_type', 'affinity_cutoff'];
    const invalid = Object.keys(args).find(key => !allowed.includes(key));
    if (invalid)
        return err('Unexpected parameter: ' + invalid);
    if (args.method === 'get_ki_by_target' && args.affinity_type && args.affinity_type !== 'Ki') {
        return err('get_ki_by_target requires Ki');
    }
    try {
        return args.method === 'search_by_smiles' ? await searchBySmiles(args) : await getLigandsByTarget(args);
    }
    catch (e) {
        const axErr = e;
        if (axErr.response) {
            return err(`BindingDB API ${axErr.response.status}: ${axErr.response.statusText}. Note: The BindingDB REST API at bindingdb.org is intermittently available and may be temporarily down.`);
        }
        if (axErr.code === 'ECONNREFUSED' || axErr.code === 'ENOTFOUND' || axErr.code === 'ETIMEDOUT') {
            return err(`BindingDB API is unreachable (${axErr.code}). The BindingDB REST API at bindingdb.org is intermittently available and may be temporarily down. Please try again later.`);
        }
        return err(e instanceof Error ? e.message : String(e));
    }
});
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error('BindingDB MCP Server running on stdio');
}
main().catch((e) => {
    console.error('Server error:', e);
    process.exit(1);
});
